/**
 * 준비되고 조금 뒤에 true — 첫 화면에 안 보이는 칸을 앞 칸이 다 그린 뒤로 미룰 때 (2026-12-09 · 홈 라운지 미리보기는 상황 맵 뒤에).
 * 처음부터 준비돼 있으면 바로 true, 끝내 준비되지 않아도 lateMs 뒤엔 true (영영 안 그려지는 일이 없게).
 */
import { useEffect, useState } from 'react';

export function useAfterReady(ready: boolean, afterMs: number, lateMs: number) {
  const [on, setOn] = useState(ready);
  useEffect(() => {
    if (on) return;
    const t = setTimeout(() => setOn(true), ready ? afterMs : lateMs);
    return () => clearTimeout(t);
  }, [on, ready, afterMs, lateMs]);
  return on;
}
