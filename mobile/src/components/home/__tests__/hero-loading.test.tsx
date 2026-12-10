/**
 * 홈 출석 카드 — 오늘 수업(GET /me/courses/today)을 받기 전엔 '스터디 쉬는 날'로 그리지 않아요.
 * 예전엔 앱을 켤 때마다 수업 있는 날도 잠깐(느린 망에선 몇 초) '스터디 쉬는 날 · 쉬어요'가 보였어요.
 */
import { fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

const mockToday = { courses: [] as unknown[], isPending: true, isError: false, date: null as string | null, refetch: jest.fn() };
const mockBusy = { checkingIn: false, moving: false };
/** 회원인지(state/me) · 서버 /me firstStudy */
const mockMe = { member: false as boolean, first: null as unknown };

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
jest.mock('@/api/use-first-study', () => ({ useFirstStudy: () => mockMe.first }));
jest.mock('@/api/use-today-courses', () => ({ useTodayCourses: () => mockToday, useAttendBusy: () => mockBusy }));
jest.mock('@/components/common/trial-guide', () => ({ memberGate: jest.fn() }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));
jest.mock('@/state/link-events', () => ({ finishHomeMoment: jest.fn(), useLinkEvents: () => false }));
jest.mock('@/state/me', () => ({ useMe: () => mockMe.member }));
jest.mock('@/state/onboarding', () => ({ updateOnboarding: jest.fn() }));
jest.mock('../link-unlock', () => ({ UnlockStage: ({ children }: { children: ReactNode }) => children }));
jest.mock('../home-sheet', () => ({ useHomeSheetOpen: () => false }));

// eslint-disable-next-line import/first
import { setClockOffset } from '../attendance';
// eslint-disable-next-line import/first
import { SessionCard } from '../session-card';

describe('홈 출석 카드 · 오늘 수업 받는 중', () => {
  // 카드 시계(1초마다)는 이 테스트와 상관없어요
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  afterEach(() => {
    Object.assign(mockToday, { isPending: true, isError: false, date: null });
    Object.assign(mockBusy, { checkingIn: false, moving: false });
  });

  it('받기 전엔 쉬는 날 · 쉬어요 · 쉬는 날 버튼을 그리지 않아요', async () => {
    mockToday.isPending = true;
    const { queryByText, queryByLabelText } = await render(<SessionCard onOpen={jest.fn()} />);
    expect(queryByText('스터디 쉬는 날')).toBeNull();
    expect(queryByText('쉬어요')).toBeNull();
    expect(queryByLabelText('스터디 쉬는 날')).toBeNull();
  });

  it('받았는데 오늘 수업이 없으면 그때 쉬는 날', async () => {
    mockToday.isPending = false;
    const { getAllByText, getByText } = await render(<SessionCard onOpen={jest.fn()} />);
    expect(getAllByText('스터디 쉬는 날').length).toBeGreaterThan(0);
    expect(getByText('쉬어요')).toBeTruthy();
  });

  it('못 받았으면(받아 둔 값 없음) 쉬는 날 대신 같은 모양 + 다시 시도', async () => {
    Object.assign(mockToday, { isPending: false, isError: true, date: null });
    const { queryByText, getByText } = await render(<SessionCard onOpen={jest.fn()} />);
    expect(queryByText('스터디 쉬는 날')).toBeNull();
    expect(queryByText('쉬어요')).toBeNull();
    expect(getByText('다시 시도')).toBeTruthy();
  });

  it('QR 출석 · 자리 이동을 보내는 동안 버튼 자리에 진행 중 글', async () => {
    Object.assign(mockToday, { isPending: false, date: '2026-12-09' });
    mockBusy.checkingIn = true;
    const first = await render(<SessionCard onOpen={jest.fn()} />);
    expect(first.getByText('출석하는 중…')).toBeTruthy();
    await first.unmount();
    Object.assign(mockBusy, { checkingIn: false, moving: true });
    const second = await render(<SessionCard onOpen={jest.fn()} />);
    expect(second.getByText('옮기는 중…')).toBeTruthy();
  });
});

describe('홈 출석 카드 · 첫 스터디 (서버 /me firstStudy)', () => {
  const first = { date: '2026-12-16', scheduledAt: '2026-12-16T20:00:00', courseId: 'c1', title: '', languageLabel: '영어', days: ['WEDNESDAY'], time: '20:00', role: 'MEMBER', branchCode: 'GN1', branchName: '강남점' };
  const course = (over: object = {}) => ({ courseId: 'c1', sessionId: null, branchCode: 'GN1', branchName: '강남점', title: '', languageCode: 'en', languageLabel: '영어', days: ['WEDNESDAY'], time: '20:00', endTime: '21:50', scheduledAt: '2026-12-16T20:00:00', role: 'MEMBER', status: 'SCHEDULED', preChecked: false, checkedIn: false, ...over });

  // 홈 시계를 그 시각으로 옮겨요 (attendance nowDate — 스토리 homeDevice 와 같은 방법)
  const at = (d: Date) => setClockOffset(d.getTime() - Date.now());

  beforeEach(() => {
    Object.assign(mockMe, { member: true, first });
    Object.assign(mockToday, { isPending: false, isError: false, date: '2026-12-16', courses: [] });
  });
  afterEach(() => {
    setClockOffset(0);
    Object.assign(mockMe, { member: false, first: null });
    Object.assign(mockToday, { isPending: true, isError: false, date: null, courses: [] });
    Object.assign(mockBusy, { checkingIn: false, moving: false });
  });

  it('첫날 전이면 원래 카드 대신 첫 스터디 카드 · 누를 수 없는 날짜 알약', async () => {
    at(new Date(2026, 11, 13, 12, 0));
    const { getByText, queryByText, getByLabelText } = await render(<SessionCard onOpen={jest.fn()} />);
    expect(getByText('Your debut is coming.')).toBeTruthy();
    expect(getByText('D-3')).toBeTruthy();
    expect(getByLabelText('12.16 수 첫 출석')).toBeTruthy();
    expect(queryByText('출석체크 하기')).toBeNull();
  });

  it('첫날 · 회차가 열리면 QR 출석 버튼이 켜지고 누르면 출석 시트(checkin)', async () => {
    at(new Date(2026, 11, 16, 20, 5));
    mockToday.courses = [course({ status: 'OPEN', sessionId: 's1' })];
    const onOpen = jest.fn();
    const { getByText, getByLabelText } = await render(<SessionCard onOpen={onOpen} />);
    expect(getByText('Your debut is coming.')).toBeTruthy();
    expect(getByText('ACTION!')).toBeTruthy();
    await fireEvent.press(getByLabelText('출석체크 하기'));
    expect(onOpen).toHaveBeenCalledWith('checkin');
  });

  it('첫날 · 아직 안 열렸으면 시작 시각 알약', async () => {
    at(new Date(2026, 11, 16, 12, 0));
    mockToday.courses = [course()];
    const { getByLabelText } = await render(<SessionCard onOpen={jest.fn()} />);
    expect(getByLabelText('20:00부터 첫 출석')).toBeTruthy();
  });

  it('firstStudy 가 없으면(출석한 뒤 /me 를 다시 받음) 원래 출석 카드', async () => {
    at(new Date(2026, 11, 16, 20, 5));
    mockMe.first = null;
    mockToday.courses = [course({ status: 'OPEN', checkedIn: true, sessionId: 's1' })];
    const { queryByText } = await render(<SessionCard onOpen={jest.fn()} />);
    expect(queryByText('Your debut is coming.')).toBeNull();
  });
});
