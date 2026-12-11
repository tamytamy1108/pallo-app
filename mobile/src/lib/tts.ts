/**
 * 영어 · 한국어 읽어 주기 (기기 음성 expo-speech) 한 곳.
 * - 읽는 중일 때만 멈추고 새로 읽어요. 아이폰은 '멈춤' 바로 뒤에 '읽기'를 보내면 새로 읽는 줄까지 중간에 끊길 때가 있어서,
 *   한 줄씩 이어 읽을 때(앞 줄이 다 끝난 뒤)는 멈춤을 보내지 않아요.
 * - 끝난 까닭을 알려 줘요: 다 읽음(done) · 우리가 멈춤(cancelled) · 다른 줄이 끼어듦(replaced) · 저절로 끊김(stopped) · 오류(error).
 *   이어 읽기(readLines)는 저절로 끊긴 줄을 한 번 더 읽어요.
 * 멈출 때는 Tts.stop() 대신 stopSpeaking() 을 써요 — 그래야 '우리가 멈췄다'를 알아요.
 * 담당: 공통. 레슨 · 리스닝 룸이 같이 써요.
 */
import * as Tts from 'expo-speech';
import { AppState, Linking, Platform } from 'react-native';

import { forVoice, isJaText } from '@/lib/study-lang';
import { JA_SAY } from '@/data/ja/say-fix';
import { JA_SAY_LV34 } from '@/data/ja/say-lv34';
import { lessonReadingOf, wordReadingOf } from '@/data/ja/say-table';
import { JA_SAY_MORE } from '@/data/ja/say-more';
import { voiceReading } from '@/data/ja/voice-reading';

/* ───────── 이 글을 무슨 말(언어)로 읽을지 ───────── */

/**
 * 이 글을 읽을 언어 (ja-JP · en-US · ko-KR). 글자가 정해요 — 가나 · 한자가 있으면 무엇을 넘기든 ja-JP.
 * 화면이 언어를 잘못 넘겨도(내 표현함이 일본어 표현에 en-US 를 넘기던 것) 일본어를 영어 · 한국어 목소리로 읽지 않게요.
 * 한국어(ko) 요청은 그대로 (리스닝 룸 한국어 뜻). 그 밖엔 넘긴 언어 · 없으면 en-US.
 */
export function speechLanguageOf(text: string, requested?: string) {
  if (requested && baseOf(requested) === 'ko') return requested;
  if (isJaText(text)) return 'ja-JP';
  return requested && baseOf(requested) !== 'ja' ? requested : 'en-US';
}

/**
 * expo-speech 에 넘길 언어 값. 안드로이드는 'ja' 처럼 언어만 넘겨요.
 * expo-speech 안드로이드(SpeechModule.kt speakOut)는 Locale.Builder().setLanguage('ja-JP') 를 부르는데,
 * 'ja-JP' 는 거기서 오류(IllformedLocaleException)라 조용히 폰 기본 언어로 읽어요 — 한국어 폰에서 일본어를 한국어 목소리로 읽던 까닭 (2026-12-08).
 * 아이폰 · 웹은 ja-JP 그대로 (잘 돼요).
 */
export const engineLanguageOf = (code: string, os: string = Platform.OS) => (os === 'android' ? baseOf(code) : code);

const baseOf = (code: string) => code.split(/[-_]/)[0].toLowerCase();

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]+/g;
/** 읽을 글자 (영어 · 숫자 · 가나 · 한자) */
const SPEAKABLE = /[A-Za-z0-9\u3005\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/;

/**
 * 이 언어 목소리로 읽을 글. 한국어(리스닝 룸 뜻)가 아니면 한글은 빼요 — 영어 · 일본어 목소리가 한글을 읽으면 엉뚱한 소리가 나요
 * (두 번 틀린 뒤 정답 보기 '명사' · 한국어 뜻 보기를 영어 목소리로 읽던 것 · 점검 2026-12-09). 빼고 나서 읽을 글자가 없으면 '' — 읽지 않아요.
 */
export function speakableOf(text: string, language: string) {
  if (baseOf(language) === 'ko') return text;
  const t = text.replace(HANGUL, ' ').replace(/[(\uff08]\s*[)\uff09]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([.,!?\u3002\u3001\uff01\uff1f])/g, '$1').trim();
  return SPEAKABLE.test(t) ? t : '';
}

export type SpeakEnd = 'done' | 'cancelled' | 'replaced' | 'stopped' | 'error';
/** 목소리 높이(pitch)는 안 바꿔요 — 아이폰은 높이를 바꾸면 소리가 지직거리며 깨져요. 인물마다 기기 목소리(voice)만 달리 해요 */
export type SpeakOpts = {
  language?: string;
  rate?: number;
  voice?: string;
  onEnd?: (why: SpeakEnd) => void;
  /** 리액션 한마디('Nice try!' · 'おしい！') — 이걸 읽는 중에 온 다음 줄은 끊지 않고 리액션 뒤에 읽어요 (lesson/react-voice) */
  reaction?: boolean;
};

/** 지금 읽는 줄을 끝내는 함수 (읽는 게 없으면 null) */
let current: ((why: SpeakEnd) => void) | null = null;
/** 지금 읽는 줄이 리액션 한마디인지 · 그 글 */
let reacting = false;
let reactionText = '';
/** 리액션이 끝나길 기다리는 다음 줄 (마지막에 온 하나만) */
let queued: { go: () => void; drop: (why: SpeakEnd) => void } | null = null;
/** 리액션 뒤에서 기다리는 최대 시간 — 넘으면 리액션을 끊고 바로 읽어요 (리액션은 1초 안쪽이라 보통 다 들려요) */
const AFTER_REACTION_MAX_MS = 900;

/** 지금 읽는 중인지 (시계 째깍 소리가 읽는 소리를 덮지 않게) */
export const isSpeaking = () => current != null;
/** 지금 읽는 글 (같은 듣기 버튼을 다시 누르면 멈추게) */
let currentText = '';
export const speakingText = () => (current != null ? currentText : '');
/** 듣기 단추 = 재생 · 멈춤: 이 글을 읽는 중이면 멈추고 true (같은 단추를 다시 누르면 처음부터 다시 읽지 않고 멈춰요) */
export function stopIfSaying(text: string) {
  if (speakingText() !== text) return false;
  stopSpeaking();
  return true;
}

/** 멈춘 바로 뒤 새 줄을 보내기 전 잠깐 (아이폰이 멈춤을 다 끝내고 새 줄을 받게) */
const AFTER_STOP_MS = 80;
/** 멈추거나 새 줄을 읽을 때마다 늘어요 — 미뤄 둔 읽기(speakLater)가 그사이 바뀐 게 있는지 봐요 */
let soundEpoch = 0;

/** 읽어 주기. 읽던 게 있으면 멈추고 이것부터 */
/** 언어는 글자로 골라요 (가나 · 한자가 있으면 늘 ja-JP · speechLanguageOf). 기기에 그 언어 목소리가 없으면 읽지 않고 한 번 알려요 (onEnd 'error') */
export function speak(text: string, opts: SpeakOpts = {}) {
  const language = speechLanguageOf(text, opts.language);
  // 한국어만 있는 글(한국어 뜻 보기 등)은 영어 · 일본어 목소리로 읽지 않아요 — 다 읽은 것처럼 끝내요 (이어 읽기 · 다음 줄이 멈추지 않게)
  if (!speakableOf(text, language)) {
    opts.onEnd?.('done');
    return;
  }
  if (voiceMissing(language)) {
    tellVoiceMissing(language);
    opts.onEnd?.('error');
    return;
  }
  // 리액션을 읽는 중이면 끊지 않고 그 뒤에 (화면이 바로 읽는 문장이 리액션을 자르거나 리액션이 문장을 자르지 않게)
  if (reacting && !opts.reaction) {
    queued?.drop('replaced');
    let gone = false;
    const settle = () => {
      gone = true;
      clearTimeout(timer);
      if (queued === entry) queued = null;
    };
    const entry = {
      go: () => {
        if (gone) return;
        settle();
        speakNow(text, opts);
      },
      drop: (why: SpeakEnd) => {
        if (gone) return;
        settle();
        opts.onEnd?.(why);
      },
    };
    const timer = setTimeout(entry.go, AFTER_REACTION_MAX_MS);
    queued = entry;
    currentText = text; // 같은 듣기 버튼을 다시 누르면 멈춰요
    return;
  }
  speakNow(text, opts);
}

function speakNow(text: string, { language: asked, rate = 0.92, voice: picked, onEnd, reaction = false }: SpeakOpts) {
  const { voice, pitch } = voiceParts(picked);
  const spoken = speechLanguageOf(text, asked);
  const language = engineLanguageOf(spoken);
  soundEpoch += 1;
  const busy = current != null;
  if (busy) {
    current?.('replaced');
    void Tts.stop();
  }
  let ended = false;
  const end = (why: SpeakEnd) => {
    if (ended) return;
    ended = true;
    if (current === end) {
      current = null;
      reacting = false;
    }
    onEnd?.(why);
    // 리액션이 끝나면 기다리던 줄을 읽어요 (한 틱 뒤 — 이 리액션을 밀어낸 새 줄이 자리 잡은 다음)
    if (reaction && queued) {
      const next = queued;
      setTimeout(next.go, 0);
    }
  };
  current = end;
  reacting = reaction;
  if (reaction) reactionText = text;
  currentText = text;
  const send = (withVoice = usableVoice(voice)) => {
    if (ended) return; // 기다리는 사이 멈췄거나 다른 줄이 끼어들었어요
    let dropped = false; // 이 목소리를 버리고 기본 목소리로 다시 보냈어요 — 이 줄의 늦은 소식은 무시
    Tts.speak(voiceTextOf(speakableOf(text, spoken)), {
      language,
      rate,
      // 안드로이드는 높낮이가 엔진에 남아요 (안 보내면 앞 줄 높낮이 그대로) — 늘 보내요. 아이폰은 높낮이를 바꾸면 소리가 깨져서 안 보내요
      ...(Platform.OS === 'android' ? { pitch } : null),
      voice: withVoice,
      onDone: () => void (!dropped && end('done')),
      onStopped: () => void (!dropped && end('stopped')),
      onError: () => {
        if (dropped) return;
        // 정한 목소리로 오류가 나면 그 목소리를 빼고 기본 목소리(언어만)로 한 번 더
        if (withVoice && !ended) {
          dropped = true;
          badVoices.add(withVoice);
          forgetCast(withVoice);
          setTimeout(() => send(undefined), AFTER_STOP_MS);
          return;
        }
        end('error');
      },
    });
  };
  if (busy) setTimeout(send, AFTER_STOP_MS);
  else send();
}

/**
 * 오류가 난 기기 목소리 (앱을 켠 동안 기억해요) — 다음부터 그 목소리를 고르지 않고 기본 목소리로 읽어요.
 * 안드로이드는 애초에 목소리를 이름으로 고르지 않아요 (아래 androidVoiceOf). 이건 아이폰 · 웹에서 고른 목소리가 오류 날 때의 안전장치예요.
 */
const badVoices = new Set<string>();
const usableVoice = (voice?: string) => (voice && !badVoices.has(voice) ? voice : undefined);

/** 낱말 카드 앞면의 괄호 읽기 '食べる (たべる)' (data/ja/tasks faceOf) — 그대로 보내면 기기 음성이 같은 말을 두 번 읽어요 */
const PAREN_READING = /([\u3005\u3400-\u9fff\u30a0-\u30ff][\u3005\u3040-\u30ff\u3400-\u9fff]*)\s*[(\uff08][\u3040-\u30ff\s]+[)\uff09]/g;

/**
 * 기기 음성에 보낼 글: 《읽기》 · 괄호 읽기 · 일본어 띄어쓰기를 빼고, 기기 음성이 다른 말로 읽는 일본어 글은 가나로 (data/ja/say-fix · '暇' 를 'か' 로 읽던 것)
 */
/** 읽어 줄 때 표를 찾는 글 (《읽기》 · 괄호 읽기 · 일본어 띄어쓰기를 뺀 것) — data/ja/say-* 표의 키 */
export const voicePlainOf = (text: string) => forVoice(text.replace(/《[^》]*》/g, '').replace(PAREN_READING, '$1'));

export function voiceTextOf(text: string) {
  // 화면에 보이는 읽기 그대로 (空いて → あいて · 기기가 한자 읽기를 스스로 고르면 화면과 다른 소리가 났어요 · 2026-12-10)
  // 손으로 정한 읽기(JA_SAY · 키는 한자 모양)가 먼저 — 그다음 화면 읽기대로 가나로
  const plain = voicePlainOf(text);
  if (JA_SAY[plain]) return JA_SAY[plain].replace(/[’‘]/g, "'");
  const lv34 = lv34Reading(plain);
  if (lv34) return lv34;
  // 교재 문장은 교재 읽기 그대로 (문장마다 · data/ja/say-table)
  const book = bookReading(plain);
  if (book) return book.replace(/[’‘]/g, "'");
  // 읽기가 데이터에 없는 글(AI 대화 대본 답 · 낱말 조각)은 확인한 가나 표 (data/ja/say-more)
  if (JA_SAY_MORE[plain]) return JA_SAY_MORE[plain];
  // 문제 조각 · 낱말 카드: 교재 문장 어절의 읽기 (조각은 그때그때 섞여 나와 표로 다 못 적어요)
  if (/[㐀-鿿々]/.test(plain) && !text.includes('《')) {
    const word = wordReadingOf(text.replace(PAREN_READING, '$1'));
    if (word) return forVoice(word);
  }
  const t = forVoice(voiceReading(text.replace(PAREN_READING, '$1')).replace(/《[^》]*》/g, ''));
  return (JA_SAY[t] ?? t).replace(/[’‘]/g, "'");
}

/**
 * 일본어 Lv.3 · 4 글 (요미가나 없는 교재 고급) → 문장마다 확인한 가나 읽기 (data/ja/say-lv34).
 * 화면에 읽기가 없어 기기가 한자 읽기를 스스로 골랐어요 — 褐毛和種 · 鍵垢 · 真顔 처럼 잘못 읽기 쉬운 말이 많아요 (사용자 요청 2026-12-11).
 * 토론 답 칸처럼 앱이 이어 붙인 글('まず、' + 근거)도 있어 글 안의 표 문장을 긴 것부터 바꿔요. 한자가 하나라도 남으면 쓰지 않아요.
 */
/** 교재 문장 읽기: 글 전체 → 없으면 문장마다 (한 문장이라도 없으면 쓰지 않아요) */
function bookReading(plain: string) {
  if (!/[㐀-鿿々]/.test(plain)) return null;
  const whole = lessonReadingOf(plain);
  if (whole) return whole;
  const parts = plain.match(/[^。？！?!]+[。？！?!]*/g);
  if (!parts || parts.length < 2) return null;
  const read = parts.map((p) => (/[㐀-鿿々]/.test(p) ? lessonReadingOf(p) : p));
  return read.every((r): r is string => r != null) ? read.join('') : null;
}

let lv34Keys: string[] | null = null;
function lv34Reading(plain: string) {
  if (!/[㐀-鿿々]/.test(plain)) return null;
  lv34Keys ??= Object.keys(JA_SAY_LV34).sort((a, b) => b.length - a.length);
  let out = plain;
  for (const k of lv34Keys) if (out.includes(k)) out = out.split(k).join(JA_SAY_LV34[k]);
  return out !== plain && !/[㐀-鿿々]/.test(out) ? out : null;
}

/**
 * ms 뒤에 읽어요 — 그사이 멈췄거나(stopSpeaking: 다음 문제로 · 그만하기 · 마이크 켜기) 다른 줄을 읽기 시작했으면(듣기 단추) 읽지 않아요.
 * 틀린 뒤 정답 문장을 조금 늦게 읽는 곳이 써요: 바로 [다음]을 누르면 앞 문제 문장이 새 문제 위에서 읽혔고,
 * 그사이 [정답 듣기]를 누르면 늦게 온 읽기가 같은 글 = 멈춤으로 그 소리를 끊었어요 (점검 2026-12-09).
 */
export function speakLater(run: () => void, ms: number) {
  const at = soundEpoch;
  return setTimeout(() => {
    if (soundEpoch === at) run();
  }, ms);
}

/** 읽던 것 멈추기 (읽는 게 없으면 아무것도 안 보내요) */
export function stopSpeaking() {
  soundEpoch += 1;
  queued?.drop('cancelled');
  if (!current) return;
  current('cancelled');
  void Tts.stop();
}

/** 리액션 한마디만 멈춰요 (text 를 주면 그 말일 때만 · 리액션이 아닌 줄을 읽는 중이면 그대로 · 리액션 뒤에 기다리던 줄은 바로 읽어요) */
export function stopReaction(text?: string) {
  if (!current || !reacting || (text !== undefined && reactionText !== text)) return;
  current('cancelled');
  void Tts.stop();
}

/**
 * 여러 줄을 차례로 읽어요. onLine(i): 이제 i 번째 줄 · onFinish(): 다 읽었거나 멈췄을 때 (한 번만).
 * 돌려주는 함수를 부르면 멈춰요. 저절로 끊긴 줄은 한 번 더 읽고, 오류 난 줄은 건너뛰어요.
 * 다른 소리가 끼어들거나(듣기 단추 등) stopSpeaking() 이 불리면 거기서 끝나요.
 * voice(줄): 줄마다 읽을 기기 목소리 — 줄마다 누르는 듣기 단추와 같은 목소리로 (전엔 기기 기본 목소리라 전체 듣기만 목소리가 달랐어요 · 2026-12-09)
 */
export function readLines(
  lines: string[],
  { rate = 0.92, gapMs = 250, voice, onLine, onFinish }: { rate?: number | (() => number); gapMs?: number; voice?: (line: string) => string | undefined; onLine?: (i: number) => void; onFinish?: () => void },
) {
  let alive = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (!alive) return;
    alive = false;
    clearTimeout(timer);
    onFinish?.();
  };
  const step = (i: number, retried: boolean) => {
    if (!alive) return;
    if (i >= lines.length) {
      finish();
      return;
    }
    onLine?.(i);
    speak(lines[i], {
      rate: typeof rate === 'function' ? rate() : rate,
      voice: voice?.(lines[i]),
      onEnd: (why) => {
        if (!alive) return;
        if (why === 'cancelled' || why === 'replaced') return finish();
        const again = why === 'stopped' && !retried;
        timer = setTimeout(() => step(again ? i : i + 1, again), gapMs);
      },
    });
  };
  step(0, false);
  return () => {
    if (!alive) return;
    finish();
    stopSpeaking();
  };
}

/* ───────── 말하는 사람마다 다른 목소리 (기기 음성 중에서 골라요) ───────── */

/** 나(학습자)의 말을 읽을 때 who 자리에 넣어요 — 상대 인물과 다른 목소리 */
export const ME = '@me';

type Voice = { id: string; name: string; lang: string; enhanced: boolean };
/** 사람마다 정해 둔 기기 목소리 (이름 · 나라 말) — 기기에 없으면 성별로 골라요 */
export type VoicePick = { name: string; lang: string };
/** 사람 이름(성별)을 아는 목소리 — 인물마다 고를 때 먼저 써요 */
let voices: Voice[] | null = null;
/**
 * 기기의 모든 목소리. 그 언어 목소리가 기기에 있는지 보고(voiceMissing),
 * 사람 이름 목소리가 없는 언어(안드로이드 구글 'ja-jp-x-…' · 삼성 엔진 목소리 등)는 여기서 골라요.
 */
let allVoices: Voice[] | null = null;
let loading = false;
/** 음성 목록을 받는 중이면 그 약속 (다 받으면 끝나요) */
let pending: Promise<void> | null = null;

/**
 * 기기 음성 목록을 한 번 받아 둬요 (웹은 처음엔 비어 있을 때가 있어서, 비었으면 다음에 다시 받아요).
 * 인물 목소리는 사람 이름 목소리부터 — 맥 · 아이폰의 장난 목소리(Bells · Zarvox …)는 빼요.
 */
export function warmVoices() {
  if (allVoices || loading) return;
  // 테스트 · 음성 목록을 못 주는 환경에선 건너뛰어요 (기본 음성 + 높낮이로 구분)
  if (typeof Tts.getAvailableVoicesAsync !== 'function') return;
  loading = true;
  pending = Tts.getAvailableVoicesAsync()
    .then((list) => {
      const all = list
        // 기계 · 장난 목소리는 처음부터 빼요 — 어떤 인물 · 어떤 언어로도 골라지지 않게 (ROBOTIC)
        .filter((v) => v.identifier && v.language && !isRoboticVoice(v.name, v.identifier))
        .map((v) => ({ id: v.identifier, name: v.name, lang: v.language.replace('_', '-'), enhanced: v.quality === Tts.VoiceQuality.Enhanced }));
      allVoices = all.length ? all : null;
      const named = all.filter((v) => FEMALE.test(v.name) || MALE.test(v.name));
      voices = named.length ? named : null;
    })
    .catch(() => undefined)
    .finally(() => {
      loading = false;
      pending = null;
    });
}

/**
 * 기기 음성 목록을 받았는데 이 언어 목소리가 하나도 없으면 true.
 * 그대로 읽으면 기기가 폰 기본 언어(한국어) 목소리로 읽어요. 목록을 아직 못 받았거나 못 주는 기기는 false (그냥 읽어요).
 */
export function voiceMissing(language: string) {
  if (!allVoices) return false;
  const base = baseOf(language);
  return !allVoices.some((v) => baseOf(v.lang) === base);
}

const LANG_KO: Record<string, string> = { ja: '일본어', en: '영어', ko: '한국어' };
/** 없다고 알린 언어 (앱을 켠 동안 한 번만 알려요) */
const toldMissing = new Set<string>();

/** '이 폰에 일본어 음성이 없어요' — 안드로이드는 [설정] 으로 텍스트 음성 변환(엔진 · 언어 받기)을 열어요 */
function tellVoiceMissing(language: string) {
  const base = baseOf(language);
  if (toldMissing.has(base)) return;
  toldMissing.add(base);
  try {
    // 토스트(화면 부품)는 쓸 때 불러와요 — 읽어 주기 테스트 · 앱 켜기에 화면 부품을 끌어오지 않게
    const { showWarnToast } = require('@/components/ui/toast') as typeof import('@/components/ui/toast');
    showWarnToast(`이 폰에 ${LANG_KO[base] ?? '이 언어'} 음성이 없어요`, Platform.OS === 'android' ? { label: '설정', onPress: openVoiceSettings } : undefined);
  } catch {
    // 알림을 못 띄워도 읽기는 건너뛰어요 (다른 언어 목소리로 읽지 않게)
  }
}

/** 안드로이드 '텍스트 음성 변환' 설정 — 못 열면 앱 설정 */
const openVoiceSettings = () => {
  Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings().catch(() => undefined));
};

// 설정에서 음성을 받고 돌아오면 목록을 다시 받아요 (없다고 알린 적이 있을 때만)
AppState.addEventListener?.('change', (state) => {
  if (state !== 'active' || !toldMissing.size || loading) return;
  toldMissing.clear();
  allVoices = null;
  voices = null;
  warmVoices();
});

/** 테스트에서만: 음성 목록 · 정한 목소리 · 알림 기록을 지워요 */
export function resetVoicesForTest() {
  allVoices = null;
  voices = null;
  loading = false;
  pending = null;
  cast.clear();
  toldMissing.clear();
  badVoices.clear();
}

/** 음성 목록을 기다리는 최대 시간 (ms) — 이보다 늦으면 기본 음성으로 읽어요 */
const VOICES_WAIT_MS = 800;

/**
 * 인물 목소리로 읽기 전에 기기 음성 목록을 받을 때까지 잠깐 기다려요.
 * 앱을 막 열고 바로 읽으면 목록이 아직 없어서 기본 음성(여자 목소리)으로 읽었어요 — Logan 이 여자 목소리로 나오던 것 (2026-12-03)
 */
export function afterVoices(run: () => void) {
  warmVoices();
  if (allVoices || !pending) {
    run();
    return;
  }
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    run();
  };
  void pending.then(go);
  setTimeout(go, VOICES_WAIT_MS);
}

/** 안드로이드 구글 목소리는 'en-us-x-iob-local' 처럼 부호 이름 — 일본어는 htm · jab 여자, jac · jad 남자 */
const FEMALE = /samantha|karen|moira|tessa|victoria|allison|ava\b|susan|zoe|nicky|serena|fiona|kate|martha|stephanie|catherine|female|google us english|kyoko|o-ren|yuna|sora|-x-(iob|iog|sfg|tpc|tpf|gba|gbc|gbg|aua|auc|htm|jab)-/i;
const MALE = /\balex\b|daniel|fred|\btom\b|aaron|arthur|evan|nathan|oliver|rishi|gordon|\bmale\b|otoya|hattori|minsu|-x-(iol|iom|tpd|gbb|gbd|rjs|aub|aud|jac|jad)-/i;
/** 인터넷이 있어야 읽는 안드로이드 목소리 — 기기 안 목소리(-local)가 있으면 안 써요 (인터넷이 없으면 소리가 안 나요) */
const NETWORK = /-network$/i;
/** 남자 일본어 목소리 이름 (iOS · Android · 웹) */
const JA_MALE = /^(Otoya|Hattori|Ichiro|Keita)\b/i;
/**
 * 발음이 애매한 기계 목소리 — 절대 고르지 않아요 (사용자 결정 2026-12-10).
 * 애플 Eloquence(Eddy · Flo · Grandma · Grandpa · Reed · Rocko · Sandy · Shelley)는 끝 낱말을 늘이거나 끊어 읽어요
 * ('Here's your vegetarian meal.' 이 'meal ai' 로 · 승무원 Aiden 이 Reed 였어요). 맥 · 웹의 옛 장난 목소리(Fred · Albert · Zarvox …)도 같아요.
 * 보통 목소리만 써요 — 영어 인물은 Samantha · Daniel 두 목소리 (components/lesson/voice), 일본어는 Kyoko.
 */
const ROBOTIC_NAME =
  /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Fred|Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Junior|Kathy|Organ|Pipe Organ|Princess|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
const ROBOTIC_ID = /com\.apple\.eloquence\./i;
export const isRoboticVoice = (name: string, id = '') => ROBOTIC_NAME.test(name.trim()) || ROBOTIC_ID.test(id);
const genderOf = (v: Voice) => (FEMALE.test(v.name) ? 'f' : 'm');

/*
 * 안드로이드: 기기 목소리를 이름으로 고르지 않아요 — 모든 폰에 다 있는 건 '그 언어 기본 목소리' 하나뿐이에요.
 * 폰마다 음성 엔진(구글 · 삼성 …)과 받아 둔 목소리가 달라서, 이름으로 고른 목소리는 어떤 폰에선 없거나 받는 중이라 소리가 안 났어요
 * (테스트 앱 2026-12-10). 그래서 언어만 보내고, 남자 인물은 높낮이를 낮춰 구분해요 (안드로이드는 높낮이를 바꿔도 깨지지 않아요).
 * voiceFor 가 돌려주는 '@pitch:0.9' 같은 값은 speakNow 가 높낮이로 바꿔요 — 화면 · 리스닝 룸 · 이어 읽기는 목소리 값 그대로 넘기면 돼요.
 * 아이폰 · 웹은 기기 목록에 설치된 목소리만 나와서 이름으로 골라도 늘 있어요 (Samantha · Daniel · Kyoko …).
 */
const PITCH_TAG = '@pitch:';
/** 안드로이드 남자 인물 높낮이 (여자 · 나 · 기본 읽기는 기본 1). 많이 낮추면 기계음처럼 들려서 조금만 (0.82 → 0.9 · 2026-12-10 점검) */
export const ANDROID_MALE_PITCH = 0.9;
const androidVoiceOf = (base: string, gender?: 'f' | 'm') => (gender === 'm' && base !== 'ja' ? `${PITCH_TAG}${ANDROID_MALE_PITCH}` : undefined);
/** 목소리 값 → 기기 목소리 id · 높낮이 */
const voiceParts = (v?: string) => (v?.startsWith(PITCH_TAG) ? { voice: undefined, pitch: Number(v.slice(PITCH_TAG.length)) || 1 } : { voice: v, pitch: 1 });

/** 이미 정한 목소리: `${언어}:${사람}` → 음성 id */
const cast = new Map<string, string>();
/** 안 되는 목소리를 정해 둔 사람은 다음에 다시 골라요 */
function forgetCast(id: string) {
  for (const [k, v] of cast) if (v === id) cast.delete(k);
}

/**
 * 사람마다 목소리 하나를 정해 계속 같은 목소리로 읽어요. 나(ME)와 인물들은 서로 겹치지 않게 골라요.
 * gender 를 주면 그 성별 목소리부터 (없으면 아무거나). 기기에 쓸 만한 음성이 없으면 undefined → 기본 음성 + 높낮이로 구분.
 */
export function voiceFor(who: string, language: string, gender?: 'f' | 'm', prefer?: VoicePick) {
  if (Platform.OS === 'android') return androidVoiceOf(baseOf(language), gender);
  warmVoices();
  if (!allVoices) return undefined;
  const key = `${language}:${who}`;
  const had = cast.get(key);
  if (had) return had;
  const base = baseOf(language);
  const named = (voices ?? []).filter((v) => !badVoices.has(v.id));
  // 정해 둔 목소리가 기기에 있으면 그걸로 (다른 사람과 같은 목소리여도 높낮이로 구분해요)
  if (prefer && baseOf(prefer.lang) === base) {
    const name = prefer.name.toLowerCase();
    const hits = named.filter((v) => v.name.toLowerCase().startsWith(name) && v.lang.startsWith(base));
    const pick = hits.find((v) => v.lang === prefer.lang && v.enhanced) ?? hits.find((v) => v.lang === prefer.lang) ?? hits[0];
    if (pick) {
      cast.set(key, pick.id);
      return pick.id;
    }
  }
  // 기계 목소리(Eloquence · 장난 목소리)는 목록을 받을 때 이미 뺐어요 (isRoboticVoice)
  const inLang = (v: Voice) => v.lang.startsWith(base);
  // 사람 이름 목소리가 없는 언어는 그 언어의 기기 목소리 아무거나 (안드로이드 일본어 · 삼성 엔진) — 전엔 목소리 없이 보내서 폰 기본 언어(한국어)로 읽었어요 (2026-12-08)
  const namedPool = named.filter(inLang);
  const langPool = namedPool.length ? namedPool : allVoices.filter((v) => inLang(v) && !badVoices.has(v.id));
  const local = langPool.filter((v) => !NETWORK.test(v.name));
  // 같은 언어 · 고음질 · 그 나라 말(en-US) 먼저
  const pool = (local.length ? local : langPool).sort(
    (a, b) => Number(b.enhanced) - Number(a.enhanced) || Number(b.lang === language) - Number(a.lang === language) || a.name.localeCompare(b.name),
  );
  if (!pool.length) return undefined;
  const used = new Set([...cast].filter(([k]) => k.startsWith(`${language}:`)).map(([, id]) => id));
  const free = pool.filter((v) => !used.has(v.id));
  const fit = (list: Voice[]) => (gender ? list.filter((v) => genderOf(v) === gender) : list);
  // 일본어는 여자 목소리만 (사용자 결정) — Kyoko 가 없는 기기에서 남자 목소리(Otoya · Hattori …)로 넘어가지 않게, 성별이 '여자'로 정해졌으면 남자로 알려진 목소리는 빼요 (점검 2026-12-05)
  const notMale = (list: Voice[]) => (base === 'ja' && gender === 'f' ? list.filter((v) => !JA_MALE.test(v.name) && genderOf(v) !== 'm') : list);
  const pick = fit(free)[0] ?? notMale(free)[0] ?? fit(pool)[0] ?? notMale(pool)[0] ?? pool[0];
  cast.set(key, pick.id);
  return pick.id;
}
