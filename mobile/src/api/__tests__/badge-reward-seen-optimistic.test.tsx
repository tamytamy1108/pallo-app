/**
 * 배지 · 보상 '본 것으로'가 캐시를 먼저 바꾸는지 (api/use-badges · api/use-rewards · 2026-12-09 속도 점검).
 * 축하 시트 · 받은 창을 닫는 순간 안 본 목록에서 빠지고, 못 보냈으면 되돌려 다음에 다시 띄워요.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { MyBadge } from '../badges';
import { queryKeys } from '../queries';
import type { MyReward } from '../rewards';
import { useMarkBadgesSeen } from '../use-badges';
import { useMarkRewardSeen } from '../use-rewards';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const mockApi = { markBadgesSeen: jest.fn(), postRewardsSeen: jest.fn() };
jest.mock('../badges', () => ({ ...jest.requireActual('../badges'), markBadgesSeen: (...a: unknown[]) => mockApi.markBadgesSeen(...a) }));
jest.mock('../rewards', () => ({ ...jest.requireActual('../rewards'), postRewardsSeen: (...a: unknown[]) => mockApi.postRewardsSeen(...a) }));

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

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  Object.values(mockApi).forEach((f) => f.mockReset());
});
afterEach(() => queryClient.clear());

it('배지: 본 배지가 안 본 목록에서 바로 빠지고, 실패하면 돌아와요', async () => {
  const badge = (code: string) => ({ code, name: code, description: '', imageUrl: null, earned: true, earnedAt: null }) as MyBadge;
  queryClient.setQueryData(queryKeys.unseenBadges, [badge('a'), badge('b'), badge('c')]);
  const unseen = () => queryClient.getQueryData<MyBadge[]>(queryKeys.unseenBadges)?.map((b) => b.code);
  const call = later<void>();
  mockApi.markBadgesSeen.mockReturnValue(call.promise);
  const { result } = await renderHook(() => useMarkBadgesSeen(), { wrapper });
  await act(async () => result.current.mutate(['a', 'c']));
  await waitFor(() => expect(unseen()).toEqual(['b']));
  await act(async () => {
    call.reject(new Error('fail'));
    await call.promise.catch(() => undefined);
  });
  await waitFor(() => expect(unseen()).toEqual(['a', 'b', 'c']));
});

it('보상: 받은 창을 닫으면 바로 본 것으로, 실패하면 안 본 것으로 되돌려요', async () => {
  const reward = (code: string, seen: boolean) => ({ code, seen, progress: 1, grantedAt: '2026-12-09T10:00:00Z' }) as MyReward;
  queryClient.setQueryData(queryKeys.myRewards, [reward('santa', false), reward('snow', true)]);
  const seen = () => queryClient.getQueryData<MyReward[]>(queryKeys.myRewards)?.map((r) => [r.code, r.seen]);
  const call = later<void>();
  mockApi.postRewardsSeen.mockReturnValue(call.promise);
  const { result } = await renderHook(() => useMarkRewardSeen(), { wrapper });
  await act(async () => result.current('santa'));
  await waitFor(() => expect(seen()).toEqual([['santa', true], ['snow', true]]));
  expect(mockApi.postRewardsSeen).toHaveBeenCalledWith(['santa']);
  await act(async () => {
    call.reject(new Error('fail'));
    await call.promise.catch(() => undefined);
  });
  await waitFor(() => expect(seen()).toEqual([['santa', false], ['snow', true]]));
});
