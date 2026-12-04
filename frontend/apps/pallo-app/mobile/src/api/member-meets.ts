/**
 * 남의 프로필 '참여 중' — `GET /app/api/v2/members/{code}/meets` (백엔드 MobileMemberMeetsV2Controller). 그 사람이 지금 참여 중인
 * 동아리 · 번개 · 챌린지, 각 칸은 호스트인 것이 먼저예요. 이름 옆 HOST 표시(운영 중인 동아리 수)도 이 응답에서 세요.
 *   동아리 — 정식 멤버(방장 · 일반)인 활동 중 동아리 · 번개 — 참여 확정된 아직 안 끝난 번개 · 챌린지 — 활동 중이고 안 끝난 챌린지.
 * 신청 대기 · 승인 전 · 숨긴 것은 서버가 빼요. 차단한 · 나를 차단한 사람이면 빈 목록, 탈퇴한 · 없는 code 는 404.
 *
 * 가짜 서버는 code 자리에 멤버 이름을 받아 예시 모임(data/meet · data/challenge)에서 골라요 — 예시 호스트 이름이 같은 것 + 이름으로 고른 몇 개.
 */
import { CHALLENGES } from '@/data/challenge';
import { CLUBS, isPast, MEETS } from '@/data/meet';
import { nameHash } from '@/data/my';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 백엔드 MemberMeetsV2Response */
export type MemberMeets = {
  clubs: { id: string; name: string; /** 지점 없이 만든 옛 동아리는 null */ branchName: string | null; memberCount: number; host: boolean }[];
  /** date 'YYYY-MM-DD' · time 'HH:mm:ss' (KST) */
  hangouts: { id: string; title: string; branchName: string; date: string; time: string; host: boolean }[];
  /** endDate 'YYYY-MM-DD' — 마지막 날 */
  challenges: { id: string; title: string; participantCount: number; endDate: string; host: boolean }[];
};

const MON: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
/** '하나 프로' → '하나' (예시 호스트 이름 뒤에 붙은 역할 글자는 빼고 비교) */
const hostName = (h: string) => h.split(' ')[0];
const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** 가짜 서버: 예시 호스트 이름이 같은 것(호스트) 먼저 + 이름으로 고른 예시 몇 개 — 예전 프로필 시트 예시와 같은 고르기 */
function mockMeets(name: string): MemberMeets {
  const h = nameHash(name);
  const pick = <T,>(list: T[], n: number) => list.filter((_, i) => (i + h) % 3 === 0).slice(0, n);
  const mine = <T extends { host: string }>(list: T[], n: number) => [...list.filter((x) => hostName(x.host) === name), ...pick(list.filter((x) => hostName(x.host) !== name), n)];
  const year = new Date().getFullYear();
  return {
    clubs: mine(CLUBS, 1).map((c) => ({ id: c.id, name: c.name, branchName: c.br || null, memberCount: c.n, host: hostName(c.host) === name })),
    hangouts: mine(
      MEETS.filter((m) => !isPast(m)),
      2,
    ).map((m) => ({
      id: m.id,
      title: m.title,
      branchName: m.br,
      date: `${m.year ?? year}-${pad(MON[m.mon] ?? 1)}-${pad(Number(m.day))}`,
      time: `${m.wd.split(' ')[1] ?? '19:00'}:00`,
      host: hostName(m.host) === name,
    })),
    challenges: mine(CHALLENGES, 2).map((p) => {
      const end = new Date();
      end.setDate(end.getDate() + Math.max(0, p.of - p.day));
      return { id: p.id, title: p.name, participantCount: p.members, endDate: isoDay(end), host: hostName(p.host) === name };
    }),
  };
}

/** GET /members/{code}/meets */
export function fetchMemberMeets(code: string, { signal }: Opts = {}): Promise<MemberMeets> {
  if (apiConfig.useMock) return mock('memberMeets', () => mockMeets(code));
  return http.get(`/members/${encodeURIComponent(code)}/meets`, { signal });
}
