/**
 * 알림함 목록 · 읽음 · 모두 읽음 (api/notifications.ts) 을 알림함 화면 줄 모양으로 바꿔요.
 * 줄을 누르면 갈 곳은 서버 meta 로 정해요 — 공지 게시 알림은 공지 상세, 참조가 있는 알림은 푸시 배너와 같은 규칙(push-to-banner hrefOf).
 * 줄 앞은 일으킨 회원(서버 actor)이 있으면 그 얼굴, 지점 연동 결과면 연동됨 · 못 찾음 동그라미, 아니면 종류(type) 아이콘이에요.
 * 탭마다 보이는 행동(버튼 등)은 탭 기능을 붙일 때 meta 모양을 늘려 여기서 정해요. 지금 탭은 전체 · 공지 둘이에요.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';

import type { Noti, NotiIcon } from '@/data/home';
import type { Feature } from '@/state/access';
import { agoLabel, dateLabel } from '@/lib/when';

import { isNotFound } from './errors';

import {
  fetchNotifications,
  likeNotification,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationCategory,
  type NotificationFeed,
  type NotificationItem,
} from './notifications';
import type { UnreadNotificationCount } from './home';
import { bugReportHref, hrefOf, notificationDetailHref } from './push-to-banner';
import { notificationQuery, queryKeys } from './queries';
import { loadedOnly } from './query-client';

/** 알림함 탭 (서버 category) — null = 전체 */
export const NOTIFICATION_TABS: { key: NotificationCategory | null; label: string }[] = [
  { key: null, label: '전체' },
  { key: 'NOTICE', label: '공지' },
];

/** 알림함 한 줄 */
export type NotiRowView = {
  id: string;
  title: string;
  body: string | null;
  time: string;
  read: boolean;
  /** 누르면 갈 화면 — 없으면 읽음만 */
  href: string | null;
  /** 참조 종류(백엔드 PushNotificationType) — 누를 때 그 종류의 데이터를 다시 받아요 (api/push-refresh) */
  refType: string | null;
  /** 누르면 알림 속 단계가 아니라 내가 마지막으로 공부한 곳으로 (친구 퀘스트 성공 · 기기 알림만) */
  toMyLast: boolean;
  icon: NotiIcon;
  /** 일으킨 회원 (서버 actor) — 서버 얼굴 이미지 · 없으면 이름으로 그린 얼굴 */
  actor?: { name: string; avatarPath: string | null };
  /** 가짜 서버 예시의 얼굴 모양 (extras) */
  who?: Noti['who'];
  badge?: Noti['badge'];
  action?: string;
  /** 줄 버튼이 [좋아요] 하트 (받은 '같이 갈래요?' 알림 · meta SESSION_INVITE) */
  like: boolean;
  /** [좋아요]를 눌렀는지 */
  liked: boolean;
};

/** 알림 → 갈 화면. 상세형(display DETAIL)이면 알림 상세, 모르는 meta 모양이면 null (읽음만). display 가 없으면(옛 서버) 이동형 */
function hrefOfItem(item: NotificationItem): string | null {
  if (item.display === 'DETAIL') return String(notificationDetailHref(item.id));
  if (item.extras) return item.extras.href;
  return linkHrefOf(item);
}

/** 이동형 갈 곳 — meta 가 가리키는 화면 (알림 상세의 '보러 가기'도 이 규칙) */
function linkHrefOf(item: NotificationItem): string | null {
  const meta = item.meta;
  if (!meta) return null;
  switch (meta.kind) {
    case 'NOTICE':
      return `/notice/${encodeURIComponent(meta.noticeId)}`;
    case 'BUG_REPORT':
      return String(bugReportHref(meta.reportId));
    case 'REFERENCE': {
      const href = hrefOf(meta.referenceType, meta.referenceId);
      // 연기 · 지점 이동 결과는 아직 상세 화면이 없어 푸시는 알림함으로 보내요 — 알림함 안에서는 읽음만
      return href && href !== '/notifications' ? String(href) : null;
    }
    default:
      return null;
  }
}

/**
 * 알림 종류(type — 백엔드 MemberNotificationType) → 줄 아이콘. 모르는 종류는 공지 압정.
 * 프로 노트 · 글은 펜, 세션 초대는 책, 번개 · 동아리 · 호스트는 번개, 정기 모임 · 연기 · 수업 변경 · 지점 이동은 달력, 챌린지는 불꽃, 이벤트 · 배지 · 보상은 깃발.
 */
function iconOfType(type: string): NotiIcon {
  if (type.startsWith('PROS_NOTE') || type.startsWith('POST_') || type.startsWith('COMMENT_') || type.startsWith('CLUB_BOARD')) return 'pen';
  if (type.startsWith('SESSION_INVITE')) return 'book';
  if (type.startsWith('CLUB_MEETING') || type.startsWith('DEFERRAL') || type.startsWith('COURSE_CHANGE') || type.startsWith('BRANCH_TRANSFER')) return 'cal';
  if (type.startsWith('HANGOUT') || type.startsWith('CLUB_') || type.startsWith('HOST_CERTIFICATION')) return 'bolt';
  if (type.startsWith('CHALLENGE')) return 'flame';
  if (type.startsWith('EVENT') || type === 'BADGE_EARNED' || type === 'REWARD_EARNED' || type === 'SPARK_EARNED') return 'flag';
  return 'tack';
}

function iconOf(item: NotificationItem): NotiIcon {
  if (item.extras) return item.extras.icon ?? 'tack';
  return iconOfType(item.type);
}

/** 지점 연동 결과 동그라미 — 승인 = 연동됨(ok) · 반려 = 못 찾음(fail) */
function badgeOf(item: NotificationItem): Noti['badge'] {
  if (item.extras) return item.extras.badge;
  if (item.type === 'BRANCH_LINK_APPROVED') return 'ok';
  if (item.type === 'BRANCH_LINK_REJECTED') return 'fail';
  return undefined;
}

/** 서버 알림 한 줄 → 알림함 줄 모양 (테스트도 씀) */
export function toNotiRow(item: NotificationItem): NotiRowView {
  const x = item.extras;
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    time: x?.time ?? agoLabel(Date.parse(item.createdAt)),
    read: item.read,
    href: hrefOfItem(item),
    refType: item.meta?.kind === 'REFERENCE' ? item.meta.referenceType : null,
    toMyLast: !!x?.toMyLast,
    icon: iconOf(item),
    actor: item.actor ? { name: item.actor.name, avatarPath: item.actor.avatarPath } : undefined,
    who: x?.who,
    badge: badgeOf(item),
    action: x?.action,
    like: item.meta?.kind === 'SESSION_INVITE',
    liked: item.meta?.kind === 'SESSION_INVITE' && item.meta.liked,
  };
}

/**
 * 알림함 목록 — 최신 순, 끝까지 내리면 fetchNextPage 로 다음 쪽을 이어 붙여요.
 * 가짜 서버는 기기 알림(개발용 흉내 · 예시)을 응답에 섞어 줘요 (api/notifications mockFeed).
 */
export function useNotificationFeed(category: NotificationCategory | null) {
  const queryClient = useQueryClient();
  const q = useInfiniteQuery({
    queryKey: queryKeys.notifications(category),
    queryFn: async ({ pageParam, signal }) => {
      const feed = await fetchNotifications({ category, cursor: pageParam }, { signal });
      // 목록이 탭과 상관없는 전체 안 읽은 수를 같이 줘요 — 종 배지 수를 따로 다시 받지 않고 이 값으로 맞춰요
      queryClient.setQueryData<UnreadNotificationCount>(queryKeys.unreadNotifications, { count: feed.unreadCount });
      return feed;
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const rows = useMemo(() => (q.data?.pages ?? []).flatMap((p) => p.items).map(toNotiRow), [q.data]);
  return { q, rows };
}

type FeedCache = InfiniteData<NotificationFeed, string | null>;

/** 캐시에 있는 알림함 목록(모든 탭)의 줄을 바로 읽음으로 — 서버 응답을 기다리지 않고 점이 꺼지게 */
function markCachedRead(queryClient: ReturnType<typeof useQueryClient>, match: (id: string) => boolean) {
  queryClient.setQueriesData<FeedCache>({ queryKey: queryKeys.notificationsAll }, (data) =>
    data ? { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map((i) => (match(i.id) ? { ...i, read: true } : i)) })) } : data,
  );
}

/** 목록 · 알림 상세 · 홈 종 배지를 서버 값으로 다시 받아요 */
const refreshAll = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.notificationsAll }),
    queryClient.invalidateQueries({ queryKey: NOTIFICATION_DETAILS }),
    queryClient.invalidateQueries({ queryKey: queryKeys.unreadNotifications }),
  ]);

/** 알림 상세 캐시 전부 (queryKeys.notification(id) 의 앞부분) */
const NOTIFICATION_DETAILS = ['me', 'notifications', 'detail'] as const;

/** 읽음을 바꾸기 전 캐시 — 실패하면 이대로 되돌려요 */
type ReadSnapshot = {
  lists: [readonly unknown[], FeedCache | undefined][];
  details: [readonly unknown[], NotificationItem | undefined][];
  count: UnreadNotificationCount | undefined;
};

/**
 * 읽음 낙관 반영 — 목록 줄 · 알림 상세 · 종 배지 수를 먼저 바꿔요. 받는 중인 목록 · 수가 옛 값으로 덮지 않게 먼저 멈춰요.
 * count: 새 안 읽은 수 (지금 수 → 새 수)
 */
async function applyRead(queryClient: ReturnType<typeof useQueryClient>, match: (id: string) => boolean, count: (n: number) => number): Promise<ReadSnapshot> {
  // 이미 받은 것만 멈춰요 (처음 받는 중인 탭은 그대로 — query-client loadedOnly)
  await Promise.all([
    queryClient.cancelQueries({ queryKey: queryKeys.notificationsAll, ...loadedOnly }),
    queryClient.cancelQueries({ queryKey: queryKeys.unreadNotifications, ...loadedOnly }),
  ]);
  const snap: ReadSnapshot = {
    lists: queryClient.getQueriesData<FeedCache>({ queryKey: queryKeys.notificationsAll }),
    details: queryClient.getQueriesData<NotificationItem>({ queryKey: NOTIFICATION_DETAILS }),
    count: queryClient.getQueryData<UnreadNotificationCount>(queryKeys.unreadNotifications),
  };
  markCachedRead(queryClient, match);
  queryClient.setQueriesData<NotificationItem>({ queryKey: NOTIFICATION_DETAILS }, (d) => (d && match(d.id) && !d.read ? { ...d, read: true } : d));
  if (snap.count) queryClient.setQueryData<UnreadNotificationCount>(queryKeys.unreadNotifications, { count: Math.max(0, count(snap.count.count)) });
  return snap;
}

function restoreRead(queryClient: ReturnType<typeof useQueryClient>, snap: ReadSnapshot | undefined) {
  if (!snap) return;
  for (const [key, d] of snap.lists) queryClient.setQueryData(key, d);
  for (const [key, d] of snap.details) queryClient.setQueryData(key, d);
  if (snap.count) queryClient.setQueryData(queryKeys.unreadNotifications, snap.count);
}

/** 캐시(목록 · 상세)에 그 알림이 안 읽음으로 남아 있는지 — 이미 읽은 줄이면 종 배지 수를 빼지 않아요 */
function cachedUnread(queryClient: ReturnType<typeof useQueryClient>, id: string): boolean {
  const detail = queryClient.getQueryData<NotificationItem>(queryKeys.notification(id));
  if (detail) return !detail.read;
  for (const [, d] of queryClient.getQueriesData<FeedCache>({ queryKey: queryKeys.notificationsAll })) {
    const hit = d?.pages.flatMap((p) => p.items).find((i) => i.id === id);
    if (hit) return !hit.read;
  }
  return false;
}

/**
 * 한 줄 읽음 — 줄 점 · 상세 · 종 배지 수(-1)를 먼저 바꾸고, 실패하면 되돌린 뒤 다시 받아요.
 * 성공하면 종 배지 수만 다시 받아요 (목록 · 상세는 이미 맞게 바꿨어요 — 탭마다 · 상세마다 다시 받지 않게)
 */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (row: Pick<NotiRowView, 'id'>) => markNotificationRead(row.id),
    onMutate: (row) => {
      const was = cachedUnread(queryClient, row.id);
      return applyRead(queryClient, (id) => id === row.id, (n) => (was ? n - 1 : n));
    },
    onError: (_e, _row, snap) => {
      restoreRead(queryClient, snap);
      void refreshAll(queryClient);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.unreadNotifications }),
  });
}

/** 캐시에 있는 알림함 목록(모든 탭)에서 그 '같이 갈래요?' 줄의 좋아요를 바로 바꿔요 */
function setCachedLiked(queryClient: ReturnType<typeof useQueryClient>, id: string, liked: boolean) {
  queryClient.setQueriesData<FeedCache>({ queryKey: queryKeys.notificationsAll }, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((p) => ({
            ...p,
            items: p.items.map((i) => (i.id === id && i.meta?.kind === 'SESSION_INVITE' ? { ...i, meta: { ...i.meta, liked } } : i)),
          })),
        }
      : data,
  );
}

/**
 * '같이 갈래요?' [좋아요] 켜고 끄기 — 누르자마자 하트를 바꾸고, 실패하면 다시 받아서 원래대로 보여요.
 * 부른 사람에게 가는 알림은 서버가 처음 한 번만 보내요.
 */
export function useToggleNotificationLike() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => likeNotification(id, on),
    onMutate: ({ id, on }) => setCachedLiked(queryClient, id, on),
    onError: () => refreshAll(queryClient),
  });
}

/** 모두 읽음 — 탭과 상관없이 전부 */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onMutate: () => applyRead(queryClient, () => true, () => 0),
    onError: (_e, _v, snap) => restoreRead(queryClient, snap),
    onSettled: () => refreshAll(queryClient),
  });
}

/** 회원 전용 화면 주소 → 기능 · 막혔을 때 안내 한 줄 (알림함 줄 · 알림 상세 '보러 가기'가 같이 써요) */
const MEMBER_HREFS: [string, Feature, string][] = [
  ['/me/notes', 'proNote', '프로 노트를 보려면'],
  ['/me/pass', 'pass', '이용권을 보려면'],
  ['/me/study', 'myStudy', '내 스터디를 보려면'],
  ['/me/change', 'myStudy', '연기 · 변경을 신청하려면'],
];

/** 이 주소가 회원 전용이면 [기능, 안내 한 줄] — 비회원이면 열지 않고 체험 안내를 띄워요 */
export function memberOnlyOf(href: string | null): { feature: Feature; guide: string } | null {
  const hit = href ? MEMBER_HREFS.find(([prefix]) => href.startsWith(prefix)) : undefined;
  return hit ? { feature: hit[1], guide: hit[2] } : null;
}

/** 알림 상세 '보러 가기' 버튼 글 — 참조 종류(백엔드 PushNotificationType)마다. 모르는 종류는 '보러 가기' */
const LINK_LABEL: Record<string, string> = {
  EVENT: '이벤트 보러 가기',
  EVENT_PROPOSAL: '이벤트 보러 가기',
  CLUB: '동아리 보러 가기',
  HANGOUT: '번개 보러 가기',
  HANGOUT_JOIN_REQUEST: '참여 신청 보러 가기',
  CHALLENGE: '챌린지 보러 가기',
  DEFERRAL_REQUEST: '내 스터디 보러 가기',
  COURSE_CHANGE_REQUEST: '내 스터디 보러 가기',
  BRANCH_TRANSFER_REQUEST: '내 스터디 보러 가기',
  BRANCH_LINK_REQUEST: '내 지점 보러 가기',
  HOST_CERTIFICATION: '라운지 보러 가기',
  USER_REPORT: '신고 내역 보러 가기',
  SANCTION: '받은 경고 보러 가기',
  PROS_NOTE: '노트 보러 가기',
  USER_INQUIRY: '문의 보러 가기',
  BADGE: '배지 보러 가기',
  REWARD: '보상 보러 가기',
  SPARK: '스파크 보러 가기',
};

/** 알림 상세 한 화면 */
export type NotificationDetailView = {
  id: string;
  title: string;
  /** 본문 전체 (줄바꿈 그대로) — 없으면 null */
  body: string | null;
  /** '12.07 14:30 · 3시간 전' */
  time: string;
  /** 아래 '보러 가기' 버튼 — 갈 곳이 없으면 null */
  link: { label: string; href: string; refType: string | null; memberOnly: { feature: Feature; guide: string } | null } | null;
};

const KST_MS = 9 * 60 * 60 * 1000;

/** 'MM.DD HH:mm' (올해가 아니면 'YYYY.MM.DD HH:mm') · 지난 시간 */
function fullTime(at: number): string {
  const d = new Date(at + KST_MS);
  const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `${dateLabel(at)} ${hm} · ${agoLabel(at)}`;
}

/** 서버 알림 한 건 → 알림 상세 모양 (테스트 · 스토리도 씀) */
export function toNotificationDetail(item: NotificationItem): NotificationDetailView {
  const href = linkHrefOf(item);
  const refType = item.meta?.kind === 'REFERENCE' ? item.meta.referenceType : null;
  return {
    id: item.id,
    title: item.title,
    body: item.body,
    time: fullTime(Date.parse(item.createdAt)),
    link: href ? { label: (refType && LINK_LABEL[refType]) || '보러 가기', href, refType, memberOnly: memberOnlyOf(href) } : null,
  };
}

/**
 * 알림 상세 (/notifications/[id]) — GET /me/notifications/{id}. 받으면 안 읽은 알림을 읽음으로 바꿔요 (목록 줄을 누른 것과 같은 PATCH).
 * missing = 없는 알림 · 남의 알림(404).
 */
export function useNotificationDetail(id: string) {
  const queryClient = useQueryClient();
  const q = useQuery({
    ...notificationQuery(id),
    // 알림함 줄을 눌러 왔으면 받아 둔 그 줄로 먼저 그려요 (상세를 받는 동안 빈 화면 대신)
    placeholderData: () => {
      for (const [, d] of queryClient.getQueriesData<FeedCache>({ queryKey: queryKeys.notificationsAll })) {
        const hit = d?.pages.flatMap((p) => p.items).find((i) => i.id === id);
        if (hit) return hit;
      }
      return undefined;
    },
  });
  const markRead = useMarkNotificationRead();
  const item = q.data;
  const { mutate } = markRead;
  // 받은 상세로 한 번만 읽음을 남겨요 — 먼저 그린 알림함 줄(placeholder)로 보내면 상세가 와서 또 보내고,
  // 실패해 되돌린 상세(새 객체)로 또 보내면 끝없이 돌아요 (다음에 열 때 다시 남겨요)
  const marked = useRef<string | null>(null);
  const unread = !!item && !item.read && !q.isPlaceholderData;
  useEffect(() => {
    if (!unread || marked.current === id) return;
    marked.current = id;
    mutate({ id });
  }, [unread, id, mutate]);
  const view = useMemo(() => (item ? toNotificationDetail(item) : null), [item]);
  return { q, view, missing: isNotFound(q.error) };
}
