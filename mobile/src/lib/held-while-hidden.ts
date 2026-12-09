import { useState } from 'react';

/**
 * 보이는 동안만 따라가는 값 — 가려져 있는 동안(위에 다른 화면 · 다른 탭)은 마지막으로 보일 때 값을 그대로 돌려줘요.
 * 가려진 화면이 바뀐 값으로 무거운 것(3D 지도 등)을 다시 만들지 않게 하고, 다시 보이는 순간(그리기 전) 지금 값으로 바꿔요.
 * ready: 값을 만들 재료(서버 목록 · 진도)를 다 받았는지 — 받기 전에 잡은 값은 들고 있지 않고, 받은 뒤 값을 잡을 때까지 따라가요
 *   (받는 그 순간에 가려져 있어도 받은 값으로 · 받기 전 값을 들고 있다가 처음 볼 때 바꾸면 무거운 걸 두 번 만들어요).
 * 라이브러리 상황 맵의 첫 맵이 써요 (2026-12-09 · library-state useSitStart).
 * 글자 · 숫자처럼 같은 값이면 같은 것만 넘겨요 — 그릴 때마다 새로 만드는 객체를 넘기면 보이는 동안 계속 다시 그려요
 */
export function useHeldWhileHidden<T>(value: T, shown: boolean, ready = true): T {
  const [held, setHeld] = useState({ value, ready });
  // 보이거나 · 재료를 받는 중이거나(로그아웃 뒤 다시 받기 포함) · 들고 있는 값이 받기 전에 잡은 값이면 따라가요
  const follow = shown || !ready || !held.ready;
  if (follow && (!Object.is(held.value, value) || held.ready !== ready)) setHeld({ value, ready });
  return follow ? value : held.value;
}
