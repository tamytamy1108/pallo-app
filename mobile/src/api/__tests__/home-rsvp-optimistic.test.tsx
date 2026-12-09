/**
 * 사전 출석 알리기 · 취소 (api/use-today-courses useToggleRsvp · 2026-12-09 속도 점검).
 * 화면이 정한 on 대로 보내요 (받아 둔 preChecked 가 옛 값이어도) · 카드가 바로 바뀌고 실패하면 되돌려요.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { TodayCourse, TodayCourses } from '../home';
import { queryKeys } from '../queries';
import { queryClient } from '../query-client';
import { useToggleRsvp } from '../use-today-courses';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
// 훅이 앱 공용 queryClient 를 바로 써요 — 테스트마다 새로 (앱의 포커스 · 재시도 설정 없이)
jest.mock('../query-client', () => {
  const { QueryClient } = jest.requireActual('@tanstack/react-query');
  return { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } }) };
});
jest.mock('@/components/home/attendance', () => ({ rewardAttendance: jest.fn() }));
jest.mock('../server-rewards', () => ({ announceServerReward: jest.fn() }));

const mockApi = { sendPreCheckIn: jest.fn(), cancelPreCheckIn: jest.fn() };
jest.mock('../home', () => ({
  ...jest.requireActual('../home'),
  sendPreCheckIn: (...a: unknown[]) => mockApi.sendPreCheckIn(...a),
  cancelPreCheckIn: (...a: unknown[]) => mockApi.cancelPreCheckIn(...a),
}));

function later<T>() {
  let resolve: (v: T) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const course = (courseId: string, preChecked: boolean) => ({ courseId, preChecked }) as TodayCourse;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const checked = () => queryClient.getQueryData<TodayCourses>(queryKeys.todayCourses)?.courses.map((c) => [c.courseId, c.preChecked]);

beforeEach(() => {
  Object.values(mockApi).forEach((f) => f.mockReset());
  queryClient.setQueryData<TodayCourses>(queryKeys.todayCourses, { date: '2026-12-09', courses: [course('c1', false), course('c2', false)] });
});
afterEach(() => queryClient.clear());

it('알리기: 보내는 동안 그 수업만 사전 출석 완료, 실패하면 되돌려요', async () => {
  const call = later<void>();
  mockApi.sendPreCheckIn.mockReturnValue(call.promise);
  const { result } = await renderHook(() => useToggleRsvp(), { wrapper });
  await act(async () => result.current.mutate({ course: course('c2', false), date: '2026-12-09', on: true }));
  await waitFor(() => expect(checked()).toEqual([['c1', false], ['c2', true]]));
  expect(mockApi.cancelPreCheckIn).not.toHaveBeenCalled();
  await act(async () => {
    call.reject(new Error('fail'));
    await call.promise.catch(() => undefined);
  });
  await waitFor(() => expect(checked()).toEqual([['c1', false], ['c2', false]]));
});

it('받아 둔 preChecked 가 옛 값(true)이어도 on 대로 알려요 — 취소를 보내지 않아요', async () => {
  mockApi.sendPreCheckIn.mockResolvedValue(undefined);
  const { result } = await renderHook(() => useToggleRsvp(), { wrapper });
  let res: { canceled: boolean } | undefined;
  await act(async () => {
    res = await result.current.mutateAsync({ course: course('c1', true), date: '2026-12-09', on: true });
  });
  expect(mockApi.sendPreCheckIn).toHaveBeenCalledWith({ courseId: 'c1', date: '2026-12-09' });
  expect(mockApi.cancelPreCheckIn).not.toHaveBeenCalled();
  expect(res).toEqual({ canceled: false });
});

it('취소(on=false)는 취소를 보내고 canceled', async () => {
  mockApi.cancelPreCheckIn.mockResolvedValue(undefined);
  const { result } = await renderHook(() => useToggleRsvp(), { wrapper });
  let res: { canceled: boolean } | undefined;
  await act(async () => {
    res = await result.current.mutateAsync({ course: course('c1', true), date: '2026-12-09', on: false });
  });
  expect(mockApi.cancelPreCheckIn).toHaveBeenCalled();
  expect(res).toEqual({ canceled: true });
});
