/**
 * 아래 탭마다 서버 데이터를 다시 받는 차례 — 앱으로 돌아오면 보고 있는 탭 것부터 바로, 숨은 탭 것은 그다음에 하나씩.
 * 예전엔 돌아올 때마다 가 본 다섯 탭의 목록 23개를 한꺼번에 다시 받아서, 보고 있는 화면의 받기가 그 뒤에 줄 섰어요
 * (안드로이드는 한 번에 몇 개씩만 보내요 · 2026-12-09). 숨은 탭도 곧(또는 그 탭을 열 때) 새로 받아서 보이는 내용은 같아요.
 *
 * 탭 화면 안의 useQuery 는 tabQueryClient(탭)를 써요 (components/tab-bar 의 TabContent · 캐시는 앱 하나 그대로).
 * 화면이 refetchOnWindowFocus 를 직접 정한 쿼리는 건드리지 않아요.
 */
import { focusManager, type Query, type QueryClient } from '@tanstack/react-query';

import { quietFor } from '@/lib/quiet';

import { queryClient } from './query-client';

/** 앱으로 돌아온 뒤 숨은 탭을 다시 받기 시작하는 때 · 기다릴 때 다시 볼 간격 · 탭 사이 간격 · 화면을 안 만진 시간 */
const BEHIND_AFTER_MS = 1500;
const BEHIND_WAIT_MS = 400;
const BEHIND_STEP_MS = 600;
const BEHIND_QUIET_MS = 800;

type FocusValue = boolean | 'always' | ((query: Query) => boolean | 'always') | undefined;
type TabOptions = { refetchOnWindowFocus?: FocusValue; _tab?: string };

/** 지금 보이는 아래 탭 */
let shown: string | null = null;
/** 앱으로 돌아온 뒤 아직 다시 받지 않은 숨은 탭 */
const behind = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
/** 이 파일이 만든 '보이는 탭만 다시 받기' 함수 → 원래 값(앱 기본값) — 화면이 직접 정한 값과 구별하고, 숨은 탭을 받을 때 원래 값을 따라요 */
const ours = new WeakMap<object, FocusValue>();
const clients = new Map<string, QueryClient>();

const resolveFocus = (base: FocusValue, query: Query) => (typeof base === 'function' ? base(query) : (base ?? true));

/** 탭 화면 안에서 쓸 QueryClient — 앱 하나뿐인 queryClient 그대로(같은 캐시)인데, 앱으로 돌아왔을 때 이 탭이 보일 때만 바로 다시 받아요 */
export function tabQueryClient(tab: string): QueryClient {
  const kept = clients.get(tab);
  if (kept) return kept;
  const focusFns = new Map<FocusValue, (query: Query) => boolean | 'always'>();
  const focusFor = (base: FocusValue) => {
    let f = focusFns.get(base);
    if (!f) {
      f = (query: Query) => (shown === tab ? resolveFocus(base, query) : false);
      ours.set(f, base);
      focusFns.set(base, f);
    }
    return f;
  };
  const defaultQueryOptions = ((options: TabOptions) => {
    const o = queryClient.defaultQueryOptions(options as Parameters<QueryClient['defaultQueryOptions']>[0]) as ReturnType<QueryClient['defaultQueryOptions']> & TabOptions;
    // 화면이 정한 값(또는 이미 탭용으로 바꾼 값)은 그대로
    if (options.refetchOnWindowFocus !== undefined) return o;
    return { ...o, refetchOnWindowFocus: focusFor(o.refetchOnWindowFocus), _tab: tab };
  }) as QueryClient['defaultQueryOptions'];
  // 함수는 queryClient 에 묶어서 (안에서 #캐시를 써요) 한 번만 만들어 둬요 — 꺼낼 때마다 새 함수면 화면의 기억(memo)이 매번 풀려요
  const bound = new Map<PropertyKey, unknown>();
  const client = new Proxy(queryClient, {
    get(target, prop) {
      if (prop === 'defaultQueryOptions') return defaultQueryOptions;
      const v: unknown = Reflect.get(target, prop, target);
      if (typeof v !== 'function') return v;
      let b = bound.get(prop);
      if (!b) {
        b = v.bind(target);
        bound.set(prop, b);
      }
      return b;
    },
  });
  clients.set(tab, client);
  return client;
}

/**
 * 이 탭 화면이 쓰는 쿼리 중 앱으로 돌아왔을 때 다시 받았을 것을 지금 받아요 — 꺼 둔 쿼리 · 화면이 직접 정한 쿼리는 빼고,
 * 원래 값(앱 기본값)을 따라요 ('always' 면 새 것도). 다시 받기 시작한 수를 돌려줘요
 */
function refreshTab(tab: string) {
  let n = 0;
  for (const q of queryClient.getQueryCache().getAll()) {
    if (q.state.fetchStatus === 'fetching') continue;
    // 그 탭 화면의 지켜보기 중 켜져 있는 것 (같은 쿼리를 꺼 둔 칸이 먼저 있어도 켜진 칸이 있으면 받아요)
    const o = q.observers.find((x) => {
      const opt = x.options as TabOptions;
      const focus = opt.refetchOnWindowFocus;
      if (opt._tab !== tab || typeof focus !== 'function' || !ours.has(focus)) return false;
      const enabled = typeof x.options.enabled === 'function' ? x.options.enabled(q) : x.options.enabled;
      return enabled !== false;
    });
    if (!o) continue;
    const want = resolveFocus(ours.get(o.options.refetchOnWindowFocus as object), q);
    if (want === false) continue;
    // 오래됐는지는 지금 시각으로 봐요 — 앱으로 돌아왔을 때 Query 가 다시 받을지 고르는 기준과 같아요 (보는 화면의 지난 결과값은 늦게 바뀌어요)
    const staleTime = typeof o.options.staleTime === 'function' ? o.options.staleTime(q) : o.options.staleTime;
    if (want === 'always' || q.isStaleByTime(staleTime)) {
      void o.refetch({ cancelRefetch: false });
      n += 1;
    }
  }
  return n;
}

/** 숨은 탭 하나씩: 보이는 탭 것을 다 받고 화면을 잠깐 안 만질 때 */
function stepBehind() {
  timer = null;
  const next = behind.values().next().value;
  if (next == null) return;
  if (queryClient.isFetching() > 0 || quietFor() < BEHIND_QUIET_MS) {
    timer = setTimeout(stepBehind, BEHIND_WAIT_MS);
    return;
  }
  behind.delete(next);
  // 받을 게 없던 탭은 쉬지 않고 바로 다음 탭으로
  const n = refreshTab(next);
  if (behind.size) timer = setTimeout(stepBehind, n ? BEHIND_STEP_MS : 0);
}

/**
 * 끌어 내려 새로고침 (components/ui/pull-refresh) — 지금 보이는 화면 것만 바로 다시 받아요.
 * 숨은 탭에만 쓰이는 쿼리는 '오래됨'으로만 표시해 두고, 그 탭을 열 때(또는 화면을 안 만질 때 하나씩) 받아요.
 * 예전엔 다섯 탭 것을 한꺼번에 다시 받아서(20~30개) 보이는 화면 것이 안드로이드 줄 뒤에 섰어요 (2026-12-09 속도 점검).
 */
export function refetchShown(): Promise<unknown> {
  const now: Promise<unknown>[] = [];
  const later = new Set<string>();
  for (const q of queryClient.getQueryCache().getAll()) {
    const on = q.observers.filter((x) => (typeof x.options.enabled === 'function' ? x.options.enabled(q) : x.options.enabled) !== false);
    if (!on.length) continue;
    const tabs = on.map((x) => (x.options as TabOptions)._tab);
    // 탭 밖(앱 맨 바깥 · 탭 위에 열린 화면)이거나 보이는 탭이 쓰면 지금
    if (tabs.some((t) => t == null || t === shown)) {
      const p = q.fetch(undefined, { cancelRefetch: true }).catch(() => undefined);
      // 인터넷이 끊겨 멈춘(paused) 받기는 다시 이어질 때까지 안 끝나요 — 기다리면 새로고침 표시가 계속 돌아요 (refetchQueries 와 같게)
      now.push(q.state.fetchStatus === 'paused' ? Promise.resolve() : p);
      continue;
    }
    q.invalidate();
    for (const t of tabs) if (t) later.add(t);
  }
  if (later.size) {
    for (const t of later) behind.add(t);
    if (timer) clearTimeout(timer);
    timer = setTimeout(stepBehind, BEHIND_AFTER_MS);
  }
  return Promise.all(now);
}

/** 아래 탭이 보여요 (components/tab-bar) — 앱으로 돌아온 뒤 아직 못 받은 탭이면 지금 받아요 */
export function noteTabShown(tab: string) {
  shown = tab;
  if (behind.delete(tab)) refreshTab(tab);
}

focusManager.subscribe((focused) => {
  if (!focused) return;
  for (const t of clients.keys()) if (t !== shown) behind.add(t);
  if (!behind.size) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(stepBehind, BEHIND_AFTER_MS);
});
