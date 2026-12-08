/**
 * 지도 아래 카드 바탕 (상황 맵 · 스터디 맵이 같은 카드를 써요):
 * 상황 맵 퀘스트 카드 · 스터디 맵 섬 카드 모두 반투명 유리 (2026-12-09 사용자 "상황 맵도 글라시로 맞춰줘").
 * (2026-12-04 수정 메모 3 #65 로 상황 맵만 흰색이었다가 다시 맞췄어요)
 */
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { FocusCard, type CardInfo } from '@/components/library/world/focus-card';
import { Colors } from '@/constants/theme';

jest.mock('react-native-reanimated', () => {
  const { View: RNView } = jest.requireActual<typeof import('react-native')>('react-native');
  const sv = (v: unknown) => ({ value: v, set(n: unknown) { this.value = n; }, get() { return this.value; } });
  return {
    __esModule: true,
    default: { View: RNView },
    Easing: { bezier: () => () => 0 },
    useSharedValue: (v: unknown) => jest.requireActual<typeof import('react')>('react').useState(() => sv(v))[0],
    useAnimatedStyle: (f: () => object) => f(),
    useReducedMotion: () => true,
    withTiming: (v: unknown) => v,
  };
});
jest.mock('@/components/scene/scene-store', () => ({ useQuizLevel: () => 1 }));
jest.mock('@/components/scene/tier-pick', () => ({ TierPick: () => null }));
jest.mock('@/components/scene/quest-start-popup', () => ({ QuestStartPopup: () => null }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/ui/text', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { PText: ({ children }: { children: ReactNode }) => <Text>{children}</Text> };
});
jest.mock('@/constants/fonts', () => ({ Font: {} }));

type El = { props: { style?: unknown }; parent: El | null };
/** 카드 자체(테두리 둥근 18 · 아래에서 올라오는 칸)의 바탕색 — 카드 제목 글자에서 위로 올라가며 찾아요 */
async function cardBg(info: CardInfo): Promise<unknown> {
  await render(<FocusCard info={info} onGo={() => {}} />);
  let n: El | null = screen.getByText(info.n) as unknown as El;
  while (n) {
    const st = StyleSheet.flatten(n.props.style as never) as Record<string, unknown> | undefined;
    if (st?.borderRadius === 18) return st.backgroundColor;
    n = n.parent;
  }
  return undefined;
}

describe('FocusCard 바탕', () => {
  test('상황 맵 퀘스트 카드도 반투명 유리', async () => {
    const bg = await cardBg({ n: '기내 주문', st: 'cur', no: 2 });
    expect(bg).not.toBe(Colors.white);
    expect(String(bg)).toMatch(/^rgba\(255,\s*255,\s*255,\s*0\.\d+\)$/);
  });
  test('스터디 맵 섬 카드(goT)도 반투명 유리', async () => {
    const bg = await cardBg({ n: 'Lv.2 DAILY', st: 'open', no: 3, k: '영어 교재', goT: '교재 보기' });
    expect(bg).not.toBe(Colors.white);
    expect(String(bg)).toMatch(/^rgba\(255,\s*255,\s*255,\s*0\.\d+\)$/);
  });
});
