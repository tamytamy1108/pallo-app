/**
 * 팔로우 — 백엔드 MobileMemberFollowV2Controller · MobileMyFollowV2Controller.
 *   PUT · DELETE /members/{code}/follow          팔로우 · 끊기 (둘 다 멱등, 204 · 자기 자신 400 · 없는 code 404)
 *   GET /me/following · /me/followers            내 팔로잉 · 팔로워 한 쪽
 *   GET /members/{code}/following · /followers   남의 팔로잉 · 팔로워 한 쪽
 *   GET /me/follow-recommendations?limit=        팔로우 추천 — 내 팔로잉이 팔로우하는 사람 중 임의로 (기본 6)
 * 목록은 최근 팔로우가 앞, nextCursor 가 null 이면 끝이에요. 탭 옆 숫자는 프로필 · 마이 응답의 follow 칸이 줘요.
 * 탈퇴한 사람은 서버가 목록 · 숫자에서 빼요.
 *
 * 가짜 서버는 기기 안 팔로우 상태(state/me following) · 예시 목록(data/my followLists)으로 같은 모양을 만들어요 — code 자리에 이름.
 */
import { followLists, memberAvatar, type Member } from '@/data/my';
import { getMe, toggleFollow } from '@/state/me';

import { toLook, type AvatarLook } from './avatar';
import { http, type Page } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type FollowSide = 'following' | 'followers';

/** 목록 한 줄 (백엔드 FollowMemberV2Response) */
export type FollowMember = {
  code: string;
  displayName: string;
  /** 꾸민 캐릭터 — 아직 안 골랐으면 null */
  avatar: AvatarLook | null;
  /** 연동된 지점 — 없으면 null */
  branchName: string | null;
  /** 보는 내가 이 사람을 팔로우 중인지 */
  viewerFollowing: boolean;
  /** 이 줄이 나인지 — 나면 버튼을 안 그려요 */
  me: boolean;
};

export type FollowListParams = {
  /** 목록 주인 code — null 이면 내 목록 (/me/...) */
  owner: string | null;
  side: FollowSide;
  cursor?: string | null;
  limit?: number;
};

/** 가짜 서버 한 쪽 크기와 상관없이 한 번에 다 줘요 (예시 목록은 짧아요) */
function mockList({ owner, side }: FollowListParams): Page<FollowMember> {
  const me = getMe();
  const L = followLists(owner ?? me.name, me, me.following);
  const rows = side === 'following' ? L.fing : L.fer;
  return {
    items: rows.map((m) => ({
      code: m.name,
      displayName: m.name,
      avatar: m.name === me.name ? null : toLook(memberAvatar(m.name)),
      branchName: m.branch || null,
      viewerFollowing: !!me.following[m.name],
      me: m.name === me.name,
    })),
    nextCursor: null,
  };
}

/** 팔로잉 · 팔로워 한 쪽 */
export function fetchFollowList(params: FollowListParams, { signal }: Opts = {}): Promise<Page<FollowMember>> {
  if (apiConfig.useMock) return mock('followList', () => mockList(params));
  const base = params.owner === null ? '/me' : `/members/${encodeURIComponent(params.owner)}`;
  return http.get(`${base}/${params.side}`, { query: { cursor: params.cursor ?? undefined, limit: params.limit }, signal });
}

/** 팔로우(on=true) · 끊기(on=false) — 멱등 */
export function setFollowing(code: string, on: boolean): Promise<void> {
  if (apiConfig.useMock) {
    return mock('follow', () => {
      if (!!getMe().following[code] !== on) toggleFollow(code);
    });
  }
  const path = `/members/${encodeURIComponent(code)}/follow`;
  return on ? http.put<void>(path) : http.delete<void>(path);
}

/** 팔로우 추천 한 사람 (백엔드 FollowRecommendationV2Response) */
export type FollowRecommendation = {
  member: FollowMember;
  /** 이 사람을 팔로우하는 내 팔로잉 한 명 — '○○님이 팔로우 중' */
  viaDisplayName: string | null;
};

/**
 * 팔로우 추천 — 내가 팔로우하는 사람이 팔로우하는 사람 가운데 서버가 임의로 골라요 (나 · 이미 팔로우 중 · 탈퇴한 사람 빼고).
 * TODO(고도화) 추천 기준이 임시예요 — 겹치는 팔로잉 수 · 같은 지점 · 세션 · 동아리로 순위, 숨긴 추천 서버 저장은 백엔드 몫 (MobileFollowListReadService.recommendations).
 */
export function fetchFollowRecommendations(limit: number, { signal }: Opts = {}): Promise<{ items: FollowRecommendation[] }> {
  if (apiConfig.useMock) return mock('followRecommendations', () => ({ items: mockRecommendations(limit) }));
  return http.get('/me/follow-recommendations', { query: { limit }, signal });
}

/** 가짜 서버: 내 팔로잉 예시 목록의 팔로잉에서 나 · 이미 팔로우한 사람을 빼고 앞에서부터 */
function mockRecommendations(limit: number): FollowRecommendation[] {
  const me = getMe();
  const seen = new Map<string, { m: Member; via: string }>();
  for (const via of Object.keys(me.following)) {
    for (const m of followLists(via, me, me.following).fing) {
      if (m.name !== me.name && !me.following[m.name] && !seen.has(m.name)) seen.set(m.name, { m, via });
    }
  }
  return [...seen.values()].slice(0, limit).map(({ m, via }) => ({
    member: { code: m.name, displayName: m.name, avatar: toLook(memberAvatar(m.name)), branchName: m.branch || null, viewerFollowing: false, me: false },
    viaDisplayName: via,
  }));
}
