/**
 * 동아리 채팅 '어디까지 읽었는지' (2026-12-08 사용자: 안 읽은 채팅은 '여기까지 읽었어요' 줄 · 채팅 탭 옆 숫자).
 * 서버에 읽음 정보가 없어서(GET /clubs/{id}/chat-messages 에 unread · lastRead 없음) 동아리마다 마지막으로 본 메시지 시각을 기기에 둬요.
 * - 시각은 서버 메시지 시각(createdAt) 그대로 — 기기 시계가 틀려도 셈이 맞아요.
 * - 처음(기록이 없는 동아리)엔 셈하지 않아요: 숫자 · 줄 없이 지금까지를 읽은 걸로 남겨요 (가입하자마자 숫자가 우르르 뜨지 않게).
 * - 내가 보낸 메시지 · 날짜 줄 · 알림 줄은 세지 않아요. 기기 동아리(예시)는 메시지 시각이 없어서 늘 0 이에요.
 */
import { createStore } from '@/lib/store';

import type { ChatMsg } from '../meet-store';

/** 동아리 id → 마지막으로 본 메시지 시각 (ms) */
type ReadAt = Record<string, number>;

const isReadAt = (v: unknown): v is ReadAt => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => typeof x === 'number');

const store = createStore<ReadAt>({}, { persist: { key: 'club-chat-read', load: (saved, initial) => (isReadAt(saved) ? saved : initial) } });

const timeOf = (m: ChatMsg) => (m.at != null && Number.isFinite(m.at) ? m.at : null);

/** 다른 멤버가 보낸, readAt 뒤에 온 메시지인지 */
export const isUnread = (m: ChatMsg, readAt: number) => {
  const t = timeOf(m);
  return t != null && !m.me && t > readAt;
};

/** 이 동아리에서 마지막으로 본 메시지 시각 (없으면 처음) */
export const clubChatReadAt = (clubId: string): number | undefined => store.get()[clubId];

/** 받은 메시지를 다 본 걸로 (채팅 탭을 보고 있는 동안) */
export function markClubChatRead(clubId: string, msgs: ChatMsg[]) {
  const latest = msgs.reduce((t, m) => Math.max(t, timeOf(m) ?? 0), 0);
  if (!latest) return;
  const was = store.get()[clubId];
  if (was != null && was >= latest) return;
  store.set((s) => ({ ...s, [clubId]: latest }));
}

/** 이 동아리에서 마지막으로 본 메시지 시각을 구독 (채팅 탭 옆 숫자 — club-chat ChatUnreadBadge) */
export const useClubChatReadAt = (clubId: string): number | undefined => store.useStore((s) => s[clubId]);

/** 안 읽은 메시지 수 (기록이 없으면 0) */
export const unreadCount = (msgs: ChatMsg[], readAt: number | undefined) => (readAt == null ? 0 : msgs.filter((m) => isUnread(m, readAt)).length);
