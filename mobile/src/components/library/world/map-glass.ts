import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useRef } from 'react';
import { Platform, type ViewStyle } from 'react-native';

import { createStore } from '@/lib/store';

const LIQUID = isLiquidGlassAvailable();

/**
 * 지도 위 유리 칸 공용 상태 (사용자 요청 2026-12-03):
 * - open: 난이도 띠가 떠 있어요 → 왼쪽 아래 퀘스트 이름 알약은 숨겨요 (띠에 이미 이름이 있어서 겹치지 않게)
 * - dark: 아래쪽이 어두운 지도 → 아이폰 유리(비치는 바탕) 위 글자를 흰색으로 (웹 · 안드로이드는 흰 바탕이라 그대로)
 */
export const mapGlass = createStore({ open: false, dark: false, ask: null as { id: string; no: number; at: number } | null });

/** 왼쪽 아래 퀘스트 이름 알약을 눌렀어요 → 그 지도(id)가 그 정류장(no)을 섬 번호를 누른 것처럼 열어요 (아래 카드 · 사용자 결정 2026-12-07) */
export const askFocus = (id: string, no: number) => mapGlass.set((s) => ({ ...s, ask: { id, no, at: Date.now() } }));

/**
 * 왼쪽 아래 이름 알약 요청을 이 지도(id)에서 받아요 — 누를 때마다 한 번만, 이 지도가 생긴 뒤 누른 것만 (3D · 2D 지도 같아요).
 * ready 가 아니면(지도가 아직 안 그려짐 · 안 보임) 기다렸다가 ready 가 되면 열어요. 요청은 지도에 남아 있어서, 전엔 지도가 다시 보일 때마다
 * 닫은 카드가 또 열렸어요 (리뷰 2026-12-09). open 이 false 를 돌려주면(지금은 못 열어요) 요청을 남겨 두고 다음 그리기 때 다시 해요
 */
export function useMapAsk(id: string, ready: boolean, open: (no: number) => boolean | void) {
  const ask = mapGlass.useStore((s) => s.ask);
  const done = useRef(ask?.at ?? 0);
  useEffect(() => {
    if (!ready || !ask || ask.id !== id || ask.at === done.current) return;
    if (open(ask.no) !== false) done.current = ask.at;
  }, [ask, id, ready, open]);
}

/** 유리 위 글자가 흰색이어야 하나요 */
export function useGlassDark() {
  const dark = mapGlass.useStore((s) => s.dark);
  return dark && LIQUID;
}

/**
 * 지도 위 유리 칸 바탕 — 아래 카드(상황 맵 퀘스트 · 스터디 맵 섬)와 왼쪽 아래 퀘스트 이름 알약이 같이 써요 (2026-12-09 사용자 "글라시로").
 * 웹은 흐림이 있어서 45%, 폰은 흐림이 없어 글자가 읽히게 62% (유리는 40% 이상 · 디자인 기준).
 */
export const MAP_GLASS: ViewStyle =
  Platform.OS === 'web'
    ? ({ backgroundColor: 'rgba(255,255,255,0.45)', backdropFilter: 'blur(18px) saturate(1.4)', WebkitBackdropFilter: 'blur(18px) saturate(1.4)' } as ViewStyle)
    : { backgroundColor: 'rgba(255,255,255,0.62)' };
