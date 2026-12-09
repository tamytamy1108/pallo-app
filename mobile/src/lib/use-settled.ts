import { useEffect, useState } from 'react';

/**
 * 값이 바뀌어도 ms 동안 더 안 바뀌어야 새 값을 줘요 — 치는 동안엔 앞 값 그대로.
 * 카드 만들기 디자인 칸 20개를 한 글자마다 다시 그리지 않게 (components/ui/card-maker · 2026-12-09).
 */
export function useSettled<T>(value: T, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(settled, value)) return;
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms, settled]);
  return settled;
}
