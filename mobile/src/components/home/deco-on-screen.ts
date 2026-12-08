/**
 * 스터디 맵 카드가 지금 화면 안에 보이는지 (홈 스크롤이 알려요).
 * 안 보이면 카드 뒤 장식(떨어지는 장식 · 색종이 · 풍선)의 반복 움직임을 그 자리에서 멈춰요 —
 * 보이지도 않는 장식이 매 프레임 움직이면 홈 스크롤이 버벅였어요.
 */
import { useSyncExternalStore } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { useStill } from '@/lib/motion';

let onScreen = true;
const subs = new Set<() => void>();

export const setDecoOnScreen = (v: boolean) => {
  if (onScreen === v) return;
  onScreen = v;
  subs.forEach((s) => s());
};

const subscribe = (s: () => void) => {
  subs.add(s);
  return () => {
    subs.delete(s);
  };
};
const read = () => onScreen;

export const useDecoOnScreen = () => useSyncExternalStore(subscribe, read, read);

/**
 * 계절 장식 움직임 (크리스마스 · 새해 · 평소 계절 같아요).
 * reduced: 움직임 줄이기 — 떨어지는 장식을 안 보여 줘요 · paused: 다른 화면 · 카드가 스크롤로 화면 밖 — 지우지 않고 그 자리에서 멈춰요 (animationPlayState)
 */
export function useDecoMotion() {
  const reduced = useReducedMotion();
  const still = useStill();
  const onScreen = useDecoOnScreen();
  return { reduced, paused: still || !onScreen };
}

/** 떨어지는 장식 k 번째(전체 n개)의 왼쪽 자리 % (2 ~ 92) — 수가 적어서 한쪽에 몰리지 않게 칸을 나눠 칸마다 하나씩 */
export const spreadLeft = (k: number, n: number) => 2 + ((k + 0.15 + Math.random() * 0.7) / n) * 90;
