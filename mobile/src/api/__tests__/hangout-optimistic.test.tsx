/**
 * 번개 바꾸기 훅이 캐시를 먼저 바꾸는지 (api/use-meet-lounge · api/use-hangout-extras · 2026-12-09 속도 점검).
 * 수락 · 거절은 신청 줄을 번개 상세 · 마이 신청 관리 두 목록에서 바로 빼고(빈 번개 묶음도), 실패하면 되돌려요.
 * 빈자리 알림은 누르는 순간 켜지고, 실패하면 앞 값으로 돌아가요.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { VacancyAlert } from '../hangout-extras';
import type { HangoutJoinRequest, MyHangoutJoinRequests } from '../meet-lounge';
import { queryKeys } from '../queries';
import { hangoutExtrasKeys, useSetVacancyAlert } from '../use-hangout-extras';
import { useApproveHangoutJoin, useDecideHangoutJoin } from '../use-meet-lounge';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));

const mockApi = { approveHangoutJoin: jest.fn(), rejectHangoutJoin: jest.fn(), setVacancyAlert: jest.fn() };
jest.mock('../meet-lounge', () => ({
  ...jest.requireActual('../meet-lounge'),
  approveHangoutJoin: (...a: unknown[]) => mockApi.approveHangoutJoin(...a),
  rejectHangoutJoin: (...a: unknown[]) => mockApi.rejectHangoutJoin(...a),
}));
jest.mock('../hangout-extras', () => ({
  ...jest.requireActual('../hangout-extras'),
  setVacancyAlert: (...a: unknown[]) => mockApi.setVacancyAlert(...a),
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

const req = (id: number): HangoutJoinRequest => ({ id, memberCode: `M${id}`, memberName: `멤버${id}`, avatarPath: null, requestedAt: '2026-12-08T10:00:00Z', expiresAt: '2026-12-10T10:00:00Z' });
const group = (hangoutId: string, ids: number[]): MyHangoutJoinRequests => ({ hangoutId, title: hangoutId, branchName: '하남', date: '2026-12-20', time: '19:00:00', requests: ids.map(req) });

let queryClient: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const oneKey = queryKeys.hangoutJoinRequests('h1');
const one = () => queryClient.getQueryData<HangoutJoinRequest[]>(oneKey)?.map((r) => r.id);
const mine = () => queryClient.getQueryData<MyHangoutJoinRequests[]>(queryKeys.myHangoutJoinRequests)?.map((g) => [g.hangoutId, g.requests.map((r) => r.id)]);

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  Object.values(mockApi).forEach((f) => f.mockReset());
  queryClient.setQueryData(oneKey, [req(1), req(2)]);
  queryClient.setQueryData(queryKeys.myHangoutJoinRequests, [group('h1', [1, 2]), group('h2', [7])]);
});
afterEach(() => queryClient.clear());

describe('참여 신청 수락 · 거절', () => {
  it('번개 상세에서 수락: 두 목록에서 그 줄이 바로 빠지고, 실패하면 돌아와요', async () => {
    const call = later<never>();
    mockApi.approveHangoutJoin.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useApproveHangoutJoin('h1'), { wrapper });
    await act(async () => result.current.mutate(2));
    await waitFor(() => expect(one()).toEqual([1]));
    expect(mine()).toEqual([
      ['h1', [1]],
      ['h2', [7]],
    ]);
    await act(async () => {
      call.reject(new Error('fail'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(one()).toEqual([1, 2]));
    expect(mine()).toEqual([
      ['h1', [1, 2]],
      ['h2', [7]],
    ]);
  });

  it('신청 관리에서 거절: 마지막 신청이면 번개 묶음도 빠져요', async () => {
    mockApi.rejectHangoutJoin.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => useDecideHangoutJoin(), { wrapper });
    await act(async () => result.current.mutate({ hangoutId: 'h2', participantId: 7, reject: { reasonCode: 'SCHEDULE' } }));
    await waitFor(() => expect(mine()).toEqual([['h1', [1, 2]]]));
    expect(mockApi.rejectHangoutJoin).toHaveBeenCalledWith('h2', 7, { reasonCode: 'SCHEDULE' });
    // 다른 번개 상세 목록은 그대로
    expect(one()).toEqual([1, 2]);
  });
});

describe('빈자리 알림', () => {
  const key = hangoutExtrasKeys.vacancyAlert('h1');

  it('누르는 순간 켜지고, 실패하면 꺼진 상태로 돌아가요', async () => {
    queryClient.setQueryData<VacancyAlert>(key, { on: false });
    const call = later<VacancyAlert>();
    mockApi.setVacancyAlert.mockReturnValue(call.promise);
    const { result } = await renderHook(() => useSetVacancyAlert('h1'), { wrapper });
    await act(async () => result.current.mutate(true));
    await waitFor(() => expect(queryClient.getQueryData<VacancyAlert>(key)).toEqual({ on: true }));
    await act(async () => {
      call.reject(new Error('409'));
      await call.promise.catch(() => undefined);
    });
    await waitFor(() => expect(queryClient.getQueryData<VacancyAlert>(key)).toEqual({ on: false }));
  });
});
