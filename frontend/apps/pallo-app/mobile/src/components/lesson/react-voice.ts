import { useEffect } from 'react';

import { baseVoice } from '@/components/lesson/voice';
import { isSfxOn, sfxBusyFor } from '@/lib/feedback';
import { isMicOn } from '@/lib/speech';
import { hasJapanese } from '@/lib/study-lang';
import { afterVoices, isSpeaking, speak, stopReaction } from '@/lib/tts';
import { getLearnPrefs } from '@/state/learn-prefs';

/**
 * 리액션 한마디를 소리 내 읽어요 (사용자 요청 2026-12-04 · 'nice try 같은 리액션은 다 영어니까 리액션에 소리 넣어줘').
 * 정답 · 오답 띠(FeedbackBand) 제목 · 단계 완료 'NICE TRY,' · 완료 무대 'GREAT,' 가 같이 써요 — 닉네임 · 한국어 줄은 읽지 않아요.
 * - 언제: 효과음('딩' · 오답 · 축하 종소리 · 짝 맞추기 '뿌-우')이 끝나고, 화면이 읽던 문장도 끝나 잠깐 조용해진 뒤 한 번.
 *   다 기다려도 조용해지지 않으면(GIVE_UP_MS) 읽지 않아요 — 문장을 자르지 않게.
 * - 리액션을 읽는 중에 화면이 다음 문장을 읽으면 그 문장은 리액션 뒤에 (lib/tts reaction · 최대 0.9초 기다림).
 * - 소리 끄기(15분) · 설정 › 효과음 끔이면 읽지 않아요. 마이크로 듣는 중에도 안 읽어요(듣기를 켜면 읽던 리액션도 멈춰요).
 *   화면이 사라지면(다음 · 나가기) 리액션만 멈춰요.
 * - 목소리: 영어는 기본 읽기 목소리(Karen) · 일본어(おしい！ 같은 일본어 띠)는 일본어 목소리 — 글자로 골라요.
 */
const POLL_MS = 100;
/** 이만큼 조용하면 읽어요 (한 줄씩 이어 읽는 사이 0.25초 틈에 끼어들지 않게) */
const QUIET_MS = 300;
/** 이 안에 조용해지지 않으면 이번 리액션은 건너뛰어요 */
const GIVE_UP_MS = 4000;
/** 밝게 · 조금 빠르게 (높낮이는 아이폰에서 깨져서 안 바꿔요) */
const RATE_EN = 1.05;
const RATE_JA = 1.0;

/**
 * 화면에 보이는 큰 글씨 리액션 → 읽을 말. 'NICE TRY,' → 'Nice try!' · 'おしい！' 그대로.
 * 한국어가 섞이거나 글자가 없으면 '' (읽지 않아요).
 */
export function reactionSpeech(title: string | null | undefined) {
  const t = (title ?? '').trim().replace(/[,，、\s]+$/, '');
  if (!t || /[가-힣]/.test(t)) return '';
  if (hasJapanese(t)) return t;
  if (!/[A-Za-z]/.test(t)) return '';
  // 모두 대문자(무대 포스터 글씨)면 보통 문장으로 — 기기 음성이 낱글자로 읽지 않게
  const s = t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t;
  return /[!?.]$/.test(s) ? s : `${s}!`;
}

/** 리액션 한마디를 화면이 뜰 때 한 번 읽어요 (같은 말이면 다시 그려도 한 번 · afterMs 뒤부터 조용해지길 기다려요) */
export function useSayReaction(title: string | null | undefined, afterMs = 120) {
  const text = reactionSpeech(title);
  useEffect(() => {
    if (!text) return;
    let alive = true;
    let quiet = 0;
    let waited = 0;
    let timer: ReturnType<typeof setTimeout>;
    const off = () => getLearnPrefs().noListen || !isSfxOn();
    // 마이크로 듣는 중이면 그만큼 기다려요 (리액션 소리가 내 답으로 들어가지 않게)
    const busy = () => isSpeaking() || sfxBusyFor() > 0 || isMicOn();
    const tick = () => {
      if (!alive || off()) return;
      waited += POLL_MS;
      quiet = busy() ? 0 : quiet + POLL_MS;
      if (quiet < QUIET_MS) {
        if (waited < GIVE_UP_MS) timer = setTimeout(tick, POLL_MS);
        return;
      }
      afterVoices(() => {
        if (!alive || off() || busy()) return;
        const ja = hasJapanese(text);
        speak(text, { rate: ja ? RATE_JA : RATE_EN, voice: baseVoice(text), reaction: true });
      });
    };
    timer = setTimeout(tick, afterMs);
    return () => {
      alive = false;
      clearTimeout(timer);
      stopReaction(text);
    };
  }, [text, afterMs]);
}
