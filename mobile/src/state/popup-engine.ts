import type { RejectedLink } from '@/api/branch-summary';
import type { LaunchPopup } from '@/data/home';
import type { Badge } from '@/data/my';
import { nowDate } from '@/components/home/attendance';
import { createStore } from '@/lib/store';

/*
 * 팝업 엔진 — 앱이 알아서 띄우는 알림 팝업(연동 반려 · 시즌 보상 · 새 배지 · 공지)의 차례표.
 * - 팝업을 띄우는 곳(런처 훅 · 그리기 부품)은 usePopups() 하나로만 엔진을 제어해요 — "이 팝업 띄워 줘"(request) · "이 종류 치워 줘"(drop).
 *   언제 · 어떤 순서로 띄울지는 엔진이 정해요. 엔진 안 함수는 밖으로 내보내지 않아요.
 * - 한 번에 하나만, POPUP_ORDER 차례대로 띄워요 (같은 차례면 먼저 온 것부터).
 * - 다시 안 띄우기(숨김)도 엔진이 해요 — 팝업마다 따로 저장하지 않아요. 띄우는 순간 이번 실행에선 다시 안 뜨고,
 *   얼마나 숨길지(PopupHide)는 요청의 hide(기본) → 닫을 때 done(hide) 로 바꿀 수 있어요 ('오늘은 그만 보기' = done('today')).
 *   'forever': 이 사용자 · 이 기기에서 다시 안 떠요 · 'today': 오늘 하루 · 'session': 이번 실행 동안만 (다음에 켜면 다시).
 * - 띄우는 자리 · 조건(탭 화면이 맨 앞 · 튜토리얼 없음 · 다른 창 없음)은 components/popups/popup-host.
 */

/** 팝업 종류별로 넘기는 값 */
export type PopupPayloads = {
  linkRejected: RejectedLink;
  /** 보상 id */
  reward: string;
  badge: Badge;
  /** 지금 띄울 공지들 (한 창에서 넘겨 봐요) */
  notice: LaunchPopup[];
};
export type PopupKind = keyof PopupPayloads;

/** 차례 — 앞일수록 먼저 (튜토리얼은 엔진 밖에서 늘 먼저 · 사용자 결정 2026-12-09) */
export const POPUP_ORDER: readonly PopupKind[] = ['linkRejected', 'reward', 'badge', 'notice'];

export type PopupRequest = {
  [K in PopupKind]: {
    /** 같은 팝업인지 가리는 이름 (예: badge:streak-7) — 처리됨도 이걸로 적어요 */
    id: string;
    kind: K;
    payload: PopupPayloads[K];
    /** 닫은 뒤 얼마나 숨길지 기본값 (기본 forever — 서버 알림은 한 번 뜨면 끝). 닫을 때 done(hide) 로 바꿀 수 있어요 */
    hide?: PopupHide;
  };
}[PopupKind];

/** 다시 안 띄우기: 평생 · 오늘 하루 · 이번 실행 동안만 */
export type PopupHide = 'forever' | 'today' | 'session';

type State = { queue: PopupRequest[]; current: PopupRequest | null };
const EMPTY: State = { queue: [], current: null };
const engine = createStore<State>(EMPTY);

/** 기기에 남기는 숨김 — `사용자|id` → 'forever' 또는 숨기는 날(YYYY-MM-DD). 지난 날은 지우고, 오래된 것부터 버려요 */
const MAX_SAVED = 300;
const saved = createStore<Record<string, string>>({}, { persist: { key: 'popup-hidden-v2' } });
const sessionDone = new Set<string>();
let owner = '';

const keyOf = (id: string) => `${owner}|${id}`;
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isHidden = (id: string) => {
  const k = keyOf(id);
  if (sessionDone.has(k)) return true;
  const until = saved.get()[k];
  return until === 'forever' || until === dayOf(nowDate());
};

/**
 * '평생 숨김'을 서버에도 남기는 곳 — 엔진 자리(popup-host)가 정해요 (POST /me/popups/dismiss). 엔진은 서버를 몰라요.
 * 부르는 때: 평생 숨김으로 띄울 때 · 치울 때 · 닫으며 평생으로 바꿀 때, 그리고 기기엔 평생 숨김인데 서버가 또 줄 때(전에 보내다 실패) — 여러 번 보내도 같아요.
 */
let persistForever: (r: PopupRequest) => void = () => {};
/** 요청의 기본 숨김 */
const hideOf = (r: PopupRequest): PopupHide => r.hide ?? 'forever';
const isForever = (id: string) => saved.get()[keyOf(id)] === 'forever';

/** 숨김 적기 — 이번 실행은 늘, 기기에는 forever · today 만 (session 이면 기기에 적힌 것도 지워요) */
function hide(id: string, how: PopupHide) {
  const k = keyOf(id);
  sessionDone.add(k);
  const today = dayOf(nowDate());
  saved.set((m) => {
    const keep = Object.entries(m).filter(([key, until]) => key !== k && (until === 'forever' || until === today));
    if (how !== 'session') keep.push([k, how === 'forever' ? 'forever' : today]);
    return Object.fromEntries(keep.slice(-MAX_SAVED));
  });
}

/** 지금 사용자 — 바뀌면(다른 계정) 줄을 비워요. 처리됨은 사용자별로 따로 적어요 */
function setPopupOwner(userId: string) {
  if (owner === userId) return;
  owner = userId;
  engine.set(EMPTY);
}

/** 팝업 띄워 달라고 줄에 세워요 — 처리했거나 이미 줄에 있으면 아무 일도 없어요 */
function requestPopup(r: PopupRequest) {
  if (isHidden(r.id)) {
    if (isForever(r.id)) persistForever(r);
    return;
  }
  const s = engine.get();
  if (s.current?.id === r.id || s.queue.some((q) => q.id === r.id)) return;
  engine.set({ ...s, queue: [...s.queue, r] });
}

/** 다음 차례를 꺼내 띄워요 (떠 있는 게 있으면 그대로). 꺼내는 순간 기본 숨김(hide)을 적어요 — 닫기 전에 앱이 꺼져도 다시 안 뜨게 */
function takeNextPopup(): PopupRequest | null {
  const s = engine.get();
  if (s.current || !s.queue.length) return null;
  const rank = (r: PopupRequest) => POPUP_ORDER.indexOf(r.kind);
  const next = s.queue.reduce((a, b) => (rank(b) < rank(a) ? b : a));
  hide(next.id, hideOf(next));
  if (hideOf(next) === 'forever') persistForever(next);
  engine.set({ queue: s.queue.filter((q) => q !== next), current: next });
  return next;
}

/** 떠 있던 팝업이 다 닫혔어요 → 다음 차례로. how: 기본 숨김 대신 ('오늘은 그만 보기' = 'today') */
function finishPopup(id: string, how?: PopupHide) {
  const s = engine.get();
  if (s.current?.id !== id) return;
  if (how && how !== hideOf(s.current)) {
    hide(id, how);
    if (how === 'forever') persistForever(s.current);
  }
  engine.set({ ...s, current: null });
}

/** 줄에 선 그 종류를 띄우지 않고 처리됨으로 치워요 (배지 [배지 보기] — 남은 배지는 모두 보기에서 봐요). 치운 것을 돌려줘요 */
function dropPopups<K extends PopupKind>(kind: K): Extract<PopupRequest, { kind: K }>[] {
  const s = engine.get();
  const gone = s.queue.filter((q): q is Extract<PopupRequest, { kind: K }> => q.kind === kind);
  if (!gone.length) return [];
  gone.forEach((r) => {
    hide(r.id, hideOf(r));
    if (hideOf(r) === 'forever') persistForever(r);
  });
  engine.set({ ...s, queue: s.queue.filter((q) => q.kind !== kind) });
  return gone;
}

/** 팝업을 띄우는 곳이 쓰는 제어 — 늘 같은 값이라 효과(useEffect) 의존 배열에 넣어도 돼요 */
const CONTROL = {
  /** 이 팝업 띄워 줘 — 이미 띄웠거나 줄에 있으면 무시 */
  request: requestPopup,
  /** 줄에 선 이 종류를 띄우지 않고 치워 줘 (처리됨으로) — 치운 것을 돌려줘요 */
  drop: dropPopups,
} as const;
export type PopupControl = typeof CONTROL;

/**
 * 팝업 엔진 제어 훅 — 알림 팝업을 띄우는 곳은 이것만 써요.
 * @example
 * const popups = usePopups();
 * useEffect(() => { data?.forEach((b) => popups.request({ id: `badge:${b.code}`, kind: 'badge', payload: b })); }, [data, popups]);
 */
export function usePopups(): PopupControl {
  return CONTROL;
}

/** 엔진 자리(components/popups/popup-host) 전용 — 줄 보기 · 꺼내기 · 닫힘 알리기 · 사용자 정하기 · 서버에 남기기. 런처는 usePopups() */
export const popupHost = {
  useQueue: engine.useStore,
  get: engine.get,
  take: takeNextPopup,
  finish: finishPopup,
  setOwner: setPopupOwner,
  /** '평생 숨김'을 서버에 남기는 함수를 정해요 (한 번) */
  setPersist: (fn: (r: PopupRequest) => void) => {
    persistForever = fn;
  },
};

/** 테스트 · 스토리: 줄 · 숨김을 처음으로 */
export function resetPopupEngine() {
  engine.set(EMPTY);
  sessionDone.clear();
  saved.set({});
  persistForever = () => {};
  owner = '';
}
