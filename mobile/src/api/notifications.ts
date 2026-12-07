/**
 * 알림함 — `GET /app/api/v2/me/notifications` · `GET /me/notifications/{id}` · `PATCH /me/notifications/{id}/read` · `POST /me/notifications/read-all`
 * (백엔드 MobileNotificationV2Controller). 홈 종 배지의 안 읽은 수(`GET /me/notifications/unread-count`)는 api/home.ts 에 있어요.
 *
 * 한 줄은 회원 알림이거나 본사 공지 게시 알림이에요. 공통 칸(제목 · 본문 · 읽음 · 시각 · 탭)만 같고, 종류마다 다른 정보는 `meta` 에 와요.
 * `meta.kind` 로 모양을 나눠요 — 모르는 kind 가 오면(서버가 먼저 새 종류를 배포) 앱은 읽음만 처리하고 이동하지 않아요.
 *
 * 사람이 한 일(고마워요 · 감사 인사 · '같이 갈래요?' · 좋아요)이면 `actor` 에 그 사람(이름 · 얼굴 이미지)이 와서 줄 앞에 얼굴을 그려요.
 * 아이콘 · 지점 연동 결과 동그라미는 `type` 으로 정해요(api/use-notifications).
 *
 * `extras` 는 서버에 없는 칸 — 가짜 서버 예시(data/home.ts NOTIS)와 앱을 쓰는 동안 기기에서 생긴 알림(noti-state addNoti)만 채워요.
 * 실서버에 없는 것: 친구 퀘스트 성공 알림의 [나도 이어서 하기](action · toMyLast — 서버에 그 알림 종류가 없어요).
 */
import { forCurrentViewer, getArrivedNotis, getNotiReadMap, markAllNotiRead, markNotiRead } from '@/components/home/noti-state';
import { NOTIS, type Noti, type NotiIcon } from '@/data/home';
import { createStore } from '@/lib/store';
import { agoLabel, parseAgo } from '@/lib/when';

import { http, type Page } from './client';
import { apiConfig } from './config';
import { mock, mockNotFound } from './mock';

type Opts = { signal?: AbortSignal };

/** 알림함 탭 — 서버가 알림마다 정해요. 탭이 아직 없는 알림은 null('전체'에만 보여요) */
export type NotificationCategory = 'NOTICE';

/** 본사 앱 공지 종류 (점검 공지는 알림함에 오지 않아요) */
export type NoticeType = 'GENERAL' | 'EVENT' | 'UPDATE' | 'IMPORTANT';

/** 공지 게시 알림 — 누르면 공지 상세로 */
export type NoticeNotificationMeta = { kind: 'NOTICE'; noticeId: string; noticeType: NoticeType };

/** 버그 보고 답변 알림 — 누르면 마이 › 버그 보고 '내 보고'에서 그 보고를 펼쳐요 (공지 게시 알림처럼 전용 모양) */
export type BugReportNotificationMeta = { kind: 'BUG_REPORT'; reportId: string };

/** 아직 전용 모양이 없는 회원 알림의 딥링크 참조 (referenceType = 백엔드 PushNotificationType 이름) — 갈 곳은 푸시 배너와 같은 규칙 */
export type ReferenceNotificationMeta = { kind: 'REFERENCE'; referenceType: string; referenceId: string | null };

/** 받은 '같이 갈래요?' 알림 — 줄 버튼이 [좋아요] (likeNotification). liked = 내가 눌렀는지 */
export type SessionInviteNotificationMeta = { kind: 'SESSION_INVITE'; liked: boolean };

/** 알림을 일으킨 다른 회원 (백엔드 NotificationActorResponse) — 얼굴은 서버 합성 이미지(없으면 null · 이름으로 그린 얼굴) */
export type NotificationActor = { code: string | null; name: string; avatarPath: string | null };

export type NotificationMeta = NoticeNotificationMeta | BugReportNotificationMeta | ReferenceNotificationMeta | SessionInviteNotificationMeta;

/**
 * 줄을 눌렀을 때의 모양 (백엔드 NotificationDisplay — 알림 종류마다 서버가 정해요).
 * LINK = 이동형(meta 가 가리키는 화면으로) · DETAIL = 상세형(알림 상세 /notifications/[id] 에서 본문 전체 + 갈 곳이 있으면 '보러 가기').
 * 칸이 없는 옛 서버 응답이면 LINK 로 봐요.
 */
export type NotificationDisplay = 'LINK' | 'DETAIL';

/** 서버에 없는 칸 (가짜 서버 · 기기 알림만) — 예시의 얼굴 모양(who) · 갈 곳(href)도 여기 */
export type NotificationExtras = {
  /** '5분 전' 처럼 적힌 때 */
  time: string;
  href: string;
  icon?: NotiIcon;
  who?: Noti['who'];
  badge?: Noti['badge'];
  action?: string;
  toMyLast?: boolean;
};

export type NotificationItem = {
  /** 읽음 처리에 그대로 써요 (공지 게시 알림이면 공지 id) */
  id: string;
  /** 무슨 일인가 — 회원 알림 종류 이름 또는 NOTICE_PUBLISHED. 모르는 값이어도 제목 · 읽음으로 그려요 */
  type: string;
  category: NotificationCategory | null;
  title: string;
  /** 둘째 줄 — 없으면 null */
  body: string | null;
  read: boolean;
  createdAt: string;
  /** 종류별 추가 정보 — 없으면 null. 모르는 kind 가 올 수 있어요 */
  meta: NotificationMeta | null;
  /** 일으킨 회원 — 사람이 한 일이 아니거나 그 사람을 남기기 전의 옛 알림이면 null (옛 서버는 칸이 없어요) */
  actor?: NotificationActor | null;
  /** 눌렀을 때의 모양 — 없으면(옛 서버) LINK */
  display?: NotificationDisplay;
  extras?: NotificationExtras;
};

/** 한 쪽 + 탭과 상관없는 전체 안 읽은 수 */
export type NotificationFeed = Page<NotificationItem> & { unreadCount: number };

export type NotificationFeedParams = { category: NotificationCategory | null; cursor?: string | null; limit?: number };

/** 가짜 서버: 좋아요한 '같이 갈래요?' 알림 id → 누른 시각 (실서버는 목록 meta.liked) */
const mockLiked = createStore<Record<string, number>>({}, { persist: { key: 'noti-liked' } });

function mockSetLiked(id: string, on: boolean) {
  mockLiked.set((s) => {
    const next = { ...s };
    if (on) next[id] = Date.now();
    else delete next[id];
    return next;
  });
}

/**
 * 예시 · 기기 알림(Noti) → 서버 모양. 공지 화면으로 가는 알림만 공지 게시 알림 모양으로 (나머지 탭은 아직 없어 '전체'에만).
 * 상세형 예시(n.detail — 이벤트 변경 · 연기 반려 등)는 서버처럼 그 종류 · 본문 전체 · 참조(REFERENCE) · display DETAIL 로.
 */
export function localNotificationItem(n: Noti, read: boolean): NotificationItem {
  if (n.detail) {
    const d = n.detail;
    return {
      id: n.id,
      type: d.type,
      category: null,
      title: n.text,
      body: d.body,
      read,
      createdAt: new Date(n.at ?? Date.now() - (parseAgo(n.time) ?? 0)).toISOString(),
      meta: d.refType ? { kind: 'REFERENCE', referenceType: d.refType, referenceId: d.refId ?? null } : null,
      display: 'DETAIL',
    };
  }
  const noticeId = /^\/notice\/([^/?]+)/.exec(n.href)?.[1];
  return {
    id: n.id,
    type: noticeId ? 'NOTICE_PUBLISHED' : 'SYSTEM',
    category: n.kind === 'notice' ? 'NOTICE' : null,
    title: n.text,
    body: null,
    read,
    createdAt: new Date(n.at ?? Date.now()).toISOString(),
    meta: noticeId
      ? { kind: 'NOTICE', noticeId, noticeType: 'GENERAL' }
      : n.like
        ? { kind: 'SESSION_INVITE', liked: !!mockLiked.get()[n.id] }
        : null,
    display: 'LINK',
    extras: { time: n.at ? agoLabel(n.at) : n.time, href: n.href, icon: n.icon, who: n.who, badge: n.badge, action: n.action, toMyLast: n.toMyLast },
  };
}

/** 가짜 서버: 기기에서 생긴 알림 → 예시 알림 (최신 순), 탭으로 거르고 cursor(쪽 번호)로 나눠요 */
function mockAll(): NotificationItem[] {
  const read = getNotiReadMap();
  // 이 사람이 받는 알림만 (비회원 전용 · 프로 전용 알림이 회원 · 멤버에게 보이지 않게 — 홈 종 배지와 같은 기준)
  return [...getArrivedNotis(), ...NOTIS].filter(forCurrentViewer).map((n) => localNotificationItem(n, !!read[n.id]));
}

function mockFeed({ category, cursor, limit = 20 }: NotificationFeedParams): NotificationFeed {
  const all = mockAll();
  const rows = category ? all.filter((x) => x.category === category) : all;
  const page = cursor ? Number(cursor) || 0 : 0;
  return {
    items: rows.slice(page * limit, (page + 1) * limit),
    nextCursor: (page + 1) * limit < rows.length ? String(page + 1) : null,
    unreadCount: all.filter((x) => !x.read).length,
  };
}

/** GET /me/notifications?category&cursor&limit — 최신 순 한 쪽 (nextCursor 가 null 이면 끝) */
export function fetchNotifications(params: NotificationFeedParams, { signal }: Opts = {}): Promise<NotificationFeed> {
  if (apiConfig.useMock) return mock('notifications', () => mockFeed(params));
  const { category, cursor, limit } = params;
  return http.get('/me/notifications', { query: { category: category ?? undefined, cursor: cursor ?? undefined, limit }, signal });
}

/**
 * GET /me/notifications/{id} — 내 회원 알림 한 건 (목록 한 줄과 같은 모양) · 알림 상세 화면 · 상세형 푸시를 열 때.
 * 남의 알림 · 없는 알림 · 공지 게시 알림 id 는 404. 읽음은 바꾸지 않아요 (상세를 열면 markNotificationRead).
 */
export function fetchNotification(id: string, { signal }: Opts = {}): Promise<NotificationItem> {
  if (apiConfig.useMock)
    return mock('notification', () => {
      const item = mockAll().find((x) => x.id === id && x.type !== 'NOTICE_PUBLISHED');
      if (!item) throw mockNotFound();
      return item;
    });
  return http.get(`/me/notifications/${encodeURIComponent(id)}`, { signal });
}

/** PATCH /me/notifications/{id}/read — 한 줄 읽음 (여러 번 불러도 같아요) */
export function markNotificationRead(id: string): Promise<void> {
  if (apiConfig.useMock) return mock('notificationRead', () => markNotiRead(id));
  return http.patch<void>(`/me/notifications/${encodeURIComponent(id)}/read`);
}

/**
 * POST · DELETE /me/notifications/{id}/like — 받은 '같이 갈래요?' 알림에 좋아요 · 취소 (204). 처음 좋아요만 부른 사람에게
 * '○○님이 좋아요를 눌렀어요'가 가요 (취소했다 다시 눌러도 또 안 가요). 다른 알림 · 초대 기록이 없는 옛 알림은 404.
 */
export function likeNotification(id: string, on: boolean): Promise<void> {
  if (apiConfig.useMock) return mock('notificationLike', () => mockSetLiked(id, on));
  const url = `/me/notifications/${encodeURIComponent(id)}/like`;
  return on ? http.post<void>(url) : http.delete<void>(url);
}

/** POST /me/notifications/read-all — 탭과 상관없이 모두 읽음 */
export function markAllNotificationsRead(): Promise<void> {
  if (apiConfig.useMock) return mock('notificationsReadAll', () => markAllNotiRead());
  return http.post<void>('/me/notifications/read-all');
}
