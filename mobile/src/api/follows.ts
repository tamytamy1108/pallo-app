/**
 * 팔로우 — 백엔드 MobileMemberFollowV2Controller · MobileMyFollowV2Controller.
 *   PUT · DELETE /members/{code}/follow          팔로우 · 끊기 (둘 다 멱등, 204 · 자기 자신 400 · 없는 code 404)
 *   GET /me/following · /me/followers            내 팔로잉 · 팔로워 한 쪽
 *   GET /members/{code}/following · /followers   남의 팔로잉 · 팔로워 한 쪽
 * 목록은 최근 팔로우가 앞, nextCursor 가 null 이면 끝이에요. 탭 옆 숫자는 프로필 · 마이 응답의 follow 칸이 줘요.
 * 탈퇴한 사람은 서버가 목록 · 숫자에서 빼요.
 *
 * 가짜 서버는 기기 안 팔로우 상태(state/me following) · 예시 목록(data/my followLists)으로 같은 모양을 만들어요 — code 자리에 이름.
 */
import { followLists, memberAvatar } from '@/data/my';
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
