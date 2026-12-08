/**
 * 홈 출석 카드 — 오늘 수업(GET /me/courses/today)을 받기 전엔 '스터디 쉬는 날'로 그리지 않아요.
 * 예전엔 앱을 켤 때마다 수업 있는 날도 잠깐(느린 망에선 몇 초) '스터디 쉬는 날 · 쉬어요'가 보였어요.
 */
import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

const today = { courses: [] as unknown[], isPending: true };

jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('@/components/ui/fit-text', () => ({ FitText: jest.requireActual('react-native').Text }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: () => undefined, useIsFocused: () => true }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('react-native-reanimated', () => {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  const sv = (v: unknown) => ({ value: v, set(n: unknown) { this.value = n; }, get() { return this.value; } });
  return {
    __esModule: true,
    default: { View: RN.View, createAnimatedComponent: (c: unknown) => c },
    css: { keyframes: (k: unknown) => k, create: (k: unknown) => k },
    cubicBezier: () => 'ease',
    Easing: { bezier: () => () => 0, bezierFn: () => () => 0 },
    cancelAnimation: () => undefined,
    interpolate: () => 0,
    useSharedValue: (v: unknown) => jest.requireActual<typeof import('react')>('react').useState(() => sv(v))[0],
    useAnimatedStyle: (f: () => object) => f(),
    useAnimatedProps: () => ({}),
    useReducedMotion: () => true,
    withTiming: (v: unknown) => v,
    withDelay: (_: number, v: unknown) => v,
    withRepeat: (v: unknown) => v,
  };
});
jest.mock('@/api/use-branch-progress', () => ({ useBranchProgress: () => ({}) }));
jest.mock('@/api/use-pass', () => ({ useDeferral: () => ({ data: null }) }));
jest.mock('@/api/use-today-courses', () => ({ useTodayCourses: () => today }));
jest.mock('@/components/common/trial-guide', () => ({ memberGate: jest.fn() }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));
jest.mock('@/state/link-events', () => ({ finishHomeMoment: jest.fn(), useLinkEvents: () => false }));
jest.mock('@/state/me', () => ({ useMe: () => undefined }));
jest.mock('@/state/onboarding', () => ({ updateOnboarding: jest.fn() }));
jest.mock('../link-unlock', () => ({ UnlockStage: ({ children }: { children: ReactNode }) => children }));
jest.mock('../home-sheet', () => ({ useHomeSheetOpen: () => false }));

// eslint-disable-next-line import/first
import { SessionCard } from '../session-card';

describe('홈 출석 카드 · 오늘 수업 받는 중', () => {
  // 카드 시계(1초마다)는 이 테스트와 상관없어요
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('받기 전엔 쉬는 날 · 쉬어요 · 쉬는 날 버튼을 그리지 않아요', async () => {
    today.isPending = true;
    const { queryByText, queryByLabelText } = await render(<SessionCard onOpen={jest.fn()} />);
    expect(queryByText('스터디 쉬는 날')).toBeNull();
    expect(queryByText('쉬어요')).toBeNull();
    expect(queryByLabelText('스터디 쉬는 날')).toBeNull();
  });

  it('받았는데 오늘 수업이 없으면 그때 쉬는 날', async () => {
    today.isPending = false;
    const { getAllByText, getByText } = await render(<SessionCard onOpen={jest.fn()} />);
    expect(getAllByText('스터디 쉬는 날').length).toBeGreaterThan(0);
    expect(getByText('쉬어요')).toBeTruthy();
  });
});
