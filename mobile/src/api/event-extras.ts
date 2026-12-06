/**
 * 이벤트 상세의 '빈자리 알림' · '후기' — 백엔드 api/appv2/event MobileEventVacancyAlertController · MobileEventReviewController.
 * - 빈자리 알림: GET · PUT · DELETE /events/{id}/vacancy-alert → { on }. 켜기는 모집 중 · 정원이 찬 이벤트에서만(아니면 409 —
 *   주최 · 이미 신청 · 지점 연동 전 회원도 409). 신청자가 취소해 자리가 나면 서버가 알림(알림함 + 푸시, 누르면 이벤트 상세)을
 *   한 번 보내고 저절로 꺼요. 직접 신청해도 꺼져요.
 * - 후기: GET · POST /events/{id}/reviews, PUT · DELETE /reviews/{reviewId}, POST /reviews/{reviewId}/like.
 *   모양은 공용 댓글(커뮤니티 댓글과 같은 CommentResponse · CommentListResponse). 읽기는 누구나,
 *   쓰기는 주최 · 신청한 회원만 이벤트 날짜가 지난 뒤에만(403 · 409). 한 사람이 여러 개 남길 수 있고 1~1000자.
 * 가짜 서버일 때는 이 파일 안의 기기 메모리로 흉내 내요.
 */
import type { CommunityComment, CommunityCommentList } from './community';
import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type EventVacancyAlert = { on: boolean };

/** 후기 한 줄 (서버 CommentResponse — 공용 댓글) */
export type EventReview = CommunityComment;
/** 후기 목록 (서버 CommentListResponse) — rows[].comment · replies, totalCount = 최상위 후기 수, commentCount = 답글까지 */
export type EventReviewList = CommunityCommentList;

/** 한 번에 받는 후기 수 — 이벤트 후기는 많지 않아 한 쪽으로 받아요 */
export const EVENT_REVIEW_PAGE = 50;

const path = (id: string) => `/events/${encodeURIComponent(id)}`;

/* ───────── 가짜 서버 (기기 메모리) ───────── */

const mockAlerts = new Set<string>();
const mockReviews = new Map<string, EventReview[]>();
let mockSeq = 0;

function mockReview(content: string, parentId: string | null): EventReview {
  return {
    id: `mock-event-review-${++mockSeq}`,
    authorCode: 'ME',
    authorNickname: '나',
    authorAvatarPath: null,
    content,
    parentId,
    likeCount: 0,
    viewerLiked: false,
    isMine: true,
    isDeleted: false,
    isDeletedByAdmin: false,
    isHidden: false,
    hiddenReason: null,
    isAuthor: false,
    createdAt: new Date().toISOString(),
    editedAt: null,
  };
}

function mockList(id: string): EventReviewList {
  const all = mockReviews.get(id) ?? [];
  const tops = all.filter((r) => !r.parentId).reverse();
  return {
    rows: tops.map((r) => ({ comment: r, replies: all.filter((x) => x.parentId === r.id) })),
    totalCount: tops.length,
    commentCount: all.filter((r) => !r.isDeleted).length,
  };
}

function mockUpdate(id: string, reviewId: string, fn: (r: EventReview) => EventReview): EventReview {
  const all = mockReviews.get(id) ?? [];
  const next = all.map((r) => (r.id === reviewId ? fn(r) : r));
  mockReviews.set(id, next);
  return next.find((r) => r.id === reviewId) ?? mockReview('', null);
}

/* ───────── 빈자리 알림 ───────── */

export function fetchEventVacancyAlert(id: string, { signal }: Opts = {}): Promise<EventVacancyAlert> {
  if (apiConfig.useMock) return mock('eventVacancyAlert', () => ({ on: mockAlerts.has(id) }));
  return http.get(`${path(id)}/vacancy-alert`, { signal });
}

/** 켜기(true) · 끄기(false) — 둘 다 멱등 */
export function setEventVacancyAlert(id: string, on: boolean): Promise<EventVacancyAlert> {
  if (apiConfig.useMock)
    return mock('eventVacancyAlertSet', () => {
      if (on) mockAlerts.add(id);
      else mockAlerts.delete(id);
      return { on };
    });
  return on ? http.put(`${path(id)}/vacancy-alert`) : http.delete(`${path(id)}/vacancy-alert`);
}

/* ───────── 후기 ───────── */

export function fetchEventReviews(id: string, { signal }: Opts = {}): Promise<EventReviewList> {
  if (apiConfig.useMock) return mock('eventReviews', () => mockList(id));
  return http.get(`${path(id)}/reviews`, { signal, query: { page: 1, size: EVENT_REVIEW_PAGE } });
}

/** 후기 · 답글(parentId) 남기기 */
export function writeEventReview(id: string, content: string, parentId: string | null = null): Promise<EventReview> {
  if (apiConfig.useMock)
    return mock('eventReviewWrite', () => {
      const r = mockReview(content.trim(), parentId);
      mockReviews.set(id, [...(mockReviews.get(id) ?? []), r]);
      return r;
    });
  return http.post(`${path(id)}/reviews`, { content, parentId: parentId == null ? null : Number(parentId) });
}

export function editEventReview(id: string, reviewId: string, content: string): Promise<EventReview> {
  if (apiConfig.useMock) return mock('eventReviewEdit', () => mockUpdate(id, reviewId, (r) => ({ ...r, content, editedAt: new Date().toISOString() })));
  return http.put(`${path(id)}/reviews/${encodeURIComponent(reviewId)}`, { content });
}

export function deleteEventReview(id: string, reviewId: string): Promise<void> {
  if (apiConfig.useMock)
    return mock('eventReviewDelete', () => {
      mockUpdate(id, reviewId, (r) => ({ ...r, isDeleted: true, content: '삭제된 댓글입니다.' }));
    });
  return http.delete(`${path(id)}/reviews/${encodeURIComponent(reviewId)}`);
}

/** 하트 누르기 · 취소 토글 → 바뀐 후기 */
export function toggleEventReviewLike(id: string, reviewId: string): Promise<EventReview> {
  if (apiConfig.useMock)
    return mock('eventReviewLike', () =>
      mockUpdate(id, reviewId, (r) => ({ ...r, viewerLiked: !r.viewerLiked, likeCount: r.likeCount + (r.viewerLiked ? -1 : 1) })),
    );
  return http.post(`${path(id)}/reviews/${encodeURIComponent(reviewId)}/like`);
}
