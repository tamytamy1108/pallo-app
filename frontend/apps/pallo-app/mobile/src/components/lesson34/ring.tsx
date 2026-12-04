import { useCallback, useEffect, useRef, useState } from 'react';
import { capSec, TimeBar } from '@/components/lesson/time-bar';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { isSpeaking } from '@/lib/tts';

export const RING_PURPLE = Colors.purple;

/** 문제 시계 = 공용 제한 시간 막대 (lesson/time-bar) */
export const Ring = TimeBar;

/** 마지막 이만큼 남으면 째깍 대신 '삑' (원형 시계가 분홍으로 흔들리는 때와 같아요) */
const LAST_SEC = 3;

/**
 * 1초마다 줄어드는 시계 (프로토타입 tkCount). 문제가 바뀌면(화면이 사라지면) 저절로 멈춰요.
 * 1초마다 작은 째깍, 마지막 3초는 '삑' (효과음 설정을 따라요).
 * 조용히: quiet (말하는 동안 — 마이크에 안 들어가게) · 문장을 읽어 주는 중에도 소리를 덮지 않게 건너뛰어요. 끝 소리는 부르는 쪽이 내요.
 */
export function useCountdown() {
  const [left, setLeft] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);
  const start = useCallback(
    (want: number, onEnd: () => void, { quiet = false }: { quiet?: boolean } = {}) => {
      // 모든 시계는 최대 30초 (lesson/time-bar MAX_SEC)
      const sec = capSec(want);
      stop();
      setTotal(sec);
      setLeft(sec);
      let n = sec;
      timer.current = setInterval(() => {
        n -= 1;
        setLeft(n);
        if (n <= 0) {
          stop();
          onEnd();
          return;
        }
        if (!quiet && !isSpeaking()) sfx(n <= LAST_SEC && sec > LAST_SEC ? 'tick-hi' : 'tick');
      }, 1000);
    },
    [stop],
  );
  useEffect(() => stop, [stop]);
  return { left, total, start, stop, running: () => timer.current != null, reset: () => setLeft(null) };
}

