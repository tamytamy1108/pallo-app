import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { rememberMode, startMode } from '@/state/answer-mode';
import { Platform, StyleSheet, View } from 'react-native';

import { GrowInput } from '@/components/ui/grow-input';
import { KeyboardLiftView } from '@/components/ui/keyboard-lift';
import { editsOnly, FeedbackChip, FixText, normQ, onlyContractions } from '@/components/lesson/fix-text';
import { ANSWER_FIELD } from '@/components/lesson/lesson-ui';
import { coach, pickNatural, samePlain, useShown, type Shown } from '@/lib/ai-coach';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { speechProblemAction } from '@/components/lesson/speech-problem';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { GOOD_REACTIONS } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { SPEECH_PROBLEM_TEXT, useSpeech } from '@/lib/speech';
import { stopSpeaking } from '@/lib/tts';

import { Body, Foot, useRunner } from '../frame';
import { KoReveal } from '../ko-reveal';
import { KwPills } from '../kw-pills';
import { AnsCards, ExtraView, FollowBubble, jaOf, Marked, ModelCard, phraseMarks, TopPart, UpgradeCard } from '../parts';
import { capSec } from '@/components/lesson/time-bar';
import { Ring, RING_PURPLE, useCountdown } from '../ring';
import { minSentOf, naturalOf, notEnglish, nrm, phraseRe, pickOne, sentN, splitAnswer, upgradeOf, words, type Split } from '../text';
import type { SayExtra, SayTask } from '../types';
import { CardHead, CmpBox, EndNote, FootRow, GoBtn, MicKey, ModeTabs, Msg, SkipBtn, Spk, SplitGuide, SUB, sayEn } from '../ui';
import { PickBlock } from './pick';

type Mode = 'voice' | 'write';
type Ph = 'spin' | 'ready' | 'prep' | 'go' | 'rec' | 'res';
/** short = 필수 문장 수에 모자란 문장 수 (0 이면 채웠어요) — 모자라면 다음으로 못 넘어가요 */
type Res = { v: string; sec: number | null; checks: { l: string; on: boolean }[]; nOn: number; ok: boolean; split: Split | null; missing: string[]; late: boolean; short: number; /** 영어가 아닌 답 (한국어 · 알아볼 수 없는 말) */ notEn?: boolean; /** 최소 단어 수까지 모자란 단어 수 */ few?: number; extra?: SayExtra };
type St = { mode: Mode; ph: Ph; topic?: { en: string; ko?: string; model?: string }; append?: { base: string; missing: string[] }; tries: number; draft: string; late: boolean; goT: boolean; res?: Res; follow: boolean };

/** 프리토킹 레벨은 MIN_SENT 문장 이상 · 필수 (짧은 · 정답형 · 30초 미만은 빼고) — 프로토타입 needSent */
const needSent = (t: SayTask, lv?: number) => (!(t.exact || t.oneLine || (t.limit && t.limit < 30)) ? minSentOf(lv) : 0);

/** 끝 글자에 받침이 있으면 a (이 · 을), 없으면 b (가 · 를) */
const josa = (w: string, a: string, b: string) => {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 ? a : b;
};

/** 꼬리 질문으로 바꾼 문제 (프로토타입 TKV.say 맨 위 Object.assign) */
const asFollow = (t: SayTask): SayTask =>
  t.follow
    ? {
        ...t,
        ask: { en: t.follow[0], ko: t.follow[1] },
        kick: `${t.kick} · 팔로로의 꼬리 질문`,
        checks: [],
        need: 0,
        split: undefined,
        marks: undefined,
        card: undefined,
        model: t.follow[2],
        modelLabel: '이렇게 답할 수도 있어요',
        prompt: '1~2문장으로 짧게 이어 말해요',
        use: undefined,
        minWords: 3,
        oneLine: true,
        follow: undefined,
        upgrade: false,
        save: undefined,
        okMsg: '좋아요! 대화가 자연스럽게 이어졌어요',
        roulette: undefined,
      }
    : t;

/**
 * 시간 제한 말하기 (프로토타입 TKV.say).
 * 준비 시간 → 말 시작 제한 → 말하는 시간 → 체크 항목 · 칸 나누기 · 콤보 · 모범 답.
 * 말하기가 어려워요: 시계를 모두 끄고 쓰기로 (쓰기로 바꾸기 어려운 문제는 alt 고르기로).
 */
export function SayBlock({ task }: { task: SayTask }) {
  const rt = useRunner();
  if (rt.noSpeak && task.alt) return <PickBlock task={task.alt} from={task} />;
  return <SayInner task={task} />;
}

function SayInner({ task }: { task: SayTask }) {
  const rt = useRunner();
  const { soundOff } = rt;
  // 이 문제에서 이미 보여 준 자연스럽게 말하기 — [한 번 더]로 다시 답해도 같은 문장이 또 나오지 않게 (사용자 요청 2026-12-07)
  const shown = useShown();
  // 일본어 문제면 영어 규칙으로 거르지 않아요 (Lv.3·4 콘텐츠는 지금 영어뿐 · 2026-12-07)
  const ja = jaOf(task.ask?.en, task.model, task.head?.p);
  const fresh = (keep: Partial<St> = {}): St => {
    const mode = keep.mode ?? startMode(rt.noSpeak);
    const topic = keep.topic;
    const ph: Ph = task.roulette && !topic && !keep.follow ? 'spin' : task.prep && mode === 'voice' && !keep.follow ? 'ready' : 'go';
    return { mode, ph, tries: 0, draft: '', late: false, goT: false, follow: false, ...keep };
  };
  const [st, setSt] = useState<St>(() => fresh());
  const t = st.follow ? asFollow(task) : task;
  const voice = st.mode === 'voice';
  const sIn = t.startIn ? t.startIn + (soundOff && t.listen ? 3 : 0) : 0;
  const cd = useCountdown();
  const inputRef = useRef<ComponentRef<typeof GrowInput>>(null);
  const goT = useRef(false);
  const [heard, setHeard] = useState('');
  // 즉흥 토픽: 한 장 보여 주고 '다른 토픽'으로 바꿔요 (룰렛 돌리기 대신 · 2026-12-02)
  const [cand, setCand] = useState(() => (task.roulette ? pickOne(task.roulette) : undefined));
  const t0 = useRef(0);
  // 듣기 · 시계 콜백은 화면이 다시 그려지기 전에 불려요 → 지금 상태를 ref 로도 봐요
  const stRef = useRef(st);
  useEffect(() => {
    stRef.current = st;
  });

  useEffect(() => {
    rt.setKick(st.follow ? t.kick : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.follow]);
  useEffect(() => () => stopSpeaking(), []);

  // ---- 채점 (프로토타입 sayEval) ----
  const evaluate = (raw: string, sec: number | null) => {
    const cur = stRef.current;
    cd.stop();
    const v = cur.append ? `${cur.append.base} ${raw}` : raw;
    const tx = nrm(v);
    const checks = (t.checks ?? []).map(([l, f]) => ({ l, on: typeof f === 'function' ? !!f(tx) : f.test(tx) }));
    const nOn = checks.filter((c) => c.on).length;
    const need = t.need ?? checks.length;
    const split = t.split ? splitAnswer(tx, t.split.keys, t.split.ex) : null;
    const missing = split ? [...split.missing] : [];
    const ns = needSent(t, rt.lv);
    const sn = sentN(v);
    // 문장 수는 칸 나누기(답 · 이유 · …)와 상관없이 꼭 채워야 해요 (예전엔 칸이 4개면 문장 수를 안 봤어요)
    const short = ns && sn < ns ? ns - sn : 0;
    if (short) missing.push(`문장 ${short}개를 더 말해요 · 지금 ${sn}문장`);
    // 꼭 필요한 체크(must)가 꺼져 있으면 무엇이 빠졌는지 띠에 알려요
    for (const l of t.must ?? []) if (!checks.find((c) => c.l === l)?.on) missing.push(`'${l}'을 꼭 넣어요`);
    // 숨은 기준이 없게: 영어가 아니면 · 최소 단어 수가 모자라면 띠에 그대로 알려요 (예전엔 '기준을 다 채우지 못했어요'만 · 2026-12-02)
    const notEn = ja ? /[가-힣]/.test(v) : !!notEnglish(v);
    const few = t.minWords && words(v) < t.minWords ? t.minWords - words(v) : 0;
    const ok = nOn >= need && !few && !notEn && !missing.length;
    rt.mark(ok);
    if (t.combo) rt.setCombo(ok && !cur.late ? rt.combo + 1 : 0);
    rt.log({ k: t.kick, v, ok, late: cur.late, deb: t.deb, typed: cur.mode === 'write' });
    const out = t.save?.(v, { checksOn: nOn });
    if (out?.next) rt.replaceRest(out.next);
    if (out?.extra?.kind === 'sharp') {
      const en = out.extra.en;
      setTimeout(() => sayEn(en, soundOff, 0.95), 400);
    }
    sfx(ok ? 'correct' : 'tap');
    haptic(ok ? 'success' : 'tap');
    setSt((s) => ({ ...s, ph: 'res', append: undefined, tries: s.tries + 1, res: { v, sec, checks, nOn, ok, split, missing, late: s.late, short, notEn, few, extra: out?.extra } }));
  };

  const speech = useSpeech({
    onText: (text) => setHeard(text),
    // 권한 문제는 아래 안내 줄에 버튼이 없어서, 설정 열기 버튼이 달린 토스트로도 알려요
    onProblem: (p) => {
      const action = speechProblemAction(p);
      if (action) showToast(SPEECH_PROBLEM_TEXT[p], action);
    },
    onEnd: (text) => {
      if (stRef.current.ph !== 'rec') return;
      cd.stop();
      if (!text.trim()) {
        setSt((s) => ({ ...s, ph: 'go' }));
        showToast('말한 내용이 없어요');
        return;
      }
      evaluate(text.trim(), Math.max(1, Math.round((Date.now() - t0.current) / 1000)));
    },
  });

  // ---- 시계: 말 시작까지 (화면이 열리면 바로 · 듣고 바로 말하기는 다 읽어 준 뒤) ----
  useEffect(() => {
    if (st.ph !== 'go' || !voice || goT.current) return;
    if (sIn && !st.late) {
      goT.current = true;
      const first = () => {
        if (stRef.current.ph !== 'go') return;
        cd.start(sIn, () => {
          setSt((s) => ({ ...s, late: true }));
          sfx('wrong');
          haptic('warning');
        });
      };
      if (t.listen && !soundOff) sayEn(t.listen, false, 0.92, first, t.ask?.who);
      else first();
      return;
    }
    if (!t.startIn && t.listen && !soundOff) {
      const tm = setTimeout(() => {
        goT.current = true;
        sayEn(t.listen ?? '', false, 0.92, undefined, t.ask?.who);
      }, 300);
      return () => clearTimeout(tm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.ph, st.mode, st.follow]);

  // 쓰기에도 시간 제한 (Lv.1·2 30초 챌린지처럼): 말하기 시간의 3배 · 적어도 30초. 끝나면 쓴 데까지 채점 (안 썼으면 계속 써도 돼요)
  // 모든 시계는 최대 30초 (사용자 결정 2026-12-02 · 예전엔 말하기 시간의 3배)
  const writeLimit = !voice && t.limit && !rt.noSpeak && !st.append && st.ph === 'go' ? capSec(Math.max(30, t.limit * 3)) : 0;
  const wKey = `${writeLimit}:${st.follow}`;
  const [overKey, setOverKey] = useState('');
  const writeOver = overKey === wKey;
  useEffect(() => {
    if (!writeLimit) return;
    cd.start(writeLimit, () => {
      const d = stRef.current.draft.trim();
      if (d) evaluate(d, null);
      else setOverKey(wKey);
    });
    return () => cd.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writeLimit, st.follow]);

  /** 지금 보여 줄 원형 시계 (프로토타입 ringHTML 고르는 순서 그대로) */
  const ring: { total: number; label: string; color?: string } | null =
    st.ph === 'ready' || st.ph === 'prep'
      ? task.prep
        ? { total: task.prep, label: '준비 시간', color: RING_PURPLE }
        : null
      : st.ph === 'rec' && t.limit
        ? { total: t.limit, label: '말하는 시간' }
        : sIn
          ? { total: sIn, label: st.late ? '시간 초과 · 그래도 말해 봐요' : soundOff && t.listen ? '읽고 말 시작까지' : '말 시작까지' }
          : t.limit
            ? { total: t.limit, label: '말하는 시간' }
            : null;

  /** 같은 문제를 처음부터 (keep 은 이어 가는 것: 답하는 방식 · 빠진 칸 · 꼬리 질문 …) */
  const reset = (keep: Partial<St>) => {
    speech.stop();
    cd.stop();
    cd.reset();
    goT.current = !!keep.goT;
    setHeard('');
    setSt(fresh(keep));
  };

  const startPrep = () => {
    const prep = task.prep ?? 15;
    setSt((s) => ({ ...s, ph: 'prep' }));
    cd.start(prep, () => {
      setSt((s) => ({ ...s, ph: 'go' }));
      cd.reset();
      sfx('tap');
    });
  };
  const skipPrep = () => {
    cd.stop();
    cd.reset();
    setSt((s) => ({ ...s, ph: 'go' }));
  };

  const pressMic = () => {
    if (st.ph === 'rec') {
      speech.stop();
      return;
    }
    if (!speech.available) {
      const p = speech.problem ?? 'unavailable';
      showToast(SPEECH_PROBLEM_TEXT[p], speechProblemAction(p));
      return;
    }
    stopSpeaking();
    cd.stop();
    t0.current = Date.now();
    setHeard('');
    setSt((s) => ({ ...s, ph: 'rec' }));
    haptic('tap');
    void speech.start();
    if (t.limit) {
      // 말하는 동안은 째깍 소리를 내지 않아요 (마이크에 들어가지 않게)
      cd.start(t.limit, () => speech.stop(), { quiet: true });
    }
  };

  // 개발용(웹): 콘솔에서 __palloSay('I think ...') 로 '이렇게 말했다'를 흉내 내요. 출시 빌드엔 안 들어가요
  useEffect(() => {
    if (!__DEV__ || Platform.OS !== 'web') return;
    Reflect.set(globalThis, '__palloSay', (text: string) => {
      const cur = stRef.current;
      if (cur.ph === 'res' || cur.ph === 'spin' || cur.ph === 'ready') return;
      if (cur.mode === 'write') setSt((s) => ({ ...s, draft: text }));
      else evaluate(text, Math.max(1, Math.round((Date.now() - (t0.current || Date.now())) / 1000)) || 4);
    });
    return () => void Reflect.deleteProperty(globalThis, '__palloSay');
  });

  // 즉흥 토픽: 다른 토픽 · 이 토픽으로 시작
  const otherTopic = () => {
    const list = task.roulette ?? [];
    if (list.length < 2) return;
    let next = pickOne(list);
    while (next.en === cand?.en) next = pickOne(list);
    sfx('tap');
    setCand(next);
  };
  const startTopic = () => {
    if (!cand) return;
    const topic = cand;
    sfx('pick');
    setSt((s) => ({ ...s, topic, ph: s.mode === 'voice' ? 'ready' : 'go' }));
    if (stRef.current.mode === 'voice') setTimeout(() => sayEn(topic.en, soundOff, 0.95), 200);
  };

  const switchMode = (mode: Mode) => {
    rememberMode(mode);
    reset({ mode, topic: st.topic, append: st.append, tries: st.tries, follow: st.follow, ...(st.append ? { ph: 'go' as const, goT: true } : {}) });
  };

  const top = <TopPart head={t.head} ask={t.roulette && st.topic ? { en: st.topic.en, ko: st.topic.ko } : t.ask} card={t.card} soundOff={soundOff} />;
  // 넣어 볼 표현: 팔로로 대화처럼 묻는 말풍선 안 알약 — 누르면 뜻 · 예문이 펼쳐지고, 답에 쓰면 초록 체크 (2026-12-02)
  const saidNow = `${st.append?.base ?? ''} ${st.draft}`;
  const kws = t.use?.length ? <KwPills items={t.use} isUsed={(w) => phraseRe(w).test(saidNow)} /> : undefined;
  // 묻는 말풍선이 없는 문제(FOLLOW-UP 질문 틀 등)는 알약을 머리 아래에 따로 (2026-12-02 · 말풍선이 없으면 안 보였어요)
  const topAsk = !kws ? top : t.ask ? (
    <TopPart head={t.head} ask={t.ask} card={t.card} soundOff={soundOff} kws={kws} />
  ) : (
    <>
      {top}
      {kws}
    </>
  );
  const modes = t.noWrite ? null : (
    <ModeTabs<Mode>
      list={[
        ['voice', '말하기'],
        ['write', '쓰기'],
      ]}
      cur={st.mode}
      onPick={switchMode}
    />
  );

  // ---- 결과 ----
  if (st.ph === 'res' && st.res) return <SayResult t={t} st={st} res={st.res} top={top} sIn={sIn} onAgain={reset} shown={shown} ja={ja} />;

  // ---- 즉흥 토픽 (한 장) ----
  if (st.ph === 'spin' && cand)
    return (
      <>
        <Body>
          <TopPart head={t.head} soundOff={soundOff} />
          <View style={styles.spin}>
            <PText style={styles.spinT}>{cand.en}</PText>
            <KoReveal key={cand.en} text={cand.ko} style={styles.spinKo} />
          </View>
          {(task.roulette?.length ?? 0) > 1 ? (
            <Pressable onPress={otherTopic} accessibilityRole="button" hitSlop={8} style={styles.otherTopic}>
              <PText style={styles.otherTopicT} color={Colors.purple}>
                다른 토픽
              </PText>
            </Pressable>
          ) : null}
        </Body>
        <Foot>
          <GoBtn label={`${task.prep ?? 15}초 생각하고 30초 말하기`} onPress={startTopic} />
        </Foot>
      </>
    );

  // 이어 쓰기 칩: 필수 문장이 2개 이상인데 지금 쓴 글(이어서 쓰기면 앞 답까지)이 1문장 이상 · 필수보다 적을 때
  const needN = needSent(t, rt.lv);
  const nowN = sentN(`${st.append?.base ?? ''} ${st.draft}`);
  const starters = needN > 1 && nowN >= 1 && nowN < needN && !/\b(because|for example|so)\s*$/i.test(st.draft.trim());

  // ---- 글로 쓰기 (시간 없음) ----
  // 키보드가 올라오면 아래 조작 묶음(쓰기 칸 · 확인)과 화면 전체가 같이 올라가요
  if (!voice)
    return (
      <KeyboardLiftView>
        <Body>
          {/* 시계는 맨 위 (모든 시간 제한 화면 같은 자리) */}
          {writeLimit ? <Ring left={cd.left ?? writeLimit} total={writeLimit} label={writeOver ? '시간 끝 · 그래도 써 봐요' : '쓰는 시간'} /> : null}
          {topAsk}
          {st.append ? <CmpBox label="먼저 말한 내용" text={st.append.base} /> : null}
          {!st.append && t.split ? (
            <SplitGuide keys={t.split.keys} notes={[needSent(t, rt.lv) > 1 ? `${needSent(t, rt.lv)}문장 이상 써야 넘어가요` : '', rt.noSpeak ? '시간 제한 없이' : ''].filter(Boolean)} />
          ) : st.append || t.prompt ? (
            // 입력칸 안내('n문장 이상 영어로 답해 보세요')와 겹치는 말은 빼요 — 코너만의 안내(주장 → 이유 → 예시 등)만 (사용자 요청 2026-12-02)
            <Msg text={st.append ? `**${st.append.missing.join(' · ')}**만 이어서 써요` : (t.prompt ?? '')} />
          ) : null}
        </Body>
        <Foot>
          {modes}
          {/* 쓰기 칸은 아래 조작 묶음 안, 답변 버튼 바로 위 (채팅처럼) — 답한 뒤엔 결과 화면 '내 답' 카드로 남아요 */}
          {/* 이어 쓰기 도우미: 1문장을 쓰고 아직 모자라면 다음 문장 시작 칩 — 누르면 그 말로 이어져요 (사용자 결정 2026-12-01) */}
          {starters ? (
            <View style={styles.starters}>
              {STARTERS.map((w) => (
                <Pressable
                  key={w}
                  onPress={() => {
                    sfx('tap');
                    // because 는 앞 문장에 이어 붙이고 (…on the bus because …), 나머지는 새 문장으로
                    setSt((s) => ({ ...s, draft: w === 'Because' ? `${s.draft.trim().replace(/[.!?]+$/, '')} because ` : `${s.draft.trim().replace(/[^.!?]$/, '$&.')} ${w} ` }));
                    inputRef.current?.focus();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`이어 쓰기 · ${w}`}
                  style={styles.starter}>
                  <PText style={styles.starterT}>{w}…</PText>
                </Pressable>
              ))}
            </View>
          ) : null}
          <GrowInput answer
            ref={inputRef}
            value={st.draft}
            onChangeText={(draft) => setSt((s) => ({ ...s, draft }))}
            multiline
            // 빈칸 틀(I think ___ because ___) 대신 짧은 안내 — 모든 쓰기 칸 같은 말투 (사용자 요청 2026-12-02)
            placeholder={t.ph || (needSent(t, rt.lv) > 1 ? `${needSent(t, rt.lv)}문장 이상 영어로 답해 보세요` : '영어로 답해 보세요')}
            placeholderTextColor="#B9B2A3"
            autoCapitalize="sentences"
            style={styles.ta}
            accessibilityLabel="영어로 쓰기"
          />
          <FootRow>
            <GoBtn label="확인" disabled={!st.draft.trim()} onPress={() => evaluate(st.draft.trim(), null)} />
          </FootRow>
        </Foot>
      </KeyboardLiftView>
    );

  // ---- 말하기 ----
  const prepping = st.ph === 'ready' || st.ph === 'prep';
  return (
    <>
      <Body>
        {/* 시계는 맨 위 (모든 시간 제한 화면 같은 자리) */}
        {ring ? <Ring left={cd.left ?? ring.total} total={ring.total} label={ring.label} color={ring.color} /> : null}
        {topAsk}
        {st.append ? <CmpBox label="먼저 말한 내용" text={st.append.base} /> : null}
        {!prepping && !st.append && t.split ? <SplitGuide keys={t.split.keys} notes={needSent(t, rt.lv) > 1 ? [`${needSent(t, rt.lv)}문장 이상 말해야 넘어가요`] : []} /> : st.append ? <Msg text={`**${st.append.missing.join(' · ')}**만 이어서 말해요`} /> : null}
        {speech.problem && speech.problem !== 'unavailable' ? <Msg text={SPEECH_PROBLEM_TEXT[speech.problem]} /> : null}
      </Body>
      <Foot>
        {modes}
        {/* 입력칸은 말하기 · 쓰기 모두 처음부터 (모든 말하기 · 쓰기 화면 같은 규칙) — 말하기는 들린 말이 여기 적혀요 */}
        <GrowInput answer
          value={heard}
          editable={false}
          multiline
          placeholder={st.ph === 'rec' ? '듣고 있어요…' : '마이크를 누르고 말하면 여기에 적혀요'}
          placeholderTextColor="#B9B2A3"
          style={styles.ta}
          accessibilityLabel="내 답"
        />
        {st.ph === 'ready' ? (
          <FootRow>
            <GoBtn label={`준비 시작 · ${task.prep}초`} onPress={startPrep} />
          </FootRow>
        ) : st.ph === 'prep' ? (
          <FootRow>
            <GoBtn label="바로 말하기" onPress={skipPrep} />
          </FootRow>
        ) : (
          <MicKey label={t.limit ? '말하기 시작' : '눌러서 말하기'} live="다 말했어요" on={st.ph === 'rec'} combo={rt.combo ? `콤보 x${rt.combo}` : ''} onPress={pressMic} />
        )}
      </Foot>
    </>
  );
}

/** 결과 (프로토타입 sayResult · 정답형은 sayExactRetry) */
function SayResult({ t, st, res, top, sIn, onAgain, shown, ja }: { t: SayTask; st: St; res: Res; top: ReactNode; sIn: number; onAgain: (keep: Partial<St>) => void; shown: Shown; ja: boolean }) {
  const rt = useRunner();
  const { soundOff, source } = rt;
  const [upg] = useState(() => (t.upgrade ? upgradeOf(res.v) : null));
  // 모범 답: 룰렛은 뽑힌 토픽의 모범 답 (AI 모범 답)
  const model = st.topic?.model ?? t.model;
  const exact = t.exact && !res.ok && t.model;
  const again = st.tries < 2;
  // AI 가 내 답을 고친 바른 문장(kind fix) + 그 문장에서 다듬은 자연스럽게 말하기(kind better) — 정답이 하나인 문제는 빼고 (2026-12-07)
  const [better, setBetter] = useState<Coached | undefined>(undefined);
  // 한 답에 한 번만 골라요 — 다시 그려질 때마다 고르면 보여 준 문장으로 적혀 다음 후보로 바뀌어요
  const picked = useRef<string | null>(null);
  useEffect(() => {
    if (t.exact || picked.current === res.v) return;
    let alive = true;
    const kws: [string, string][] = (t.use ?? []).map(([w, m]) => [w, m]);
    void coach({ text: res.v, ja, question: st.topic?.en ?? t.ask?.en ?? t.head?.p ?? '', keywords: kws, model, stepId: 'say' }).then((c) => {
      if (!alive || picked.current === res.v) return;
      picked.current = res.v;
      const fixed = c.fixed && !samePlain(c.fixed, res.v) ? c.fixed : null;
      const base = fixed ?? res.v;
      // 자연스럽게 말하기: AI → 규칙으로 다듬은 문장 · 줄여 말하기만 다르면 빼요 · 아래 모범 답 카드 · 이미 보여 준 문장과 같으면 빼요 (AI 대화와 같은 약속)
      const cands = [c.better, ja ? null : naturalOf(base)?.text].filter((x): x is string => !!x && !onlyContractions(base, x));
      setBetter({ fixed, why: c.why, nat: pickNatural(cands, shown, [res.v, fixed, model]) });
    });
    return () => {
      alive = false;
    };
  }, [res.v, t, model, st.topic, ja, shown]);
  const cardsSaid = useRef(false);
  useEffect(() => {
    if (!exact || again || cardsSaid.current || !t.model) return;
    cardsSaid.current = true;
    const n = t.model.split(/\s+/).length;
    const tm = setTimeout(() => sayEn(t.model ?? '', soundOff), n * 110 + 450);
    return () => clearTimeout(tm);
  }, [exact, again, t.model, soundOff]);

  // 정답이 하나인 말하기: 틀리면 힌트 → 또 틀리면 정답 카드
  if (exact && t.model) {
    const ws = t.model.split(/\s+/);
    return (
      <>
        <Body toEnd={!again}>
          {top}
          {/* 내 답: 모든 레벨 같은 베이지 칸 (아래 보통 결과와 같아요) */}
          <View style={styles.mineBox}>
            {/* 소리 버튼은 모범 답 카드에만 (사용자 결정 2026-12-02 · 내 답변 · 바른 문장은 빼요) */}
          <CardHead mine={res.sec ? `${res.sec}초` : true} />
            <PText style={styles.mine}>{res.v}</PText>
          </View>
          {again ? (
            <PText style={styles.msg} color={SUB}>
              <PText style={styles.msgB} color="#C2416B">
                조금 달라요
              </PText>
              {' · 힌트 '}
              <PText style={styles.msg}>{ws.slice(0, Math.min(3, Math.ceil(ws.length / 3))).join(' ')} …</PText>
              {' 로 시작해요'}
            </PText>
          ) : (
            <>
              <AnsCards sentence={t.model} soundOff={soundOff} />
              <Msg text="카드 순서대로 한 번 소리 내어 읽어 봐요" />
            </>
          )}
        </Body>
        <Foot>
          {again ? (
            <>
              {/* 다시 해 보기는 고를 수 있어요: [한 번 더] 또는 [다음] (필수 재도전 없앰 · 사용자 결정 2026-12-02) */}
              <EndNote good={false} title="Not quite!" rest="한 번 더 해 보거나 넘어가요">
                <FootRow>
                  <SkipBtn label="한 번 더" onPress={() => onAgain({ mode: st.mode, tries: st.tries, goT: true, late: false, ph: 'go' })} />
                  <GoBtn label={rt.goLabel} onPress={rt.next} />
                </FootRow>
              </EndNote>
            </>
          ) : (
            <FootRow>
              <GoBtn label={rt.goLabel} onPress={rt.next} />
            </FootRow>
          )}
        </Foot>
      </>
    );
  }

  const miss = res.missing;
  // 기회는 모두 3번: 3번째도 기준을 못 채우면 모범 답을 보고 넘어가요
  const TRIES = 3;
  const left = Math.max(0, TRIES - st.tries);
  const spent = !res.ok && left === 0;
  // 영어가 아니거나 단어가 모자라도 칸이 빠진 것처럼 다시 답하게 해요 (기회 3번 안에서)
  const re = (miss.length > 0 || !!res.notEn || !!res.few) && !spent;
  // 띠는 짧게: 콤보 문제일 때만 콤보를 붙여요
  const tail = t.combo && rt.combo ? ` · 콤보 x${rt.combo}` : '';
  let bold: string | undefined;
  let rest: string;
  if (res.late) {
    bold = `${sIn || t.startIn}초를 넘겼어요`;
    rest = ` · ${t.combo ? '콤보가 끊겼어요' : '다음엔 더 빨리'}${tail}`;
  } else if (res.ok) rest = (t.okMsg || '좋아요! 기준을 다 채웠어요') + tail;
  else if (res.notEn) {
    bold = `영어로 다시 ${st.mode === 'voice' ? '말해' : '써'} 봐요`;
    rest = tail;
  } else if (res.few) {
    bold = `${res.few}단어 더 ${st.mode === 'voice' ? '말해' : '써'} 봐요`;
    rest = ` · ${t.minWords}단어 이상${tail}`;
  } else if (res.short) {
    // 필수 문장 수가 먼저: 이걸 채워야 넘어가요
    // 띠는 한 줄로 짧게 (사용자 요청 2026-12-01): 'n문장 더 써 봐요 · 기회 n번'
    bold = `${res.short}문장 더 ${st.mode === 'voice' ? '말해' : '써'} 봐요`;
    rest = tail;
  } else if (miss.length) {
    const more = miss.find((x) => /^문장 \d/.test(x));
    const sl = miss.filter((x) => !/^문장 \d/.test(x));
    if (sl.length) {
      // 제목은 한 줄로 (칸 이름이 여럿이면 길어져서 두 줄이 됐어요): 하나면 '예시가 빠졌어요', 여럿이면 'n칸이 빠졌어요' + 이름은 아래 줄
      const names = sl.join(' · ');
      bold = sl.length === 1 ? `${names}${josa(names, '이', '가')} 빠졌어요` : `${sl.length}칸이 빠졌어요`;
      rest = `${sl.length > 1 ? `${names}${josa(names, '을', '를')} ` : ''}넣어 다시 답해 봐요${tail}`;
    } else {
      bold = (more ?? '').split(' · ')[0];
      rest = ((more ?? '').split(' · ')[1] || '') + tail;
    }
  } else rest = (t.noMsg || '한 번 더 해 봐요') + tail;

  return (
    <>
      <Body toEnd={res.v}>
        {top}
        {/* 내 답: 모든 레벨 같은 베이지 칸 (Lv.1·2 챌린지 '내 답') */}
        <View style={styles.mineBox}>
          {/* 소리 버튼은 모범 답 카드에만 (사용자 결정 2026-12-02 · 내 답변 · 바른 문장은 빼요) */}
          <CardHead mine={res.sec ? `${res.sec}초` : true} />
          {/* 틀린 낱말은 내 답에 분홍 밑줄 · 바로 아래 바른 문장 (2026-12-02 · 따로 있던 바른 문장 칸을 합쳤어요) */}
          <Marked text={res.v} marks={t.marks} fixed={fixedOf(res.v, better?.fixed)} />
          <GrammarNote text={res.v} better={better} ja={ja} />
        </View>
        {/* 칸 나눠 보기 카드는 빼요: 내 답변 · 자연스럽게와 같은 문장을 세 번 보게 돼요. 빠진 칸은 아래 띠가 알려 줘요 (2026-12-02) */}
        {/* 채점 기준 체크 목록은 뺐어요 (사용자 결정 2026-12-01 · 결과 띠 한 줄로 알려 줘요) */}
        {upg && !(miss.length && st.tries < 3) ? <UpgradeCard from={upg.from} to={upg.to} ko={upg.ko} soundOff={soundOff} source={source} /> : null}
        {t.follow && res.ok ? <FollowBubble en={t.follow[0]} ko={t.follow[1]} /> : null}
        {/* 모범 답: 이 회차 좋은 표현 · 이 문제에 넣어 볼 표현을 노랑 형광펜으로 */}
        {model ? <ModelCard label={t.modelLabel || '이렇게 말할 수도 있어요'} en={model} ko={st.topic?.model ? undefined : t.modelKo} soundOff={soundOff} source={source} marks={[...(t.marks ?? []), ...phraseMarks([...(rt.phrases ?? []), ...(t.use ?? []).map((k) => k[0])])]} /> : null}
        {res.extra ? <ExtraView extra={res.extra} soundOff={soundOff} /> : null}
      </Body>
      <Foot>
        {/* 결과 리액션: 모든 레벨처럼 영어 한마디 제목 + 한국어 안내 한 줄 (별점 없이) */}
        <EndNote
          good={res.ok && !res.late}
          title={spent ? 'Good try!' : res.ok && !res.late ? GOOD_REACTIONS[words(res.v) % GOOD_REACTIONS.length][0] : res.late ? 'So close!' : 'Not quite!'}
          rest={spent ? '모범 답을 보고 넘어가요' : [bold, rest.replace(/^ · /, '')].filter(Boolean).join(' · ')}>
          <FootRow>
            {spent ? (
              <GoBtn label={rt.goLabel} onPress={rt.next} />
            ) : res.short ? (
              // 문장 수가 모자라도 붙잡지 않아요: 이어서 쓰기(지금 답 + 더 쓴 것) 또는 다음으로 (사용자 결정 2026-12-01)
              <>
                <SkipBtn
                  label={st.mode === 'voice' ? '이어서 말하기' : '이어서 쓰기'}
                  onPress={() => onAgain({ mode: st.mode, tries: st.tries, topic: st.topic, follow: st.follow, ph: 'go', goT: true, draft: '', append: { base: res.v, missing: [`문장 ${res.short}개 더`] } })}
                />
                <GoBtn label={rt.goLabel} onPress={rt.next} />
              </>
            ) : re ? (
              // 다시 답하기는 고를 수 있어요: [한 번 더] 또는 [다음] — 같은 걸 언제까지 해야 하는지 몰라 답답했어요 (사용자 결정 2026-12-02)
              <>
                <SkipBtn label="한 번 더" onPress={() => onAgain({ mode: st.mode, tries: st.tries, topic: st.topic, ph: 'go', goT: true })} />
                <GoBtn label={rt.goLabel} onPress={rt.next} />
              </>
            ) : t.follow && res.ok ? (
              <>
                <SkipBtn label={rt.goLabel} onPress={rt.next} />
                <GoBtn
                  label="꼬리 질문 답하기"
                  onPress={() => {
                    onAgain({ mode: st.mode, follow: true, ph: 'go' });
                    setTimeout(() => sayEn(t.follow?.[0] ?? '', soundOff, 0.95), 250);
                  }}
                />
              </>
            ) : (
              <>
                <SkipBtn label="한 번 더" onPress={() => onAgain({ mode: st.mode, topic: st.topic, tries: st.tries, follow: st.follow })} />
                <GoBtn label={rt.goLabel} onPress={rt.next} />
              </>
            )}
          </FootRow>
        </EndNote>
      </Foot>
    </>
  );
}

const styles = StyleSheet.create({
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  starter: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5, borderColor: Colors.purple, backgroundColor: Colors.lavender, justifyContent: 'center' },
  starterT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18, color: Colors.purple },
  gram: { gap: 6, marginTop: 4, paddingTop: 10, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: '#E4DCCB' },
  gramH: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gramChip: { flex: 1, alignItems: 'flex-start' },
  gramK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  gramT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22 },
  gramW: { fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  gramOk: { marginTop: 4, fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
  flex: { flex: 1, minWidth: 0 },
  mineBox: { gap: 4, paddingVertical: 10, paddingHorizontal: 16, borderWidth: 1.5, borderColor: Colors.line, borderRadius: 18, backgroundColor: '#FBF8F1' },
  mine: { fontFamily: Font.body800, fontSize: 16, lineHeight: 24.8 },
  msg: { fontFamily: Font.body800, fontSize: 13, lineHeight: 20.15, textAlign: 'center' },
  msgB: { fontFamily: Font.body900, fontSize: 13, lineHeight: 20.15 },
  said: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22, textAlign: 'center', paddingHorizontal: 8 },
  ta: ANSWER_FIELD,
  // 토픽 카드: 다른 학습 코너 카드와 같은 흰 바탕 · 잉크 테두리 · 그림자
  spin: { minHeight: 110, padding: 20, gap: 8, borderWidth: 2.5, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: `4px 4px 0px ${Colors.ink}`, justifyContent: 'center' },
  spinKo: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  otherTopic: { alignSelf: 'center', paddingVertical: 4 },
  otherTopicT: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19, textDecorationLine: 'underline' },
  spinT: { fontFamily: Font.body900, fontSize: 19, lineHeight: 26.6 },
});

/** AI 결과: 바른 문장(고칠 게 없으면 null) · 고친 이유 · 자연스럽게 말하기(보여 줄 게 없으면 null) */
type Coached = { fixed: string | null; why: string[]; nat: string | null };

/** 바른 문장이 내 말과 다를 때만 (대소문자 · 문장 끝 마침표 · 따옴표 차이는 같다고 봐요) */
// 바른 문장은 AI 교정(kind fix)이라 본보기 답이 아니에요 — 전엔 kind better 를 써서 두 낱말 이하 답은 뺐어요 (2026-12-04 → 2026-12-07)
const fixedOf = (text: string, fixed?: string | null) => (fixed && !samePlain(normQ(fixed), normQ(text)) ? fixed : undefined);

/**
 * 내 답 카드 안 바른 문장 (2026-12-02): 고칠 곳이 있으면 점선 아래 '바른 문장' 알약 + 고친 문장(고친 낱말 초록) + 어떻게 고쳤나,
 * 없으면 '문법 오류 없어요'. 틀린 낱말 표시는 위 내 답에 (분홍 밑줄).
 */
function GrammarNote({ text, better, ja }: { text: string; better?: Coached; ja: boolean }) {
  const bad = ja ? (/[가-힣]/.test(text) ? 'ko' : null) : notEnglish(text);
  // 일본어 문제면 '일본어 문장으로' (2026-12-07)
  const lang = ja ? '일본어' : '영어';
  if (bad)
    return (
      <View style={styles.gram}>
        <PText style={styles.gramK} color={PINK}>
          {bad === 'ko' ? `${lang} 문장이 아니에요` : '알아볼 수 없는 말이에요'}
        </PText>
        <PText style={styles.gramW} color={SUB}>
          {`${lang} 문장으로 답해 봐요`}
        </PText>
      </View>
    );
  if (!better)
    return (
      <PText style={styles.gramOk} color={Colors.purple}>
        고치는 중…
      </PText>
    );
  const fixed = fixedOf(text, better.fixed);
  // 자연스럽게 말하기: 위 SayResult 가 AI → 규칙 순서로 골라 둔 문장 (바른 문장 · 내 답 · 이미 보여 준 문장과 다른 것 · 2026-12-07)
  const nat = better.nat;
  const natPart = nat ? (
    <View style={styles.gram}>
      <FeedbackChip kind="nat" />
      <FixText text={nat} from={text} grammar={fixed} tone="lilac" style={styles.gramT} />
    </View>
  ) : null;
  if (!fixed)
    return (
      <>
        <PText style={styles.gramOk} color="#2F6B2A">
          ✓ 문법 오류 없어요
        </PText>
        {natPart}
      </>
    );
  const how = editsOnly(better.why);
  return (
    <>
      <View style={styles.gram}>
        <FeedbackChip kind="fix" />
        <FixText text={fixed} from={text} style={styles.gramT} />
        {how.length ? (
          <PText style={styles.gramW} color={SUB}>
            {how.join(' · ')}
          </PText>
        ) : null}
      </View>
      {natPart}
    </>
  );
}

const PINK = '#C2416B';
/** 다음 문장 시작 칩 */
const STARTERS = ['Because', 'For example,', 'So'] as const;
