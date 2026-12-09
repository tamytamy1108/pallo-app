import { useEffect, useRef } from 'react';

import { quietFor } from './quiet';

/**
 * 급하지 않은 일을 하나씩: 앞 일 뒤 stepMs 가 지나고, 화면을 quietMs 동안 안 만졌을 때 next 를 해요 (만지는 중이면 더 기다려요).
 * on 이 false 면(그 화면을 안 보고 있음) 쉬고, 다시 true 가 되면 이어서 · next 가 바뀌면(다음 일) 처음부터 다시 기다려요.
 * 라운지 숨은 탭 미리 그리기가 써요 — 한꺼번에 하면 누르기 · 스크롤 · 다른 탭 그리기와 겹쳐 버벅였어요 (2026-12-09).
 */
export function useQuietStep<K>(on: boolean, next: K | undefined, run: (k: K) => void, { stepMs, quietMs }: { stepMs: number; quietMs: number }) {
  const runNow = useRef(run);
  useEffect(() => {
    runNow.current = run;
  });
  useEffect(() => {
    if (!on || next === undefined) return;
    let t: ReturnType<typeof setTimeout>;
    const tryRun = () => {
      const quiet = quietFor();
      if (quiet < quietMs) {
        t = setTimeout(tryRun, quietMs - quiet + 30);
        return;
      }
      runNow.current(next);
    };
    t = setTimeout(tryRun, stepMs);
    return () => clearTimeout(t);
  }, [on, next, stepMs, quietMs]);
}
