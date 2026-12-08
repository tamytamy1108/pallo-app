import { act, fireEvent, render } from '@testing-library/react-native';

import type { TodayCourse } from '@/api/home';

// 글꼴 · 누름 소리 · 화면 포커스 · 움직임 · 카드의 다른 칸(서버 · 연동)은 이 테스트와 상관없어서 기본 값으로 바꿔요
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
jest.mock('@/api/use-today-courses', () => ({ useTodayCourses: () => ({ courses: [] }) }));
jest.mock('@/components/common/trial-guide', () => ({ memberGate: jest.fn() }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));
jest.mock('@/state/link-events', () => ({ finishHomeMoment: jest.fn(), useLinkEvents: () => false }));
jest.mock('@/state/me', () => ({ useMe: () => undefined }));
jest.mock('@/state/onboarding', () => ({ updateOnboarding: jest.fn() }));
jest.mock('../link-unlock', () => ({ UnlockStage: () => null }));
jest.mock('../home-sheet', () => ({ useHomeSheetOpen: () => false }));

// eslint-disable-next-line import/first
import { AttendedPill, HeroActions } from '../session-card';

describe('출석 완료 → 자리 이동 버튼 (홈 출석 카드)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('처음엔 출석 완료, 3초 뒤부터 자리 이동 — 누르면 자리 이동을 열어요', async () => {
    const onMove = jest.fn();
    const { getByText, queryByText, getByRole } = await render(<AttendedPill done="출석 완료!" sessionId="s-move-1" onMove={onMove} />);
    expect(getByText('출석 완료!')).toBeTruthy();
    expect(queryByText('자리 이동')).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(2900);
    });
    expect(queryByText('자리 이동')).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(200);
    });
    expect(getByText('자리 이동')).toBeTruthy();
    fireEvent.press(getByRole('button', { name: '자리 이동' }));
    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it('한 번 바뀐 회차는 다시 그려도 자리 이동 그대로예요', async () => {
    const { getByText } = await render(<AttendedPill done="출석 완료!" sessionId="s-move-1" onMove={jest.fn()} />);
    expect(getByText('자리 이동')).toBeTruthy();
  });

  it('자리 이동을 못 하면(수업이 끝남 등) 출석 완료 그대로예요', async () => {
    const { getByText, queryByText } = await render(<AttendedPill done="출석 완료" sessionId="s-ended" />);
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(getByText('출석 완료')).toBeTruthy();
    expect(queryByText('자리 이동')).toBeNull();
  });
});

describe('사전 출석 완료 알약 (홈 출석 카드 · 2026-12-09)', () => {
  const course: TodayCourse = {
    courseId: 'c-rsvp',
    sessionId: null,
    branchCode: 'B1',
    branchName: '하남점',
    title: '',
    languageCode: 'en',
    languageLabel: '영어',
    days: ['WEDNESDAY'],
    time: '21:00',
    endTime: '22:50',
    scheduledAt: '2026-12-09T21:00:00',
    role: 'MEMBER',
    status: 'SCHEDULED',
    preChecked: true,
    checkedIn: false,
  };

  it('[변경] 없이 알약을 누르면 사전 출석 시트(변경 · 취소)를 열어요', async () => {
    const onOpen = jest.fn();
    const { getByRole, queryByText } = await render(<HeroActions hero={{ kind: 'rsvp', badge: '', live: 'idle', started: false }} course={course} onOpen={onOpen} />);
    expect(queryByText('변경')).toBeNull();
    fireEvent.press(getByRole('button', { name: '사전 출석 완료 · 변경하기' }));
    expect(onOpen).toHaveBeenCalledWith('rsvp');
  });
});
