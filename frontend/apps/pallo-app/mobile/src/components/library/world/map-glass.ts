import { isLiquidGlassAvailable } from 'expo-glass-effect';

import { createStore } from '@/lib/store';

const LIQUID = isLiquidGlassAvailable();

/**
 * 지도 위 유리 칸 공용 상태 (사용자 요청 2026-12-03):
 * - open: 난이도 띠가 떠 있어요 → 왼쪽 아래 퀘스트 이름 알약은 숨겨요 (띠에 이미 이름이 있어서 겹치지 않게)
 * - dark: 아래쪽이 어두운 지도 → 아이폰 유리(비치는 바탕) 위 글자를 흰색으로 (웹 · 안드로이드는 흰 바탕이라 그대로)
 */
export const mapGlass = createStore({ open: false, dark: false });

/** 유리 위 글자가 흰색이어야 하나요 */
export function useGlassDark() {
  const dark = mapGlass.useStore((s) => s.dark);
  return dark && LIQUID;
}
