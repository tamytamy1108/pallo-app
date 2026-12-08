/**
 * 남의 프로필 '참여 중' (api/member-meets.ts) 을 프로필 화면 줄 모양으로 바꿔요 — 동아리 · 챌린지 · 번개 탭과 탭 옆 숫자,
 * 이름 옆 HOST 표시(운영 중인 동아리 수). 숫자는 받은 목록에서 세요 (숫자와 아래 목록이 늘 같게).
 */
import { useQuery } from '@tanstack/react-query';
import { joinDots } from '@/lib/join-dots';
import type { Href } from 'expo-router';

import { WEEK } from '@/data/meet';

import { fetchMemberMeets, type MemberMeets } from './member-meets';
import { queryKeys } from './queries';

export type MeetKind = 'club' | 'meet' | 'challenge';

/** 목록 한 줄 */
export type MemberMeetRow = { key: string; title: string; sub: string; href: Href; host: boolean };

export type MemberMeetsView = {
  rows: Record<MeetKind, MemberMeetRow[]>;
  /** 세 칸 합 — 프로필 '참여 중' 숫자 */
  total: number;
  /** 방장인(운영 중인) 동아리 수 — 1개 이상이면 이름 옆 HOST */
  hostClubN: number;
};

/** 'YYYY-MM-DD' → [월, 일, 요일 글자] (날짜만 — 시간대 영향 없이) */
function md(iso: string): [number, number, string] {
  const [y, m, d] = iso.split('-').map(Number);
  return [m, d, WEEK[new Date(y, m - 1, d).getDay()]];
}

export function toMemberMeetsView(d: MemberMeets): MemberMeetsView {
  const rows: Record<MeetKind, MemberMeetRow[]> = {
    club: d.clubs.map((c) => ({
      key: c.id,
      title: c.name,
      sub: [c.branchName, `멤버 ${c.memberCount}명`].filter(Boolean).join(' · '),
      href: { pathname: '/club/[id]', params: { id: c.id } },
      host: c.host,
    })),
    meet: d.hangouts.map((h) => {
      const [m, day, wd] = md(h.date);
      return { key: h.id, title: h.title, sub: joinDots(`${m}.${day} ${wd} ${h.time.slice(0, 5)}`, h.branchName), href: { pathname: '/meet/[id]', params: { id: h.id } }, host: h.host };
    }),
    challenge: d.challenges.map((c) => {
      const [m, day] = md(c.endDate);
      return { key: c.id, title: c.title, sub: `${c.participantCount}명 참여 중 · ${m}.${day}까지`, href: { pathname: '/challenge/[id]', params: { id: c.id } }, host: c.host };
    }),
  };
  return { rows, total: rows.club.length + rows.meet.length + rows.challenge.length, hostClubN: d.clubs.filter((c) => c.host).length };
}

/** 프로필 '참여 중' — code 는 회원 code (가짜 서버는 멤버 이름) */
export function useMemberMeets(code: string) {
  return useQuery({ queryKey: queryKeys.memberMeets(code), queryFn: ({ signal }) => fetchMemberMeets(code, { signal }), enabled: !!code, select: toMemberMeetsView });
}
