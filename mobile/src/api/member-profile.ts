/**
 * 남의 프로필 — `GET /app/api/v2/members/{code}/profile` (백엔드 MobileMemberProfileV2Controller). 프로필 시트 한 장의 값을 한 번에 받아요.
 *
 * 모든 칸이 실제 값이에요 — 학습 현황은 마이 탭과 같은 출처 (연속 학습 · 이번 주 개인 랭킹 · 포인트 장부 누적).
 * 참여 중 목록 · 이름 옆 HOST 는 api/member-meets (GET /members/{code}/meets), 추천 멤버는 api/follows (GET /me/follow-recommendations).
 *
 * 가짜 서버는 code 자리에 멤버 이름을 받아 예시 값(data/my)으로 그려요 — 예시 화면(모임 · 챌린지)이 이름으로 열기 때문이에요.
 */
import { followLists, findMember, MEMBERS, MY_BADGES, memberAvatar, memberBio, memberLangs, nameHash } from '@/data/my';
import { getMe } from '@/state/me';

import { toLook, type AvatarLook } from './avatar';
import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type MemberProfile = {
  code: string;
  displayName: string;
  /** 꾸민 캐릭터 — 아직 안 골랐으면 null */
  avatar: AvatarLook | null;
  /** 연동된 지점 — 없으면 null */
  branchName: string | null;
  joinedAt: string;
  /** 한 줄 소개 — 안 남겼으면 null */
  bio: string | null;
  /** 배우는 언어 이름 ('영어' 등) — 일반 멤버로 듣는 수업들의 언어 (중복 없이, 언어 마스터데이터 순 · 듣는 수업이 없으면 빈 목록) */
  languages: string[];
  /** 팔로잉 · 팔로워 수(탈퇴한 사람 뺌) · 보는 내가 팔로우 중인지 */
  follow: { following: number; followers: number; viewerFollowing: boolean };
  /**
   * 함께 아는 멤버 — 보는 내가 팔로우하는 사람 가운데 이 사람을 팔로우하는 사람 (탈퇴 · 차단 뺌). members 는 내가 최근 팔로우한 순 앞 몇 명,
   * total 은 전체 수. 내 프로필이면 0 · 빈 목록
   */
  mutual: { total: number; members: { code: string; displayName: string; /** 서버 합성 얼굴 이미지 주소 — 없으면 null */ avatarPath: string | null }[] };
  /** 참여 중인 모임 (마이 탭 숫자 칸과 같은 기준) */
  joinedMeetCount: number;
  /**
   * 학습 현황 — streakDays 연속 학습 일수(마이 탭과 같은 값) · weekRank 이번 주 개인 순위(지점 무관 · 이번 주 점수가 없으면 null) ·
   * weekPoints 이번 주 포인트 · totalPoints 누적 포인트 (포인트 달리기)
   */
  stats: { streakDays: number; weekRank: number | null; weekPoints: number; totalPoints: number };
  /** 받은 배지만 (콘솔 순서) */
  badges: { code: string; name: string; description: string; imageUrl: string | null }[];
};

/** 예시 멤버 → 서버 모양. 시트가 예전에 이름으로 만들던 예시 값과 같게 */
function mockProfile(name: string): MemberProfile {
  const h = nameHash(name);
  const me = getMe();
  const L = followLists(name, me, me.following);
  const mut = name === me.name ? [] : MEMBERS.filter((m) => m.name !== name && m.name !== me.name).slice(h % 3, (h % 3) + 3);
  return {
    code: name,
    displayName: name,
    avatar: toLook(memberAvatar(name)),
    branchName: findMember(name)?.branch ?? me.branch,
    joinedAt: '2026-01-01T00:00:00+09:00',
    bio: memberBio(name) || null,
    languages: memberLangs(name),
    follow: { following: L.fing.length, followers: L.fer.length, viewerFollowing: !!me.following[name] },
    // 예시 멤버 중 이름으로 고른 세 명 (나 · 이 사람 빼고) — 예전 시트의 예시와 같은 고르기
    mutual: { total: mut.length, members: mut.map((m) => ({ code: m.name, displayName: m.name, avatarPath: null })) },
    // 프로필 화면의 '참여 중' 숫자는 api/member-meets 목록에서 세요 — 이 값은 마이 탭과 같은 기준의 참고값
    joinedMeetCount: 1 + (h % 4),
    stats: { streakDays: 3 + (h % 40), weekRank: 2 + (h % 9), weekPoints: 90 + ((h * 7) % 140), totalPoints: 1200 + ((h * 37) % 3000) },
    badges: MY_BADGES.filter((_, i) => (h + i) % 3 !== 0)
      .slice(0, 4)
      .map((b) => ({ code: b.code, name: b.name, description: b.desc, imageUrl: null })),
  };
}

/** GET /members/{code}/profile — 없는 code 는 404 */
export function fetchMemberProfile(code: string, { signal }: Opts = {}): Promise<MemberProfile> {
  if (apiConfig.useMock) return mock('memberProfile', () => mockProfile(code));
  return http.get(`/members/${encodeURIComponent(code)}/profile`, { signal });
}
