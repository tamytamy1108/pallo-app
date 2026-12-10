import { useEffect, useRef, useState } from 'react';

import { showToast } from '@/components/ui/toast';
import { sfx } from '@/lib/feedback';
import { useSpeech } from '@/lib/speech';
import { getLearnPrefs, setNoListen, setNoSpeak, useLearnPrefs } from '@/state/learn-prefs';
import { afterVoices, ME, speak, speakingText, stopSpeaking, voiceFor, warmVoices, type VoicePick } from '@/lib/tts';
import { hasJapanese, voiceCodeOf } from '@/lib/study-lang';
import { cardSpoken } from '@/lib/card-spoken';

/**
 * 레슨 소리 도우미.
 * - say: 영어로 읽어 줘요. 소리 끄기(15분)면 읽지 않아요 (프로토타입 sayEn).
 * - useSoundToggle: 위 줄 스피커 버튼 — 15분 동안 소리 끄기 (토스트 '15분 동안 소리를 꺼요')
 * - useDictation: 한 번 말하고 잠깐 멈추면 그 말을 답으로 (스피킹 퀴즈 · 프리토킹 · 키워드)
 */
/**
 * 인물 목소리 (사용자 결정 2026-12-10): 영어는 발음이 또렷한 두 목소리만 — 여자 인물 · 나 · 기본 읽기 · 성별 모르는 인물은 Samantha(미국), 남자 인물은 Daniel(영국).
 * 전엔 나 · 기본 읽기 Karen(호주 · 'go' · 'beef' 끝소리가 이상), Sonya Tessa, Aiden Reed('meal ai')였어요.
 * 기계 목소리(Eloquence · 장난 목소리)는 lib/tts isRoboticVoice 로 어디서도 안 골라요.
 * 일본어 인물은 모두 여자 · Kyoko (Otoya 는 아이폰에 따로 받아야 해서) — Eloquence(Eddy · Flo …)는 일본어를 읽으면 깨져요.
 * 높낮이는 아이폰에서 소리가 깨져서 안 바꿔요.
 */
const PREFER: Record<string, VoicePick> = {
  [ME]: { name: 'Samantha', lang: 'en-US' },
};
/** 성별로 정한 목소리 (PREFER 에 없는 인물) */
const BY_GENDER: Record<'en' | 'ja', Record<'f' | 'm', VoicePick>> = {
  en: { f: { name: 'Samantha', lang: 'en-US' }, m: { name: 'Daniel', lang: 'en-GB' } },
  ja: { f: { name: 'Kyoko', lang: 'ja-JP' }, m: { name: 'Otoya', lang: 'ja-JP' } },
};
/** 이 사람이 이 말(언어)을 읽을 목소리 — 정해 둔 목소리 → 성별 목소리 → (성별 모름) 자동 */
const preferOf = (who: string, code: string): VoicePick | undefined => {
  // 일본어는 누가 읽든 언제나 여자 목소리 Kyoko (사용자 결정 2026-12-03 · 나 · 성별 모르는 인물도 — 기기 기본이 남자 Otoya 인 폰이 있어요 2026-12-04)
  if (code.startsWith('ja')) return BY_GENDER.ja.f;
  const own = PREFER[who];
  if (own && own.lang.slice(0, 2) === code.slice(0, 2)) return own;
  const g = GENDER[who];
  const lang = code.slice(0, 2);
  if (g && (lang === 'en' || lang === 'ja')) return BY_GENDER[lang][g];
  // 성별 모르는 영어 인물도 Samantha — 남은 기기 목소리(Moira · Rishi …) 아무거나로 가지 않게
  return lang === 'en' ? BY_GENDER.en.f : own;
};
/** 인물이 없는 글(문장 · 예문 · 모범 답) 기본 읽기 목소리 */
const BASE = '@base';
const BASE_VOICE: VoicePick = { name: 'Samantha', lang: 'en-US' };
/** 교재 인물 성별 — 목소리 고를 때 그 성별 목소리부터 (모르는 인물은 아무 목소리나, 다른 사람과 겹치지 않게) */
const GENDER: Record<string, 'f' | 'm'> = {
  Lily: 'f', Sonya: 'f', Logan: 'm', Aiden: 'm',
  // 상황 맵 직원 (2026-12-03 · 성별이 없으면 남은 목소리 중 아무거나라 Eric 이 우연히 남자였어요) — 영어
  Ben: 'm', Chris: 'm', David: 'm', Eric: 'm', Jason: 'm', Jordan: 'm', Marcus: 'm', Noah: 'm', Owen: 'm', Paul: 'm', Ryan: 'm',
  Emma: 'f', Grace: 'f', Helen: 'f', Martha: 'f', Megan: 'f', Mia: 'f', Olivia: 'f', Rachel: 'f', Sophie: 'f', Tammy: 'f', Jenny: 'f', Nora: 'f',
  Jun: 'm',
  // 일본어: 모두 여자 인물 · 여자 이름 (아이폰 기본 일본어 목소리가 Kyoko 하나라서 · 사용자 결정 2026-12-03 · 성 Tanaka · Suzuki … → 이름 2026-12-04)
  Sakura: 'f', Yuzu: 'f', Rina: 'f', Aoi: 'f', Hana: 'f', Haruka: 'f', Mio: 'f', Yui: 'f',
  Emi: 'f', Nana: 'f', Miki: 'f', Ayaka: 'f', Rin: 'f', Keiko: 'f', Naomi: 'f', Saki: 'f', Mai: 'f', Kana: 'f', Reiko: 'f', Chika: 'f', Erika: 'f',
  Momo: 'f', Kaho: 'f', Akiko: 'f', Yumi: 'f', Chiharu: 'f', Michiko: 'f', Tomoko: 'f', Noriko: 'f',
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
    speak(text, { rate: Math.min(1.25, rate * SPEED), voice: voiceOf(who, text), onEnd: (why) => why !== 'cancelled' && why !== 'replaced' && onDone?.() });
  });
}

export const stopSay = () => stopSpeaking();

/**
 * 이 사람이 이 글을 읽을 기기 목소리. 나(ME)는 기본 읽기 목소리와 같은 목소리예요 (둘 다 Samantha · 사용자 결정 2026-12-10) —
 * 정한 목소리가 없는 기기(안드로이드)에선 나와 기본 읽기가 서로 다른 목소리를 골라서, 상황 롤플레이에서 내 정답(나)과 내가 누른 보기(기본)가 다른 목소리였어요 (점검 2026-12-09)
 */
const voiceOf = (who: string | undefined, text: string) => {
  if (!who || who === ME) return baseVoice(text);
  const code = voiceCodeOf(text);
  return voiceFor(who, code, genderOf(who, code), preferOf(who, code));
};

/** 인물 목소리 (Lv.3·4 읽어 주기도 같은 목소리): 기기 음성 id · 높낮이 */
export const castOf = (who: string, text: string) => ({ voice: voiceOf(who, text) });

/** 목소리 고를 성별: 일본어는 늘 여자 (Kyoko 가 없는 기기에서도 남자 목소리로 가지 않게) */
const genderOf = (who: string, code: string) => (code.startsWith('ja') ? 'f' : GENDER[who]);

/** 기본 읽기 목소리 (영어 Samantha · 일본어 Kyoko(여자) · 다른 언어는 기기 기본) — 일본어 모범 답 · 카드를 기기 기본(남자일 수 있어요)으로 읽던 걸 막아요 */
export const baseVoice = (text: string) => {
  const code = voiceCodeOf(text);
  if (code.startsWith('ja')) return voiceFor(BASE, code, 'f', BY_GENDER.ja.f);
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
  const t = cardSpoken(text);
  if (!t || HANGUL.test(t) || !(/[A-Za-z]/.test(t) || hasJapanese(t))) return;
  if (getLearnPrefs().noListen) return;
  // say() 는 같은 글을 읽는 중이면 멈춰요(듣기 버튼) — 카드는 누를 때마다 새로 읽어요
  afterVoices(() => speak(t, { rate: 0.9 * SPEED, voice: baseVoice(t) }));
}
