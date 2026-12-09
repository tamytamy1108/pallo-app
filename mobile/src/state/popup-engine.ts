import type { RejectedLink } from '@/api/branch-summary';
import type { LaunchPopup } from '@/data/home';
import type { Badge } from '@/data/my';
import { createStore } from '@/lib/store';

/*
 * 팝업 엔진 — 앱이 알아서 띄우는 알림 팝업(연동 반려 · 시즌 보상 · 새 배지 · 공지)의 차례표.
 * - 런처(훅)는 "이 팝업 띄워 줘"(requestPopup)만 해요. 언제 · 어떤 순서로 띄울지는 엔진이 정해요.
 * - 한 번에 하나만, POPUP_ORDER 차례대로 띄워요 (같은 차례면 먼저 온 것부터).
 * - 띄우는 순간 '처리됨'으로 적어 두고, 같은 id 는 다시 요청해도 안 띄워요.
 *   remember 'device'(기본): 기기에 남아 앱을 다시 켜도 안 떠요 (사용자별) · 'session': 이번 실행 동안만.
 * - 띄우는 자리 · 조건(탭 화면이 맨 앞 · 튜토리얼 없음 · 다른 창 없음)은 components/popups/popup-host.
 */

/** 팝업 종류별로 넘기는 값 */
export type PopupPayloads = {
  linkRejected: { link: RejectedLink; total: number };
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
    /** 처리됨을 얼마나 기억할지 (기본 device) */
    remember?: 'device' | 'session';
  };
}[PopupKind];

type State = { queue: PopupRequest[]; current: PopupRequest | null };
const EMPTY: State = { queue: [], current: null };
const engine = createStore<State>(EMPTY);

/** 기기에 남기는 처리됨 — `사용자|id`, 오래된 것부터 버려요 */
const MAX_SAVED = 300;
const deviceDone = createStore<string[]>([], { persist: { key: 'popup-handled' } });
const sessionDone = new Set<string>();
let owner = '';

const keyOf = (id: string) => `${owner}|${id}`;
const isDone = (id: string) => sessionDone.has(keyOf(id)) || deviceDone.get().includes(keyOf(id));

function markDone(r: PopupRequest) {
  const k = keyOf(r.id);
  sessionDone.add(k);
  if (r.remember !== 'session') deviceDone.set((list) => [...list.filter((x) => x !== k), k].slice(-MAX_SAVED));
}

/** 지금 사용자 — 바뀌면(다른 계정) 줄을 비워요. 처리됨은 사용자별로 따로 적어요 */
export function setPopupOwner(userId: string) {
  if (owner === userId) return;
  owner = userId;
  engine.set(EMPTY);
}

/** 팝업 띄워 달라고 줄에 세워요 — 처리했거나 이미 줄에 있으면 아무 일도 없어요 */
export function requestPopup(r: PopupRequest) {
  if (isDone(r.id)) return;
  const s = engine.get();
  if (s.current?.id === r.id || s.queue.some((q) => q.id === r.id)) return;
  engine.set({ ...s, queue: [...s.queue, r] });
}

/** 다음 차례를 꺼내 띄워요 (떠 있는 게 있으면 그대로). 꺼내는 순간 처리됨 */
export function takeNextPopup(): PopupRequest | null {
  const s = engine.get();
  if (s.current || !s.queue.length) return null;
  const rank = (r: PopupRequest) => POPUP_ORDER.indexOf(r.kind);
  const next = s.queue.reduce((a, b) => (rank(b) < rank(a) ? b : a));
  markDone(next);
  engine.set({ queue: s.queue.filter((q) => q !== next), current: next });
  return next;
}

/** 떠 있던 팝업이 다 닫혔어요 → 다음 차례로 */
export function finishPopup(id: string) {
  const s = engine.get();
  if (s.current?.id === id) engine.set({ ...s, current: null });
}

/** 줄에 선 그 종류를 띄우지 않고 처리됨으로 치워요 (배지 [배지 보기] — 남은 배지는 모두 보기에서 봐요). 치운 것을 돌려줘요 */
export function dropPopups<K extends PopupKind>(kind: K): Extract<PopupRequest, { kind: K }>[] {
  const s = engine.get();
  const gone = s.queue.filter((q): q is Extract<PopupRequest, { kind: K }> => q.kind === kind);
  if (!gone.length) return [];
  gone.forEach(markDone);
  engine.set({ ...s, queue: s.queue.filter((q) => q.kind !== kind) });
  return gone;
}

export const usePopupEngine = engine.useStore;
export const getPopupEngine = engine.get;

/** 테스트 · 스토리: 줄 · 처리됨을 처음으로 */
export function resetPopupEngine() {
  engine.set(EMPTY);
  sessionDone.clear();
  deviceDone.set([]);
  owner = '';
}
