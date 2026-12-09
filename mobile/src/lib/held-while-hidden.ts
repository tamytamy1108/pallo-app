import { useState } from 'react';

/**
 * 보이는 동안만 따라가는 값 — 가려져 있는 동안(위에 다른 화면 · 다른 탭)은 마지막으로 보일 때 값을 그대로 돌려줘요.
 * 가려진 화면이 바뀐 값으로 무거운 것(3D 지도 등)을 다시 만들지 않게 하고, 다시 보이는 순간(그리기 전) 지금 값으로 바꿔요.
 * 라이브러리 상황 맵의 첫 맵이 써요 (2026-12-09).
 */
export function useHeldWhileHidden<T>(value: T, shown: boolean): T {
  const [held, setHeld] = useState(value);
  if (shown && !Object.is(held, value)) setHeld(value);
  return shown ? value : held;
}
