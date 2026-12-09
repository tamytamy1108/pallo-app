import { useEffect, useRef, useState, type ReactNode } from 'react';
import { joinDots } from '@/lib/join-dots';
import { useBackQuit } from '@/components/lesson/use-back-quit';
import { useEndOnKeyboard } from '@/components/ui/end-on-keyboard';
import { Keyboard, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { GrowInput } from '@/components/ui/grow-input';
import { DevSkip } from '@/components/dev-skip';
import { Pressable } from '@/components/ui/pressable';
import { saveExpressionToggle } from '@/components/lesson/bubbles';
import { GuestMsg, MarkButton, MyMsg, TalkFeedback } from '@/components/lesson/chat';
import { CheckIcon } from '@/components/lesson/icons';
import { LessonModal } from '@/components/lesson/lesson-modal';
import { ANSWER_FIELD, Avatar, BulbButton, MicButton, ModeTabs, YellowButton } from '@/components/lesson/lesson-ui';
import { StudyLayout } from '@/components/lesson/study-layout';
import { StudyTop } from '@/components/lesson/study-top';
import { say, stopSay, useDictation, useSoundToggle } from '@/components/lesson/voice';
import { showToast } from '@/components/ui/toast';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { talkAnswers, type TalkMsg, type TalkTimelineItem } from '@/lib/talk';
import { fixedText, fixSentence, gradeTalk, patternsUsed, type FixPart } from '@/lib/words';
import { editsOfParts, FixBox, onlyContractions, TryAnswer, WrongText } from '@/components/lesson/fix-text';
import { useLearnPrefs } from '@/state/learn-prefs';
import { useSavedExpressions } from '@/state/expressions';
import { isJaText } from '@/lib/study-lang';
import { ME } from '@/lib/tts';
import { rememberMode, startMode } from '@/state/answer-mode';
import { LEVEL_UP_KO, levelUp } from '@/components/lesson/level-up';
import { fixJa } from '@/lib/ja-fix';
import { diffWords } from '@/lib/talk';
import { aiBetter } from '@/api/ai';
import { coach, pickNatural, plainOf, samePlain, type CoachInput, type CoachResult, type Shown } from '@/lib/ai-coach';

/** 대화 설정: 상대 · 질문들 · 질문마다 예시 답 (프로토타입 chatCfg → D.talk) */
export type TalkConfig = {
  who: string;
  lines: [string, string][];
  replies: string[][];
  /** 주고받는 횟수 (없으면 3 · 미션이 있으면 미션 수) */
  turns?: number;
  /** 상황 역할극(Lv.2): 차례마다 미션 하나 — t 화면에 보일 말 · re 통과를 가르는 글자(대소문자 · 둥근 따옴표 무시) */
  missions?: { t: string; re: string }[];
  /** 상황 설명 · 내 역할 (대화 위 카드) */
  intro?: { me: string; text: string } | null;
  /** 대화를 마친 뒤 상대 마무리 한마디 [영어, 뜻] */
  close?: [string, string] | null;
  /** 전구 예시를 두 단계로 (첫 단어 몇 개 → 전체) — 바로 베껴 보내지 않게 */
  hintStep?: boolean;
};
/** 오늘 패턴: 찾는 글자(re) · 칩에 보일 이름(short) */
/** ex: 그 패턴을 쓴 예문 [영어, 뜻] — 패턴 칩을 누르면 하나 펼쳐 보여요 */
export type TalkPattern = { re: string; short: string; ex?: [string, string][] };
/** 단계 점수: 오늘 패턴을 몇 개 썼는지 (상황 역할극은 미션을 몇 개 통과했는지) */
export type TalkScore = { right: number; total: number };

/** 미션을 빠뜨렸을 때 상대가 다시 묻는 말 */
const MISSION_AGAIN: [string, string] = ['Hmm, what do you think?', '음, 어떻게 생각해?'];
/** 미션 글자 검사: 대소문자 · 둥근 따옴표(’) 무시 */
const missionHit = (re: string, v: string) => new RegExp(re, 'i').test(v.replace(/[’]/g, "'"));

const MORE: [string, string][] = [
  ['Haha! Can you tell me a bit more?', '하하! 조금 더 말해 줄래요?'],
  ['Hmm, can you say it in a full sentence?', '음, 한 문장으로 말해 줄래요?'],
];
const MORE_JA: [string, string][] = [
  ['へえ！ もう少し 教えて くれる？', '오! 조금 더 말해 줄래요?'],
  ['うん、 一文で 言って みて？', '음, 한 문장으로 말해 볼래요?'],
];
/** 상대 반응 한마디: 영어 · 일본어 */
const RX = {
  en: { weak: 'Okay.', great: 'Great answer!', reason: 'Oh, that makes sense!', nice: 'Nice!', ok: 'I see.', end: 'Great talk!' },
  ja: { weak: 'うん。', great: 'いいね！', reason: 'なるほど！', nice: 'そうなんだ！', ok: 'へえ。', end: 'いい 会話だったね！' },
};

/**
 * 대본 대화 (프로토타입 talkView): 교재 대본(C)대로 Lily와 3번 주고받아요. 상황 역할극(Lv.2) · 일본어 프리토킹이 써요.
 * Lily 반응: 약함 → 칭찬 없이 '한 문장으로 답해 볼까요?' + 다시 물음(다음 질문으로 안 넘어감) · 보통 'I see.' · 좋음 초록 띠.
 * 레슨 AI 프리토킹(/lesson/talk)은 AiTalkView — 같은 화면(TalkScreen)에 서버 AI 대화를 그려요.
 */
export function TalkView({ doneLabel = '완료하기', patterns, C, title, source, onFinish, onLeave }: { patterns: TalkPattern[]; C: TalkConfig; title: string; source: string; onFinish: (s: TalkScore) => void; onLeave: () => void; /** 단계를 끝내는 버튼: 구역이 끝나면 '완료하기', 아니면 '다음' */ doneLabel?: string }) {
  const missions = C.missions?.length ? C.missions : null;
  const N = Math.min(missions ? missions.length : (C.turns ?? 3), C.replies.length, C.lines.length);
  // 일본어 대화 (상대 말이 가나 · 한자): 반응 · 다시 묻기 · 안내를 일본어로, 영어 맞춤법 고치기는 안 해요
  const ja = isJaText(C.lines[0]?.[0]);
  const R = ja ? RX.ja : RX.en;
  const res = patterns.map((p) => p.re);
  const known = [...C.lines.map((l) => l[0]), ...C.replies.flat(), ...patterns.map((p) => p.short)];
  const ask = (k: number): TalkMsg => ({ who: 1, en: C.lines[k][0], ko: C.lines[k][1] });
  const [i, setI] = useState(0);
  const [log, setLog] = useState<TalkMsg[]>(() => [ask(0)]);
  const retried = useRef<Record<number, true>>({});
  // 미션을 통과한 차례 (점수 · 끝 화면)
  const [passed, setPassed] = useState<Record<number, boolean>>({});
  // 화면을 떠나면 기다리던 다음 말을 버려요 (나간 뒤에 말이 들리지 않게)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
  const done = i >= N;
  const last = log[log.length - 1];
  // 상대 말이 나오기 전(반응 → 다음 질문 사이)에는 보내지 않아요
  const busy = !done && !(last && 'who' in last && last.who === 1);

  const send = (v: string) => {
    if (busy) return;
    // ja: 일본어 대화 — 한국어 · 웃음(はは)만 쓴 답도 약한 답으로 (예전엔 한글 답에 '영어로 답해 볼까요?'가 떴어요)
    const g = gradeTalk(v, res, ja);
    const m = missions?.[i];
    const hit = !m || missionHit(m.re, v);
    // 약한 답 · 미션을 빠뜨린 답: 같은 질문에서 한 번은 다시 물어요 (칭찬 없이, 다음 질문으로 안 넘어가요)
    if ((g.k === 'weak' || !hit) && !retried.current[i]) {
      retried.current[i] = true;
      const why = g.k === 'weak' ? g.why : joinDots('미션', m?.t);
      setLog((l) => [...l, { who: 0, en: v, k: i, retry: true }, { react: true, g: 'tip', why }]);
      const more = g.k === 'weak' ? (ja ? MORE_JA : MORE)[i % MORE.length] : MISSION_AGAIN;
      later(800, () => setLog((l) => [...l, { who: 1, en: more[0], ko: more[1] }]));
      return;
    }
    if (m) setPassed((p) => ({ ...p, [i]: hit }));
    const rx: TalkMsg = !hit
      ? { react: true, g: 'tip', en: R.ok, why: joinDots('미션', m?.t) }
      : g.k === 'weak'
        ? { react: true, g: 'tip', en: R.weak, why: '다음엔 한 문장으로 말해 봐요' }
        : { react: true, g: m || g.k === 'good' ? 'good' : 'tip', en: m ? R.nice : g.k === 'good' ? (g.pattern ? R.great : g.reason ? R.reason : R.nice) : R.ok, why: m ? '미션 통과' : g.why };
    const ni = i + 1;
    setLog((l) => [...l, { who: 0, en: v, k: i }, rx]);
    if (ni < N) {
      setI(ni);
      later(900, () => setLog((l) => [...l, ask(ni)]));
    } else {
      // 마지막 대답에도 반응을 보여 준 뒤 끝 화면으로
      later(1100, () => setI(ni));
    }
  };

  const answers = done ? talkAnswers(log) : [];
  // 끝 화면 AI 교정: 답마다 한 번 — 바른 문장(AI fix) → 그 문장에서 자연스럽게 말하기(AI better) (사용자 요청 2026-12-07 · 영어 · 일본어)
  const coached = useAiCoach(answers.map((m) => ({ text: m.en, ja, question: C.lines[m.k ?? 0]?.[0], model: C.replies[m.k ?? 0]?.[0], stepId: 'lesson-talk' })));
  // 한 대화에서 같은 자연스럽게 말하기를 두 번 보여 주지 않아요 — 그릴 때마다 처음부터 차례대로 골라요
  const shown: Shown = new Set();
  const timeline: TalkTimelineItem[] = answers.map((m, n) => {
    const k = m.k ?? 0;
    const ai = coached[n];
    // 바른 문장: AI 가 문장 전체를 읽고 정해요 — 고쳤으면 그걸로, 고칠 게 없다면 그대로 (낱말 규칙으로 되돌리지 않아요 · 2026-12-09).
    // AI 를 못 쓸 때만 규칙 교정 — 일본어도 바른 문장(fixJa) · 자연스럽게 말하기를 받아요 (2026-12-04)
    const parts: FixPart[] = ai?.fixed ? diffWords(m.en, ai.fixed) : ai?.byAi ? [{ t: m.en }] : ja ? diffWords(m.en, fixJa(m.en)) : fixSentence(m.en, known);
    return { q: C.lines[k][0], parts, up: naturalFor(m.en, fixedText(parts), ai?.better, C.replies[k] ?? [], ja, shown) };
  });

  return (
    <TalkScreen
      title={title}
      source={source}
      partner={C.who}
      patterns={patterns}
      total={N}
      answered={Math.min(i, N)}
      done={done}
      busy={busy}
      log={log}
      examples={(C.replies[i] ?? []).slice(0, 2)}
      timeline={timeline}
      endTitle={R.end}
      endLine={C.close ? C.close[0] : null}
      intro={C.intro ?? null}
      mission={missions && !done ? { k: i + 1, n: N, t: missions[i]?.t ?? '' } : null}
      hintStep={!!C.hintStep}
      score={missions ? { right: Object.values(passed).filter(Boolean).length, total: N } : undefined}
      ja={ja}
      onSend={send}
      onFinish={onFinish}
      onLeave={onLeave}
      doneLabel={doneLabel}
      devSkip={{
        onNext: () => {
          const k = i + 1;
          setI(k);
          if (k < N) setLog((l) => [...l, ask(k)]);
        },
        onFinish: () => setI(N),
      }}
    />
  );
}

/**
 * 끝 화면 AI 교정 (대본 대화 · AI 대화가 같이 써요): 답마다 한 번만 불러요 — 답 글이 바뀔 때만 다시.
 * betterOnly: 서버가 이미 바른 문장을 줬으면(AI 대화) 자연스럽게 말하기만 받아요. 결과가 오기 전엔 빈 칸(규칙 교정으로 그려요)
 */
export function useAiCoach(inputs: CoachInput[], betterOnly = false): (CoachResult | undefined)[] {
  const key = inputs.map((x) => x.text).join('\n');
  const latest = useRef(inputs);
  useEffect(() => {
    latest.current = inputs;
  });
  const [res, setRes] = useState<{ key: string; out: (CoachResult | undefined)[] }>({ key: '', out: [] });
  useEffect(() => {
    if (!key) return;
    let off = false;
    const one = (x: CoachInput): Promise<CoachResult> =>
      betterOnly
        ? aiBetter({ kind: 'better', text: x.text, question: x.question ?? '', keywords: x.keywords ?? [], model: x.model, stepId: x.stepId, ...(x.ja ? { lang: 'ja' } : {}) }).then((b) => ({ byAi: false, fixed: null, why: [], better: b.better?.trim() || null }))
        : coach(x);
    void Promise.all(latest.current.map((x) => one(x).catch(() => undefined))).then((out) => {
      if (!off) setRes({ key, out });
    });
    return () => {
      off = true;
    };
  }, [key, betterOnly]);
  return res.key === key ? res.out : [];
}

/**
 * 끝 화면 자연스럽게 말하기 고르기: AI 문장 → 규칙(levelUp) → 아직 안 보여 준 모범 답 순서.
 * 이미 보여 준 문장(shown) · 내 답 · 바른 문장과 같은 문장 · 줄여 말하기만 다른 문장은 빼요 (사용자 요청 2026-12-07)
 */
export function naturalFor(said: string, fixed: string, better: string | null | undefined, models: string[], ja: boolean, shown: Shown): { text: string; ko: string } | null {
  const fresh = models.filter((r) => !shown.has(plainOf(r)));
  const lv = levelUp(said, fixed, fresh, { ja });
  const ai = better ? [{ text: better, ko: LEVEL_UP_KO.natural }] : [];
  // 알아볼 수 없는 답 · 너무 짧은 답은 모범 답(levelUp model)이 먼저 — AI 가 그 답을 다듬은 문장보다 (검토 반영 2026-12-07)
  const modelFirst = lv?.ko === LEVEL_UP_KO.model;
  const cands = [...(modelFirst ? [] : ai), ...(lv ? [lv] : []), ...(modelFirst ? ai : []), ...fresh.map((text) => ({ text, ko: LEVEL_UP_KO.natural }))].filter((c) => !onlyContractions(fixed, c.text));
  const t = pickNatural(cands.map((c) => c.text), shown, [said, fixed]);
  return t ? (cands.find((c) => c.text.trim() === t) ?? null) : null;
}

/**
 * 대화 화면 (대본 대화 · AI 대화가 같이 써요): 위 진행 칸 + 오늘 패턴 칩(쓰면 노랑 + 체크), 말풍선, 내 차례엔 '…' 말풍선 ·
 * 상대가 말을 만드는 중엔 왼쪽 '…'. 아래: 말하기 · 쓰기 탭 + 전구(예시 2개 → 누르면 쓰기 칸에 채움).
 * 끝나면 질문-대답 타임라인: 고칠 곳은 분홍 취소선 → 초록, 대답 카드마다 표현 저장(고친 문장 그대로).
 * onSend 가 실패로 끝나면(AI 대화 서버 오류) 보낸 글을 쓰기 칸에 되돌려요.
 */
export function TalkScreen({
  title,
  source,
  partner,
  patterns,
  total,
  answered,
  done,
  busy,
  log,
  examples,
  timeline,
  endTitle,
  endLine,
  ja,
  onSend,
  onFinish,
  onLeave,
  doneLabel,
  devSkip,
  intro = null,
  mission = null,
  hintStep = false,
  score,
  saves = false,
}: {
  /** 상황 설명 카드 (상황 역할극) */
  intro?: { me: string; text: string } | null;
  /** 지금 차례 미션 (상황 역할극) */
  mission?: { k: number; n: number; t: string } | null;
  /** 전구 예시를 두 단계로 (첫 단어 → 전체) */
  hintStep?: boolean;
  /** 단계 점수를 따로 줄 때 (없으면 오늘 패턴을 몇 개 썼는지) */
  score?: TalkScore;
  /** 그만해도 여기까지 한 게 남는지 — 그만하기 창 설명 (모든 단계 같은 규칙 · StepShell saves) */
  saves?: boolean;

  title: string;
  source: string;
  partner: string;
  patterns: TalkPattern[];
  total: number;
  answered: number;
  done: boolean;
  /** 상대가 다음 말을 만드는 중 — 보내기 · 말하기를 막고 왼쪽 '…' */
  busy: boolean;
  log: TalkMsg[];
  examples: string[];
  timeline: TalkTimelineItem[];
  /** 끝 화면 머리 ('Great talk!') · 그 아래 상대 마무리 인사 */
  endTitle: string;
  endLine?: string | null;
  ja: boolean;
  onSend: (v: string) => void | Promise<void>;
  onFinish: (s: TalkScore) => void;
  onLeave: () => void;
  doneLabel: string;
  /** 개발용 넘기기 (실제 앱에서는 안 그려요) */
  devSkip?: { onNext?: () => void; onFinish?: () => void };
}) {
  const { noSpeak } = useLearnPrefs();
  const sound = useSoundToggle();
  const res = patterns.map((p) => p.re);
  const [mode, setMode] = useState<'voice' | 'write'>(() => startMode(noSpeak));
  const [openPat, setOpenPat] = useState<number | null>(null);
  const [ex, setEx] = useState(false);
  // 두 단계 예시: 처음엔 첫 단어 몇 개만 · 한 번 더 누르면 전체
  // 전체를 연 차례 번호 — 다음 차례로 넘어가면 다시 앞부분만
  const [fullAt, setFullAt] = useState(-1);
  const exFull = fullAt === answered;
  const [draft, setDraft] = useState('');
  const [quit, setQuit] = useState(false);
  useBackQuit(() => setQuit((q) => !q), !done);
  const scroll = useRef<ScrollViewInstance>(null);
  useEndOnKeyboard(scroll);
  const savedList = useSavedExpressions();
  const mine = talkAnswers(log);
  const used = patterns.map((_, k) => mine.some((m) => patternsUsed(m.en, res)[k]));
  const usedN = used.filter(Boolean).length;

  // 상대가 새로 한 말은 나올 때 한 번 읽어 줘요
  const spoken = useRef(-1);
  useEffect(() => {
    const k = log.length - 1;
    const m = log[k];
    if (done || k <= spoken.current || !m || !('who' in m) || m.who !== 1) return;
    spoken.current = k;
    const t = setTimeout(() => say(m.en, 0.95, partner), 300);
    return () => clearTimeout(t);
  }, [log, done, partner]);
  // 내가 한 번이라도 답한 뒤부터 아래로 따라가요 — 처음부터 내리면 위 제목 · 상황 카드가 잘린 채 시작했어요 (2026-12-02)
  const iAnswered = log.some((m) => 'who' in m && m.who === 0);
  useEffect(() => {
    if (!iAnswered && !ex) return;
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [log.length, ex, busy, iAnswered]);
  // 오늘 패턴 칩이 새로 켜지면 · 대화가 끝나면 소리
  const usedBefore = useRef(usedN);
  useEffect(() => {
    if (usedN > usedBefore.current) sfx('toggle');
    usedBefore.current = usedN;
  }, [usedN]);
  useEffect(() => {
    if (!done) return;
    sfx('correct');
    haptic('success');
  }, [done]);

  const send = (raw: string) => {
    const v = raw.trim();
    if (!v) {
      showToast(`${ja ? '일본어' : '영어'}로 한마디 적어 주세요`);
      return;
    }
    if (busy) return;
    sfx('send');
    setDraft('');
    setEx(false);
    // 보내면 키보드를 내려 답 · 다음 말이 보이게 (칸을 누르면 다시 올라와요)
    Keyboard.dismiss();
    Promise.resolve(onSend(v)).catch(() => {
      setDraft(v);
      setMode('write');
    });
  };
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  });
  const mic = useDictation((t) => sendRef.current(t));

  const head = (
    <View style={styles.head}>
      <Avatar name={partner} size={36} />
      <PText style={styles.headT}>{done ? `${withWa(partner)} 이야기를 마쳤어요` : `${withWa(partner)} ${total}번 이야기해요`}</PText>
    </View>
  );
  // 패턴 칩: 누르면 그 패턴을 쓴 예시 답을 펼쳐요 (다시 누르면 접어요) — 예문이 없으면 이 질문 예시 답 중 그 패턴을 쓴 것
  const exampleOf = (k: number): [string, string] | null => {
    const p = patterns[k];
    if (p?.ex?.length) return p.ex[0];
    const re = new RegExp(p?.re ?? '$^', 'i');
    const hit = examples.find((r) => re.test(r));
    return hit ? [hit, ''] : null;
  };
  const openEx = openPat != null ? exampleOf(openPat) : null;
  const chips = (
    <View style={styles.patsBox}>
      <View style={styles.pats}>
        {patterns.map((p, k) => (
          <Pressable
            key={`${k}-${p.short}`}
            onPress={() => {
              sfx('tap');
              setOpenPat((o) => (o === k ? null : k));
            }}
            accessibilityRole="button"
            accessibilityLabel={`${p.short} 예시 답 ${openPat === k ? '접기' : '보기'}`}
            accessibilityState={{ expanded: openPat === k }}
            style={StyleSheet.flatten([styles.chip, openPat === k && styles.chipOpen, used[k] && styles.chipOn])}>
            {used[k] ? <CheckIcon size={12} /> : null}
            <PText style={styles.chipText} color={used[k] ? Colors.ink : openPat === k ? Colors.white : Colors.purple}>
              {p.short}
            </PText>
          </Pressable>
        ))}
      </View>
      {openPat != null ? (
        <View style={styles.up}>
          <PText style={styles.upK} color={Colors.purple}>
            {patterns[openPat]?.short} · 이렇게 써 봐요
          </PText>
          {openEx ? (
            <>
              <PText style={styles.upT}>{openEx[0]}</PText>
              {openEx[1] ? (
                <PText style={styles.upKo} color={Colors.inkSub}>
                  {openEx[1]}
                </PText>
              ) : null}
              <View style={styles.itMk}>
                <MarkButton saved={savedList.some((x) => x.en === openEx[0])} onPress={() => saveExpressionToggle({ en: openEx[0], ko: openEx[1] || patterns[openPat]?.short || '', source })} />
              </View>
            </>
          ) : (
            <PText style={styles.upKo} color={Colors.inkSub}>
              예시가 아직 없어요
            </PText>
          )}
        </View>
      ) : null}
    </View>
  );

  const lastMsg = log[log.length - 1];
  const myTurn = !busy && !!lastMsg && 'who' in lastMsg && lastMsg.who === 1;

  const foot = done ? (
    <YellowButton label={doneLabel} onPress={() => onFinish(score ?? { right: usedN, total: patterns.length || 1 })} />
  ) : (
    <>
      {ex && (
        <View style={styles.exs}>
          {examples.map((x) => {
            const short = hintStep && !exFull;
            const shown = short ? `${x.split(/\s+/).slice(0, 3).join(' ')} …` : x;
            return (
              <Pressable
                key={x}
                onPress={() => {
                  if (short) {
                    sfx('tap');
                    setFullAt(answered);
                    return;
                  }
                  mic.stop();
                  setDraft(x);
                  setMode('write');
                  say(x, 0.92, ME);
                }}
                accessibilityRole="button"
                accessibilityLabel={short ? `예시 앞부분 ${shown} · 눌러서 전체 보기` : `예시 ${x}`}
                style={styles.ex}>
                <PText style={styles.exText}>{shown}</PText>
              </Pressable>
            );
          })}
          {hintStep && !exFull ? (
            <PText style={styles.exTip} color={Colors.inkSub}>
              눌러서 전체 보기
            </PText>
          ) : null}
        </View>
      )}
      {/* 전구는 미션 줄 오른쪽 끝 (Lv.4 FREE TALK '답한 질문' 줄과 같은 자리 · 2026-12-02) — 미션이 없으면 전구만 오른쪽 */}
      <View style={styles.hrow}>
        {mission ? (
          <View style={[styles.mission, styles.missionFlex]} accessibilityLabel={`미션 ${mission.k}/${mission.n} ${mission.t}`}>
            <PText style={styles.missionK} color={Colors.purple}>
              {`미션 ${mission.k}/${mission.n}`}
            </PText>
            <PText style={styles.missionT}>{mission.t}</PText>
          </View>
        ) : null}
        <BulbButton on={ex} label="예시 보기" disabled={!examples.length} onPress={() => setEx((e) => !e)} />
      </View>
      <ModeTabs
        tabs={[
          ['voice', '말하기'],
          ['write', '쓰기'],
        ]}
        value={mode}
        onChange={(m) => {
          mic.stop();
          setMode(m);
          rememberMode(m);
        }}
      />
      {mode === 'voice' && mic.problem ? (
        <SpeechProblemLine problem={mic.problem} style={styles.problem} color={Colors.inkSub} />
      ) : null}
      {/* 입력칸은 말하기 · 쓰기 모두 처음부터 (모든 말하기 · 쓰기 화면 같은 규칙) — 말하기는 들린 말이 여기 적히고, 말을 멈추면 보내져요 */}
      <View style={styles.inp}>
        <GrowInput answer
          value={mode === 'voice' ? mic.text : draft}
          onChangeText={setDraft}
          editable={mode === 'write'}
          multiline
          placeholder={mode === 'voice' ? (mic.listening ? '듣고 있어요…' : '마이크를 누르고 말하면 여기에 적혀요') : `${ja ? '일본어' : '영어'}로 답해 보세요`}
          placeholderTextColor="#A39C8E"
          style={styles.f}
          maxLines={6}
          // 서버 AI 대화 대답 한도 (AiTalkReplyRequest 500자) — 넘기면 400 으로 못 보내요
          maxLength={500}
          accessibilityLabel="내 대답"
        />
        {mode === 'voice' ? (
          <MicButton listening={mic.listening} label="눌러서 말하기" disabled={!mic.available || busy} onPress={() => mic.toggle(examples.flatMap((x) => x.split(' ')))} />
        ) : (
          <YellowButton label="보내기" disabled={!draft.trim() || busy} onPress={() => send(draft)} />
        )}
      </View>
    </>
  );

  return (
    <View style={styles.flex}>
      <StudyTop title={title} done={Math.min(answered, total)} total={total} soundOff={sound.soundOff} onToggleSound={sound.toggle} onClose={() => (done ? onLeave() : setQuit(true))} />
      {!done && devSkip ? <DevSkip onNext={devSkip.onNext} onFinish={devSkip.onFinish} /> : null}
      <StudyLayout foot={foot} scrollRef={scroll}>
        {head}
        {done ? (
          <View style={styles.end}>
            <View style={styles.endHead}>
              <PText style={styles.endH} color={Colors.purple}>
                {endTitle}
              </PText>
              {endLine ? (
                <PText style={styles.endLine} color={Colors.inkSub}>
                  {partner} · {endLine}
                </PText>
              ) : null}
            </View>
            <View style={styles.tl}>
              <View style={styles.tlLine} />
              {timeline.map((m, k) => {
                const text = fixedText(m.parts);
                // 대소문자 · 끝 문장부호(일본어는 띄어쓰기도)만 다르면 바른 문장을 안 보여요
                const fixed = m.parts.some((p) => p.fix) && !samePlain(m.parts.map((p) => p.t).join(''), text);
                return (
                  <View key={k} style={styles.it}>
                    <View style={StyleSheet.flatten([styles.itDot, fixed && styles.itDotFx])} />
                    <PText style={styles.itQ} color={Colors.inkSub}>
                      {partner} · {m.q}
                    </PText>
                    {/* 내 답: 틀린 낱말 분홍 밑줄 (2026-12-02 · 대화 중 피드백과 같은 색 약속) */}
                    <View style={styles.itA}>
                      <WrongText text={m.parts.map((p) => p.t).join('')} fixed={fixed ? text : undefined} light style={styles.itAText} />
                      <View style={styles.itMk}>
                        <MarkButton saved={savedList.some((x) => x.en === text)} onPress={() => saveExpressionToggle({ en: text, ko: fixed ? '내가 고친 문장' : '내가 한 말', fixed: fixed ? text : undefined, source })} />
                      </View>
                    </View>
                    {/* 바른 문장: 민트 알약 + 고친 낱말 민트 + 고친 자리 */}
                    {fixed ? (
                      <View style={styles.itFix}>
                        <FixBox said={m.parts.map((p) => p.t).join('')} fixed={text} edits={editsOfParts(m.parts)} />
                      </View>
                    ) : null}
                    {m.up && !onlyContractions(text, m.up.text) ? (
                      // 자연스럽게 말하기: 바른 문장보다 나아진 곳만 라일락 · 줄여 말하기만 다르면 안 보여요
                      <View style={styles.itFix}>
                        <TryAnswer
                          text={m.up.text}
                          from={text}
                          note={m.up.ko}
                          right={<MarkButton saved={savedList.some((x) => x.en === m.up?.text)} onPress={() => m.up && saveExpressionToggle({ en: m.up.text, ko: m.up.ko, source })} />}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
            {chips}
          </View>
        ) : (
          <>
            {intro ? (
              <View style={styles.intro}>
                <PText style={styles.introK} color={Colors.purple}>
                  {`상황 · 나는 ${intro.me}`}
                </PText>
                <PText style={styles.introT}>{intro.text}</PText>
              </View>
            ) : null}
            {chips}
            <View style={styles.chat}>
              {log.map((m, k) =>
                'react' in m ? (
                  // 내 말 아래 피드백: 모든 레벨 같은 연보라 상자 (칭찬 초록 한 줄 · 고칠 점은 보라 글씨)
                  m.g === 'good' ? (
                    <TalkFeedback key={k} praise={[m.en || 'Great answer!', m.why]} />
                  ) : (
                    <TalkFeedback key={k} tip={[m.en, m.why].filter(Boolean).join(' · ')} />
                  )
                ) : m.who === 1 ? (
                  <GuestMsg key={k} who={partner} en={m.en} ko={m.ko} soundOff={sound.soundOff} onSay={() => say(m.en, 0.95, partner)} fresh={k === log.length - 1} />
                ) : (
                  <MyMsg key={k} fresh={k === log.length - 1}>
                    <PText style={styles.meText} color={Colors.white}>
                      <TalkText parts={m.en.split(/(\s+)/).map((t) => ({ t }))} patterns={res} color={Colors.white} />
                    </PText>
                  </MyMsg>
                ),
              )}
              {myTurn ? <Waiting /> : <PartnerTyping who={partner} />}
            </View>
          </>
        )}
      </StudyLayout>
      <LessonModal
        open={quit}
        img="purple"
        title="정말 그만할까요?"
        desc={saves ? '여기까지 한 건 저장돼요' : '다음에는 처음부터 해요'}
        yes="계속하기"
        no="그만하기"
        onYes={() => setQuit(false)}
        onNo={() => {
          setQuit(false);
          sfx('quit');
          stopSay();
          onLeave();
        }}
      />
    </View>
  );
}

/** 문장 그리기: 오늘 패턴은 노란 형광펜, (fix 면) 틀린 말 분홍 취소선 + 고친 말 초록 (프로토타입 ftHTML) */
function TalkText({ parts, patterns, fix = false, color = Colors.ink }: { parts: FixPart[]; patterns: string[]; fix?: boolean; color?: string }) {
  const joined = parts.map((p) => p.fix ?? p.t).join('');
  const marks: [number, number][] = [];
  for (const re of patterns) {
    const r = new RegExp(re, 'ig');
    let m: RegExpExecArray | null;
    while ((m = r.exec(joined.replace(/[’]/g, "'")))) {
      marks.push([m.index, m.index + m[0].length]);
      if (!m[0].length) break;
    }
  }
  // 조각마다 문장 안 위치 [시작, 끝]
  const spans = parts.reduce<[number, number][]>((acc, p) => {
    const s0 = acc.length ? acc[acc.length - 1][1] : 0;
    return [...acc, [s0, s0 + (p.fix ?? p.t).length]];
  }, []);
  return (
    <>
      {parts.map((p, k) => {
        const shown = p.fix ?? p.t;
        const [a, b] = spans[k];
        if (p.fix && fix)
          return (
            <PText key={k} color={color}>
              {p.t ? (
                <>
                  <PText style={styles.x}>{p.t}</PText>{' '}
                </>
              ) : null}
              <PText style={styles.o}>{p.fix}</PText>
            </PText>
          );
        const inMark = shown.trim() && marks.some(([x, y]) => a < y && b > x);
        return inMark ? (
          <PText key={k} style={styles.mark}>
            {shown}
          </PText>
        ) : (
          <PText key={k} color={color}>
            {shown}
          </PText>
        );
      })}
    </>
  );
}

/** 내 차례 '…' 말풍선 (사용자 결정 2026-11-29: 옆 팔로로 없이 말풍선만) */
export function Waiting() {
  return (
    <View style={styles.wait} accessibilityLabel="내 차례">
      <View style={styles.waitBub}>
        <Dots />
      </View>
    </View>
  );
}

/** 상대가 말을 만드는 중: 왼쪽 얼굴 + 흰 '…' 말풍선 */
function PartnerTyping({ who }: { who: string }) {
  return (
    <View style={styles.typing} accessibilityLabel={`말하는 중 · ${who}`}>
      <Avatar name={who} size={40} />
      <View style={styles.typingBub}>
        <Dots />
      </View>
    </View>
  );
}

function Dots(): ReactNode {
  return [0, 150, 300].map((d) => <Dot key={d} delay={d} />);
}
function Dot({ delay }: { delay: number }) {
  const still = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    v.set(withDelay(delay, withRepeat(withTiming(1, { duration: 550 }), -1, true)));
    return () => cancelAnimation(v);
  }, [still, v, delay]);
  const a = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * v.get(), transform: [{ translateY: -3 * v.get() }] }));
  return <Animated.View style={[styles.waitDot, a]} />;
}

/** 영어 이름 + 와/과: 모음(a e i o u y)으로 끝나면 와, 아니면 과 (Sonya와 · Lily와 · Logan과 · Aiden과 · 2026-12-02) */
const withWa = (name: string) => `${name}${/[aeiouy]$/i.test(name.trim()) ? '와' : '과'}`;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  headT: { flexShrink: 1, fontFamily: Font.body900, fontSize: 16.5, lineHeight: 23 },
  pats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1.5, borderStyle: 'solid', borderColor: Colors.purple, backgroundColor: '#F1ECFB' },
  chipOn: { borderStyle: 'solid', borderColor: Colors.ink, backgroundColor: Colors.yellow },
  chipText: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  chat: { gap: 12, marginTop: 6, paddingBottom: 6 },
  meText: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22 },
  mark: { backgroundColor: Colors.yellow, color: Colors.ink },
  x: { color: '#C2416B', textDecorationLine: 'line-through' },
  o: { color: '#2E8B57', fontFamily: Font.body900, backgroundColor: '#E3F5EA' },
  wait: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginRight: -4 },
  waitBub: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 15, borderRadius: 20, borderBottomRightRadius: 6, borderWidth: 2, borderColor: Colors.ink, borderBottomWidth: 5, backgroundColor: '#FFF6BF' },
  waitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.ink },
  typing: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  typingBub: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 15, borderRadius: 20, borderBottomLeftRadius: 6, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  hrow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10 },
  // 예시 칸: 다른 힌트 칸과 같은 간격 — 칸 사이 8 · 전구 위 14 (아래 칸 gap 10 + 4 · 2026-12-06)
  exs: { gap: 8, marginBottom: 4 },
  // 힌트(예시 답) 칸: 다른 힌트와 같은 연노랑 · 테두리 없음 (사용자 결정 2026-12-03)
  ex: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#FFF4B8' },
  exText: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  exTip: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  mission: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#C9BDEB', backgroundColor: '#F3EFFD' },
  missionFlex: { flex: 1 },
  missionK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  missionT: { flexShrink: 1, fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19 },
  intro: { marginTop: 10, gap: 4, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  introK: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  introT: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20 },
  inp: { gap: 10 },
  f: ANSWER_FIELD,
  problem: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  end: { marginTop: 14, marginBottom: 22, gap: 14 },
  endHead: { gap: 4 },
  endH: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  endLine: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  tl: { paddingLeft: 26, gap: 14 },
  tlLine: { position: 'absolute', left: 9, top: 6, bottom: 6, width: 2.5, borderRadius: 2, backgroundColor: '#DCD3F2' },
  it: {},
  itDot: { position: 'absolute', left: -23, top: 4, width: 14, height: 14, borderRadius: 7, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.yellow },
  itDotFx: { backgroundColor: '#F6D3DD' },
  itQ: { marginBottom: 4, fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  itA: { paddingVertical: 9, paddingLeft: 12, paddingRight: 44, borderWidth: 2, borderColor: Colors.ink, borderRadius: 14, backgroundColor: Colors.white },
  itAText: { fontFamily: Font.body700, fontSize: 15, lineHeight: 23 },
  itFix: { marginTop: 8 },
  itMk: { position: 'absolute', right: 8, top: 0, bottom: 0, justifyContent: 'center' },
  patsBox: { gap: 8 },
  chipOpen: { borderColor: Colors.purple, backgroundColor: Colors.purple },
  up: { marginTop: 6, paddingVertical: 9, paddingLeft: 12, paddingRight: 44, gap: 2, borderRadius: 14, borderWidth: 1.5, borderColor: '#C9BDEB', backgroundColor: '#F3EFFD' },
  upK: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16 },
  upT: { fontFamily: Font.body800, fontSize: 15, lineHeight: 22, color: Colors.ink },
  upKo: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  // '자연스럽게 말하기' 카드 — chal-view 모범 답과 같은 모양
  model: { marginTop: 8, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: '4px 4px 0 #1E1A2B', overflow: 'hidden' },
  modelH: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, paddingLeft: 16, paddingRight: 10, backgroundColor: Colors.purple, borderBottomWidth: 2, borderBottomColor: Colors.ink },
  modelN: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  modelB: { gap: 4, paddingVertical: 14, paddingHorizontal: 16 },
});
