import { useEffect, useRef, useState } from 'react';

import { showToast } from '@/components/ui/toast';
import { sfx } from '@/lib/feedback';
import { useSpeech } from '@/lib/speech';
import { getLearnPrefs, setNoListen, setNoSpeak, useLearnPrefs } from '@/state/learn-prefs';
import { afterVoices, ME, speak, speakingText, stopSpeaking, voiceFor, warmVoices, type VoicePick } from '@/lib/tts';
import { hasJapanese, voiceCodeOf } from '@/lib/study-lang';

/**
 * 레슨 소리 도우미.
 * - say: 영어로 읽어 줘요. 소리 끄기(15분)면 읽지 않아요 (프로토타입 sayEn).
 * - useSoundToggle: 위 줄 스피커 버튼 — 15분 동안 소리 끄기 (토스트 '15분 동안 소리를 꺼요')
 * - useDictation: 한 번 말하고 잠깐 멈추면 그 말을 답으로 (스피킹 퀴즈 · 프리토킹 · 키워드)
 */
/**
 * 인물 목소리 (사용자 결정 2026-12-01 · 후보 시트): 정해 둔 기기 목소리만 (높낮이는 아이폰에서 소리가 깨져서 안 바꿔요).
 * Lily Samantha · Sonya Karen(호주) · Logan Daniel(영국) · Aiden Reed(영국) · 나 Samantha · 기본 읽기 Karen
 */
/** 사람 → 목소리 이름 묶음을 한 언어 코드로 */
function cast(lang: string, names: Record<string, string>): Record<string, VoicePick> {
  return Object.fromEntries(Object.entries(names).map(([who, name]) => [who, { name, lang }]));
}
const PREFER: Record<string, VoicePick> = {
  Lily: { name: 'Samantha', lang: 'en-US' },
  Sonya: { name: 'Karen', lang: 'en-AU' },
  Logan: { name: 'Daniel', lang: 'en-GB' },
  Aiden: { name: 'Reed', lang: 'en-GB' },
  [ME]: { name: 'Samantha', lang: 'en-US' },
  // 상황 맵 직원도 목소리를 정해 둬요 (2026-12-03 · '자동'은 말한 차례에 따라 바뀌어서 지금 목소리를 들어 볼 수 없었어요).
  // 기계 같은 옛 목소리(Fred · Ralph · Albert · Kathy)는 빼고, 같은 맵 안에서는 되도록 겹치지 않게.
  ...cast('en-US', { Grace: 'Flo', Mia: 'Sandy', Sophie: 'Flo', Martha: 'Shelley', Tammy: 'Shelley', Tiffany: 'Sandy', Ben: 'Eddy', Jason: 'Eddy', Paul: 'Eddy', Chris: 'Rocko', Eric: 'Rocko', Marcus: 'Reed' }),
  ...cast('en-IE', { Emma: 'Moira', Olivia: 'Moira' }),
  ...cast('en-ZA', { Helen: 'Tessa', Rachel: 'Tessa' }),
  ...cast('en-IN', { Megan: 'Tara', Zio: 'Tara', David: 'Rishi', Ryan: 'Rishi', Jun: 'Aman', Owen: 'Aman' }),
  ...cast('en-GB', { Jordan: 'Daniel', Noah: 'Daniel' }),
  // 일본어는 애플 기본 목소리만 (Kyoko 여 · Otoya 남) — Eloquence(Eddy · Flo …)는 일본어를 읽으면 깨져요 (사용자 2026-12-03)
  ...cast('ja-JP', { Aoi: 'Kyoko', Ito: 'Kyoko', Yui: 'Kyoko', Hana: 'Kyoko', Morita: 'Kyoko', Haruka: 'Kyoko', Mio: 'Kyoko', Sato: 'Kyoko' }),
  ...cast('ja-JP', { Haruto: 'Otoya', Nakamura: 'Otoya', Takahashi: 'Otoya', Yamada: 'Otoya', Ishikawa: 'Otoya', Kobayashi: 'Otoya', Suzuki: 'Otoya', Tanaka: 'Otoya', Kenta: 'Otoya', Mori: 'Otoya', Riku: 'Otoya', Watanabe: 'Otoya', Yamamoto: 'Otoya' }),
};
/** 인물이 없는 글(문장 · 예문 · 모범 답) 기본 읽기 목소리 */
const BASE = '@base';
const BASE_VOICE: VoicePick = { name: 'Karen', lang: 'en-AU' };
/** 교재 인물 성별 — 목소리 고를 때 그 성별 목소리부터 (모르는 인물은 아무 목소리나, 다른 사람과 겹치지 않게) */
const GENDER: Record<string, 'f' | 'm'> = {
  Lily: 'f', Sonya: 'f', Logan: 'm', Aiden: 'm',
  // 상황 맵 직원 (2026-12-03 · 성별이 없으면 남은 목소리 중 아무거나라 Eric 이 우연히 남자였어요) — 영어
  Ben: 'm', Chris: 'm', David: 'm', Eric: 'm', Jason: 'm', Jordan: 'm', Marcus: 'm', Noah: 'm', Owen: 'm', Paul: 'm', Ryan: 'm',
  Emma: 'f', Grace: 'f', Helen: 'f', Martha: 'f', Megan: 'f', Mia: 'f', Olivia: 'f', Rachel: 'f', Sophie: 'f', Tammy: 'f', Tiffany: 'f', Zio: 'f',
  // 일본어
  Haruto: 'm', Jun: 'm', Kenta: 'm', Riku: 'm', Ishikawa: 'm', Kobayashi: 'm', Mori: 'm', Nakamura: 'm', Suzuki: 'm', Takahashi: 'm', Tanaka: 'm', Watanabe: 'm', Yamada: 'm', Yamamoto: 'm',
  Aoi: 'f', Hana: 'f', Haruka: 'f', Mio: 'f', Yui: 'f', Ito: 'f', Morita: 'f', Sato: 'f',
};
warmVoices();

/** 읽는 빠르기 전체를 조금 빠르게 — 느리면 답답해요 (사용자 요청 2026-12-03 · 기존 값 × 1.12) */
const SPEED = 1.12;

export function say(text: string, rate = 0.92, who?: string, onDone?: () => void) {
  // 같은 글을 읽는 중에 다시 누르면 처음부터가 아니라 멈춰요 (듣기 버튼 = 재생 · 멈춤)
  if (speakingText() === text) {
    stopSpeaking();
    return;
  }
  if (getLearnPrefs().noListen) {
    if (onDone) setTimeout(onDone, 300);
    return;
  }
  // 말하는 사람(인물 · 나)마다 다른 기기 목소리 · 인물이 없으면 기본 읽기 목소리
  afterVoices(() => {
    const voice = who ? voiceFor(who, voiceCodeOf(text), GENDER[who], PREFER[who]) : baseVoice(text);
    speak(text, { rate: Math.min(1.25, rate * SPEED), voice, onEnd: (why) => why !== 'cancelled' && why !== 'replaced' && onDone?.() });
  });
}

export const stopSay = () => stopSpeaking();

/** 인물 목소리 (Lv.3·4 읽어 주기도 같은 목소리): 기기 음성 id · 높낮이 */
export const castOf = (who: string, text: string) => ({ voice: voiceFor(who, voiceCodeOf(text), GENDER[who], PREFER[who]) });

/** 기본 읽기 목소리 (영어만 Karen · 다른 언어는 기기 기본) */
export const baseVoice = (text: string) => {
  const code = voiceCodeOf(text);
  return code.startsWith('en') ? voiceFor(BASE, code, undefined, BASE_VOICE) : undefined;
};

/**
 * 일본어 카드 · 줄을 누르면 그 일본어를 바로 들려줘요 (가나 · 한자가 있을 때만 · 소리 끄기면 조용히).
 * 공부 언어 값은 보지 않고 글자로만 정해요 — 다음 단계로 넘어갈 때나 상황 맵 일본어 장면에서도 늘 소리가 나게 (사용자 요청 2026-11-30).
 * 영어 카드엔 가나 · 한자가 없어서 영어 레슨은 그대로 조용해요.
 */
export function sayTapped(text: string) {
  if (!hasJapanese(text)) return;
  say(text, 0.85);
}

export function useSoundToggle() {
  const { noListen } = useLearnPrefs();
  const toggle = () => {
    stopSpeaking();
    sfx('toggle');
    setNoListen(!noListen);
    showToast(noListen ? '소리를 다시 켰어요' : '15분 동안 소리를 꺼요');
  };
  return { soundOff: noListen, toggle };
}

/** 말하기가 어려워요 — 켜고 끄기 + 토스트 (프로토타입 setNoSpeak) */
export function toggleNoSpeak() {
  const on = !getLearnPrefs().noSpeak;
  sfx('toggle');
  setNoSpeak(on);
  showToast(on ? '15분 동안 말하기 문제를 카드 · 고르기로 바꿔요' : '말하기 문제를 다시 켰어요');
}

/**
 * 한 번 말하기: 누르면 듣고, 말하다 1.5초 멈추면 끝 → onDone(들린 말). 다시 누르면 멈춰요.
 * 듣는 동안 들린 말은 text 로 바로 보여 줘요.
 */
export function useDictation(onDone: (text: string) => void) {
  const [text, setText] = useState('');
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const finished = useRef(false);
  const speech = useSpeech({
    onText: (t) => setText(t),
    onPause: (t) => {
      if (finished.current || !t.trim()) return;
      finished.current = true;
      speech.stop();
      done.current(t.trim());
    },
    onEnd: (t) => {
      if (finished.current || !t.trim()) return;
      finished.current = true;
      done.current(t.trim());
    },
  });
  const toggle = (hints: string[] = []) => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    stopSpeaking();
    finished.current = false;
    setText('');
    void speech.start(hints);
  };
  return { text, setText, listening: speech.listening, problem: speech.problem, available: speech.available, toggle, stop: speech.stop };
}

const HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/;
/**
 * 상황 맵 카드 · 보기를 누르면 그 말을 바로 들려줘요 — 영어 · 일본어만, 한국어 카드는 조용히 (사용자 요청 2026-12-03).
 * 미션 익히기 · 롤플레이 · Word Bank · 상황 퀴즈가 써요. 교재 레슨은 sayTapped 그대로 (영어 카드 조용).
 */
export function sayCard(text: string) {
  const t = text.trim();
  if (!t || HANGUL.test(t) || !(/[A-Za-z]/.test(t) || hasJapanese(t))) return;
  if (getLearnPrefs().noListen) return;
  // say() 는 같은 글을 읽는 중이면 멈춰요(듣기 버튼) — 카드는 누를 때마다 새로 읽어요
  afterVoices(() => speak(t, { rate: 0.9 * SPEED, voice: baseVoice(t) }));
}
