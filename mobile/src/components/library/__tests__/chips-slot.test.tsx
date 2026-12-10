import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';

import { ChipsSlot } from '../lib-head';

jest.mock('react-native-reanimated', () => {
  const { View: RNView } = jest.requireActual<typeof import('react-native')>('react-native');
  const sv = (v: unknown) => ({ value: v, set(n: unknown) { this.value = n; }, get() { return this.value; } });
  return {
    __esModule: true,
    default: { View: RNView },
    Easing: { out: () => () => 0, cubic: () => 0 },
    useSharedValue: (v: unknown) => jest.requireActual<typeof import('react')>('react').useState(() => sv(v))[0],
    useAnimatedStyle: (f: () => object) => f(),
    useReducedMotion: () => false,
    withTiming: (v: unknown) => v,
    withSequence: (...v: unknown[]) => v[v.length - 1],
  };
});

jest.mock('@/lib/feedback', () => ({ sfx: jest.fn(), haptic: jest.fn() }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/components/ui/raised', () => ({ Raised: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: ({ children }: { children: ReactNode }) => children }));

// 스터디 맵 ↔ 상황 맵: 칩 줄은 늘 붙여 두고 접었다 펴요 — 툭 생기고 사라지면 지도 판이 한 번에 튀었어요 (사용자 2026-12-11)
it('상황 맵이면 칩 줄을 펴서 누를 수 있어요', async () => {
  await render(
    <ChipsSlot open>
      <Text>여행</Text>
    </ChipsSlot>,
  );
  expect(screen.getByText('여행')).toBeTruthy();
});

it('스터디 맵이면 칩 줄을 접어 두되 빼지는 않아요 (누르기 · 읽어 주기에서는 빠져요)', async () => {
  const { rerender } = await render(
    <ChipsSlot open>
      <Text testID="chip">여행</Text>
    </ChipsSlot>,
  );
  const chip = screen.getByTestId('chip');
  await rerender(
    <ChipsSlot open={false}>
      <Text testID="chip">여행</Text>
    </ChipsSlot>,
  );
  // 같은 칩이 그대로 붙어 있어요 (다시 펼 때 새로 그리지 않아요)
  expect(screen.getByTestId('chip', { includeHiddenElements: true })).toBe(chip);
  // 접힌 칩은 화면 읽기에서 빠져요
  expect(screen.queryByTestId('chip')).toBeNull();
});

const slotOf = (id: string) => {
  // 칩 줄 칸 = 줄(onLayout 을 받는 View) 바로 바깥
  let n = screen.getByTestId(id, { includeHiddenElements: true }).parent;
  while (n && !(n.props as { onLayout?: unknown }).onLayout) n = n.parent;
  return StyleSheet.flatten(n?.parent?.props.style) as { height?: number; opacity?: number; paddingBottom?: number };
};
const measure = (id: string, height: number) => {
  let n = screen.getByTestId(id, { includeHiddenElements: true }).parent;
  while (n && !(n.props as { onLayout?: unknown }).onLayout) n = n.parent;
  return act(async () => fireEvent(n!, 'layout', { nativeEvent: { layout: { width: 300, height } } }));
};

it('펼친 높이 = 줄 높이 + 아래 간격 14, 접으면 0 (지도 판이 칩 줄 자리만큼 정확히 올라가요)', async () => {
  const el = (open: boolean) => (
    <ChipsSlot open={open}>
      <Text testID="chip">여행</Text>
    </ChipsSlot>
  );
  const { rerender } = await render(el(true));
  await measure('chip', 36);
  expect(slotOf('chip').height).toBe(36 + 14);
  // 처음 그림에 채운 아래 간격은 잰 뒤 0 (남으면 접어도 14 틈이 생겨요)
  expect(slotOf('chip').paddingBottom).toBe(0);
  await rerender(el(false));
  // (가짜 움직임은 다음 그림에서 값을 읽어요)
  await rerender(el(false));
  expect(slotOf('chip').height).toBe(0);
  expect(slotOf('chip').paddingBottom).toBe(0);
  expect(slotOf('chip').opacity).toBe(0);
});

it('펼친 채로 처음 열 때는 줄 높이를 재기 전에도 잘리지 않아요 (처음엔 높이를 정하지 않아요)', async () => {
  await render(
    <ChipsSlot open>
      <Text testID="chip">여행</Text>
    </ChipsSlot>,
  );
  expect(slotOf('chip').height).toBeUndefined();
  // 아래 간격은 안쪽에 채워 둬요 (지도 판이 첫 그림부터 제자리)
  expect(slotOf('chip').paddingBottom).toBe(14);
  expect(slotOf('chip').opacity).toBe(1);
});

it('접힌 채로 처음 열면 재기 전에도 높이 0', async () => {
  await render(
    <ChipsSlot open={false}>
      <Text testID="chip">여행</Text>
    </ChipsSlot>,
  );
  expect(slotOf('chip').height).toBe(0);
});
