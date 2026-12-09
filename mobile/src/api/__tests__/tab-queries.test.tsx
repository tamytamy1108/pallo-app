/**
 * 앱으로 돌아올 때 다시 받기 차례 (api/tab-queries) — 보고 있는 탭 것은 바로, 숨은 탭 것은 그다음에 하나씩 (또는 그 탭을 열 때).
 * 예전엔 돌아올 때마다 가 본 탭의 목록 23개를 한꺼번에 다시 받아서, 보고 있는 화면의 받기가 그 뒤에 줄 섰어요 (2026-12-09).
 */
import { focusManager, onlineManager, QueryClientProvider, QueryObserver, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';

import { queryClient } from '../query-client';
import { noteTabShown, refetchShown, tabQueryClient } from '../tab-queries';

jest.mock('../query-client', () => {
  const { QueryClient } = jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  return { queryClient: new QueryClient({ defaultOptions: { queries: { staleTime: 0, retry: false } } }) };
});
/** 화면을 안 만진 시간 (ms) — 시험에서 바꿔요 */
const mockQuiet = { ms: 10_000 };
jest.mock('@/lib/quiet', () => ({ quietFor: () => mockQuiet.ms }));

const unsubs: (() => void)[] = [];

/** 탭 화면 하나가 쓰는 쿼리처럼: 그 탭용 QueryClient 로 지켜봐요 */
function watch(tab: string, key: string, extra: { refetchOnWindowFocus?: boolean; enabled?: boolean; staleTime?: number } = {}, fetch = jest.fn(async () => key)) {
  const o = new QueryObserver(tabQueryClient(tab), { queryKey: [key], queryFn: fetch, ...extra });
  unsubs.push(o.subscribe(() => {}));
  return fetch;
}

/** 앱이 뒤로 갔다가 돌아와요 */
const resume = () => {
  focusManager.setFocused(false);
  focusManager.setFocused(true);
};

beforeEach(() => {
  jest.useFakeTimers();
  mockQuiet.ms = 10_000;
  queryClient.mount();
});

afterEach(async () => {
  await jest.runOnlyPendingTimersAsync();
  unsubs.splice(0).forEach((u) => u());
  queryClient.clear();
  queryClient.unmount();
  focusManager.setFocused(undefined);
  jest.useRealTimers();
});

it('앱으로 돌아오면 보고 있는 탭만 바로 다시 받고, 숨은 탭은 그다음에 받아요', async () => {
  noteTabShown('a-home');
  const home = watch('a-home', 'a1');
  const lounge = watch('a-lounge', 'a2');
  await jest.advanceTimersByTimeAsync(0);
  expect(home).toHaveBeenCalledTimes(1);
  expect(lounge).toHaveBeenCalledTimes(1);

  resume();
  await jest.advanceTimersByTimeAsync(10);
  expect(home).toHaveBeenCalledTimes(2);
  expect(lounge).toHaveBeenCalledTimes(1);

  await jest.advanceTimersByTimeAsync(2000);
  expect(lounge).toHaveBeenCalledTimes(2);
});

it('숨은 탭을 먼저 열면 그때 바로 받고, 나중에 또 받지 않아요', async () => {
  noteTabShown('b-home');
  watch('b-home', 'b1');
  const event = watch('b-event', 'b2');
  await jest.advanceTimersByTimeAsync(0);

  resume();
  await jest.advanceTimersByTimeAsync(10);
  expect(event).toHaveBeenCalledTimes(1);

  noteTabShown('b-event');
  await jest.advanceTimersByTimeAsync(10);
  expect(event).toHaveBeenCalledTimes(2);

  await jest.advanceTimersByTimeAsync(3000);
  expect(event).toHaveBeenCalledTimes(2);
});

it('숨은 탭은 지금 시각으로 오래됐는지 봐요 (Query 가 다시 받을지 고르는 기준과 같게)', async () => {
  noteTabShown('e-home');
  const fetch = jest.fn(async () => 'e');
  const o = new QueryObserver(tabQueryClient('e-my'), { queryKey: ['e1'], queryFn: fetch, staleTime: 30_000 });
  unsubs.push(o.subscribe(() => {}));
  await jest.advanceTimersByTimeAsync(0);
  // 앱이 뒤에 있던 동안 시간이 흘렀어요 (보는 화면의 지난 결과값은 아직 '새 것')
  const q = queryClient.getQueryCache().find({ queryKey: ['e1'] });
  if (q) q.state.dataUpdatedAt = Date.now() - 60_000;

  resume();
  await jest.advanceTimersByTimeAsync(3000);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('화면이 직접 정한 refetchOnWindowFocus 는 그대로 둬요', async () => {
  noteTabShown('c-home');
  const own = watch('c-lounge', 'c1', { refetchOnWindowFocus: false });
  await jest.advanceTimersByTimeAsync(0);

  resume();
  await jest.advanceTimersByTimeAsync(3000);
  expect(own).toHaveBeenCalledTimes(1);
});

it('탭용 QueryClient 는 같은 캐시를 써요', () => {
  queryClient.setQueryData(['d1'], 'kept');
  expect(tabQueryClient('d-my').getQueryData(['d1'])).toBe('kept');
  expect(tabQueryClient('d-my')).toBe(tabQueryClient('d-my'));
});

it('꺼 둔 쿼리는 숨은 탭을 받을 때도 그대로 · 같은 쿼리를 켜 둔 칸이 있으면 받아요', async () => {
  noteTabShown('g-home');
  const off = watch('g-my', 'g1', { enabled: false });
  const shared = jest.fn(async () => 'g2');
  watch('g-my', 'g2', { enabled: false }, shared);
  watch('g-my', 'g2', {}, shared);
  await jest.advanceTimersByTimeAsync(0);
  expect(off).toHaveBeenCalledTimes(0);
  expect(shared).toHaveBeenCalledTimes(1);

  resume();
  await jest.advanceTimersByTimeAsync(3000);
  expect(off).toHaveBeenCalledTimes(0);
  expect(shared).toHaveBeenCalledTimes(2);
});

it('보이는 탭이 받는 동안 · 화면을 만지는 동안은 숨은 탭을 기다려요', async () => {
  noteTabShown('h-home');
  // 보이는 탭 것은 받는 데 4초 걸려요
  watch('h-home', 'h1', {}, jest.fn(() => new Promise<string>((ok) => setTimeout(() => ok('h1'), 4000))));
  const hidden = watch('h-lounge', 'h2');
  await jest.advanceTimersByTimeAsync(4100);
  expect(hidden).toHaveBeenCalledTimes(1);

  resume();
  await jest.advanceTimersByTimeAsync(3000);
  expect(hidden).toHaveBeenCalledTimes(1);
  // 보이는 탭 것을 다 받았어도 화면을 만지는 중이면 기다려요
  mockQuiet.ms = 100;
  await jest.advanceTimersByTimeAsync(2000);
  expect(hidden).toHaveBeenCalledTimes(1);
  mockQuiet.ms = 10_000;
  await jest.advanceTimersByTimeAsync(1000);
  expect(hidden).toHaveBeenCalledTimes(2);
});

it("앱 기본값이 'always' 면 숨은 탭도 새 것까지 받아요 (원래 기준 그대로)", async () => {
  queryClient.setDefaultOptions({ queries: { staleTime: 0, retry: false, refetchOnWindowFocus: 'always' } });
  try {
    noteTabShown('i-home');
    const fresh = watch('i-my', 'i1', { staleTime: 60_000 });
    await jest.advanceTimersByTimeAsync(0);
    resume();
    await jest.advanceTimersByTimeAsync(3000);
    expect(fresh).toHaveBeenCalledTimes(2);
  } finally {
    queryClient.setDefaultOptions({ queries: { staleTime: 0, retry: false } });
  }
});

it('탭 화면처럼 QueryClientProvider · useQuery · useMutation · useQueryClient 로 써도 같아요', async () => {
  noteTabShown('j-home');
  const homeFetch = jest.fn(async () => 'home');
  const loungeFetch = jest.fn(async () => 'lounge');
  const send = jest.fn(async () => 'sent');
  const seen: { client?: ReturnType<typeof useQueryClient>; mutate?: () => void } = {};
  function Home() {
    useQuery({ queryKey: ['j1'], queryFn: homeFetch });
    const client = useQueryClient();
    const m = useMutation({ mutationFn: send });
    seen.client = client;
    seen.mutate = () => m.mutate();
    return null;
  }
  function Lounge() {
    useQuery({ queryKey: ['j2'], queryFn: loungeFetch });
    return null;
  }
  const r = await render(
    <>
      <QueryClientProvider client={tabQueryClient('j-home')}>
        <Home />
      </QueryClientProvider>
      <QueryClientProvider client={tabQueryClient('j-lounge')}>
        <Lounge />
      </QueryClientProvider>
    </>,
  );
  await jest.advanceTimersByTimeAsync(0);
  expect(homeFetch).toHaveBeenCalledTimes(1);
  expect(loungeFetch).toHaveBeenCalledTimes(1);
  // 꺼낼 때마다 같은 함수 (화면의 기억이 풀리지 않게) · 같은 캐시
  expect(seen.client?.invalidateQueries).toBe(seen.client?.invalidateQueries);
  expect(seen.client?.getQueryData(['j2'])).toBe('lounge');

  resume();
  await jest.advanceTimersByTimeAsync(10);
  expect(homeFetch).toHaveBeenCalledTimes(2);
  expect(loungeFetch).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(3000);
  expect(loungeFetch).toHaveBeenCalledTimes(2);

  seen.mutate?.();
  await jest.advanceTimersByTimeAsync(10);
  expect(send).toHaveBeenCalledTimes(1);
  await r.unmount();
});

it('끌어 내려 새로고침은 보이는 탭 · 탭 밖 것만 바로, 숨은 탭 것은 그 탭을 열 때 받아요', async () => {
  noteTabShown('k-home');
  const home = watch('k-home', 'k1');
  const lounge = watch('k-lounge', 'k2');
  const off = watch('k-home', 'k4', { enabled: false });
  const rootFetch = jest.fn(async () => 'root');
  const root = new QueryObserver(queryClient, { queryKey: ['k3'], queryFn: rootFetch });
  unsubs.push(root.subscribe(() => {}));
  await jest.advanceTimersByTimeAsync(0);

  mockQuiet.ms = 100; // 화면을 만지는 중 — 숨은 탭은 아직
  await refetchShown();
  expect(home).toHaveBeenCalledTimes(2);
  expect(rootFetch).toHaveBeenCalledTimes(2);
  expect(lounge).toHaveBeenCalledTimes(1);
  expect(off).toHaveBeenCalledTimes(0);
  expect(queryClient.getQueryState(['k2'])?.isInvalidated).toBe(true);

  noteTabShown('k-lounge');
  await jest.advanceTimersByTimeAsync(10);
  expect(lounge).toHaveBeenCalledTimes(2);
  mockQuiet.ms = 10_000;
  await jest.advanceTimersByTimeAsync(3000);
  expect(lounge).toHaveBeenCalledTimes(2);
});

it('끌어 내려 새로고침 뒤 숨은 탭은 화면을 안 만질 때 하나씩 받아요', async () => {
  noteTabShown('l-home');
  watch('l-home', 'l1');
  const my = watch('l-my', 'l2');
  await jest.advanceTimersByTimeAsync(0);
  await refetchShown();
  expect(my).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(3000);
  expect(my).toHaveBeenCalledTimes(2);
});

it('인터넷이 끊겨 멈춘 받기는 기다리지 않아요 (새로고침 표시가 계속 돌지 않게)', async () => {
  noteTabShown('m-home');
  watch('m-home', 'm1');
  await jest.advanceTimersByTimeAsync(0);
  onlineManager.setOnline(false);
  try {
    let done = false;
    void refetchShown().then(() => (done = true));
    await jest.advanceTimersByTimeAsync(10);
    expect(done).toBe(true);
  } finally {
    onlineManager.setOnline(true);
  }
});
