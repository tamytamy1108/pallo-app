/**
 * OS 알림을 눌러 앱을 열면 그 화면으로 (api/use-push-open.tsx) — 뒤에 있다 열림 · 꺼져 있다 열림 · 가입 전이면 기다렸다가.
 */
import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';

import { getInitialPush, onPushOpened, type PushMessage } from '@/lib/push';

import { hrefOfOpenedPush } from '../push-to-banner';
import { resetPushOpenForTest, usePushOpen } from '../use-push-open';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useRootNavigationState: () => ({ key: 'root' }),
}));
jest.mock('@/lib/push', () => ({ pushEnabled: true, getInitialPush: jest.fn(), onPushOpened: jest.fn() }));
jest.mock('../query-client', () => ({ queryClient: { invalidateQueries: jest.fn() } }));

const noteMsg = (id: string): PushMessage => ({ notification: { title: '새 PRO\'S NOTE' }, data: { type: 'PROS_NOTE', referenceId: id } }) as PushMessage;

let opened: ((m: PushMessage) => void) | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  resetPushOpenForTest();
  opened = undefined;
  jest.mocked(getInitialPush).mockResolvedValue(null);
  jest.mocked(onPushOpened).mockImplementation((l) => {
    opened = l;
    return () => {};
  });
});

describe('알림을 눌러 연 앱 → 갈 화면', () => {
  it('PRO\'S NOTE → 그 노트 · 갈 곳 없는 종류 → 알림함', () => {
    expect(hrefOfOpenedPush(noteMsg('n1'))).toBe('/me/notes/n1');
    expect(hrefOfOpenedPush({ data: { type: 'SOMETHING_NEW' } })).toBe('/notifications');
    expect(hrefOfOpenedPush({})).toBe('/notifications');
  });

  it('앱이 뒤에 있다 알림을 누르면 그 노트로', async () => {
    await renderHook(() => usePushOpen(true));
    await act(async () => opened?.(noteMsg('n2')));
    expect(router.push).toHaveBeenCalledWith('/me/notes/n2');
  });

  it('꺼져 있다 알림으로 켜지면 그 노트로 한 번만', async () => {
    jest.mocked(getInitialPush).mockResolvedValue(noteMsg('n3'));
    const { unmount } = await renderHook(() => usePushOpen(true));
    await act(async () => {});
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/me/notes/n3');
    // 로그아웃 → 다시 로그인으로 다시 붙어도 같은 알림으로 또 가지 않아요
    await unmount();
    await renderHook(() => usePushOpen(true));
    await act(async () => {});
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('로그인 복원 · 가입 중이면 기다렸다가, 홈에 들어올 수 있게 되면 가요', async () => {
    jest.mocked(getInitialPush).mockResolvedValue(noteMsg('n4'));
    const { rerender } = await renderHook(({ ready }: { ready: boolean }) => usePushOpen(ready), { initialProps: { ready: false } });
    await act(async () => {});
    expect(router.push).not.toHaveBeenCalled();
    await rerender({ ready: true });
    expect(router.push).toHaveBeenCalledWith('/me/notes/n4');
  });
});
