/**
 * 서버 번개 상세의 '빈자리 알림' · '후기' — 백엔드 api/appv2/meet MobileHangoutVacancyAlertV2Controller · MobileHangoutReviewV2Controller.
 * - 빈자리 알림: GET · PUT · DELETE /hangouts/{id}/vacancy-alert → { on }. 켜기는 정원이 찬 번개에서만(아니면 409),
 *   확정 참여자가 나가 자리가 나면 서버가 알림(알림함 + 푸시, 누르면 번개 상세)을 한 번 보내고 저절로 꺼요.
 * - 후기: GET · POST /hangouts/{id}/reviews, PUT · DELETE /reviews/{reviewId}, POST /reviews/{reviewId}/like.
 *   읽기는 누구나, 쓰기는 호스트 · 확정 참여자만 모임 날짜가 지난 뒤에만(403 · 409).
 * 가짜 서버일 때는 이 파일 안의 기기 메모리로 흉내 내요.
 */
import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type VacancyAlert = { on: boolean };

/** 후기 한 줄 (서버 HangoutReviewResponse) */
export type HangoutReview = {
  id: string;
  authorCode: string;
  authorNickname: string;
  authorAvatarPath: string | null;
  content: string;
  parentId: string | null;
  likeCount: number;
  viewerLiked: boolean;
  isMine: boolean;
  isDeleted: boolean;
  isHidden: boolean;
  createdAt: string;
  editedAt: string | null;
  /** 이 글로 받은 이달의 소통 스파크 (실서버 · 그 달 처음이면 30, 아니면 0 · 백엔드가 아직 안 보내면 없음 · 2026-12-07) */
  sparks?: number;
};

export type HangoutReviewList = {
  rows: { review: HangoutReview; replies: HangoutReview[] }[];
  totalCount: number;
  reviewCount: number;
};

/** 한 번에 받는 후기 수 — 번개 후기는 많지 않아 한 쪽으로 받아요 */
export const HANGOUT_REVIEW_PAGE = 50;

const path = (id: string) => `/hangouts/${encodeURIComponent(id)}`;

/* ───────── 가짜 서버 (기기 메모리) ───────── */

const mockAlerts = new Set<string>();
const mockReviews = new Map<string, HangoutReview[]>();
let mockSeq = 0;

function mockReview(content: string, parentId: string | null): HangoutReview {
  return {
    id: `mock-review-${++mockSeq}`,
    authorCode: 'ME',
    authorNickname: '나',
    authorAvatarPath: null,
    content,
    parentId,
    likeCount: 0,
    viewerLiked: false,
    isMine: true,
    isDeleted: false,
    isHidden: false,
    createdAt: new Date().toISOString(),
    editedAt: null,
  };
}

function mockList(id: string): HangoutReviewList {
  const all = mockReviews.get(id) ?? [];
  const tops = all.filter((r) => !r.parentId).reverse();
  return {
    rows: tops.map((r) => ({ review: r, replies: all.filter((x) => x.parentId === r.id) })),
    totalCount: tops.length,
    reviewCount: all.filter((r) => !r.isDeleted).length,
  };
}

function mockUpdate(id: string, reviewId: string, fn: (r: HangoutReview) => HangoutReview): HangoutReview {
  const all = mockReviews.get(id) ?? [];
  const next = all.map((r) => (r.id === reviewId ? fn(r) : r));
  mockReviews.set(id, next);
  return next.find((r) => r.id === reviewId) ?? mockReview('', null);
}

/* ───────── 빈자리 알림 ───────── */

export function fetchVacancyAlert(id: string, { signal }: Opts = {}): Promise<VacancyAlert> {
  if (apiConfig.useMock) return mock('vacancyAlert', () => ({ on: mockAlerts.has(id) }));
  return http.get(`${path(id)}/vacancy-alert`, { signal });
}

export function setVacancyAlert(id: string, on: boolean): Promise<VacancyAlert> {
  if (apiConfig.useMock)
    return mock('vacancyAlertSet', () => {
      if (on) mockAlerts.add(id);
      else mockAlerts.delete(id);
      return { on };
    });
  return on ? http.put(`${path(id)}/vacancy-alert`) : http.delete(`${path(id)}/vacancy-alert`);
}

/* ───────── 후기 ───────── */

export function fetchHangoutReviews(id: string, { signal }: Opts = {}): Promise<HangoutReviewList> {
  if (apiConfig.useMock) return mock('hangoutReviews', () => mockList(id));
  return http.get(`${path(id)}/reviews`, { signal, query: { page: 1, size: HANGOUT_REVIEW_PAGE } });
}

export function writeHangoutReview(id: string, content: string, parentId: string | null = null): Promise<HangoutReview> {
  if (apiConfig.useMock)
    return mock('hangoutReviewWrite', () => {
      const r = mockReview(content.trim(), parentId);
      mockReviews.set(id, [...(mockReviews.get(id) ?? []), r]);
      return r;
    });
  return http.post(`${path(id)}/reviews`, { content, parentId });
}

export function editHangoutReview(id: string, reviewId: string, content: string): Promise<HangoutReview> {
  if (apiConfig.useMock) return mock('hangoutReviewEdit', () => mockUpdate(id, reviewId, (r) => ({ ...r, content, editedAt: new Date().toISOString() })));
  return http.put(`${path(id)}/reviews/${encodeURIComponent(reviewId)}`, { content });
}

export function deleteHangoutReview(id: string, reviewId: string): Promise<void> {
  if (apiConfig.useMock)
    return mock('hangoutReviewDelete', () => {
      mockUpdate(id, reviewId, (r) => ({ ...r, isDeleted: true, content: '삭제된 댓글입니다.' }));
    });
  return http.delete(`${path(id)}/reviews/${encodeURIComponent(reviewId)}`);
}

export function toggleHangoutReviewLike(id: string, reviewId: string): Promise<HangoutReview> {
  if (apiConfig.useMock)
    return mock('hangoutReviewLike', () =>
      mockUpdate(id, reviewId, (r) => ({ ...r, viewerLiked: !r.viewerLiked, likeCount: r.likeCount + (r.viewerLiked ? -1 : 1) })),
    );
  return http.post(`${path(id)}/reviews/${encodeURIComponent(reviewId)}/like`);
}
