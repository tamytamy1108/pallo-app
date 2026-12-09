/**
 * 알림 설정 토글 저장 (api/use-notification-settings useSaveNotificationSettings · 2026-12-09 속도 점검).
 * 빠르게 두 번 누르면 PUT 을 차례로 보내요 (scope) — 앞 응답이 뒤에 누른 토글을 되돌리지 않고,
 * 앞이 실패해도 그 토글만 되돌려요 (뒤에 누른 토글은 그대로).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getSettings, updateSettings } from '@/components/account/store';

import type { NotificationSettingsBody, NotificationSettingsDto } from '../notification-settings';
import { useSaveNotificationSettings } from '../use-notification-settings';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const mockApi = { saveNotificationSettings: jest.fn() };
jest.mock('../notification-settings', () => ({
  ...jest.requireActual('../notification-settings'),
  saveNotificationSettings: (...a: unknown[]) => mockApi.saveNotificationSettings(...a),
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

let queryClient: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
/** 서버가 받은 본문을 그대로 돌려줘요 */
const echo = (b: NotificationSettingsBody): NotificationSettingsDto => ({ ...b, marketingAgreedAt: null });
const toggles = () => {
  const s = getSettings();
  return { nPush: s.nPush, shareProgress: s.shareProgress };
};

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  mockApi.saveNotificationSettings.mockReset();
  updateSettings({ nPush: true, nMkt: false, shareProgress: true });
});
afterEach(() => queryClient.clear());

it('두 번 누르면 차례로 보내고, 앞 응답이 뒤 토글을 덮지 않아요', async () => {
  const first = later<NotificationSettingsDto>();
  const second = later<NotificationSettingsDto>();
  mockApi.saveNotificationSettings.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { result } = await renderHook(() => useSaveNotificationSettings(), { wrapper });

  await act(async () => result.current.mutate({ nPush: false }));
  await act(async () => result.current.mutate({ shareProgress: false }));
  // 두 토글 모두 바로 보여요 · 서버엔 아직 하나만 갔어요 (앞이 끝나야 뒤를 보내요)
  expect(toggles()).toEqual({ nPush: false, shareProgress: false });
  await waitFor(() => expect(mockApi.saveNotificationSettings).toHaveBeenCalledTimes(1));

  // 앞 응답은 뒤 토글 전 값(shareProgress true)을 돌려줘요 — 그래도 화면은 뒤 토글 그대로
  await act(async () => {
    first.resolve({ push: false, marketing: false, marketingAgreedAt: null, shareProgress: true });
    await first.promise;
  });
  expect(toggles()).toEqual({ nPush: false, shareProgress: false });

  // 뒤 PUT 은 두 토글을 다 담아 보내요
  await waitFor(() => expect(mockApi.saveNotificationSettings).toHaveBeenCalledTimes(2));
  const body = mockApi.saveNotificationSettings.mock.calls[1][0] as NotificationSettingsBody;
  expect(body).toMatchObject({ push: false, shareProgress: false });
  await act(async () => {
    second.resolve(echo(body));
    await second.promise;
  });
  expect(toggles()).toEqual({ nPush: false, shareProgress: false });
});

it('앞이 실패하면 그 토글만 되돌리고, 뒤에 누른 토글은 그대로', async () => {
  const first = later<NotificationSettingsDto>();
  mockApi.saveNotificationSettings.mockReturnValueOnce(first.promise).mockImplementation((b: NotificationSettingsBody) => Promise.resolve(echo(b)));
  const { result } = await renderHook(() => useSaveNotificationSettings(), { wrapper });

  await act(async () => result.current.mutate({ nPush: false }));
  await act(async () => result.current.mutate({ shareProgress: false }));
  await act(async () => {
    first.reject(new Error('fail'));
    await first.promise.catch(() => undefined);
  });
  await waitFor(() => expect(mockApi.saveNotificationSettings).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(toggles()).toEqual({ nPush: true, shareProgress: false }));
});
