/**
 * 동아리 가입 신청 · 승인 · 거절 (백엔드 MobileClubController — 옛 앱 API `/app/api/v1`, v2 에는 아직 없어요).
 * - POST   /clubs/{id}/members                                   가입 신청 → 승인 대기(PENDING). 이미 신청 · 가입 · 꽉 참이면 409.
 *                                                                거절 · 내보내진 사람은 같은 요청으로 다시 신청해요
 * - DELETE /clubs/{id}/members/me                                신청 취소(PENDING) · 나가기(MEMBER) · 거절 기록 지우기 (호스트는 못 나가요)
 * - GET    /clubs/{id}/join-requests                             기다리는 가입 신청 (호스트만 · 먼저 온 순)
 * - POST   /clubs/{id}/join-requests/{membershipId}/approve      승인 (호스트만 · 꽉 찼으면 409)
 * - POST   /clubs/{id}/join-requests/{membershipId}/reject       거절 { reason } (호스트만 · 사유는 신청자에게 알림으로 가요)
 * 돌려받는 동아리 상세는 v1 모양이라 쓰지 않고, 훅이 v2 상세(GET /clubs/{id})를 다시 받아요.
 *
 * 가짜 서버 · 기기 동아리는 meet-store 로 같은 흐름을 흉내 내요: 신청하면 'ask', 내 동아리엔 예시 신청이 와 있어요.
 */
import { CLUB_REQ_SAMPLE, dropClubReq, getMeetStore, setClubState } from '@/components/meet/meet-store';

import { httpV1 } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 기다리는 가입 신청 한 건 — 백엔드 MobileGroupJoinRequestResponse. id 는 멤버십 id (승인 · 거절에 그대로) */
export type ClubJoinRequest = { id: number; memberCode: string; memberName: string; avatarPath: string | null; requestedAt: string };

const clubPath = (id: string) => `/clubs/${encodeURIComponent(id)}`;

/** 기기에서만: 가입 신청 (호스트 승인 기다리는 중) */
export const askClubLocal = (id: string) => setClubState(id, 'ask');
/** 기기에서만: 신청 취소 · 나가기 */
export const leaveClubLocal = (id: string) => setClubState(id, null);

/** POST /clubs/{id}/members — 가입 신청 (승인 대기) */
export async function joinClub(id: string): Promise<void> {
  if (apiConfig.useMock) return mock('clubJoin', () => askClubLocal(id));
  await httpV1.post(`${clubPath(id)}/members`);
}

/** DELETE /clubs/{id}/members/me — 신청 취소 · 나가기 */
export async function leaveClub(id: string): Promise<void> {
  if (apiConfig.useMock) return mock('clubLeave', () => leaveClubLocal(id));
  await httpV1.delete(`${clubPath(id)}/members/me`);
}

/** 기기 신청 이름들 → 서버 신청 모양 (id 는 예시 순서로 고정) */
export function clubReqsOf(names: string[]): ClubJoinRequest[] {
  const now = Date.now();
  return names.map((n, i) => ({ id: CLUB_REQ_SAMPLE.indexOf(n) + 1 || i + 100, memberCode: n, memberName: n, avatarPath: null, requestedAt: new Date(now - (i + 1) * 36e5).toISOString() }));
}

/** 가짜 서버: 내 동아리에 와 있는 신청 (처리한 건 빠져요) */
export const mockClubJoinRequests = (id: string) => clubReqsOf(getMeetStore().creq[id] ?? CLUB_REQ_SAMPLE);

/** 기기에서만: 신청 하나를 처리(승인 · 거절)해서 목록에서 빼요 */
export const decideClubReqLocal = (id: string, membershipId: number) => {
  const r = mockClubJoinRequests(id).find((x) => x.id === membershipId);
  if (r) dropClubReq(id, r.memberName);
};

/** GET /clubs/{id}/join-requests — 호스트만 (아니면 403) */
export function fetchClubJoinRequests(id: string, { signal }: Opts = {}): Promise<ClubJoinRequest[]> {
  if (apiConfig.useMock) return mock('clubJoinRequests', () => mockClubJoinRequests(id));
  return httpV1.get(`${clubPath(id)}/join-requests`, { signal });
}

/** POST /clubs/{id}/join-requests/{membershipId}/approve — 꽉 찼으면 409 */
export async function approveClubJoin(id: string, membershipId: number): Promise<void> {
  if (apiConfig.useMock) return mock('clubApprove', () => decideClubReqLocal(id, membershipId));
  await httpV1.post(`${clubPath(id)}/join-requests/${membershipId}/approve`);
}

/** POST /clubs/{id}/join-requests/{membershipId}/reject — 사유 필수 (500자까지) */
export async function rejectClubJoin(id: string, membershipId: number, reason: string): Promise<void> {
  if (apiConfig.useMock) return mock('clubReject', () => decideClubReqLocal(id, membershipId));
  await httpV1.post(`${clubPath(id)}/join-requests/${membershipId}/reject`, { reason });
}
