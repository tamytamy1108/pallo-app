/**
 * 차단 · 해제 (api/use-blocks useBlockMutation · 2026-12-09 속도 점검).
 * 해제는 차단 목록 줄을 바로 빼고 수를 줄여요 (실패하면 되돌려요).
 * 끝나면 차단이 걸리는 목록만 다시 받아요 — 진도 · 교재 · 맵 같은 건 다시 받지 않아요.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { BlockedMember, BlockPage } from '../blocks';
import { blockKeys, useBlockMutation } from '../use-blocks';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const mockApi = { setBlocked: jest.fn() };
jest.mock('../blocks', () => ({ ...jest.requireActual('../blocks'), setBlocked: (...a: unknown[]) => mockApi.setBlocked(...a) }));

function later<T>() {
  let resolve: (v: T) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let queryClient: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const member = (code: string) => ({ code, displayName: code }) as BlockedMember;
const page = () => queryClient.getQueryData<BlockPage>(blockKeys.all);

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  mockApi.setBlocked.mockReset();
  queryClient.setQueryData<BlockPage>(blockKeys.all, { items: [member('A'), member('B')], nextCursor: null, total: 2 });
});
afterEach(() => queryClient.clear());

it('해제: 보내는 동안 줄이 빠지고 수가 줄어요, 실패하면 되돌려요', async () => {
  const call = later<void>();
  mockApi.setBlocked.mockReturnValue(call.promise);
  const { result } = await renderHook(() => useBlockMutation(), { wrapper });
  await act(async () => result.current.mutate({ code: 'A', name: 'A', on: false }));
  await waitFor(() => expect(page()?.items.map((m) => m.code)).toEqual(['B']));
  expect(page()?.total).toBe(1);
  await act(async () => {
    call.reject(new Error('fail'));
    await call.promise.catch(() => undefined);
  });
  await waitFor(() => expect(page()?.items.map((m) => m.code)).toEqual(['A', 'B']));
  expect(page()?.total).toBe(2);
});

it('끝나면 차단이 걸리는 목록만 다시 받아요 (진도 · 교재 · 내 설정은 그대로)', async () => {
  mockApi.setBlocked.mockResolvedValue(undefined);
  const keys = [
    ['community', 'posts', 'all', ''],
    ['members', 'X', 'profile'],
    ['me', 'notifications', 'list', 'all'],
    ['learn-progress'],
    ['library', 'maps'],
    ['me', 'mypage'],
    ['me', 'preferences'],
  ];
  keys.forEach((k) => queryClient.setQueryData(k, { v: 1 }));
  const { result } = await renderHook(() => useBlockMutation(), { wrapper });
  await act(async () => {
    await result.current.mutateAsync({ code: 'Z', name: 'Z', on: true });
  });
  await waitFor(() => expect(queryClient.getQueryState(['community', 'posts', 'all', ''])?.isInvalidated).toBe(true));
  const stale = (k: unknown[]) => queryClient.getQueryState(k)?.isInvalidated;
  expect(stale(['members', 'X', 'profile'])).toBe(true);
  expect(stale(['me', 'notifications', 'list', 'all'])).toBe(true);
  expect(stale(blockKeys.all as unknown as unknown[])).toBe(true);
  expect(stale(['learn-progress'])).toBe(false);
  expect(stale(['library', 'maps'])).toBe(false);
  // 마이 숫자(팔로잉 · 팔로워 · 참여 중)는 차단으로 바뀌어요 · 내 설정은 그대로
  expect(stale(['me', 'mypage'])).toBe(true);
  expect(stale(['me', 'preferences'])).toBe(false);
});
