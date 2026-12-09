/**
 * 알림 읽음 · 모두 읽음이 캐시를 먼저 바꾸는지 (api/use-notifications · 2026-12-09 속도 점검).
 * 줄 점 · 알림 상세 · 종 배지 수가 누르는 순간 바뀌고, 실패하면 누르기 전으로 돌아와요.
 * 한 줄 읽음이 성공하면 종 배지 수만 다시 받아요 (목록 · 상세는 다시 받지 않아요).
 */
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { NotificationFeed, NotificationItem } from '../notifications';
import { queryKeys } from '../queries';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotificationDetail } from '../use-notifications';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const mockApi = { markNotificationRead: jest.fn(), markAllNotificationsRead: jest.fn(), fetchNotification: jest.fn() };
jest.mock('../notifications', () => ({
  ...jest.requireActual('../notifications'),
  markNotificationRead: (...a: unknown[]) => mockApi.markNotificationRead(...a),
  markAllNotificationsRead: (...a: unknown[]) => mockApi.markAllNotificationsRead(...a),
  fetchNotification: (...a: unknown[]) => mockApi.fetchNotification(...a),
}));

/** 끝을 테스트가 정하는 약속 */
function later<T>() {
  let resolve: (v: T) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const item = (id: string, read = false): NotificationItem => ({ id, type: 'POST_COMMENTED', category: null, title: `알림 ${id}`, body: null, read, createdAt: '2026-12-09T10:00:00Z', meta: null });
const feed = (items: NotificationItem[]): InfiniteData<NotificationFeed, string | null> => ({ pages: [{ items, nextCursor: null, unreadCount: items.filter((x) => !x.read).length }], pageParams: [null] });

const allKey = queryKeys.notifications(null);
const noticeKey = queryKeys.notifications('NOTICE');

let queryClient: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const rows = (key: readonly unknown[]) => queryClient.getQueryData<InfiniteData<NotificationFeed>>(key)?.pages[0].items.map((x) => [x.id, x.read]);
const count = () => queryClient.getQueryData<{ count: number }>(queryKeys.unreadNotifications)?.count;

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  Object.values(mockApi).forEach((f) => f.mockReset());
  queryClient.setQueryData(allKey, feed([item('a'), item('b'), item('c', true)]));
  queryClient.setQueryData(noticeKey, feed([item('b')]));
  queryClient.setQueryData(queryKeys.unreadNotifications, { count: 2 });
  queryClient.setQueryData(queryKeys.notification('b'), item('b'));
});
afterEach(() => queryClient.clear());

describe('한 줄 읽음', () => {
  it('보내는 동안 모든 탭의 줄 · 상세 · 종 배지 수(-1)가 바뀌고, 실패하면 되돌려요', async () => {
    const call = later<void>();
    mockApi.markNotificationRead.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useMarkNotificationRead(), { wrapper });
    await act(async () => result.current.mutate({ id: 'b' }));
    await waitFor(() => expect(rows(allKey)).toEqual([['a', false], ['b', true], ['c', true]]));
    expect(rows(noticeKey)).toEqual([['b', true]]);
    expect(queryClient.getQueryData<NotificationItem>(queryKeys.notification('b'))?.read).toBe(true);
    expect(count()).toBe(1);

    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(count()).toBe(2));
    expect(rows(allKey)).toEqual([['a', false], ['b', false], ['c', true]]);
    expect(queryClient.getQueryData<NotificationItem>(queryKeys.notification('b'))?.read).toBe(false);
  });

  it('이미 읽은 줄이면 종 배지 수를 빼지 않아요', async () => {
    mockApi.markNotificationRead.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => useMarkNotificationRead(), { wrapper });
    await act(async () => result.current.mutate({ id: 'c' }));
    await waitFor(() => expect(mockApi.markNotificationRead).toHaveBeenCalledWith('c'));
    expect(count()).toBe(2);
  });

  it('성공하면 종 배지 수만 다시 받고 목록 · 상세는 그대로 둬요', async () => {
    mockApi.markNotificationRead.mockResolvedValue(undefined);
    const spy = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = await renderHook(() => useMarkNotificationRead(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: 'a' });
    });
    const keys = spy.mock.calls.map(([f]) => f?.queryKey);
    expect(keys).toEqual([queryKeys.unreadNotifications]);
  });
});

describe('모두 읽음', () => {
  it('보내는 동안 줄 전부 · 종 배지 수 0, 실패하면 되돌려요', async () => {
    const call = later<void>();
    mockApi.markAllNotificationsRead.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useMarkAllNotificationsRead(), { wrapper });
    await act(async () => result.current.mutate());
    await waitFor(() => expect(count()).toBe(0));
    expect(rows(allKey)).toEqual([['a', true], ['b', true], ['c', true]]);

    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(count()).toBe(2));
    expect(rows(allKey)).toEqual([['a', false], ['b', false], ['c', true]]);
  });
});

describe('알림 상세', () => {
  it('상세를 받기 전엔 알림함에 받아 둔 그 줄로 먼저 그려요', async () => {
    mockApi.fetchNotification.mockReturnValue(new Promise(() => undefined));
    mockApi.markNotificationRead.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => useNotificationDetail('a'), { wrapper });
    expect(result.current.view?.title).toBe('알림 a');
    expect(result.current.q.isPlaceholderData).toBe(true);
  });

  it('먼저 그린 줄(placeholder)로는 읽음을 안 보내고, 받은 상세로 한 번만 보내요', async () => {
    const detail = later<NotificationItem>();
    mockApi.fetchNotification.mockReturnValue(detail.promise);
    mockApi.markNotificationRead.mockResolvedValue(undefined);
    await renderHook(() => useNotificationDetail('a'), { wrapper });
    expect(mockApi.markNotificationRead).not.toHaveBeenCalled();
    await act(async () => detail.resolve(item('a')));
    await waitFor(() => expect(mockApi.markNotificationRead).toHaveBeenCalledTimes(1));
  });

  it('읽음이 실패해 되돌려도 다시 보내며 돌지 않아요 (한 번만)', async () => {
    mockApi.fetchNotification.mockResolvedValue(item('b'));
    queryClient.removeQueries({ queryKey: queryKeys.notification('b') });
    // 인터넷이 끊긴 것처럼 조금 뒤에 실패 (바로 실패하면 바뀐 값이 화면에 그려지기 전에 되돌아가요)
    mockApi.markNotificationRead.mockImplementation(() => new Promise((_, reject) => setTimeout(() => reject(new Error('offline')), 20)));
    await renderHook(() => useNotificationDetail('b'), { wrapper });
    await waitFor(() => expect(mockApi.markNotificationRead).toHaveBeenCalledTimes(1));
    // 되돌린 뒤에도 더 보내지 않아요
    await act(async () => new Promise((r) => setTimeout(r, 200)));
    expect(mockApi.markNotificationRead).toHaveBeenCalledTimes(1);
  });
});

describe('처음 받는 중인 목록', () => {
  it('읽음을 눌러도 처음 받는 중인 다른 탭은 멈추지 않아요 (회색 칸에 갇히지 않게)', async () => {
    // 처음 받는 중인 '전체' 탭 (받아 둔 값 없음) — 공지 탭 줄을 읽음
    queryClient.removeQueries({ queryKey: allKey });
    const eventKey = allKey;
    const first = later<NotificationFeed>();
    void queryClient.prefetchInfiniteQuery({ queryKey: eventKey, queryFn: () => first.promise, initialPageParam: null as string | null, getNextPageParam: () => null });
    mockApi.markNotificationRead.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => useMarkNotificationRead(), { wrapper });
    await act(async () => result.current.mutate({ id: 'b' }));
    await waitFor(() => expect(rows(noticeKey)).toEqual([['b', true]]));
    expect(queryClient.getQueryState(eventKey)?.fetchStatus).toBe('fetching');
    await act(async () => first.resolve(feed([item('e')]).pages[0]));
    await waitFor(() => expect(rows(eventKey)).toEqual([['e', false]]));
  });
});
