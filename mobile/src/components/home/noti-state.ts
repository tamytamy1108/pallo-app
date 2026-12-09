/**
 * 알림 읽음 상태 (프로토타입 NOTIR · notiDot). 맞는 API: 13 `/me/notifications` · 14 `/me/notifications/read`
 * · `/me/notifications/unread-count`. 홈 종의 빨간 점은 안 읽은 알림이 있을 때만 보여요. 읽음은 기기에 남아요.
 */
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useMemo } from 'react';

import { apiConfig } from '@/api/config';
import { UNREAD_POLL_MS, unreadNotificationsQuery } from '@/api/queries';
import { NOTIS, type Noti } from '@/data/home';
import { createStore } from '@/lib/store';
import { isMember, isPro } from '@/state/access';
import { getMe, useMe } from '@/state/me';

/**
 * 이 사람이 받는 알림인지: 회원 = 비회원 전용('only')만 빼고 전부 · 비회원 = guest 표시 알림 + 지점 연동 결과(badge).
 * 프로 전용(pro: 내 노트에 온 고마워요 · 감사 인사)은 프로만.
 */
const forViewer = (member: boolean, pro: boolean) => (n: Noti) => (n.pro && !pro ? false : member ? n.guest !== 'only' : !!n.guest || !!n.badge);
/** 지금 사람 기준으로 거르기 (가짜 서버 알림함 · api/notifications.ts) */
export const forCurrentViewer = (n: Noti) => forViewer(isMember(getMe()), isPro(getMe()))(n);

const store = createStore<Record<string, boolean>>(Object.fromEntries(NOTIS.map((n) => [n.id, n.read])), { persist: { key: 'noti-read' } });

/** 기기에 남기는 새 알림 수 (오래된 것부터 빠져요) */
const KEEP_ARRIVED = 50;

/**
 * 가짜 서버의 새 알림 (개발용 흉내: 지점 연동 결과 · 동아리 · 번개 거절 · 보상). 가짜 알림함(api/notifications mockFeed) 맨 위에 쌓여요.
 * 실서버는 알림이 모두 서버 알림함(/me/notifications)에서 와서 이걸 쓰지 않아요 — 기기 보상(deviceRewards)도 실서버에선 꺼져 있어요.
 */
const arrived = createStore<Noti[]>([], { persist: { key: 'noti-arrived', save: (l) => l.slice(0, KEEP_ARRIVED) } });

const unreadOf = (list: Noti[], read: Record<string, boolean>) => list.filter((n) => !read[n.id]).length;

export const getNotiReadMap = store.get;
/** 가짜 서버의 새 알림 — 가짜 알림함 맨 위 (api/notifications.ts mockFeed) */
export const getArrivedNotis = arrived.get;
/** 알림함 목록: 새로 온 알림 → 원래 알림 (최신 순) */
export function useNotiList() {
  const fresh = arrived.useStore();
  const member = useMe(isMember);
  const pro = useMe(isPro);
  return useMemo(() => [...fresh, ...NOTIS].filter(forViewer(member, pro)), [fresh, member, pro]);
}
/** 기기에 남은 읽음 상태로 센 안 읽은 수 (가짜 서버 응답 · api/home.ts) */
export const countDeviceUnread = () => unreadOf([...arrived.get(), ...NOTIS], store.get());

/**
 * 홈 종 배지 · 알림함의 안 읽은 수.
 * 실제 서버: GET /me/notifications/unread-count (이 화면이 보일 때만 1분마다 — 홈이 다른 탭 뒤에 있는 동안은 쉬어요).
 * 가짜 서버: 기기 읽음 상태로 바로 세요 (누르자마자 점이 꺼지게).
 */
export function useUnreadCount() {
  const fresh = arrived.useStore();
  const member = useMe(isMember);
  const pro = useMe(isPro);
  const freshUnread = store.useStore((s) => unreadOf(fresh.filter(forViewer(member, pro)), s));
  const sampleUnread = store.useStore((s) => unreadOf(NOTIS.filter(forViewer(member, pro)), s));
  const focused = useIsFocused();
  const server = useQuery({ ...unreadNotificationsQuery(), enabled: !apiConfig.useMock, refetchInterval: focused ? UNREAD_POLL_MS : false });
  if (apiConfig.useMock) return sampleUnread + freshUnread;
  return server.data?.count ?? 0;
}
export const markNotiRead = (id: string) => store.set((s) => (s[id] ? s : { ...s, [id]: true }));
export const markAllNotiRead = () => store.set(() => Object.fromEntries([...arrived.get(), ...NOTIS].map((n) => [n.id, true])));

/** 새 알림 받기 (안 읽음으로 맨 위에). 같은 id 면 바꿔 끼워요. 생긴 때(at)를 남겨서 다시 켜도 '3분 전'처럼 맞게 보여요 */
export function addNoti(n: Noti) {
  const fresh = { ...n, at: n.at ?? Date.now() };
  arrived.set((l) => [fresh, ...l.filter((x) => x.id !== n.id)]);
  store.set((s) => ({ ...s, [n.id]: n.read }));
}

/* 공지 새 글 점 (프로토타입 NREAD): 상세를 열면 읽음 */
const noticeStore = createStore<Record<string, boolean>>({}, { persist: { key: 'notice-dot' } });
export const useNoticeRead = (id: string) => noticeStore.useStore((s) => !!s[id]);
export const markNoticeRead = (id: string) => noticeStore.set((s) => (s[id] ? s : { ...s, [id]: true }));
