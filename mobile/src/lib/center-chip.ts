/**
 * 옆으로 넘기는 칩 · 탭 줄: 누른 칸을 가운데로 데려와요 (끝에 반쯤 잘린 칩을 눌러도 다 보이게).
 * 쓰는 법: const [rowRef, onRow, onChip, centerChip] = useCenterChip(); <ScrollView ref={rowRef} onLayout={onRow}> … <Chip onLayout={(e) => onChip(key, e)} onPress={() => { centerChip(key); … }} />
 * 돌려주는 함수들은 늘 같은 함수예요 (useEffect 의존성에 넣어도 다시 돌지 않아요).
 */
import { useRef, useState } from 'react';
import type { LayoutChangeEvent, ScrollViewInstance } from 'react-native';

export function useCenterChip() {
  const ref = useRef<ScrollViewInstance>(null);
  const [api] = useState(() => {
    let boxW = 0;
    const items = new Map<string, { x: number; w: number }>();
    // 아직 크기를 모르면 기다렸다가 (줄 · 칩 크기를 알게 되는 순간) 데려와요
    let pending: { key: string; animated: boolean } | null = null;
    const tryCenter = () => {
      const it = pending && items.get(pending.key);
      if (!pending || !it || !boxW) return;
      const { animated } = pending;
      pending = null;
      ref.current?.scrollTo({ x: Math.max(0, it.x + it.w / 2 - boxW / 2), animated });
    };
    const onBox = (e: LayoutChangeEvent) => {
      boxW = e.nativeEvent.layout.width;
      tryCenter();
    };
    const onItem = (key: string, e: LayoutChangeEvent) => {
      items.set(key, { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width });
      tryCenter();
    };
    /** animated=false 는 처음 보여 줄 때 (움직임 없이 바로) */
    const center = (key: string, animated = true) => {
      pending = { key, animated };
      tryCenter();
    };
    return [onBox, onItem, center] as const;
  });
  return [ref, ...api] as const;
}
