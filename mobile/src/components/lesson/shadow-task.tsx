import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FOOT } from '@/components/ui/foot';

import { offerChallenge } from '@/lib/chal-offer';
import { AskBubble, MyTurnBubble } from '@/components/lesson/bubbles';
import { Peek } from '@/components/lesson/peek';
import { say, sayCard, sayTapped } from '@/components/lesson/voice';
import { rememberMode, startModeWithCard } from '@/state/answer-mode';
import { AnswerSlot, WordCard } from '@/components/lesson/word-card';
import { WordHead } from '@/components/lesson/word-head';
import { Appear } from '@/components/ui/appear';
import { BandFade } from '@/components/lesson/band-fade';
import { BAND_KO, FeedbackBand } from '@/components/lesson/feedback-band';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';
import { rubyPieces } from '@/data/ja/furigana';
import { BAD_REACTIONS, BAD_REACTIONS_JA, GOOD_REACTIONS, GOOD_REACTIONS_JA, type ShadowTask as Task } from '@/data/lessons';
import { haptic, sfx } from '@/lib/feedback';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { useSpeech } from '@/lib/speech';
import { getStudyLang, isJaText } from '@/lib/study-lang';
import { jaTiles, matchSpeech, segmentJa, shuffled, wordKey } from '@/lib/words';
import { toggleExpression, useIsSaved } from '@/state/expressions';
import { useLearnPrefs } from '@/state/learn-prefs';
import { stopSpeaking } from '@/lib/tts';
import { ASK_EXTRA, BODY_TOP, MicButton, SIT_GAP, SIT_LINE, ModeTabs, SaveButton, SpeakerButton, TaskMsg, YellowButton } from '@/components/lesson/lesson-ui';
import { Prompt } from '@/components/lesson/prompt';
import { useThumbGap } from '@/components/lesson/use-thumb-gap';
import { useHintSteps } from '@/components/lesson/hint-steps';
import { GlossLine, sceneGloss } from '@/components/scene/gloss-line';
import { useJaRuby } from '@/components/ui/ja-ruby';

const GLOW_STEP = 170;
const WRONG_INK = '#C2416B'; // 틀린 카드와 같은 빨강 (프로토타입 오답 색) // 말한 카드가 하나씩 빛나는 간격 (ms)

type Mode = 'card' | 'voice';
const MODE_TABS: [Mode, string][] = [
  ['card', '단어 카드'],
  ['voice', '말하기'],
];

/** 음성 인식이 다르게 적는 낱말 → 카드 낱말 (한국 음식 이름 등) */
const HEARD_ALIAS: [RegExp, string][] = [[/\b(topokki|topoki|tokbokki|ddukbokki|ddeokbokki|dukbokki|tteokboki)\b/gi, 'tteokbokki']];
/**
 * 들린 말을 카드 모양에 맞춰요: 하이픈 낱말(trade-off · one-hour)은 'trade off' · 'tradeoff' 로 들려도 카드 한 장으로,
 * 음식 이름처럼 철자가 갈리는 낱말은 카드 철자로 (2026-12-02 · 스피킹 퀴즈에서 맞게 말해도 안 이어지던 것)
 */
function heardForCards(t: string, cards: string[]) {
  let out = t;
  for (const [re, to] of HEARD_ALIAS) out = out.replace(re, to);
  for (const c of cards) {
    const w = c.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
    if (!w.includes('-')) continue;
    const re = new RegExp(`\\b${w.split('-').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]?')}\\b`, 'gi');
    out = out.replace(re, w);
  }
  return out;
}

/**
 * 따라 말하기 문제 (프로토타입 TKV.shadow).
 * 한국어 뜻을 보고, 섞인 단어 카드를 순서대로 이어 문장을 만들어요.
 * - 말하기: 말한 단어 카드가 차례로 빛나고 줄에 이어져요. 중간에 막히면 남은 카드부터 이어서 말해요.
 * - 단어 카드(말하기 어려울 때): 다음 단어 카드를 눌러 이어요. 3번 틀리면 정답 카드가 반짝여요.
 * - 소리 끄기: 듣기 버튼이 사라지고 정답을 읽어 주지 않아요.
 * - 말하기가 어려워요: 처음부터 단어 카드로 (같은 문장 · 같은 규칙)
 * - 대화문 역할 연기(ctx · me): 앞사람 대사는 왼쪽 흰 말풍선(먼저 읽어 줘요), 내 대사는 오른쪽 노랑 말풍선에 뜻만
 * - My Story 따라 읽기(para): 맞춘 문장만 글자로, 지금 문장은 빈칸, 남은 문장은 회색 점선
 */
export function ShadowTask({
  task,
  soundOff,
  onNext,
  nextLabel,
  noSpeak: noSpeakProp,
  onMark,
  onFootHeight,
  source = '레슨',
  glossOf,
  jaSplit = false,
  cardSound = false,
}: {
  task: Task;
  soundOff: boolean;
  onNext: () => void;
  nextLabel: string;
  /** 말하기가 어려워요 — 안 넘기면 학습 설정(15분)을 따라요 */
  noSpeak?: boolean;
  /** 다 이으면 한 번: 3번 넘게 틀렸으면 false (오답으로 기록) */
  onMark?: (ok: boolean) => void;
  onFootHeight?: (h: number) => void;
  /** 표현 저장 출처 */
  source?: string;
  /** 카드 아래 뜻 (일본어 미션 익히기) — 없으면 안 보여요 */
  glossOf?: (word: string) => string | undefined;
  /** 일본어 문장을 낱말 · 조사로 잘게 나눠요 (미션 익히기만 · 교재 레슨은 띄어쓰기 그대로) */
  jaSplit?: boolean;
  /** 카드를 누르면 영어 카드도 소리 (상황 맵 미션 익히기) — 안 주면 일본어 카드만 */
  cardSound?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const prefs = useLearnPrefs();
  // 일본어는 음성 인식이 한자 · 가나를 섞어 적어서 낱말 채점이 어려워요 → 처음부터 카드로 이어요
  const noSpeak = (noSpeakProp ?? prefs.noSpeak) || getStudyLang() === 'ja';
  // 일본어는 띄어쓰기가 적어 카드가 한 장뿐일 때가 있어요 → 낱말 · 조사 · です 로 더 잘게 (lib/words jaTiles · 보여 주는 문장 · 소리 · 저장은 원래 글 그대로)
  const words = jaSplit && isJaText(task.en) ? jaTiles(task.en) : task.en.split(/\s+/);
  // 카드에 보이는 글: 일본어 카드는 문장 전체로 단 요미가나를 나눠 써요 (카드만 따로 달면 相手の 方 · 試験の 時 읽기가 틀려요)
  const [shown] = useState(() => (jaSplit && isJaText(task.en) ? rubyPieces(task.en, words) : words));
  const { ref: thumbRef, onLayout: thumbLayout, gap: thumbGap, measuring: thumbMeasuring } = useThumbGap();
  // 힌트 칸: 위 14 · 아래 28 (body 에 gap 이 없어요 · 카드 묶음은 엄지 여백이 있을 때만 ASK_EXTRA 14 를 더 띄워요)
  const steps = useHintSteps(task.hints, undefined, 0, thumbGap ? ASK_EXTRA : 0);
  const N = words.length;
  // 일본어 문장: 들린 말은 띄어쓰기가 없어서, 카드 모양대로 띄어 쓴 뒤 영어와 같은 길로 봐요
  const ja = isJaText(task.en);
  const ruby = useJaRuby();
  const sentGloss = ja ? sceneGloss(task.en) : undefined;
  const prep = (t: string) => (ja ? segmentJa(t, words) : heardForCards(t, words));
  const focus = focusFlags(task.en, task.focus, words);

  const [mix] = useState(() => shuffled(N));
  const [used, setUsedState] = useState<number[]>([]);
  // 말하는 동안 결과가 빠르게 여러 번 와요. 화면 그리기를 기다리지 않게 지금 값을 ref 에도 둬요
  const usedRef = useRef<number[]>([]);
  // 틀렸을 때 아래 'Not quite!' 띠 (모든 레벨 같은 다시 해 보기) — 맞는 카드를 이으면 사라져요
  const [retry, setRetry] = useState(false);
  // 띠는 잠깐만 (다시 하는 동안 계속 남아 있지 않게) — 2초 뒤, 또는 말하기를 다시 시작하거나 방식을 바꾸면 사라져요
  useEffect(() => {
    if (!retry) return;
    const tm = setTimeout(() => setRetry(false), 2000);
    return () => clearTimeout(tm);
  }, [retry]);
  const setUsed = (next: number[]) => {
    usedRef.current = next;
    setUsedState(next);
    setRetry(false);
  };
  const [heard, setHeard] = useState('');
  /** 들린 말에서 틀리게 말한 낱말들의 순번 → 빨갛게 */
  const [wrongToks, setWrongToks] = useState<number[]>([]);
  // 틀린 횟수 (이 문제 전체) · 보라 팔로 빼꼼: 처음 틀릴 때와 3번째마다 (프로토타입과 같아요)
  const misses = useRef(0);
  const [peek, setPeek] = useState<{ n: number; line: [string, string] } | null>(null);
  const [footH, setFootH] = useState(0);
  const oops = () => {
    setRetry(true);
    misses.current += 1;
    const m = misses.current;
    if (m === 1 || m % 3 === 0) setPeek((p) => ({ n: (p?.n ?? 0) + 1, line: (ja ? BAD_REACTIONS_JA : BAD_REACTIONS)[Math.floor(Math.random() * (ja ? BAD_REACTIONS_JA : BAD_REACTIONS).length)] }));
  };
  const latest = useRef('');
  const [said, setSaid] = useState<number[]>([]);
  const [voiced, setVoiced] = useState(0);
  const [missHere, setMissHere] = useState(0);
  const [shake, setShake] = useState<{ i: number; n: number } | null>(null);
  const [, setTries] = useState(0);
  const saved = useIsSaved(task.en);
  const [reaction] = useState(() => {
    const pool = ja ? GOOD_REACTIONS_JA : GOOD_REACTIONS;
    return pool[Math.floor(Math.random() * pool.length)];
  });
  const linked = used.length;
  const done = linked >= N;
  // 다 맞추면 아래에 생긴 완성 문장 카드까지 내려가요 (아래 결과 띠에 가리지 않게 · 2026-12-02)
  const bodyScroll = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (!done) return;
    const tm = setTimeout(() => bodyScroll.current?.scrollToEnd({ animated: true }), 200);
    return () => clearTimeout(tm);
  }, [done]);
  const busy = useRef(false);
  const base = useRef(0);

  // 지난 채점 때 들린 낱말 수 — 새 말이 더 들렸을 때만 다시 채점해요 (같은 말로 두 번 혼내지 않게, 다시 말하면 한 번 더 셈)
  const judgedLen = useRef(0);
  const lastWrong = useRef(-1);
  // 말하다 멈추면 거기서 '한 번'이 끝나요. 다음 말은 지금 줄 끝부터 새로 맞춰요 (빠진 낱말만 다시 말해도 되게)
  const segStart = useRef(0);
  const pendingTo = useRef(0); // 빛나는 중인 카드까지 포함한 줄 끝
  const seg = (t: string) => t.trim().split(/\s+/).filter(Boolean).slice(segStart.current).join(' ');
  const nextSegment = (t: string) => {
    segStart.current = t.trim().split(/\s+/).filter(Boolean).length;
    base.current = Math.max(usedRef.current.length, pendingTo.current);
    judgedLen.current = 0;
  };
  const speech = useSpeech({
    onText: (text, alts = []) => linkFromSpeech(bestOf(prep(text), alts.map(prep))),
    // 듣기는 계속하되, 말하다 잠깐 멈추면 그때까지를 한 번으로 보고 채점해요
    onPause: (raw) => {
      const text = prep(raw);
      if (usedRef.current.length >= N) return;
      setTries((t) => Math.max(t, 1));
      judgeVoice(text);
      nextSegment(text);
    },
    onEnd: (raw) => {
      const text = prep(raw);
      if (usedRef.current.length >= N) return;
      setTries((t) => t + 1);
      judgeVoice(text);
    },
  });
  // 처음 탭: 말하기가 안 되거나 전에 단어 카드 · 쓰기를 골랐으면 단어 카드 (state/answer-mode · 앱을 껐다 켜기 전까지)
  const [mode, setMode] = useState<Mode>(speech.available && !noSpeak && startModeWithCard() === 'voice' ? 'voice' : 'card');

  // 다 이으면 문장을 한 번 읽어 줘요 (소리 끄기면 안 읽어요) · 3번 넘게 틀렸으면 오답으로 기록
  const sayAll = () => say(task.para && task.para.k === task.para.ss.length - 1 ? task.para.all : task.en);
  useEffect(() => {
    if (!done) return;
    speech.stop();
    sfx('correct');
    haptic('success');
    onMark?.(misses.current < 3);
    if (soundOff) return;
    const t = setTimeout(sayAll, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  // 앞사람 대사는 처음에 한 번 읽어 줘요 (내 답 문장은 다 이은 뒤에만)
  useEffect(() => {
    if (!task.ctx || soundOff) return;
    const ctx = task.ctx;
    const t = setTimeout(() => say(ctx.en, 0.92, ctx.who), 380);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => stopSpeaking(), []);

  /** 폰이 준 후보 중 카드를 가장 많이 잇는 것 (같으면 첫 번째) */
  const bestOf = (text: string, alts: string[]) => {
    const score = (t: string) => matchSpeech(seg(t), words.slice(base.current)).count;
    return alts.reduce((best, a) => (score(a) > score(best) ? a : best), text);
  };

  /** 같은 칸에서 말로 2번 넘게 틀리면, 다음엔 그 자리에서 한 말을 인정해요 (발음이 다르게 들려도 — latte → nothing) */
  // 틀린 횟수는 '칸'마다 세요 (다른 칸이 이어져도 지금 칸의 횟수는 그대로)
  const miss = useRef({ slot: -1, n: 0 });
  const addMiss = (slot: number) => {
    miss.current = miss.current.slot === slot ? { slot, n: miss.current.n + 1 } : { slot, n: 1 };
    setMissHere(miss.current.n);
  };
  const clearMissBefore = (linkedNow: number) => {
    if (miss.current.slot < linkedNow) {
      miss.current = { slot: -1, n: 0 };
      setMissHere(0);
    }
  };
  const forgiveAt = (linkedNow: number) => (miss.current.slot === linkedNow && miss.current.n >= 2 ? linkedNow - base.current : undefined);

  /** 다음 칸에 맞는 카드 하나 (같은 단어가 두 번 나와도 아무 카드나) */
  const cardFor = (k: number, taken: number[]) => mix.find((i) => !taken.includes(i) && wordKey(words[i]) === wordKey(words[k]));

  function linkFromSpeech(text: string) {
    latest.current = text;
    setHeard(text);
    if (busy.current) return; // 빛나는 중이면 끝난 뒤 최신 말로 다시 봐요
    const now = usedRef.current;
    const r = matchSpeech(seg(text), words.slice(base.current), { forgive: forgiveAt(now.length) });
    // 틀린 말 뒤에 말이 더 이어졌으면 바로 틀림 표시 (말이 끝날 때까지 기다리지 않아요)
    if (r.wrongAt != null && r.wrongAt < r.tokens.length - 1) judgeVoice(text);
    // 앞에서부터 순서대로 맞춘 데까지만 이어요 (틀린 곳 뒤는 맞는 낱말이어도 오답)
    const n = Math.max(base.current + r.count, now.length);
    if (n <= now.length) return;
    glowAndLink(n, text);
  }

  /** 지금 줄 끝부터 n 칸까지: 카드가 차례로 노랗게 빛난 뒤 줄로 이어져요 */
  function glowAndLink(n: number, text?: string) {
    const now = usedRef.current;
    const picks: number[] = [];
    for (let k = now.length; k < n; k++) {
      const i = cardFor(k, [...now, ...picks]);
      if (i != null) picks.push(i);
    }
    busy.current = true;
    pendingTo.current = n;
    picks.forEach((i, j) =>
      setTimeout(() => {
        setSaid((s) => [...s, i]);
        sfx('card');
      }, j * GLOW_STEP),
    );
    setTimeout(
      () => {
        busy.current = false;
        setSaid([]);
        setUsed([...usedRef.current, ...picks.filter((i) => !usedRef.current.includes(i))]);
        if (text != null) setVoiced((v) => Math.max(v, n));
        clearMissBefore(usedRef.current.length);
        if (text != null && latest.current !== text) linkFromSpeech(latest.current);
      },
      picks.length * GLOW_STEP + 360,
    );
  }

  /**
   * 말이 끝났을 때 채점: 다 못 이었는데 다른 말을 했으면 틀린 거예요.
   * 그 말이 카드에 있으면 그 카드에 오답 표시. 같은 칸에서 3번 틀리면 정답 카드가 반짝여요.
   */
  function judgeVoice(text: string) {
    if (!text.trim()) return;
    const r = matchSpeech(seg(text), words.slice(base.current), { forgive: forgiveAt(usedRef.current.length) });
    if (base.current + r.count >= N) return;
    if (r.wrongAt == null || r.tokens.length <= judgedLen.current) return; // 말이 중간에서 끝났거나, 새로 한 말이 없어요
    judgedLen.current = r.tokens.length;
    // 틀리게 말한 낱말은 모두 빨갛게 (말이 이어지며 늘어날 수 있어요)
    const add = r.wrong.map((k) => segStart.current + k);
    setWrongToks((w) => [...new Set([...w, ...add])]);
    // 같은 '한 번' 안에서 틀린 곳이 그대로면 한 번만 셉니다
    const first = segStart.current + r.wrongAt;
    if (first === lastWrong.current) return;
    lastWrong.current = first;
    addMiss(base.current + r.count);
    oops();
    const key = wordKey(r.tokens[r.wrongAt]);
    const now = usedRef.current;
    const card = mix.find((i) => !now.includes(i) && wordKey(words[i]) === key);
    if (card != null) setShake((s) => ({ i: card, n: (s?.n ?? 0) + 1 }));
  }

  function tapCard(i: number) {
    // 누르기만 해도 그 카드 소리 (틀린 카드도 · 상황 맵 미션 · 사용자 요청 2026-12-03)
    if (cardSound && !speech.listening && wordKey(words[i]) !== wordKey(words[usedRef.current.length])) sayCard(ja ? jaSpoken(words[i] ?? '') : (words[i] ?? ''));
    if (wordKey(words[i]) !== wordKey(words[usedRef.current.length])) {
      sfx('wrong');
      haptic('error');
      setShake((s) => ({ i, n: (s?.n ?? 0) + 1 }));
      addMiss(usedRef.current.length);
      oops();
      return;
    }
    sfx('card');
    const w = ja ? jaSpoken(words[i] ?? '') : (words[i] ?? '');
    // 마지막 카드면 곧 문장 전체를 읽으니 카드 소리는 건너뛰어요 (겹치거나 한 장짜리 문장이 조용해지지 않게) · 말하는 중엔 마이크에 들어가지 않게 조용히
    const last = usedRef.current.length + 1 === N;
    if (cardSound) {
      if (!last && !speech.listening) sayCard(w);
    } else if (!last) sayTapped(w);
    setUsed([...usedRef.current, i]);
    clearMissBefore(usedRef.current.length);
  }

  // 흔들린 카드의 빨간 테두리는 잠깐만
  useEffect(() => {
    if (!shake) return;
    const t = setTimeout(() => setShake(null), 900);
    return () => clearTimeout(t);
  }, [shake]);

  // 개발용(웹): 콘솔에서 __palloSay('I would like to have') 로 '이렇게 말하고 잠깐 멈췄다'를 흉내 내요. 출시 빌드엔 안 들어가요
  //   여러 번 부르면 말이 이어 붙어요 (한 번 누르고 계속 말하는 것과 같아요)
  const devText = useRef('');
  useEffect(() => {
    if (!__DEV__ || Platform.OS !== 'web') return;
    Reflect.set(globalThis, '__palloSay', (t: string) => {
      devText.current = `${devText.current} ${t}`.trim();
      const full = prep(devText.current);
      setHeard(full);
      linkFromSpeech(full);
      setTries((x) => x + 1);
      judgeVoice(full);
      nextSegment(full);
    });
    return () => void Reflect.deleteProperty(globalThis, '__palloSay');
  });

  const save = () => {
    const on = toggleExpression({ en: task.en, ko: task.para ? '' : task.ko, source });
    if (on) {
      sfx('save');
      offerChallenge(task.en, '내 표현함에 문장을 저장했어요');
    } else showToast('표현함에서 뺐어요');
  };

  const hintCard = missHere >= 3 && !done ? cardFor(linked, used) : undefined;
  const pool = mix.filter((i) => !used.includes(i));
  const startVoice = () => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    setRetry(false);
    base.current = usedRef.current.length;
    latest.current = '';
    judgedLen.current = 0;
    segStart.current = 0;
    setHeard('');
    setWrongToks([]);
    stopSpeaking(); // 읽어 주는 소리를 마이크가 듣지 않게
    speech.start(words.map((w) => w.replace(/[.,!?]/g, '')).concat(task.en));
  };

  return (
    <View style={styles.flex}>
      <ScrollView ref={bodyScroll} style={styles.flex} contentContainerStyle={StyleSheet.flatten([styles.body, !task.head && styles.bodyNoHead])} showsVerticalScrollIndicator={false}>
        {task.head && <PatternHead head={task.head} />}
        {task.ctx && <AskBubble who={task.ctx.who} en={task.ctx.en} ko={task.ctx.ko} soundOff={soundOff} onSay={() => task.ctx && say(task.ctx.en, 0.92, task.ctx.who)} />}
        {task.sit ? (
          // 상황 맵 미션 익히기: 상황 한 줄 → 문장 (상황 퀴즈 문제칸처럼 10 간격)
          <View style={styles.sitBox}>
            <PText style={styles.sit} color={Colors.ink} accessibilityRole="header" accessibilityLabel={task.sit.label}>
              {task.sit.text}
            </PText>
            <Prompt text={task.ko} />
          </View>
        ) : task.me ? <MyTurnBubble me={task.me} ko={task.ko} /> : <View style={StyleSheet.flatten([styles.ko, !task.head && styles.koNoHead])}>
            {/* My Story 단어 카드: 답 문장이 보이면 그대로 누르게 돼요 → 몇 번째 문장인지만 (말하기는 보고 읽어요) */}
            <Prompt text={task.own && mode === 'card' ? `내 이야기 ${task.own.no}번째 문장을 기억해서 맞춰요` : task.ko} />
          </View>}
        {task.para && <Para para={task.para} done={done} hideNow={!!task.own && mode === 'card' && !done} soundOff={soundOff} saved={saved} onSave={() => save()} onSay={sayAll} />}
        {!done ? steps.cards : null}

        {/* 문장 줄 · 카드 자리는 고르기 답 버튼과 같은 규칙으로 엄지 가까이 (큰 폰만 · use-thumb-gap) */}
        <View ref={thumbRef} onLayout={thumbLayout} style={StyleSheet.flatten([styles.thumbBox, thumbGap ? { marginTop: ASK_EXTRA + thumbGap } : null, thumbMeasuring && styles.measuring])}>
          <Chain words={words} shown={shown} used={used} focus={focus} done={done} glossOf={glossOf} />
          {!done && <View style={styles.rule} />}

          {!done && (
            <View style={styles.pool}>
              {pool.map((i) => (
                <Appear key={i} kind="popIn">
                  <WordCard word={shown[i]} gloss={glossOf?.(words[i])} state={said.includes(i) ? 'said' : hintCard === i ? 'hint' : 'pool'} shake={shake?.i === i ? shake.n : 0} onPress={() => tapCard(i)} />
                </Appear>
              ))}
            </View>
          )}
        </View>

        {/* 들린 말: 말하기 모드에서만, 듣는 중이거나 방금 들린 게 있을 때 */}
        {!done && mode === 'voice' && (speech.listening || heard !== '') && (
          <PText style={styles.heard} color={Colors.inkSub} numberOfLines={2}>
            {heard ? '들린 말 · ' : '듣고 있어요'}
            {/* 틀리게 말한 낱말은 빨갛게 (오래 말하면 뒤쪽 12낱말만) */}
            {heard !== '' &&
              tailTokens(heard).map(({ t, i, cut }) => (
                <PText key={i} style={StyleSheet.flatten([styles.heard, wrongToks.includes(i) && styles.heardWrong])} color={wrongToks.includes(i) ? WRONG_INK : Colors.inkSub}>
                  {cut ? '… ' : i > 0 ? ' ' : ''}
                  {t}
                </PText>
              ))}
          </PText>
        )}


        {done && !task.para && (
          <Appear kind="tkRise" style={styles.sent}>
            <View style={styles.flex}>
              {/* 일본어는 회색 뜻 줄 대신 낱말별 뜻 조각 (B-2 · 모든 일본어 뜻은 조각 모양 · 점검 2026-12-05) — 뜻 표에 없는 문장만 예전처럼 */}
              {sentGloss ? (
                <GlossLine sentence={task.en} chunks={sentGloss} script={ruby?.kana ? 'kana' : 'kanji'} size={15} />
              ) : (
                <>
                  <PText style={styles.sentEn}>{task.en}</PText>
                  <PText style={styles.sentKo}>{task.ko}</PText>
                </>
              )}
            </View>
            {!soundOff && (
              <SpeakerButton onPress={() => say(task.en)} label="문장 듣기" tone="sky" />
            )}
            <SaveButton saved={saved} onPress={save} />
          </Appear>
        )}
      </ScrollView>

      {/* 아래 고정: 모드 탭 · 말하기 버튼 / 다 이으면 반응 · 다음 */}
      {!done && <Peek n={peek?.n ?? 0} line={peek?.line ?? null} bottom={footH + 12} />}
      <View
        style={StyleSheet.flatten([styles.foot, { paddingBottom: FOOT.bottom + insets.bottom }])}
        onLayout={(e) => {
          setFootH(e.nativeEvent.layout.height);
          onFootHeight?.(e.nativeEvent.layout.height);
        }}>
        {/* 리액션 띠 위 흐림: 'Not quite!' 띠가 올라와도 단어 카드 줄이 딱 잘리지 않고 스르르 사라져요 (모든 문제 같은 BandFade · 2026-12-04) */}
        <BandFade />
        {done ? (
          <>
            {/* 리액션: 모든 레벨 같은 띠 (FeedbackBand) + 붙은 버튼 */}
            {/* 말로 이은 장수는 띠 위 작은 안내로 (띠 한국어는 모든 레벨 같은 BAND_KO) */}
            {voiced ? <TaskMsg>{voiced >= N ? '말로 문장을 다 이었어요' : `말로 ${voiced}장 · 문장을 다 이었어요`}</TaskMsg> : null}
            <FeedbackBand kind="good" en={reaction[0]} ko={BAND_KO.good}>
              <YellowButton label={nextLabel} onPress={onNext} />
            </FeedbackBand>
          </>
        ) : (
          <>
            {/* 힌트 전구: 다른 문제처럼 아래 고정 칸 위 오른편 */}
            {steps.bulb}
            {retry ? <FeedbackBand kind="retry" en="Not quite!" ko={BAND_KO.retry} /> : null}
            {mode === 'voice' && speech.problem && (
              <SpeechProblemLine problem={speech.problem} style={styles.problem} color={Colors.inkSub} />
            )}
            {mode === 'card' && !speech.available && (
              <SpeechProblemLine problem={speech.problem ?? 'unavailable'} style={styles.problem} color={Colors.inkSub} />
            )}
            <ModeTabs<Mode>
              tabs={MODE_TABS}
              value={mode}
              onChange={(m) => {
                speech.stop();
                setRetry(false);
                setMode(m);
                rememberMode(m);
              }}
            />
            {mode === 'voice' && <MicButton listening={speech.listening} disabled={!speech.available} onPress={startVoice} />}
          </>
        )}
      </View>
    </View>
  );
}

/** 오래 말하면 들린 말이 길어져요 — 뒤쪽 12낱말만 */
const tailTokens = (t: string) => {
  const w = t.trim().split(/\s+/);
  const from = Math.max(0, w.length - 12);
  return w.slice(from).map((x, k) => ({ t: x, i: from + k, cut: k === 0 && from > 0 }));
};

/** 조사 카드만 누르면 글자 소리(ha · he)로 읽혀서, 조사 소리(wa · e)로 */
const JA_PARTICLE_SOUND: Record<string, string> = { は: 'わ', へ: 'え' };
const jaSpoken = (w: string) => JA_PARTICLE_SOUND[w.replace(/[。、！？!?]/g, '')] ?? w;

/** 문장에서 패턴 부분에 걸친 단어들 (보라 밑줄) */
function focusFlags(en: string, re: RegExp | null | undefined, words: string[]) {
  const m = re ? en.replace(/[’]/g, "'").match(re) : null;
  // 카드 하나하나가 문장 어디에 있는지 (일본어 카드는 띄어쓰기보다 잘게 나뉘어요)
  let from = 0;
  const toks = words.map((w) => {
    const index = en.indexOf(w, from);
    from = index < 0 ? from : index + w.length;
    return { at: index < 0 ? from : index, len: w.length };
  });
  if (!m || m.index == null) return toks.map(() => false);
  const [a, b] = [m.index, m.index + m[0].length];
  return toks.map((t) => t.at < b && t.at + t.len > a);
}

/** 위 머리: 패턴(노란 형광) + 뜻 + 점선 — 모든 레벨 같은 WordHead. ' + ' 앞 패턴 부분에만 형광펜, ' + ' 가 없거나 short 가 비면 형광펜 없이 */
function PatternHead({ head }: { head: NonNullable<Task['head']> }) {
  const cut = head.pattern.indexOf(' + ');
  // 일본어 패턴 '동사 + ている': 뒤의 일본어(short)를 칠해요
  const tail = head.short && cut > 0 && head.pattern.endsWith(head.short) ? head.pattern.length - head.short.length : undefined;
  return <WordHead title={head.pattern} meaning={head.meaning} hl={head.short && cut > 0 ? cut : 0} hlFrom={tail} label={`${head.kicker}. ${head.pattern}, ${head.meaning}`} />;
}

/** 이어진 카드 줄 + 다음 빈칸. 같은 줄에 붙은 카드 사이엔 잉크 연결선 */
function Chain({ words, shown, used, focus, done, glossOf }: { words: string[]; shown: string[]; used: number[]; focus: boolean[]; done: boolean; glossOf?: (word: string) => string | undefined }) {
  const [rows, setRows] = useState<Record<number, number>>({});
  const onRow = (k: number) => (e: LayoutChangeEvent) => {
    const y = Math.round(e.nativeEvent.layout.y);
    setRows((r) => (r[k] === y ? r : { ...r, [k]: y }));
  };
  return (
    <View style={styles.chain}>
      {used.map((_, k) => (
        <Appear key={k} kind="linkUp" onLayout={onRow(k)} style={styles.chainItem}>
          {k > 0 && rows[k] != null && rows[k] === rows[k - 1] && <View style={styles.link} />}
          {/* 다 이으면 줄 전체가 파도처럼 (2번째마다 .05초 · 3번째마다 .1초 늦게) */}
          <WordCard word={shown[k]} gloss={glossOf?.(words[k])} state="linked" focus={focus[k]} wave={done ? ((k + 1) % 3 === 0 ? 100 : (k + 1) % 2 === 0 ? 50 : 0) : undefined} />
        </Appear>
      ))}
      {!done && <AnswerSlot />}
    </View>
  );
}

/** My Story 문단: 읽은 문장 · 지금 문장(노란 형광펜) · 남은 문장(흐린 글자) (프로토타입 .sh-para) */
function Para({ para, done, hideNow = false, soundOff, saved, onSave, onSay }: { para: NonNullable<Task['para']>; done: boolean; /** 단어 카드로 맞추는 중: 지금 문장은 가려요 (답이 보이지 않게) */ hideNow?: boolean; soundOff: boolean; saved: boolean; onSave: () => void; onSay: () => void }) {
  return (
    <View style={styles.para} accessibilityLabel="내 문단">
      <View style={styles.paraText}>
        {/* 읽은 문장 · 지금 문장(노란 형광펜) · 다음 문장(흐린 글자) — 점선 자리 표시 대신 글자로 보여 줘요 */}
        {para.ss.map((x, k) =>
          k === para.k && hideNow ? (
            <PText key={k} style={styles.paraHide}>
              지금 맞출 문장
            </PText>
          ) : (
          <PText key={k} style={k === para.k ? styles.paraNow : k < para.k ? styles.paraOk : styles.paraNext} accessibilityLabel={k === para.k ? `지금 읽을 문장. ${x}` : undefined}>
            {x}
          </PText>
          ),
        )}
      </View>
      {done && (
        <View style={styles.paraTools}>
          <SaveButton saved={saved} onPress={onSave} />
          {!soundOff && <SpeakerButton onPress={onSay} tone="sky" />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd },
  bodyNoHead: { gap: 14 },
  thumbBox: { gap: 14 },
  measuring: { opacity: 0 },
  koNoHead: { marginTop: 0 },
  // 상황 한 줄 = 상황 퀴즈 문제칸 상황 줄(scene/quiz ctx)과 같은 글씨 · 아래 문장과 10 (quiz qc gap)
  sitBox: { gap: SIT_GAP },
  sit: SIT_LINE,
  para: { padding: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, gap: 10 },
  paraText: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 6 },
  paraOk: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22, color: Colors.inkSub },
  paraHide: { paddingHorizontal: 8, borderRadius: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#C9B800', backgroundColor: '#FFF6BF', fontFamily: Font.body800, fontSize: 13, lineHeight: 22, color: '#8A7E2A' },
  paraNow: { fontFamily: Font.body900, fontSize: 15, lineHeight: 22, color: Colors.ink, backgroundColor: Colors.yellow },
  paraNext: { fontFamily: Font.body700, fontSize: 15, lineHeight: 22, color: '#B9B1A3' },
  paraTools: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  ko: { marginTop: 14 },
  chain: { marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', gap: 10, minHeight: 47 },
  chainItem: { flexDirection: 'row', alignItems: 'center' },
  link: { position: 'absolute', left: -12, width: 14, height: 3, marginTop: 1.5, backgroundColor: Colors.ink },
  rule: { marginTop: 12, height: 2.5, backgroundColor: Colors.ink, borderRadius: 2 },
  pool: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  heardWrong: { fontFamily: Font.body900 },
  heard: { marginTop: 14, textAlign: 'center', fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  msg: { marginTop: 16, textAlign: 'center', fontFamily: Font.display, fontSize: 12, lineHeight: 16 },
  sent: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 12,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderRadius: 16,
    backgroundColor: Colors.white,
  },
  // 결과 카드 문장 글꼴: 다른 문제 · 결과 줄과 같은 본문 굵은 글꼴 (점검 2026-12-05 · 예전엔 숫자용 디스플레이 글꼴)
  sentEn: { fontFamily: Font.body800, fontSize: 15, lineHeight: 15 * 1.4 },
  sentKo: { marginTop: 3, fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: Colors.inkSub },
  foot: { paddingHorizontal: 20, paddingTop: 10, gap: 10, backgroundColor: Colors.cream },
  problem: { textAlign: 'center', fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
});
