/**
 * 홈 공지 팝업은 반려 팝업 · 가이드보다 뒤예요 — 이미 떠 있던 공지 팝업도 그 창이 뜨면 내려 두고, 닫히면 다시 떠요 (두 창이 겹치지 않게).
 * 예전엔 공지 팝업이 이미 열린 뒤 반려 팝업 · 가이드가 뜨면 둘이 겹쳤어요 (점검 2026-12-09 리뷰).
 */
import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { LaunchPopup as Popup } from '@/data/home';

const flags = { front: true, rejection: false, tutorial: false };
const POPUP: Popup = {
  id: 'p1',
  design: 'TEMPLATE',
  kicker: 'DECEMBER',
  title: '12월 스터디 일정',
  sub: '25일 · 31일 휴무',
  background: 'PURPLE',
  imageUrl: null,
  ctaLabel: '공지 보기',
  resourceType: 'NOTICE',
  resourceId: 'n1',
  publishUntil: '2099-01-01T00:00:00Z',
};

jest.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: [POPUP] }) }));
jest.mock('@/api/queries', () => ({ popupsQuery: () => ({}) }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: ({ children }: { children?: ReactNode }) => children ?? null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useIsFocused: () => flags.front }));
jest.mock('react-native-reanimated', () => {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  const sv = (v: unknown) => ({ value: v, set(n: unknown) { this.value = n; }, get() { return this.value; } });
  return {
    __esModule: true,
    default: { View: RN.View, ScrollView: RN.ScrollView },
    useSharedValue: (v: unknown) => jest.requireActual<typeof import('react')>('react').useState(() => sv(v))[0],
    useAnimatedStyle: (f: () => object) => f(),
    useReducedMotion: () => true,
    withTiming: (v: unknown) => v,
  };
});
jest.mock('@/components/ui/pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/components/ui/sheet-stack', () => ({ LayerModal: ({ children }: { children?: ReactNode }) => children ?? null }));
jest.mock('@/components/tutorial/state', () => ({ useTutorialShowing: () => flags.tutorial }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));
jest.mock('@/lib/device-storage', () => ({ readRaw: () => null, removeAllSaved: jest.fn(), writeLater: jest.fn() }));
jest.mock('../link-rejected-popup', () => ({ useRejectionPopupOpen: () => flags.rejection }));
jest.mock('../attendance', () => ({ nowDate: () => new Date('2026-12-09T10:00:00+09:00') }));
jest.mock('../icons', () => ({ LineIcon: () => null }));

// eslint-disable-next-line import/first
import { LaunchPopup } from '../launch-popup';

describe('홈 공지 팝업 · 반려 팝업 · 가이드 순서', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('떠 있던 공지 팝업도 반려 팝업 · 가이드가 뜨면 내려 두고, 닫히면 다시 떠요', async () => {
    const ui = await render(<LaunchPopup />);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(ui.queryByText('공지 보기')).toBeTruthy();

    flags.rejection = true;
    await ui.rerender(<LaunchPopup />);
    expect(ui.queryByText('공지 보기')).toBeNull();
    flags.rejection = false;
    await ui.rerender(<LaunchPopup />);
    expect(ui.queryByText('공지 보기')).toBeTruthy();

    flags.tutorial = true;
    await ui.rerender(<LaunchPopup />);
    expect(ui.queryByText('공지 보기')).toBeNull();
    flags.tutorial = false;
    await ui.rerender(<LaunchPopup />);
    expect(ui.queryByText('공지 보기')).toBeTruthy();
  });
});
