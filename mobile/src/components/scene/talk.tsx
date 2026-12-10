import { Image } from 'expo-image';
import { rememberMode, startMode } from '@/state/answer-mode';
import { BandFade } from '@/components/lesson/band-fade';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useEndOnKeyboard, useKeyboardLift, useKeyboardPinEnd } from '@/components/ui/end-on-keyboard';
import { useFootPadStyle } from '@/components/ui/foot';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { editsOfParts, FeedbackChip, FixText, onlyContractions, WrongText } from '@/components/lesson/fix-text';
import { levelUp } from '@/components/lesson/level-up';
import { TalkFeedback } from '@/components/lesson/chat';
import { aiBetter, aiFix } from '@/api/ai';
import { plainOf, samePlain } from '@/lib/ai-coach';
import { GrowInput } from '@/components/ui/grow-input';
import { offerChallenge } from '@/lib/chal-offer';
import { Pressable } from '@/components/ui/pressable';
import { Appear } from '@/components/ui/appear';
import { HugView } from '@/components/ui/hug-text';
import { showToast } from '@/components/ui/toast';
import { PText, stripRuby } from '@/components/ui/text';
import { almostWord, pairsOf } from '@/lib/words';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { SpeechProblemLine } from '@/components/lesson/speech-problem';
import { useSpeech } from '@/lib/speech';
import type { SceneWithContent } from '@/data/situation';
import type { Flow, Mission, MoreQ } from '@/data/situation-content';
import { ANSWER_FIELD, BODY_TOP, BulbButton, EndTalkPill, SpeakerButton, MicButton, ModeTabs, SaveButton, YellowButton } from '@/components/lesson/lesson-ui';
import { toggleExpression, useIsSaved } from '@/state/expressions';
import { useLearnPrefs } from '@/state/learn-prefs';
import { stopSpeaking } from '@/lib/tts';

import { GlossLine, glossScriptOf, sceneGloss } from './gloss-line';
import { isJaText } from '@/lib/study-lang';
import { Check } from './icons';
import { Avatar, BigBtn, SUB, useSay } from './parts';
import { useQuizLevel } from './scene-store';
import { StepShell, useStepFinish } from './step-frame';
import { AI_CHECK_MAX_MS, blankOne, dictOf, fixParts, FT_MORE, FT_MORE_JA, grade, isJaMis, marked, missionHits, sceneNatural, staffReadKey } from './talk-grade';

/** 대화를 끌면 키보드 내리기 — 웹은 코드로 스크롤해도 내려가서 (쓰기 칸을 누르자마자 닫혀요) 빼요 */
const DRAG_DISMISS = Platform.OS === 'ios' ? 'interactive' : Platform.OS === 'android' ? 'on-drag' : 'none';

/** 대화 기록 한 줄: 직원 말(k = 질문 번호 · say = 다시 묻기) · 내 말 · 반응 */
type Msg = { who: 'staff'; k: number; say?: [string, string] } | { who: 'me'; en: string; k: number; retry?: boolean; fixed?: string; why?: string; better?: string; /** AI 가 문장 전체를 읽고 바른 문장을 정했어요 (fixed 가 없으면 고칠 게 없다는 판단 · 끝 화면도 규칙 교정으로 되돌리지 않아요) */ aiChecked?: boolean; /** 규칙 교정을 먼저 보여 주고 AI 교정을 기다리는 중 — 말풍선 위 작은 'AI 확인 중' */ checking?: boolean } | { who: 'react'; g: 'good' | 'tip' | 'ok'; en?: string; why?: string; /** 이 반응이 붙은 질문 */ k?: number; /** 고칠 데 없을 때의 칭찬 — 바른 문장이 생기면 '아까워요'로 바꿨다가, AI 가 고칠 게 없다고 하면 되돌려요 */ praise?: { en?: string; why: string } };

/** 고칠 데가 있으면 칭찬 대신 (문장 전체가 맞아야 칭찬 · 사용자 요청 2026-12-10) */
const fixTip = (ja: boolean) => ({ g: 'tip' as const, en: almostWord(ja), why: '바른 문장을 확인해 봐요' });

/** 프로토타입 chatCfg(talk · 상황 맵): 미션 3개 직원 말 → 장면 질문 6개 → 마무리 말. 추천 답 = 내 레벨 문장 근처 */
function talkCfg(X: Flow, more: MoreQ[], L: number) {
  const lines: [string, string][] = [...X.mis.map((m) => m.staff), ...more.map((q): [string, string] => [q[0], q[1]]), X.end];
  const replies = [...X.mis.map((m) => [...new Set([m.lv[L], m.lv[L < 4 ? L + 1 : L - 1], m.lv[Math.max(0, L - 1)], m.lv[Math.max(0, L - 2)]])].slice(0, 3)), ...more.map((q) => q[2])];
  return { lines, replies };
}

/**
 * AI 미션 대화 (프로토타입 talkView · 상황 맵 · v486).
 * 직원과 미션 3개를 해내고, 그 뒤에도 장면 이야기로 계속 물어봐요('대화 마치기'로 마쳐요).
 * 말하기 · 쓰기 탭 (말하기가 어려워요면 처음부터 쓰기) · 전구 = 핵심 단어를 빈칸으로 둔 예시.
 * 끝나면 Great talk! — 내 말을 고쳐 보여 주고(분홍 취소선 → 초록) 표현함에 저장할 수 있어요.
 */

export function TalkStep({ sceneId, scene }: { sceneId: string; scene: SceneWithContent }) {
  // 직원 다음 말 타이머: 화면을 떠나면(그만하기 · 대화 마치기) 지워요 — 떠난 뒤 말이 끼어들지 않게 (점검 2026-12-05)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const c = scene.content;
  const X = c.flow;
  const L = useQuizLevel();
  const { noSpeak } = useLearnPrefs();
  const say = useSay();
  const { finish, celebrate, finished, doneLabel } = useStepFinish(sceneId, 'talk');
  const [C] = useState(() => talkCfg(X, c.more, L));
  const [dict] = useState(() => dictOf(C.lines.map((l) => l[0]), C.replies, X.mis));
  // 이 대화 문장(직원 말 · 추천 답 · 미션 문장)에서 나란한 두 낱말 — 규칙 교정이 앞뒤 낱말을 보고 고쳐요 (문장 흐름 · 2026-12-09)
  const [pairs] = useState(() => pairsOf([...C.lines.map((l) => l[0]), ...C.replies.flat(), ...X.mis.flatMap((m) => m.lv)]));
  const N = C.replies.length;
  const NM = X.mis.length;
  // 일본어 상황 맵이면 안내 · 되묻기도 일본어로
  const ja = isJaMis(X.mis);
  const langName = ja ? '일본어' : '영어';

  const [i, setI] = useState(0);
  const [log, setLog] = useState<Msg[]>([{ who: 'staff', k: 0 }]);
  const [mode, setMode] = useState<'say' | 'write'>(() => (startMode(noSpeak) === 'write' ? 'write' : 'say'));
  const [ex, setEx] = useState(false);
  const [draft, setDraft] = useState('');
  const [over, setOver] = useState(false);
  const retried = useRef<Record<number, true>>({});
  // 이 대화에서 이미 보여 준 '자연스럽게 말하기' 문장 — 같은 예시를 두 번 보여 주지 않아요 (사용자 요청 2026-12-07)
  const shownNat = useRef(new Set<string>());
  // 키보드가 오르내리면 아래 입력 줄이 같은 프레임에 따라가고(useKeyboardLift), 맨 아래를 보고 있었으면 대화도 같이 붙어 올라가요 (2026-12-04)
  const kbBox = useRef<ComponentRef<typeof View>>(null);
  const kb = useKeyboardLift(kbBox);
  const footPad = useFootPadStyle(kb.lift);
  const { ref: scroll, onContentSizeChange: onKbContent } = useKeyboardPinEnd(kb.lift);
  useEndOnKeyboard(scroll);
  // 전구 · '대화 마치기' 줄은 대화 위에 떠 있어요 — 그 높이만큼 대화 아래를 비워 마지막 말이 가리지 않게
  const [floatH, setFloatH] = useState(0);
  // 아래 입력 칸 높이 — 예시 · 전구 묶음을 그 바로 위에 띄워요
  const [barH, setBarH] = useState(0);
  // 입력 칸 바로 위 — 키보드가 올라오면 그만큼 같이 올라가요 (절대 위치는 부모 아래 여백을 안 봐서 따로 더해요 · 점검 2026-12-07)
  // 입력 칸 높이를 재기 전 첫 장면엔 숨겨요 (탭 위에 겹쳤다가 튀어 오르지 않게)
  const floatStyle = useAnimatedStyle(() => ({ bottom: barH + kb.lift.value, opacity: barH ? 1 : 0 }), [barH]);
  const done = over || i >= N;

  const mine = log.filter((m): m is Extract<Msg, { who: 'me' }> => m.who === 'me' && !m.retry);
  const used = X.mis.map((_, k) => mine.some((m) => missionHits(X.mis, m.en)[k]));

  // 새 직원 말이 나오면 읽어 줘요 — 열쇠는 그 직원 말이 대화 몇 번째 줄인지 (staffReadKey).
  // 전엔 열쇠에 대화 줄 수를 넣어서, 내 말 · 반응이 붙을 때마다 앞 질문을 한 번 더 읽고 곧바로 새 질문이 그 소리를 끊었어요
  // ('대화가 2번 나와요' · '영어 음성이 이상해요' · 테스트 앱 2026-12-10)
  const lastStaffAt = staffReadKey(log);
  const lastStaff = lastStaffAt >= 0 ? log[lastStaffAt] : undefined;
  const lastKey = String(lastStaffAt);
  useEffect(() => {
    if (!lastStaff || lastStaff.who !== 'staff' || done) return;
    const line = lastStaff.say ?? C.lines[lastStaff.k];
    const t = setTimeout(() => say(line[0], 0.95, X.who), 300);
    return () => clearTimeout(t);
    // 새 말이 붙을 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey]);

  // 대화를 마치면 결과는 맨 위('대화를 마쳤어요')부터 보여요 — 전에는 대화 끝에 내려간 채로 열렸어요 (수정 메모 3 #70)
  useEffect(() => {
    if (!done) return;
    const top = () => scroll.current?.scrollTo({ y: 0, animated: false });
    const raf = requestAnimationFrame(top);
    const t = setTimeout(top, 250);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [done]);

  // 말하기는 한 번 듣고 한 번만 보내요 (useDictation 과 같은 규칙).
  // 전엔 잠깐 멈추면 마이크를 끄고 '듣기 끝(end)' 소식이 올 때 보냈어요 — 안드로이드 연속 듣기는 끈 뒤 그 소식이 안 올 때가 있어서
  // 들린 말이 칸에 적힌 채 보내지지 않고 '듣는 중'이 계속됐어요 (테스트 앱 2026-12-10 · 무기한 로딩). 이제 멈추는 순간 들린 말로 바로 보내요.
  const heard = useRef('');
  const sent = useRef(false);
  const sendHeard = (t: string) => {
    const v = t.trim();
    if (sent.current || !v) return;
    sent.current = true;
    send(v);
  };
  const speech = useSpeech({
    onText: (t) => {
      // 이미 보낸 뒤 늦게 온 결과(멈춘 뒤의 끝 결과)는 입력 칸을 다시 채우지 않아요
      if (sent.current) return;
      heard.current = t;
      setDraft(t);
    },
    onPause: (t) => {
      speech.stop();
      sendHeard(t);
    },
    onEnd: (t) => sendHeard(t || heard.current),
  });

  const send = (raw: string) => {
    const v = raw.trim();
    if (!v) {
      showToast(`${langName}로 한마디 적어 주세요`);
      return;
    }
    const g = grade(v, X.mis);
    // 틀린 곳 고치기 (Lv.3·4 대화와 같은 칸: 내 말 분홍 형광펜 + 아래 '바른 문장')
    const fx = marked(fixParts(v, dict, pairs), X.mis);
    // 대문자 · 문장부호만 다르면(can i go → Can I go) 바른 문장 칸 없이 — 레슨 대화(talk-view samePlain)와 같아요 (2026-12-09)
    const fixedReal = fx.fixed && !samePlain(fx.text, v);
    const fix = fixedReal ? { fixed: fx.text, why: editsOfParts(fx.pieces).join(' · ') } : {};
    // 자연스럽게 말하기 (Lv.3·4 대화와 같아요): 바른 문장에서 출발 — 규칙으로 먼저, AI 가 더 나은 문장을 주면 바꿔요
    const base = fx.fixed ? fx.text : v;
    // 레슨 대화와 같은 규칙(lesson/level-up): 알아볼 수 없는 답 · 짧은 답도 모범 답으로 '자연스럽게 말하기' — 장면 표현 규칙(sceneNatural)을 먼저 봐요
    // (전에는 장면 표현 규칙에 걸릴 때만 나와서 장난 글자엔 아무 교정이 없었어요 · 2026-12-04)
    // 이미 보여 준 예시는 빼고 골라요 — 같은 질문에 다시 답해도 같은 문장이 또 나오지 않게 (2026-12-07)
    const fresh = (C.replies[i] ?? []).filter((r) => !shownNat.current.has(plainOf(r)));
    // 빠진 a / an 을 채울 때 이 장면 표현 · 모범 답을 봐요 ("I'd like window seat" → "I'd like a window seat" · 2026-12-10)
    const sceneLines = [...X.mis.flatMap((m) => m.lv), ...C.replies.flat()];
    const natural = (t: string) => sceneNatural(t, sceneLines);
    let nat = levelUp(v, base, fresh, { ja, natural })?.text;
    if (nat && shownNat.current.has(plainOf(nat))) nat = undefined;
    // 규칙으로 다듬을 게 없어도 자연스럽게 말하기는 늘 보여 줘요 — 이 질문의 아직 안 보여 준 모범 답 (AI 가 더 나은 문장을 주면 바꿔요 · 사용자 요청 2026-12-07)
    if (!nat) nat = fresh.find((r) => plainOf(r) !== plainOf(base) && plainOf(r) !== plainOf(v));
    if (nat) shownNat.current.add(plainOf(nat));
    // 규칙 교정이 보이는 동안 AI 가 다시 볼 거라고 작게 알려요 (말없이 바뀌면 왜 바뀌었는지 몰라요)
    const me: Extract<Msg, { who: 'me' }> = { who: 'me', en: v, k: i, ...fix, ...(nat ? { better: nat } : {}), ...(fixedReal ? { checking: true } : {}) };
    const mine = (x: Msg) => x.who === 'me' && x.en === v && x.k === me.k;
    const lang = ja ? { lang: 'ja' } : {};
    // 바른 문장: AI 교정(kind fix)이 내 문장 전체를 읽고 흐름에 맞게 정해요 — 맞춤법 · 문법 · 어순 · 낱말 (내 말 뜻은 그대로 · 직원 질문도 보내요: 서버가 시제 · 주어 · 가리키는 말을 맞추는 맥락으로 써요 · 2026-12-09).
    // 낱말 하나씩 보는 규칙 교정은 AI 를 기다리는 동안 · AI 를 못 쓸 때만 — AI 가 고칠 게 없다고 하면 규칙 교정을 거둬요 (2026-12-09 사용자: 낱말 하나가 아니라 문장 전체 흐름)
    // 그 바른 문장에서 출발해 AI 가 자연스럽게 말하기를 다듬어요. 일본어도 같은 AI 를 받아요 (가짜 서버는 규칙 교정)
    const doneChecking = () => setLog((l) => l.map((x) => (mine(x) && x.who === 'me' && x.checking ? { ...x, checking: false } : x)));
    // 'AI 확인 중'은 AI_CHECK_MAX_MS 안에 꼭 거둬요 — 서버가 늦거나 소식이 없어도 규칙 교정을 그대로 두고 대화는 이어 가요
    const stopCheck = setTimeout(doneChecking, AI_CHECK_MAX_MS);
    timers.current.push(stopCheck); // 화면을 나가면 같이 지워요
    void aiFix({ kind: 'fix', text: v, question: C.lines[i]?.[0], stepId: 'scene-talk', ...lang })
      .finally(() => {
        clearTimeout(stopCheck);
        doneChecking();
      })
      .then((f) => {
        const fixed = f.fixed.trim();
        // AI 가 아닌 결과(서버 AI 실패 · 하루 한도 · 가짜 서버의 문단 규칙)는 화면 규칙 교정(장면 낱말 · 앞뒤 낱말을 본 판)을 덮지 않아요.
        // 전엔 덜 고친 판이 덮어써서 말풍선 분홍 표시 · 바른 문장 · 고친 까닭이 서로 어긋났어요 (틀린 낱말 두 개 · 2026-12-09 메모)
        // 화면 규칙이 아무것도 못 고쳤을 때(특히 일본어)는 AI 가 아닌 서버 교정도 그대로 써요 — 안 그러면 교정이 하나도 안 나와요
        const changed = (f.byAi || !fixedReal) && !!fixed && !samePlain(fixed, v);
        // 칭찬은 문장 전체가 맞을 때만: AI 가 고친 데를 찾으면 칭찬을 '아까워요'로, 고칠 게 없다고 하면 칭찬으로 되돌려요
        const praiseFits = (x: Msg, fine: boolean): Msg =>
          x.who === 'react' && x.k === me.k && x.praise ? (fine ? { ...x, g: 'good', en: x.praise.en, why: x.praise.why } : { ...x, ...fixTip(ja) }) : x;
        if (changed)
          setLog((l) => l.map((x) => praiseFits(mine(x) && x.who === 'me' ? { ...x, fixed, why: f.why.join(' · ') || undefined, aiChecked: true, ...(x.better && plainOf(x.better) === plainOf(fixed) ? { better: undefined } : {}) } : x, false)));
        else if (f.byAi) {
          setLog((l) => l.map((x) => praiseFits(x, true)));
          // 거둘 때 규칙 교정한 판(base)에서 나온 자연스럽게 말하기도 내 말에서 다시 (AI 자연스럽게 말하기가 오면 아래에서 바꿔요)
          const natV = base !== v ? levelUp(v, v, fresh, { ja, natural })?.text : undefined;
          setLog((l) => l.map((x) => (mine(x) && x.who === 'me' ? { ...x, fixed: undefined, why: undefined, aiChecked: true, ...(natV && natV !== x.better ? { better: natV } : {}) } : x)));
        }
        const from = changed ? fixed : f.byAi ? v : base;
        return aiBetter({ kind: 'better', text: from, question: C.lines[i]?.[0] ?? '', keywords: [], stepId: 'scene-talk', ...lang }).then((r) => ({ r, from }));
      })
      .then(({ r, from }) => {
        const b = r.better.trim();
        if (!b || plainOf(b) === plainOf(from) || plainOf(b) === plainOf(v) || shownNat.current.has(plainOf(b))) return;
        shownNat.current.add(plainOf(b));
        setLog((l) => l.map((x) => (mine(x) ? { ...x, better: b } : x)));
      })
      .catch(() => {});
    sfx('tap');
    setDraft('');
    setEx(false);
    // 보내면 키보드를 내려 답 · 다음 질문이 보이게 (칸을 누르면 다시 올라와요)
    Keyboard.dismiss();
    // 약한 답: 같은 질문에서 한 번은 '조금 더 말해 줄래요?' (다음 질문으로 안 넘어가요)
    if (g.k === 'weak' && !retried.current[i]) {
      retried.current[i] = true;
      const pool = ja ? FT_MORE_JA : FT_MORE;
      const more = pool[i % pool.length];
      setLog((l) => [...l, { ...me, retry: true }, { who: 'react', g: 'tip', why: g.why }]);
      later(() => setLog((l) => [...l, { who: 'staff', k: i, say: more }]), 800);
      return;
    }
    const before = used;
    const now = missionHits(X.mis, v);
    if (now.some((x, k) => x && !before[k])) sfx('save');
    const praise = g.k === 'good' ? { praise: { en: g.en, why: g.why } } : {};
    // 바른 문장이 있으면(틀린 데가 있으면) 칭찬하지 않아요 — 'I want window seat' 에 'Great answer!' 가 뜨던 일 (2026-12-10)
    const rx: Msg =
      g.k === 'weak'
        ? { who: 'react', g: 'tip', en: ja ? 'なるほど。' : 'Okay.', why: '다음엔 한 문장으로 말해 봐요' }
        : g.k === 'good' && fixedReal
          ? { who: 'react', k: i, ...praise, ...fixTip(ja) }
          : { who: 'react', k: i, ...praise, g: g.k === 'good' ? 'good' : 'tip', en: g.en, why: g.why };
    const ni = i + 1;
    setI(ni);
    if (ni < N) {
      setLog((l) => [...l, me, rx]);
      later(() => setLog((l) => [...l, { who: 'staff', k: ni }]), 900);
    } else {
      sfx('correct');
      haptic('success');
      setLog((l) => [...l, me]);
    }
  };

  const mic = () => {
    // 듣는 중에 다시 누르면 보내요 — '듣기 끝' 소식을 기다리지 않고 지금까지 들린 말로 (안 들렸으면 끄기만)
    if (speech.listening) {
      speech.stop();
      sendHeard(heard.current);
      return;
    }
    stopSpeaking();
    sfx('tap');
    showToast(`${langName}로 말해 보세요`);
    heard.current = '';
    sent.current = false;
    void speech.start(C.replies[i] ?? []);
  };

  const exs = (C.replies[i] ?? []).slice(0, 2).map((x) => blankOne(x, X.mis[i]));

  // 위 줄은 다른 단계처럼 진행 막대 — 해낸 미션 수만큼 차요 · 끝 화면은 다른 단계처럼 꽉 차요
  // (놓친 미션이 있으면 막대는 2/3 인데 숫자는 3/3 으로 어긋났어요 · 2026-12-06)
  return (
    <StepShell sceneId={sceneId} progress={{ index: finished || done ? NM : used.filter(Boolean).length, total: NM }} finished={finished || done} onQuit={() => speech.stop()} dev={{ finish: () => finish({ right: used.filter(Boolean).length, total: X.mis.length }) }}>
      {/* 키보드가 올라오면 아래 입력 줄(쓰기 칸 · 보내기)과 화면 전체가 같이 올라가요 */}
      <View ref={kbBox} onLayout={kb.onLayout} style={styles.flex}>
        <Animated.View style={[styles.flex, kb.style]}>
          <View style={styles.flex}>
            {/* 대화를 아래로 끌면 키보드가 내려가요 (아이폰은 손가락을 따라) */}
            <Animated.ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={DRAG_DISMISS}
              ref={scroll}
              style={styles.flex}
              contentContainerStyle={[styles.body, !done && { paddingBottom: ScrollEnd + floatH }]}
              onContentSizeChange={(w, h) => {
                if (!done) onKbContent(w, h);
                if (!done && log.length > 1) scroll.current?.scrollToEnd({ animated: true });
              }}
              showsVerticalScrollIndicator={false}>
              <View style={styles.head}>
                <Avatar who={X.who} role={X.role} size={36} color={X.c} />
                <PText style={styles.headB} numberOfLines={1}>
                  {done ? '대화를 마쳤어요' : i < NM ? `${X.who} · 미션 대화` : `${X.who} · 계속 대화해요`}
                </PText>
                <View style={styles.dots} accessibilityLabel={`미션 ${Math.min(i, NM)}/${NM}`}>
                  {X.mis.map((_, k) => (
                    <View key={k} style={[styles.dot, k < i && { backgroundColor: Colors.yellow }, k === i && { backgroundColor: Colors.purple }]} />
                  ))}
                  {/* 미션 몇 번째인지는 위 막대 숫자(1/3)가 이미 보여 줘요 — 같은 숫자를 두 번 쓰지 않고, 미션 뒤 자유 대화만 적어요 (점검 2026-12-05) */}
                  {!done && i >= NM ? (
                    <PText style={styles.dotsEm} color={SUB}>
                      {`자유 대화 ${i - NM + 1}`}
                    </PText>
                  ) : null}
                </View>
              </View>

              {done ? (
                <TalkEnd X={X} C={C} log={log} dict={dict} near={pairs} used={used} scene={scene} L={L} />
              ) : (
                <>
                  <Chips X={X} used={used} />
                  <View style={styles.chat}>
                    {log.map((m, k) => (
                      <Bubble key={k} m={m} X={X} lines={C.lines} lv={L} answered={done || (m.who === 'staff' && m.k < i)} />
                    ))}
                    <Wait />
                  </View>
                </>
              )}
            </Animated.ScrollView>
          </View>

          {done ? (
            // 아래 칸 자리: 앱 전체 아래 버튼 줄 규칙 (ui/foot) — 안전 영역 위 18 · 키보드가 올라오면 같은 프레임에 접혀 키보드 위 10
            <Animated.View style={[styles.endFoot, footPad]}>
              <BandFade />
              <BigBtn label={doneLabel} onPress={() => finish({ right: used.filter(Boolean).length, total: X.mis.length })} />
            </Animated.View>
          ) : (
            <Animated.View style={[styles.bar, footPad]} onLayout={(e) => setBarH(e.nativeEvent.layout.height)}>
              <BandFade />
              <ModeTabs
                // 앱 전체와 같은 순서: 단어 카드 → 말하기 → 쓰기 (12-05 에 쓰기 | 말하기로 바꿨다가 이 화면만 달라서 되돌렸어요 · 사용자 결정 2026-12-07)
                tabs={[
                  ['say', '말하기'],
                  ['write', '쓰기'],
                ]}
                value={mode}
                onChange={(k) => {
                  speech.stop();
                  setMode(k);
                  rememberMode(k);
                }}
              />
              {mode === 'say' ? (
                <>
                  {speech.problem ? (
                    <SpeechProblemLine problem={speech.problem} style={styles.problem} color={SUB} />
                  ) : null}
                  {/* 입력칸은 말하기 · 쓰기 모두 처음부터 (모든 말하기 · 쓰기 화면 같은 규칙) — 말하기는 들린 말이 여기 적혀요 */}
                  <GrowInput answer
                    value={draft}
                    editable={false}
                    maxLines={5}
                    placeholder={speech.listening ? '듣고 있어요…' : '마이크를 누르고 말하면 여기에 적혀요'}
                    placeholderTextColor="#A39C8E"
                    style={styles.field}
                    accessibilityLabel="들린 말"
                  />
                  {/* 말하기: 모든 레벨 같은 MicButton (듣는 중엔 분홍 '듣는 중' · 다시 누르면 보내요) */}
                  <MicButton listening={speech.listening} disabled={!speech.available} onPress={mic} />
                </>
              ) : (
                <View style={styles.inp}>
                  <GrowInput answer
                    value={draft}
                    onChangeText={setDraft}
                    submitBehavior="submit"
                    maxLines={5}
                    placeholder={`${langName}로 답해 보세요`}
                    placeholderTextColor="#A39C8E"
                    style={styles.field}
                    autoCapitalize="sentences"
                    autoCorrect={false}
                    returnKeyType="send"
                    onSubmitEditing={() => send(draft)}
                    accessibilityLabel={`${langName}로 답해 보세요`}
                  />
                  <YellowButton label="보내기" onPress={() => send(draft)} />
                </View>
              )}
            </Animated.View>
          )}
          {/* 바탕 없이 대화 위에 떠요 — 버튼만 보이고 뒤로 대화가 비쳐요 (2026-12-03).
            아래 입력 칸 다음에 그려서 입력 칸 위 흐림(BandFade)이 전구 · 예시를 덮지 않아요 (2026-12-06 — 전구 아래가 하얗게 흐려졌어요) */}
          {done ? null : (
            <Animated.View style={[styles.float, floatStyle]} onLayout={(e) => setFloatH(e.nativeEvent.layout.height)}>
              {ex ? (
                <Appear kind="rise" style={styles.exs}>
                  {exs.map((x, k) => (
                    <Pressable
                      key={k}
                      onPress={() => {
                        setDraft(x);
                        setMode('write');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={stripRuby(x)}
                      style={styles.ex}>
                      <PText style={styles.exText}>{x}</PText>
                    </Pressable>
                  ))}
                </Appear>
              ) : null}
              <View style={[styles.hrow, i >= NM && styles.hrowEnd]}>
                {i >= NM ? (
                  // '대화 마치기' 작은 알약 (Lv.3·4 AI 대화와 같아요 · 사용자 결정 2026-12-03) · 소리는 예전 그대로 (정답 소리)
                  <EndTalkPill
                    onPress={() => {
                      sfx('correct');
                      speech.stop();
                      setOver(true);
                    }}
                  />
                ) : null}
                {/* 힌트 전구: 모든 레벨 같은 BulbButton (사용자 결정 2026-12-01 버튼 통일 1단계) */}
                <BulbButton
                  on={ex}
                  label="예시 보기"
                  onPress={() => {
                    setEx((v) => !v);
                    haptic('select');
                  }}
                />
              </View>
            </Animated.View>
          )}
        </Animated.View>
      </View>
      {celebrate}
    </StepShell>
  );
}

/** 미션 칩 (.ft-pats): 미션 문장을 쓰면 노랗게 */
function Chips({ X, used }: { X: Flow; used: boolean[] }) {
  return (
    <View style={styles.pats}>
      {X.mis.map((m, k) => (
        <View key={m.t} style={[styles.chip, used[k] && styles.chipOn]}>
          {used[k] ? <Check size={12} w={3} /> : null}
          <PText style={styles.chipText} color={used[k] ? Colors.ink : SUB}>
            {m.t}
          </PText>
        </View>
      ))}
    </View>
  );
}

function Bubble({ m, X, lines, lv, answered }: { m: Msg; X: Flow; lines: [string, string][]; lv: number; answered: boolean }) {
  // 듣기를 끄면 말풍선 안 듣기 버튼이 없어요 — 그 자리(오른쪽 48)도 빼서 양옆 간격을 같게 (Lv.0~4 대화 bSpk 와 같아요)
  const { noListen } = useLearnPrefs();
  if (m.who === 'react') {
    if (!m.en && !m.why) return null;
    const tone = m.g === 'good' ? styles.reactGood : m.g === 'tip' ? styles.reactTip : null;
    return (
      <Appear kind="rise" style={[styles.react, tone]}>
        {m.en ? <PText style={[styles.reactB, m.g === 'good' && { color: '#2F6B2A' }, m.g === 'tip' && { color: Colors.ink }]}>{m.en}</PText> : null}
        {m.why ? <PText style={styles.reactS} color={m.g === 'good' ? '#4F7F4A' : m.g === 'tip' ? SUB : '#6A5CA6'}>{m.why}</PText> : null}
      </Appear>
    );
  }
  if (m.who === 'me')
    return (
      <Appear kind="rise" style={styles.me}>
        <HugView style={styles.meB}>
          {/* 틀린 낱말: 분홍 형광펜 (아래 바른 문장은 초록 · Lv.3·4 대화와 같아요) */}
          <WrongText text={m.en} fixed={m.fixed} style={[styles.meText, { color: Colors.white }]} />
        </HugView>
        {/* AI 교정을 기다리는 동안 말풍선 오른쪽 위에 작게 (자리를 차지하지 않게 띄워요) */}
        {m.checking ? (
          <View style={styles.checking} pointerEvents="none" accessibilityLabel="AI 확인 중">
            <PText style={styles.checkingT}>AI 확인 중</PText>
          </View>
        ) : null}
        {m.fixed || m.better ? <TalkFeedback said={m.en} fixed={m.fixed} why={m.why} better={m.better} /> : null}
      </Appear>
    );
  const L = m.say ?? lines[m.k];
  // 뜻: 초급은 처음부터 · 중급 · 고급은 내가 그 질문에 대답한 뒤에 (롤플레이와 같은 규칙 · 사용자 요청 2026-12-05)
  const koShown = lv <= 1 || answered;
  const gloss = koShown && isJaText(L[0]) ? sceneGloss(L[0]) : undefined;
  return (
    <Appear kind="rise" style={styles.staff}>
      <Avatar who={X.who} role={X.role} size={40} color={X.c} />
      {/* 직원 말풍선도 글에 맞춰요 (전엔 늘 줄 폭 82% 로 늘어나 오른쪽이 비었어요 · Lv.0~4 대화와 같게 · 2026-12-08) */}
      <View style={styles.staffCol}>
        <HugView style={[styles.staffB, !noListen && styles.staffBSpk]}>
          {/* 일본어 직원 말: 회색 뜻 줄 대신 낱말별 뜻 조각 (B-2 · 점검 2026-12-05) */}
          {gloss ? (
            <GlossLine sentence={L[0]} chunks={gloss} script={glossScriptOf(lv)} size={15} />
          ) : (
            <>
              <PText style={styles.staffEn}>{L[0]}</PText>
              {koShown ? (
                <PText style={styles.staffKo} color={SUB}>
                  {L[1]}
                </PText>
              ) : null}
            </>
          )}
          <StaffSay text={L[0]} who={X.who} />
        </HugView>
      </View>
    </Appear>
  );
}

function StaffSay({ text, who }: { text: string; who: string }) {
  const { noListen } = useLearnPrefs();
  const say = useSay();
  if (noListen) return null;
  return (
    <View style={styles.staffSpk}>
      <SpeakerButton onPress={() => say(text, 0.95, who)} label="다시 듣기" />
    </View>
  );
}

/** 내 차례: 노란 말풍선 점 세 개 + 팔로 콩콩 (.ft-wait) */
function Wait() {
  const still = useReducedMotion();
  const hop = useSharedValue(0);
  const d = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  useEffect(() => {
    if (still) return;
    hop.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.bezier(0.3, 0, 0.6, 1) }), -1, true));
    d.forEach((v, k) => v.set(withDelay(k * 150, withRepeat(withSequence(withTiming(1, { duration: 550 }), withTiming(0, { duration: 550 })), -1))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);
  const hopStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * hop.get() }] }));
  const s0 = useAnimatedStyle(() => ({ transform: [{ translateY: -3 * d[0].get() }], opacity: 0.45 + 0.55 * d[0].get() }));
  const s1 = useAnimatedStyle(() => ({ transform: [{ translateY: -3 * d[1].get() }], opacity: 0.45 + 0.55 * d[1].get() }));
  const s2 = useAnimatedStyle(() => ({ transform: [{ translateY: -3 * d[2].get() }], opacity: 0.45 + 0.55 * d[2].get() }));
  return (
    <View style={styles.wait} accessibilityLabel="내 차례">
      <View style={styles.waitBub}>
        {[s0, s1, s2].map((s, k) => (
          <Animated.View key={k} style={[styles.waitDot, s]} />
        ))}
      </View>
      <Animated.View style={hopStyle}>
        <Image source={require('@/assets/characters/c-upright-yellow.png')} style={styles.waitImg} contentFit="contain" />
      </Animated.View>
    </View>
  );
}

/** 끝: Great talk! — 질문과 내 답(고친 곳 표시) · 저장 */
function TalkEnd({ X, C, log, dict, near, used, scene, L }: { X: Flow; C: { lines: [string, string][] }; log: Msg[]; dict: Set<string>; near: ReadonlySet<string>; used: boolean[]; scene: SceneWithContent; L: number }) {
  const pairs = log.filter((m): m is Extract<Msg, { who: 'me' }> => m.who === 'me' && !m.retry);
  return (
    <View style={styles.end}>
      <PText style={styles.endH}>Great talk!</PText>
      <View style={styles.tl}>
        <View style={styles.tlLine} />
        {pairs.map((m, k) => {
          const r = marked(fixParts(m.en, dict, near), X.mis);
          // 내 답은 바른 문장으로 고친 판 (고친 낱말 초록) · 자연스럽게 말하기가 있으면 아래에 (대화 중 칸과 같아요 · 2026-12-03)
          // 대화 중에 AI 가 고친 바른 문장(m.fixed)이 있으면 그걸로 — 끝 화면과 대화 칸이 같게 (검토 반영 2026-12-07)
          // 대문자 · 문장부호만 다르면 고친 판 없이 (대화 칸과 같아요)
          const rFixed = !m.aiChecked && r.fixed && !samePlain(r.text, m.en);
          const shown = m.fixed ?? (rFixed ? r.text : m.en);
          const nat = m.better && !onlyContractions(shown, m.better) ? m.better : null;
          return (
            <View key={k} style={styles.it}>
              <View style={styles.itDot} />
              {/* 이름 · 질문을 따로 그려야 질문(일본어)에 레벨 읽기(초급 로마자 · 요미가나)가 붙어요 — 한 줄에 섞으면 읽기가 빠졌어요 (점검 2026-12-05) */}
              <View style={styles.itQRow}>
                <PText style={styles.itQ} color={SUB}>{`${X.who} · `}</PText>
                <PText style={[styles.itQ, styles.flex]} color={SUB}>
                  {C.lines[m.k][0]}
                </PText>
              </View>
              {/* 저장 버튼은 칸 안 오른쪽 · 세로 가운데 (놓친 미션 줄과 같은 안쪽 여백 · 2026-12-04 칸 밖으로 삐져나오던 것 고침) */}
              <View style={styles.itA}>
                <View style={styles.flex}>{m.fixed || rFixed ? <FixText text={shown} from={m.en} style={styles.itText} /> : <PText style={styles.itText}>{shown}</PText>}</View>
                <SaveMine original={m.en} text={shown} fixed={!!m.fixed || rFixed} source={`${scene.title} · AI 미션 대화`} />
              </View>
              {nat ? (
                <View style={styles.itNat}>
                  <FeedbackChip kind="nat" />
                  <FixText text={nat} from={shown} tone="lilac" style={styles.itText} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <Chips X={X} used={used} />
      {/* 놓친 미션: 모범 문장(미션 표현 노랑 형광펜) · 듣기 · 저장 — 다음에 연습할 표현으로 남겨요 */}
      {used.some((u) => !u) ? (
        <View style={styles.missed}>
          <PText style={styles.missedH}>놓친 미션</PText>
          {X.mis.map((m, k) => (used[k] ? null : <MissedRow key={m.t} mis={m} L={L} source={`${scene.title} · AI 미션 대화`} />))}
        </View>
      ) : null}
    </View>
  );
}

/** 미션 문장 (내 레벨) · 미션 표현에 노랑 형광펜 */
function modelOf(mis: Mission, L: number) {
  return { en: mis.lv[L] ?? mis.lv[0], ko: mis.kos[L] ?? mis.ko };
}
function MissionLine({ mis, text, style }: { mis: Mission; text: string; style: object }) {
  const out: { t: string; on: boolean }[] = [];
  const re = new RegExp(mis.re, 'ig');
  const src = text.replace(/[’]/g, "'");
  let pos = 0;
  let x: RegExpExecArray | null;
  while ((x = re.exec(src)) && x[0].length) {
    if (x.index > pos) out.push({ t: text.slice(pos, x.index), on: false });
    out.push({ t: text.slice(x.index, x.index + x[0].length), on: true });
    pos = x.index + x[0].length;
  }
  if (pos < text.length) out.push({ t: text.slice(pos), on: false });
  return (
    <PText style={style}>
      {out.map((p, i) =>
        p.on ? (
          <PText key={i} style={[style, styles.hl]}>
            {p.t}
          </PText>
        ) : (
          p.t
        ),
      )}
    </PText>
  );
}

/** 끝 화면: 놓친 미션 한 줄 */
function MissedRow({ mis, L, source }: { mis: Mission; L: number; source: string }) {
  const say = useSay();
  const { noListen } = useLearnPrefs();
  const m = modelOf(mis, L);
  const on = useIsSaved(m.en);
  // 일본어: 모든 난이도 낱말별 뜻 (B-2) — 한국어 문장 줄 · 노랑 형광펜 대신 (우리 통일 · 2026-12-04).
  // 형광펜 조각마다 따로 요미가나를 달면 新宿 의 宿 가 やど 로 읽혔어요 — 조각 뜻은 문장 전체로 읽기를 달아요
  const gloss = sceneGloss(m.en);
  return (
    <View style={styles.missRow}>
      <View style={styles.flex}>
        {/* 낱말 뜻 줄은 위에 읽기가 붙어서 제목과 한 칸 더 띄워요 (2026-12-04) */}
        <PText style={[styles.itQ, gloss && styles.itQGloss]} color={SUB}>
          {mis.t}
        </PText>
        {gloss ? (
          <GlossLine sentence={m.en} chunks={gloss} script={glossScriptOf(L)} />
        ) : (
          <>
            <MissionLine mis={mis} text={m.en} style={styles.itText} />
            <PText style={styles.missKo} color={SUB}>
              {m.ko}
            </PText>
          </>
        )}
      </View>
      {noListen ? null : <SpeakerButton onPress={() => say(m.en, 0.92)} />}
      <SaveButton
        saved={on}
        onPress={() => {
          const saved = toggleExpression({ en: m.en, ko: m.ko, source });
          sfx(saved ? 'save' : 'tap');
          haptic('select');
        }}
      />
    </View>
  );
}

/** 내 말 저장 (고쳤으면 고친 문장도 함께 — 표현 카드) */
function SaveMine({ original, text, fixed, source }: { original: string; text: string; fixed: boolean; source: string }) {
  const on = useIsSaved(original);
  return (
    <SaveButton
      saved={on}
      onPress={() => {
        const saved = toggleExpression({ en: original, ko: fixed ? '내가 고친 문장' : '내가 한 말', fixed: fixed ? text : undefined, source });
        sfx(saved ? 'save' : 'tap');
        haptic('select');
        if (saved) offerChallenge(original);
      }}
    />
  );
}

// 위 막대 ↔ 첫 내용 간격: 모든 문제 화면 같은 BODY_TOP (스터디 맵 레슨 · 미션 익히기 · Word Bank 와 같아요 · 점검 2026-12-05)
const styles = StyleSheet.create({
  itQRow: { flexDirection: 'row', alignItems: 'flex-end' },
  flex: { flex: 1, minWidth: 0 },
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  // 옆 여백 20 · 맨 위 줄은 BODY_TOP 그대로 — 다른 상황 맵 단계(미션 익히기 · 롤플레이 · 퀴즈 · Word Bank)와 아래 입력 칸과 같게 (전엔 16 · +2 · 간격 점검 2026-12-07)
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headB: { flexShrink: 1, fontFamily: Font.body900, fontSize: 16.5, lineHeight: 23 },
  dots: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 20, height: 7, borderRadius: 4, borderWidth: 1.5, borderColor: Colors.ink, backgroundColor: '#E6DFD0' },
  dotsEm: { marginLeft: 3, fontFamily: Font.body600, fontSize: 11, lineHeight: 15 },
  dotsNum: { fontFamily: Font.display, color: SUB },
  pats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.purple, backgroundColor: '#F1ECFB' },
  chipOn: { borderColor: Colors.ink, backgroundColor: Colors.yellow },
  chipText: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17 },
  chat: { gap: 12, marginTop: 14, paddingBottom: 6 },
  // 직원 말풍선은 오른쪽 힌트 전구(56) 자리를 비워 둬요 — 키보드가 올라오면 전구가 말풍선을 가렸어요 (점검 2026-12-05)
  staff: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', maxWidth: '82%' },
  staffCol: { flexShrink: 1, minWidth: 0 },
  staffBSpk: { paddingRight: 48 },
  staffB: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: 18, borderBottomLeftRadius: 6, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  staffEn: { fontFamily: Font.body700, fontSize: 15, lineHeight: 15 * 1.45 },
  staffKo: { marginTop: 3, fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  staffSpk: { position: 'absolute', top: 8, right: 8 },
  // 내 말 줄은 대화 폭 그대로 — 90% 는 말풍선에만 (이 줄까지 90% 로 줄이면 안의 피드백 칸 90% 가 겹쳐 칸이 제 알약보다 좁아져
  // '자연스럽게 말하기' 알약이 칸 테두리 밖으로 삐져나왔어요 · 아이폰 사파리 2026-12-07).
  // 나타날 때 커지는 움직임은 오른쪽 끝을 기준으로 — 줄이 대화 폭이라 가운데 기준이면 말풍선이 옆으로 흔들려요
  me: { alignItems: 'flex-end', gap: 6, transformOrigin: 'right' },
  meB: { maxWidth: '90%', paddingVertical: 10, paddingHorizontal: 13, borderRadius: 18, borderBottomRightRadius: 6, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.ink },
  meText: { fontFamily: Font.body700, fontSize: 15, lineHeight: 15 * 1.45 },
  checking: { position: 'absolute', top: -8, right: 10, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, backgroundColor: '#F3EFFB' },
  checkingT: { fontFamily: Font.body800, fontSize: 10, lineHeight: 13, color: '#6A5CA6' },
  react: { alignSelf: 'flex-start', marginLeft: 44, gap: 1, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 12, backgroundColor: '#F3EFFB' },
  reactGood: { backgroundColor: '#EAF6E7' },
  reactTip: { backgroundColor: '#F4F0E6' },
  reactB: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.purple },
  reactS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  wait: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginRight: -4 },
  waitBub: { flexDirection: 'row', gap: 6, alignItems: 'center', height: 40, paddingHorizontal: 15, borderRadius: 20, borderBottomRightRadius: 6, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#FFF6BF', boxShadow: '0 3px 0 #1E1A2B' },
  waitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.ink },
  waitImg: { width: 58, height: 52, marginBottom: -6 },
  bar: { paddingTop: 10, paddingHorizontal: 20, gap: 10, backgroundColor: Colors.cream },
  // 예시 칸: 다른 힌트 칸과 같은 간격 — 칸 사이 8 · 전구 위 14 (2026-12-06)
  exs: { gap: 8 },
  // 힌트(예시 답) 칸: 다른 힌트와 같은 연노랑 · 테두리 없음 (사용자 결정 2026-12-03)
  ex: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#FFF4B8' },
  exText: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  float: { position: 'absolute', left: 20, right: 20, bottom: 0, gap: 14, pointerEvents: 'box-none' },
  hrow: { flexDirection: 'row', justifyContent: 'flex-end', pointerEvents: 'box-none' },
  hrowEnd: { justifyContent: 'space-between', alignItems: 'center' },
  problem: { textAlign: 'center', fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  inp: { gap: 10 },
  field: ANSWER_FIELD,
  endFoot: { paddingHorizontal: 20, paddingTop: 10, gap: 10 },
  end: { marginTop: 14, marginBottom: 22 },
  hl: { backgroundColor: Colors.yellow },
  missed: { marginTop: 18, gap: 8 },
  missedH: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  missRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingLeft: 12, paddingRight: 10, borderRadius: 14, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1' },
  missKo: { marginTop: 2, fontFamily: Font.body600, fontSize: 12, lineHeight: 17 },
  endH: { marginBottom: 14, fontFamily: Font.display, fontSize: 22, lineHeight: 28, color: Colors.purple },
  tl: { paddingLeft: 26, gap: 14 },
  tlLine: { position: 'absolute', left: 9, top: 6, bottom: 6, width: 2.5, borderRadius: 2, backgroundColor: '#DCD3F2' },
  it: {},
  itDot: { position: 'absolute', left: -23, top: 4, width: 14, height: 14, borderRadius: 7, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.yellow },
  itQ: { marginBottom: 4, fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  itQGloss: { marginBottom: 8 },
  // 내 답 칸: 글 + 저장 버튼 한 줄 (놓친 미션 missRow 와 같은 안쪽 여백 · 가운데 맞춤)
  itA: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingLeft: 12, paddingRight: 10, borderRadius: 14, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1' },
  itText: { fontFamily: Font.body700, fontSize: 15, lineHeight: 15 * 1.55 },
  itNat: { marginTop: 8, gap: 4, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1.5, borderColor: Colors.line, backgroundColor: '#FBF8F1' },
  strike: { color: '#C2416B', textDecorationLine: 'line-through' },
  ins: { fontFamily: Font.body900, color: '#2E8B57', backgroundColor: '#E3F5EA' },
  mark: { backgroundColor: Colors.yellow },
});
