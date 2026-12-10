import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { ExpoSpeechRecognitionModuleType, SetCategoryOptions } from 'expo-speech-recognition/build/ExpoSpeechRecognitionModule.types';
import { isJaText, speechLocale } from '@/lib/study-lang';
import { stopReaction } from '@/lib/tts';

/** 듣는 동안 아이폰 소리 설정: 녹음 + 재생 · 스피커로 · 보통 모드 (measurement 아님) */
const IOS_MIC_CATEGORY: SetCategoryOptions = { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth'], mode: 'default' };
/** 마이크를 끈 뒤: 앱 시작 때 소리 설정으로 돌려요 (app/_layout — 무음 모드에서도 · 다른 앱 소리와 함께) */
const restorePlayback = () => {
  if (Platform.OS !== 'ios') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { setAudioModeAsync } = require('expo-audio') as typeof import('expo-audio');
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  } catch {
    // 소리 설정을 못 돌려도 듣기 · 읽기는 그대로
  }
};
/** 듣기가 끝나고 잠깐 뒤 (곧바로 다시 듣기 시작하면 취소) — 다시 켜는 마이크와 소리 설정이 엇갈리지 않게 */
let restoreTimer: ReturnType<typeof setTimeout> | null = null;
const cancelRestore = () => {
  if (restoreTimer) clearTimeout(restoreTimer);
  restoreTimer = null;
};
const restoreSoon = (idle: () => boolean) => {
  cancelRestore();
  restoreTimer = setTimeout(() => {
    restoreTimer = null;
    if (idle()) restorePlayback();
  }, 300);
};


/*
 * 말하기(음성 인식) 한 곳에 모으기.
 * - 폰: expo-speech-recognition (애플 · 구글의 기기 음성 인식). Expo Go 에는 없는 모듈이라
 *   우리 앱 전용 테스트 앱(개발 빌드)에서만 돌아가요.
 * - 웹: 브라우저 음성 인식 (크롬 · 사파리).
 * 말하기가 안 되면 available 이 false 가 되고, 화면은 왜 안 되는지 · 어떻게 고치는지 안내하고 단어 카드로 풀게 해요.
 */
/** 들린 말을 조각으로 보내는 엔진 (웹 · 안드로이드) — 아이폰은 매번 지금까지 전체를 보내요 */
const SENDS_PIECES_OS = ['web', 'android'];
let Speech: ExpoSpeechRecognitionModuleType | null = null;
try {
  // Expo Go 처럼 모듈이 없는 곳에서는 여기서 오류가 나요 → 말하기 없이 진행
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Speech = require('expo-speech-recognition').ExpoSpeechRecognitionModule;
} catch {
  Speech = null;
}

/** 인식 엔진이 지금 쓸 수 있는지 (iOS: 받아쓰기가 켜져 있는지 · Android: Google 음성 인식이 있는지) */
const checkEngine = () => {
  try {
    return Speech?.isRecognitionAvailable() ?? false;
  } catch {
    return false;
  }
};
let engineReady = checkEngine();

/*
 * 켜 보니 안 되는 경우. 최대한 막지 않게 오류마다 다르게 해요.
 * - language-not-supported: 이 기기 인식 엔진이 그 언어(영어 · 일본어)를 몰라요 → 그 언어만 말하기를 꺼요 (다른 언어는 그대로)
 * - service-not-allowed: iOS 는 '받아쓰기(Siri)'가 꺼졌거나 언어 파일을 받는 중, Android 는 Google 앱 권한 문제 → 설정에서 고칠 수 있으니 안내만 해요
 * - audio-capture: 다른 앱(통화 · 녹음)이 마이크를 잡고 있을 때도 나요 → 안내만 하고,
 *   들린 말 없이 MAX_MIC_FAILS 번 이어서 나면 이 기기는 마이크가 안 되는 걸로 보고 말하기를 꺼요
 * 사용자가 다른 앱(설정 등)에 갔다가 돌아오면 recheck() 로 다시 확인하고 꺼 둔 기록을 지워요 → 고치고 오면 바로 돼요.
 */
export const MAX_MIC_FAILS = 3;
/** 엔진이 없을 때 다시 확인하는 간격 */
export const ENGINE_POLL_MS = 5000;
const unsupportedLangs = new Set<string>();
let micFails = 0;

/** 이 언어로 말하기가 안 되는 까닭 (되면 null) */
const offReason = (lang: string): SpeechProblem | null => {
  if (!Speech) return 'unavailable';
  if (!engineReady) return 'no-engine';
  if (micFails >= MAX_MIC_FAILS) return 'unavailable';
  if (unsupportedLangs.has(lang)) return 'no-language';
  return null;
};

/** 다른 앱에서 돌아왔을 때: 엔진을 다시 확인하고, 꺼 둔 기록을 지워 다시 시도하게 해요 */
const recheck = () => {
  engineReady = checkEngine();
  unsupportedLangs.clear();
  micFails = 0;
};

/** 테스트에서만: 테스트마다 '이 기기에서 안 됨' 기록을 지워요 */
export const resetDeviceUnsupportedForTest = recheck;

/** 다른 앱에서 돌아오면 사라지는 안내 (고치고 왔을 수 있어요). denied 는 권한을 다시 확인해서 지워요 */
const CLEARS_ON_RETURN: SpeechProblem[] = ['unavailable', 'no-engine', 'no-language', 'service-off', 'mic-busy'];

/** 말하다 이만큼 조용하면 '한 번 말했다'고 보고 채점해요 (듣기는 계속) */
export const PAUSE_MS = 1500;
/** 듣는 중인데 이만큼 아무 소식이 없으면 멈춘 걸로 보고 다시 켜요 (사파리가 가끔 소리 없이 멈춰요) */
export const STUCK_MS = 10000;
/** 멈춘(stop) 뒤 '끝' 신호를 기다리는 최대 시간 — 넘으면 우리가 끝내요 */
export const END_WAIT_MS = 1500;
/** 10초 안에 이만큼 넘게 저절로 끝나면 뭔가 고장 — 다시 켜기를 그만둬요 */
export const MAX_RESTARTS = 8;

/*
 * 알려진 문제와 대응 (docs/frontend/speech-test-plan.md 에 자세히)
 * - 사파리 '계속 듣기(continuous)'는 첫 문장 뒤 결과가 멈추거나 같은 말을 되풀이해요 → 웹은 한 문장씩 듣고 끝나면 다시 켜요
 * - 사파리는 말을 조각으로 보내요 → 끝난 조각을 모아 이어 붙이고, 되풀이한 조각은 버려요
 * - 끝나지 않은 채 또 켜면 더 이상 안 들어요 → 새로 켜기 전에 이전 듣기를 완전히 끝내요
 * - 소리 없이 멈춤 → STUCK_MS 동안 소식이 없으면 다시 켜요
 * - 앱이 뒤로 가거나 전화가 오면 → 듣기를 멈춰요
 */
export type SpeechProblem =
  | 'unavailable' // 이 앱 · 기기에서 말하기를 못 써요
  | 'no-engine' // 인식 엔진이 없거나 꺼져 있어요 (iOS 받아쓰기 꺼짐 · Android Google 앱 없음)
  | 'no-language' // 엔진이 이 언어를 몰라요
  | 'denied' // 마이크 · 음성 인식 권한을 안 줬어요 → 설정 열기
  | 'service-off' // 엔진 쪽에서 막았어요 (iOS 받아쓰기 꺼짐 · Android Google 앱 마이크 권한)
  | 'mic-busy' // 다른 앱이 마이크를 쓰고 있어요
  | 'no-speech'
  | 'network'
  | 'interrupted'
  | 'other';

type Handlers = {
  /** 말하는 동안 계속: 버튼을 누른 뒤 들린 말 전체. alternatives: 폰 음성 인식이 함께 준 '다르게 들었을 수도 있는' 후보들 */
  onText: (text: string, alternatives?: string[]) => void;
  /** 말하다 잠깐 멈췄을 때 (채점용) */
  onPause?: (text: string) => void;
  /** 사용자가 멈추거나 문제가 끝나 듣기가 완전히 끝났을 때 */
  onEnd?: (text: string) => void;
  /**
   * 말하기가 안 될 때 (모듈 없음 · 마이크 거절 · 마이크를 못 켬 등). 누를 때마다 알려 줘요.
   * 안내 줄이 없는 화면은 여기서 토스트를 띄워요 — 안 그러면 마이크를 눌러도 아무 일도 없는 것처럼 보여요.
   */
  onProblem?: (problem: SpeechProblem) => void;
};

/**
 * 말해서 맞추기.
 * - start() 하면 사용자가 stop() 할 때까지 계속 들어요. 폰 · 브라우저가 스스로 듣기를 끝내도 조용히 다시 켜요.
 * - 새로 켜기 전에 이전 듣기를 완전히 끝내요 (끝나지 않은 채 또 켜면 브라우저가 더 이상 안 들어요).
 */
/** 지금 마이크로 듣는 화면 수 — 리액션 한마디(lesson/react-voice)가 듣는 중에 소리 내 답으로 들어가지 않게 */
let micOn = 0;
export const isMicOn = () => micOn > 0;

export function useSpeech({ onText, onPause, onEnd, onProblem }: Handlers) {
  const [listening, setListening] = useState(false);
  useEffect(() => {
    if (!listening) return;
    micOn += 1;
    return () => {
      micOn -= 1;
    };
  }, [listening]);
  const [problem, setProblem] = useState<SpeechProblem | null>(() => offReason(speechLocale()));
  const [available, setAvailable] = useState(problem === null);
  const handlers = useRef<Handlers>({ onText, onPause, onEnd, onProblem });
  const lang = useRef(speechLocale()); // 지금 듣는 언어
  const want = useRef(false); // 사용자가 듣기를 켜 둔 상태
  const active = useRef(false); // 음성 인식이 실제로 도는 중
  const ended = useRef<(() => void) | null>(null);
  const hints = useRef<string[]>([]);
  // 들린 말 = 이전 듣기들에서 모은 말(prefix) + 이번 듣기의 말
  const prefix = useRef('');
  const committed = useRef(''); // 웹: 이번 듣기에서 끝난 조각들
  const full = useRef('');
  const pause = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stuck = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restarts = useRef<number[]>([]);
  // 듣기를 멈추지 않는 오류(인터넷 등)는 바로 알리지 않고 기억만 해요 → 다시 켜기를 그만둘 때 이 까닭으로 알려요
  const heldProblem = useRef<SpeechProblem | null>(null);
  /** stop() 뒤 '끝' 신호를 기다리는 시계 · 신호가 늦어 우리가 먼저 끝냈는지 */
  const endGuard = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forcedEnd = useRef(false);

  /** 소식이 올 때마다 '멈춤 감시' 시계를 다시 맞춰요 */
  const watch = () => {
    if (stuck.current) clearTimeout(stuck.current);
    stuck.current = setTimeout(() => {
      if (want.current && active.current) Speech?.abort(); // end → 다시 켜기
    }, STUCK_MS);
  };
  const report = (p: SpeechProblem) => {
    setProblem(p);
    handlers.current.onProblem?.(p);
  };
  const clearTimers = () => {
    if (pause.current) clearTimeout(pause.current);
    if (stuck.current) clearTimeout(stuck.current);
  };

  useEffect(() => {
    handlers.current = { onText, onPause, onEnd, onProblem };
  });

  // 엔진이 없을 때(iOS 는 인터넷이 끊겨도 그래요): 앱을 나가지 않고 고칠 수도 있으니 잠깐마다 다시 확인해요
  useEffect(() => {
    if (problem !== 'no-engine') return;
    const t = setInterval(() => {
      if (!checkEngine()) return;
      engineReady = true;
      setAvailable(offReason(lang.current) === null);
      setProblem(offReason(lang.current));
    }, ENGINE_POLL_MS);
    return () => clearInterval(t);
  }, [problem]);

  const run = () => {
    cancelRestore();
    if (!Speech) return;
    committed.current = '';
    // 웹(특히 사파리)은 continuous 가 고장 나기 쉬워서 한 문장씩 듣고, 끝나면 우리가 다시 켜요
    // 아이폰: 마이크 라이브러리 기본값은 'measurement' 모드라 듣는 동안 · 들은 뒤에 앱이 읽어 주는 소리(카드 소리 · 문장 읽기)가 아주 작아져요 → 보통 모드로 (2026-12-07)
    Speech.start({ lang: lang.current, interimResults: true, continuous: Platform.OS !== 'web', addsPunctuation: false, contextualStrings: hints.current, maxAlternatives: Platform.OS === 'web' ? 1 : 3, iosCategory: IOS_MIC_CATEGORY });
    watch();
  };

  useEffect(() => {
    if (!Speech) return;
    const subs = [
      Speech.addListener('start', () => {
        active.current = true;
        setListening(true);
        watch();
      }),
      Speech.addListener('result', (e) => {
        const piece = (e.results[0]?.transcript ?? '').trim();
        let session = piece;
        // 이번 조각 앞에 붙은 말 (폰 후보들도 같은 앞말에 붙여요)
        let head = '';
        if (SENDS_PIECES_OS.includes(Platform.OS)) {
          // 웹 · 안드로이드는 말을 조각조각 보내요. 끝난 조각을 모아 두고 지금 조각을 뒤에 붙여요 (처음부터 다시 보내는 엔진은 그대로)
          // 안드로이드 13+ 계속 듣기는 잠깐 쉴 때마다 조각(segment)을 끝내고 다음 조각은 새로 시작해서 보내요 —
          // 아이폰처럼 '지금까지 전체'로 받으면 앞 조각이 사라져 끝 조각만 채점했어요 (폰마다 점검 2026-12-10)
          const c = committed.current;
          session = joinPiece(c, piece);
          if (session !== piece && session !== c) head = session.slice(0, session.length - piece.length).trim() || c;
          if (e.isFinal) committed.current = session;
        }
        full.current = `${prefix.current} ${session}`.trim();
        if (piece) {
          micFails = 0; // 말이 들렸어요 → 마이크는 괜찮아요
          heldProblem.current = null; // 잠깐의 문제는 지나갔어요
        }
        watch();
        // 폰: 후보가 여럿이면 함께 넘겨요 (웹은 후보를 섞어 보내서 쓰지 않아요)
        const alts = Platform.OS === 'web' ? [] : e.results.slice(1).map((r) => `${prefix.current} ${head} ${r.transcript}`.replace(/\s+/g, ' ').trim());
        handlers.current.onText(full.current, alts);
        if (pause.current) clearTimeout(pause.current);
        pause.current = setTimeout(() => handlers.current.onPause?.(full.current), PAUSE_MS);
      }),
      Speech.addListener('error', (e) => {
        // 조용했을 뿐 · 엔진이 아직 이전 듣기를 정리 중(busy) → 끝나면 조용히 다시 켜요
        if (e.error === 'aborted' || e.error === 'no-speech' || e.error === 'speech-timeout' || e.error === 'busy') return;
        if (e.error === 'language-not-supported') {
          // 이 기기는 이 언어를 못 알아들어요 → 이 언어만 끄고 단어 카드로
          want.current = false;
          unsupportedLangs.add(lang.current);
          setAvailable(false);
          report('no-language');
          return;
        }
        if (e.error === 'audio-capture') {
          want.current = false;
          micFails += 1;
          if (micFails >= MAX_MIC_FAILS) {
            // 들린 말 없이 계속 마이크를 못 켜요 → 이 기기는 마이크가 안 되는 걸로 보고 단어 카드로
            setAvailable(false);
            report('unavailable');
          } else report('mic-busy');
          return;
        }
        const fatal = ['not-allowed', 'service-not-allowed', 'interrupted'].includes(e.error);
        const p: SpeechProblem = e.error === 'not-allowed' ? 'denied' : e.error === 'service-not-allowed' ? 'service-off' : e.error === 'network' ? 'network' : e.error === 'interrupted' ? 'interrupted' : 'other';
        if (fatal) {
          want.current = false;
          report(p);
          return;
        }
        // 아직 듣는 중이에요 (끝나도 조용히 다시 켜요) → '다시 눌러요'를 띄우면 어긋나서, 그만둘 때까지 기억만 해요
        if (want.current) heldProblem.current = p;
        else report(p);
      }),
      Speech.addListener('end', () => {
        active.current = false;
        if (endGuard.current) clearTimeout(endGuard.current);
        endGuard.current = null;
        // 끝 신호가 늦어 우리가 이미 끝 처리를 했어요 (stop 안전장치) — 두 번 끝내지(보내지) 않아요
        if (forcedEnd.current) {
          forcedEnd.current = false;
          ended.current?.();
          ended.current = null;
          return;
        }
        ended.current?.();
        ended.current = null;
        if (!want.current) restoreSoon(() => !want.current && !active.current);
        if (want.current) {
          // 사용자가 끄지 않았는데 끝났어요 → 들린 말은 이어 가고 조용히 다시 켜요
          const now = Date.now();
          restarts.current = [...restarts.current.filter((t) => now - t < 10000), now];
          if (restarts.current.length <= MAX_RESTARTS) {
            prefix.current = full.current;
            setTimeout(() => want.current && !active.current && run(), 150);
            return;
          }
          want.current = false; // 너무 자주 끊겨요 → 그만두고 다시 눌러 달라고 해요 (까닭을 알면 그 까닭으로)
          report(heldProblem.current ?? 'other');
        }
        clearTimers();
        setListening(false);
        handlers.current.onEnd?.(full.current);
      }),
    ];
    // 앱이 뒤로 가면 듣기를 멈춰요 (마이크를 계속 잡고 있지 않게)
    // 다른 앱(설정 · 스토어)에 갔다가 돌아오면 다시 확인해요 → 고치고 왔으면 바로 말하기가 돼요
    let wasAway = false;
    const app = AppState.addEventListener('change', (st) => {
      if (st !== 'active' && want.current) {
        want.current = false;
        Speech?.stop();
      }
      if (st === 'background') wasAway = true;
      if (st !== 'active' || !wasAway) return; // 권한 창처럼 잠깐 가린 건(inactive) 다시 확인하지 않아요
      wasAway = false;
      recheck();
      const off = offReason(lang.current);
      setAvailable(off === null);
      setProblem((p) => off ?? (p && CLEARS_ON_RETURN.includes(p) ? null : p));
      // 마이크 권한은 설정에서 허용하고 왔는지 물어봐서 지워요
      Speech?.getPermissionsAsync()
        .then((r) => r.granted && setProblem((p) => (p === 'denied' ? null : p)))
        .catch(() => {});
    });
    return () => {
      want.current = false;
      subs.forEach((s) => s.remove());
      app?.remove();
      clearTimers();
      if (endGuard.current) clearTimeout(endGuard.current);
      Speech?.abort();
      // 듣는 중에 화면을 나가도 소리 설정을 돌려요 (위에서 듣기 끝 알림을 먼저 떼어서 'end' 로는 못 돌려요)
      restoreSoon(() => true);
    };
    // run · watch 는 ref 만 써서 처음 한 번만 연결해도 돼요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 이전 듣기가 남아 있으면 완전히 끝날 때까지 기다려요 (최대 0.8초) */
  const settle = () =>
    new Promise<void>((resolve) => {
      // stop 안전장치가 먼저 끝낸 뒤라면 그 듣기의 늦은 '끝' 신호를 잠깐 기다려요 — 새 듣기 중에 오면 새 듣기가 끝난 걸로 잘못 봐요
      if (forcedEnd.current && Speech) {
        ended.current = resolve;
        setTimeout(() => {
          forcedEnd.current = false;
          resolve();
        }, 800);
        return;
      }
      if (!active.current || !Speech) return resolve();
      ended.current = resolve;
      Speech.abort();
      setTimeout(resolve, 800);
    });

  /** hints: 이 문제의 낱말들 — 폰(애플 · 구글) 음성 인식이 이 낱말 쪽으로 더 잘 알아들어요 (웹은 무시) */
  const start = async (wordHints: string[] = []) => {
    // 리액션 한마디를 읽는 중이면 멈춰요 (그 소리가 내 답으로 들리지 않게)
    stopReaction();
    // 일본어 레슨(lessonja)이 정했거나, 들을 말(hints)이 일본어면(상황 맵 일본어 버전) 일본어로 들어요
    const nextLang = wordHints.some(isJaText) ? 'ja-JP' : speechLocale();
    const off = offReason(nextLang);
    if (!Speech || off) {
      setAvailable(false);
      return report(off ?? 'unavailable');
    }
    lang.current = nextLang;
    setAvailable(true);
    setProblem(null);
    want.current = false;
    // 지난 듣기의 안전장치 시계가 새 듣기를 끊지 않게
    if (endGuard.current) clearTimeout(endGuard.current);
    endGuard.current = null;
    await settle();
    const perm = await Speech.requestPermissionsAsync();
    if (!perm.granted) {
      report('denied');
      return;
    }
    hints.current = wordHints;
    // 늦은 '끝' 신호를 settle 에서 다 기다렸어요 — 표시가 남아 이번 듣기의 진짜 '끝'을 삼키지 않게
    forcedEnd.current = false;
    restarts.current = [];
    heldProblem.current = null;
    prefix.current = '';
    full.current = '';
    want.current = true;
    setListening(true);
    run();
  };

  /** 사용자가 멈춤 (또는 문제가 끝남) */
  const stop = () => {
    want.current = false;
    if (active.current) {
      Speech?.stop();
      // 안드로이드 연속 듣기는 끈 뒤 '끝' 신호가 안 올 때가 있어요 → 들린 말이 보내지지 않고 '듣는 중'으로 멈췄어요
      // (테스트 앱 2026-12-10 AI 미션 대화 무기한 로딩). END_WAIT_MS 안에 안 오면 끊고 우리가 끝내요.
      if (endGuard.current) clearTimeout(endGuard.current);
      endGuard.current = setTimeout(() => {
        endGuard.current = null;
        if (!active.current) return;
        forcedEnd.current = true;
        active.current = false;
        Speech?.abort();
        clearTimers();
        setListening(false);
        restoreSoon(() => !want.current && !active.current);
        handlers.current.onEnd?.(full.current);
      }, END_WAIT_MS);
    } else if (listening) {
      setListening(false);
      handlers.current.onEnd?.(full.current);
    }
  };

  return { listening, problem, start, stop, available };
}

/** 문제 화면 아래에 띄울 짧은 안내 — 플랫폼마다 고치는 곳이 달라요 (스토리북이 폰 문구를 보려고 os 를 받아요) */
const IOS_DICTATION = '설정 › 일반 › 키보드에서 받아쓰기를 켜면 말로 풀 수 있어요';
export const speechProblemTexts = (os: typeof Platform.OS): Record<SpeechProblem, string> => {
  const pick = (ios: string, android: string, web: string) => (os === 'ios' ? ios : os === 'android' ? android : web);
  return {
    unavailable: '이 기기에서는 말하기를 쓸 수 없어요 · 단어 카드로 풀어요',
    'no-engine': pick(
      // iOS 는 인터넷이 끊겨도 엔진을 못 써요
      '인터넷 연결을 확인하거나, 설정 › 일반 › 키보드에서 받아쓰기를 켜 주세요',
      'Google 앱이 있어야 말로 풀 수 있어요 · 지금은 단어 카드로 풀어요',
      '이 브라우저에서는 말하기를 쓸 수 없어요 · 크롬이나 사파리에서 열어 주세요',
    ),
    'no-language': '이 기기의 음성 인식이 이 언어를 지원하지 않아요 · 단어 카드로 풀어요',
    denied: pick('마이크와 음성 인식을 허용해 주세요', '마이크와 음성 인식을 허용해 주세요', '브라우저에서 마이크를 허용하면 말로 풀 수 있어요'),
    'service-off': pick(IOS_DICTATION, '설정에서 Google 앱의 마이크 권한을 켜면 말로 풀 수 있어요', '브라우저에서 음성 인식을 허용하면 말로 풀 수 있어요'),
    'mic-busy': '마이크를 쓰는 다른 앱이 있으면 닫고 다시 눌러요',
    'no-speech': '잘 안 들렸어요 · 한 번 더 말해요',
    network: '인터넷 연결을 확인해 주세요',
    interrupted: '전화나 다른 앱 때문에 멈췄어요 · 다시 눌러요',
    other: '잠깐 문제가 생겼어요 · 한 번 더 눌러요',
  };
};
export const SPEECH_PROBLEM_TEXT = speechProblemTexts(Platform.OS);

const words = (t: string) => t.toLowerCase().replace(/[.,!?。、？！]/g, '').split(/\s+/).filter(Boolean);

/**
 * 안드로이드 · 웹: 끝난 조각(c)에 새 조각(piece)을 이어 붙여요.
 * - 처음부터 다시 보낸 조각 → 새 조각만 · 같은 조각을 되풀이 → 그대로
 * - 새 조각이 앞 조각 끝 낱말을 2개 이상 다시 담아 오면 겹친 만큼 빼고 붙여요
 *   ('I want a' + 'want a window seat' → 'I want a window seat' · 전엔 'I want a want a window seat' 처럼 말이 두 번 들어갔어요 2026-12-10)
 */
export function joinPiece(c: string, piece: string): string {
  if (!c) return piece;
  const lc = c.toLowerCase();
  const lp = piece.toLowerCase();
  if (lp.startsWith(lc)) return piece;
  if (lc.endsWith(lp)) return c;
  const a = words(c);
  const b = words(piece);
  for (let n = Math.min(a.length, b.length); n >= 2; n--) {
    if (a.slice(a.length - n).join(' ') === b.slice(0, n).join(' ')) {
      const rest = piece.split(/\s+/).filter(Boolean).slice(n).join(' ');
      return rest ? `${c} ${rest}` : c;
    }
  }
  return `${c} ${piece}`;
}
