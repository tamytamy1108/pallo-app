/**
 * AI 미션 대화 말하기: 한 번 듣고 한 번만 보내요 (lib/speech 위에).
 * - 잠깐 멈추면 마이크만 꺼요. 보내기는 끝(end) 소식의 마지막 결과로 — 안드로이드에서 끝 소식이 안 와도 lib/speech 가 END_WAIT_MS 안에 끝내 줘요.
 *   전엔 끝 소식을 기다리다 '듣는 중'이 계속됐어요 (테스트 앱 2026-12-10 · 무기한 로딩).
 * - 듣는 중에 마이크를 다시 누르면 지금까지 들린 말로 바로 보내요.
 * - 보낸 뒤 늦게 온 결과는 입력 칸을 다시 채우지 않아요 · 두 번 보내지 않아요.
 */
import { useRef } from 'react';

import { useSpeech } from '@/lib/speech';

export function useTalkSpeech({ onDraft, onSend }: { onDraft: (t: string) => void; onSend: (t: string) => void }) {
  const heard = useRef('');
  const sent = useRef(false);
  const sendHeard = (t: string) => {
    const v = t.trim();
    if (sent.current || !v) return;
    sent.current = true;
    onSend(v);
  };
  const speech = useSpeech({
    onText: (t) => {
      if (sent.current) return;
      heard.current = t;
      onDraft(t);
    },
    onPause: () => speech.stop(),
    onEnd: (t) => sendHeard(t || heard.current),
  });
  return {
    speech,
    /** 마이크 버튼: 듣는 중이면 들린 말로 보내고, 아니면 새로 들어요 */
    toggle: (hints: string[], beforeStart?: () => void) => {
      if (speech.listening) {
        speech.stop();
        sendHeard(heard.current);
        return;
      }
      beforeStart?.();
      heard.current = '';
      sent.current = false;
      void speech.start(hints);
    },
  };
}
