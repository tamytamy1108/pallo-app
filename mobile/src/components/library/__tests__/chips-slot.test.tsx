import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text } from 'react-native';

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
