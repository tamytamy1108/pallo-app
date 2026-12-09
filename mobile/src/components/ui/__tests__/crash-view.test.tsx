/**
 * 화면을 그리다 죽었을 때 보여 주는 화면 (components/ui/crash-view) — 크래시를 남기고, 갈 수 있는 곳만 버튼으로 줘요.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { useSession } from '@/api/session';
import { crashEventIdOf, reportCrash } from '@/lib/crash-report';

import { AppCrash, crashErrorParam, ScreenCrash } from '../crash-view';

let mockPathname = '/home';
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() },
  usePathname: () => mockPathname,
}));
jest.mock('@/api/session', () => ({ useSession: jest.fn() }));
jest.mock('@/lib/crash-report', () => ({ reportCrash: jest.fn(), crashEventIdOf: jest.fn(() => null) }));
jest.mock('@/constants/fonts', () => ({ Font: new Proxy({}, { get: () => 'System' }) }));
// 버튼 생김새(reanimated)는 여기서 보는 게 아니라 글자 · 누르기만 남겨요
jest.mock('@/components/ui/button', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return { Button: ({ label, onPress }: { label: string; onPress?: () => void }) => <Pressable onPress={onPress}><Text>{label}</Text></Pressable> };
});
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn(), tapSound: jest.fn(), flushTapSound: jest.fn() }));

const insets = { top: 47, bottom: 34, left: 0, right: 0 };
const show = (ui: ReactElement) => render(<SafeAreaInsetsContext.Provider value={insets}>{ui}</SafeAreaInsetsContext.Provider>);

const signedIn = { status: 'signedIn', needsOnboarding: false };

beforeEach(() => {
  jest.clearAllMocks();
  mockPathname = '/home';
  jest.mocked(useSession).mockReturnValue(signedIn as unknown as ReturnType<typeof useSession>);
  jest.mocked(router.canGoBack).mockReturnValue(false);
});

describe('화면 하나가 죽었을 때 (ScreenCrash)', () => {
  it('뜨면 그 화면 주소와 함께 크래시를 남겨요 · 다시 시도는 그 화면을 다시 그려요', async () => {
    const error = new Error('boom');
    const retry = jest.fn(() => Promise.resolve());
    mockPathname = '/club/c1';
    const { getByText } = await show(<ScreenCrash error={error} retry={retry} />);

    expect(reportCrash).toHaveBeenCalledWith(error, { boundary: 'screen', route: '/club/c1' });
    fireEvent.press(getByText('다시 시도'));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('뒤 화면이 있으면 뒤로 가요', async () => {
    jest.mocked(router.canGoBack).mockReturnValue(true);
    const { getByText, queryByText } = await show(<ScreenCrash error={new Error('a')} retry={jest.fn()} />);
    fireEvent.press(getByText('뒤로 가기'));
    expect(router.back).toHaveBeenCalled();
    expect(queryByText('홈으로')).toBeNull();
  });

  it('뒤 화면이 없으면 홈으로 가요', async () => {
    const { getByText } = await show(<ScreenCrash error={new Error('b')} retry={jest.fn()} />);
    fireEvent.press(getByText('홈으로'));
    expect(router.replace).toHaveBeenCalledWith('/home');
  });

  it('버그 보고로 가요 — 죽은 화면 주소와 오류를 같이 넘겨요', async () => {
    mockPathname = '/club/c1';
    const { getByText } = await show(<ScreenCrash error={new TypeError('x is undefined')} retry={jest.fn()} />);
    fireEvent.press(getByText('버그 보고하기 ›'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/me/support', params: { view: 'bug', from: '/club/c1', error: 'TypeError: x is undefined' } });
  });

  it('Sentry 로 보낸 크래시면 그 이벤트 id 도 같이 넘겨요', async () => {
    mockPathname = '/club/c1';
    jest.mocked(crashEventIdOf).mockReturnValueOnce('evt-123');
    const { getByText } = await show(<ScreenCrash error={new TypeError('x is undefined')} retry={jest.fn()} />);
    fireEvent.press(getByText('버그 보고하기 ›'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/me/support', params: { view: 'bug', from: '/club/c1', error: 'TypeError: x is undefined', event: 'evt-123' } });
  });

  it('버그 보고 화면 자체가 죽었으면 버그 보고 링크를 안 보여요', async () => {
    mockPathname = '/me/support';
    const { queryByText } = await show(<ScreenCrash error={new Error('d')} retry={jest.fn()} />);
    expect(queryByText('버그 보고하기 ›')).toBeNull();
  });

  it('로그인 전 · 가입 중이면 홈 · 버그 보고(막힌 화면)를 안 보여요', async () => {
    jest.mocked(useSession).mockReturnValue({ status: 'signedIn', needsOnboarding: true } as unknown as ReturnType<typeof useSession>);
    const { queryByText, getByText } = await show(<ScreenCrash error={new Error('e')} retry={jest.fn()} />);
    expect(getByText('다시 시도')).toBeTruthy();
    expect(queryByText('홈으로')).toBeNull();
    expect(queryByText('버그 보고하기 ›')).toBeNull();
  });
});

describe('앱 틀이 죽었을 때 (AppCrash)', () => {
  it('크래시를 남기고 다시 시도만 줘요', async () => {
    const error = new Error('root');
    const retry = jest.fn(() => Promise.resolve());
    const { getByText } = await show(<AppCrash error={error} retry={retry} />);
    expect(reportCrash).toHaveBeenCalledWith(error, { boundary: 'app' });
    fireEvent.press(getByText('다시 시도'));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('버그 보고로 넘기는 오류 한 줄 (crashErrorParam)', () => {
  it("Error 면 '이름: 메시지', 아니면 글자로", () => {
    expect(crashErrorParam(new RangeError('too far'))).toBe('RangeError: too far');
    expect(crashErrorParam('boom')).toBe('boom');
  });

  it('경계 — 정확히 300자는 그대로, 301자는 300자로', () => {
    expect(crashErrorParam('a'.repeat(300))).toBe('a'.repeat(300));
    expect(crashErrorParam('a'.repeat(301))).toBe('a'.repeat(300));
  });

  it('300번째 자리가 이모지 앞 절반이면 이모지째 빼요 — 깨진 글자를 넘기지 않게', () => {
    expect(crashErrorParam('a'.repeat(299) + '😀' + 'b')).toBe('a'.repeat(299));
    // 이모지가 299~300번째에 딱 들어가면 그대로
    expect(crashErrorParam('a'.repeat(298) + '😀' + 'b')).toBe('a'.repeat(298) + '😀');
  });
});
