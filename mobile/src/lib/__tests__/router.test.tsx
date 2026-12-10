/**
 * 화면 이동 (lib/router · Sentry 2026-12-10): 전역 router 가 비어 있으면(안드로이드 화면이 새로 만들어지며 옛 뿌리가 비움)
 * 앱이 꺼지지 않고 지금 살아 있는 뿌리의 router 로 보내요. 다른 오류는 그대로 올라가요.
 */
import { render } from '@testing-library/react-native';

import { router, useLiveRouter } from '../router';

const UNBOUND = 'The imperative router is unavailable before the first render has finished.';
const mockGlobal = { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
const mockLive = { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) };
// 읽을 때 가져가요 (import 가 이 줄보다 먼저 돌아요)
jest.mock('expo-router', () => ({
  get router() {
    return mockGlobal;
  },
  useRouter: () => mockLive,
}));

function Root() {
  useLiveRouter();
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGlobal.push.mockImplementation(() => {});
});

it('보통은 expo-router 의 router 그대로예요', () => {
  router.push('/home');
  expect(mockGlobal.push).toHaveBeenCalledWith('/home');
  expect(router.canGoBack()).toBe(true);
});

it('전역 router 가 비었으면 살아 있는 뿌리의 router 로 보내요', async () => {
  mockGlobal.push.mockImplementation(() => {
    throw new Error(UNBOUND);
  });
  const r = await render(<Root />);
  router.push('/email-login');
  expect(mockLive.push).toHaveBeenCalledWith('/email-login');
  await r.unmount();
  // 뿌리가 치워졌으면 보낼 곳이 없어 원래 오류 그대로
  expect(() => router.push('/signup')).toThrow(UNBOUND);
});

it('다른 오류는 숨기지 않아요', async () => {
  mockGlobal.push.mockImplementation(() => {
    throw new Error('boom');
  });
  await render(<Root />);
  expect(() => router.push('/home')).toThrow('boom');
  expect(mockLive.push).not.toHaveBeenCalled();
});
