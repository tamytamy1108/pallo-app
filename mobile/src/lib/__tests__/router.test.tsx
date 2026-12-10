/**
 * 화면 이동 (lib/router · Sentry 2026-12-10): 전역 router 가 비어 있으면(안드로이드 화면이 새로 만들어지며 옛 뿌리가 비움)
 * 앱이 꺼지지 않고 지금 살아 있는 뿌리의 router 로 보내요. 다른 오류는 그대로 올라가요.
 */
import { render } from '@testing-library/react-native';

import { router, useLiveRouter } from '../router';

const UNBOUND = 'The imperative router is unavailable before the first render has finished.';
const mockGlobal = { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
const mockLive = { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) };
/** 뿌리마다 다른 router (안드로이드가 화면을 새로 만들면 새 뿌리 · 새 router) */
let mockRoot = mockLive;
// 읽을 때 가져가요 (import 가 이 줄보다 먼저 돌아요)
jest.mock('expo-router', () => ({
  get router() {
    return mockGlobal;
  },
  useRouter: () => mockRoot,
}));

function Root() {
  useLiveRouter();
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRoot = mockLive;
  mockGlobal.push.mockImplementation(() => {});
  mockGlobal.canGoBack.mockImplementation(() => true);
  mockLive.canGoBack.mockReturnValue(false);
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

it('새 뿌리가 먼저 붙고 옛 뿌리가 나중에 치워져도 새 뿌리로 보내요 (실제 꺼짐 순서)', async () => {
  mockGlobal.push.mockImplementation(() => {
    throw new Error(UNBOUND);
  });
  const old = await render(<Root />);
  const fresh = { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
  mockRoot = fresh;
  await render(<Root />);
  await old.unmount();
  router.push('/home');
  expect(fresh.push).toHaveBeenCalledWith('/home');
  expect(mockLive.push).not.toHaveBeenCalled();
});

it('돌려주는 값도 대신 보낸 router 의 값 그대로예요', async () => {
  mockGlobal.canGoBack.mockImplementation(() => {
    throw new Error(UNBOUND);
  });
  await render(<Root />);
  expect(router.canGoBack()).toBe(false);
  mockLive.canGoBack.mockReturnValue(true);
  expect(router.canGoBack()).toBe(true);
});
