/**
 * 로그인 상태(SessionProvider)가 학습 진도(GET /me/progress)를 /me 와 같이 보내는지 (실서버 · 2026-12-09 앱 켜기).
 * /me 뒤에 보내면 홈이 뜰 때 한꺼번에 나가는 요청 10여 개와 줄을 서서(안드로이드는 한 서버에 동시에 5개) 홈 상황 맵이 늦게 떠요.
 */
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { learnProgressQuery, queryKeys } from '../queries';
import { SessionProvider, useSession } from '../session';
import { tokenStorage } from '../token';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));

const realFetch = globalThis.fetch;
const fetchMock = jest.fn();
let queryClient: QueryClient;
const paths = () => fetchMock.mock.calls.map(([url]) => String(url).replace('https://api.test/app/api/v2', ''));

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  // 앱 쿼리 클라이언트(api/query-client)와 같은 staleTime
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  tokenStorage.clear();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});
// 받은 쿼리의 정리 타이머(gcTime)가 jest 를 붙잡지 않게
afterEach(() => queryClient.clear());
afterAll(() => {
  globalThis.fetch = realFetch;
});

it('토큰이 있으면 /me 를 기다리지 않고 /me/progress 도 같이 보내요 · 받은 값은 진도 쿼리에 들어가요', async () => {
  const progress = { done: [], last: null, chests: [], today: { date: '2026-12-09', done: 0 } };
  const ok = (body: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) }) as unknown as Response;
  // /me 는 아직 안 와요 (스플래시 중) — 끝에 보내 줘요
  let meReply: (r: Response) => void = () => undefined;
  fetchMock.mockImplementation((url: string) =>
    String(url).endsWith('/me')
      ? new Promise<Response>((resolve) => (meReply = resolve))
      : Promise.resolve(ok(String(url).endsWith('/me/progress') ? progress : {})),
  );
  tokenStorage.set({ accessToken: 'a', refreshToken: 'r' });
  const { result } = await renderHook(() => useSession(), { wrapper });
  // 홈 첫 화면이 기다리는 내 캐릭터 · 오늘 수업도 같이 (2026-12-09 속도 점검)
  await waitFor(() => expect(paths()).toEqual(expect.arrayContaining(['/me', '/me/progress', '/me/avatar', '/me/courses/today'])));
  expect(result.current.status).toBe('restoring');
  await waitFor(() => expect(queryClient.getQueryData(queryKeys.learnProgress)).toEqual(progress));
  meReply(ok({ nickname: 'Tammy', needsOnboarding: false }));
  await waitFor(() => expect(result.current.status).toBe('signedIn'));
  // 진도 동기화 · 보상 장부처럼 같은 쿼리를 쓰는 곳이 열려도 다시 받지 않고 받아 둔 값을 써요 (앱 기본 staleTime 30초)
  const reader = await renderHook(() => useQuery(learnProgressQuery()), { wrapper });
  await waitFor(() => expect(reader.result.current.data).toEqual(progress));
  expect(paths().filter((p) => p === '/me/progress')).toHaveLength(1);
});

it('토큰이 없으면 아무것도 보내지 않아요', async () => {
  const { result } = await renderHook(() => useSession(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  expect(fetchMock).not.toHaveBeenCalled();
});
