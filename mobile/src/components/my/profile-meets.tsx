import type { Href } from 'expo-router';

import { CHALLENGES } from '@/data/challenge';
import { CLUBS, isPast, MEETS } from '@/data/meet';
import { nameHash } from '@/data/my';

export type MeetKind = 'club' | 'meet' | 'challenge';
type Row = { key: string; title: string; sub: string; href: Href; host: boolean };

const MON: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
/** '하나 프로' → '하나' (호스트 이름 뒤에 붙은 역할 글자는 빼고 비교) */
const hostName = (h: string) => h.split(' ')[0];

/**
 * 그 사람이 참여 중인 동아리 · 번개(다가오는) · 챌린지. 호스트인 것(운영 중)이 맨 위 · HOST 글자.
 * 운영 중은 샘플 데이터의 호스트 이름으로 찾고, 그 밖의 참여는 아직 API가 없어서 이름으로 고른 샘플이에요.
 * 맞는 API: 멤버 프로필의 모임 목록 (운영 중 · 참여 중)
 */
export function profileMeets(name: string): Record<MeetKind, Row[]> {
  const h = nameHash(name);
  const pick = <T,>(list: T[], n: number) => list.filter((_, i) => (i + h) % 3 === 0).slice(0, n);
  const mine = <T extends { host: string }>(list: T[], n: number) => [...list.filter((x) => hostName(x.host) === name), ...pick(list.filter((x) => hostName(x.host) !== name), n)];
  return {
    club: mine(CLUBS, 1).map((c) => ({ key: c.id, title: c.name, sub: `${c.br} · ${c.when}`, href: `/club/${c.id}`, host: hostName(c.host) === name })),
    meet: mine(
      MEETS.filter((m) => !isPast(m)),
      2,
    ).map((m) => ({ key: m.id, title: m.title, sub: `${MON[m.mon] ?? ''}.${m.day} ${m.wd} · ${m.br}`, href: `/meet/${m.id}`, host: hostName(m.host) === name })),
    challenge: mine(CHALLENGES, 2).map((p) => ({ key: p.id, title: p.name, sub: `${p.br} · ${p.members}명 참여 중`, href: `/challenge/${p.id}`, host: hostName(p.host) === name })),
  };
}

export const profileMeetCount = (name: string) => {
  const L = profileMeets(name);
  return L.club.length + L.meet.length + L.challenge.length;
};
