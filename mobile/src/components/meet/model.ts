/**
 * 번개 · 동아리 계산 (프로토타입 lgOpenMeet · lgRegCount · lgClubX · lgMembers · lgClubSess · lgCX 를 옮긴 것).
 * 화면은 여기 함수만 불러요. 백엔드가 생기면 서버가 계산해 주는 값으로 바꿔요.
 */
import { useMemo } from 'react';

import {
  C,
  CLUB_ACT,
  CLUB_CATS,
  CLUB_CONTENT,
  CLUB_EXPR,
  CLUB_META,
  CLUB_SPOT,
  CLUBS,
  daysUntil,
  DESC,
  hashId,
  isPast,
  MEETS,
  MEMBER_HI,
  MEMBER_POOL,
  MEMBERS,
  REGIONS,
  SESSION_THEME,
  WEEK,
  type AlbumArt,
  type Club,
  type ClubPost,
  type Meet,
  type Region,
  ALL_REGIONS,
  CLUB_MEMBERS,
  capFull,
  catKey,
} from '@/data/meet';
import { branchMatches } from '@/components/lounge/branch-select';
import { areaLine } from './area';
import type { IconName } from './icons';
import { isMember } from '@/state/access';
import type { Me, StudyLang } from '@/state/me';

import { clubLive, findClub, findMeet, myClubRoles } from './club-roles';
import { useMeetStore, type ClubSched } from './meet-store';

// 순수 판정은 club-roles (UI 를 안 불러서 api 가짜 서버도 써요) — 화면은 여기서 그대로 불러요
export { clubLive, findClub, findMeet, myClubRoles };

export const useAllMeets = () => {
  const mine = useMeetStore((s) => s.myMeets);
  return mine.length ? [...mine, ...MEETS] : MEETS;
};

/** 목록에 보이는 동아리: 내가 만든 것 중 운영 중인 것 + 예시 (검토 중 · 거절은 '내가 신청한 동아리' 카드에만) */
export const useAllClubs = () => {
  const mine = useMeetStore((s) => s.myClubs);
  const shown = mine.filter(clubLive);
  return shown.length ? [...shown, ...CLUBS] : CLUBS;
};

/**
 * 내 호스트 · 코호스트 자격 — 운영 중인 동아리가 있을 때만 있어요.
 * 호스트: 내가 만든 동아리가 관리자 승인을 받았고 닫히지 않았을 때 (내가 만든 동아리만 관리해요).
 * 코호스트: 그 동아리 호스트가 나를 코호스트로 정했고 동아리가 운영 중일 때. 동아리가 닫히면 같이 없어져요.
 * badge: 마이 · 프로필 이름 옆 뱃지 (호스트가 먼저). 0개가 되면 null — 기록은 meet-store hostLog 에 남아요.
 */
export function useMyClubRoles(myName: string) {
  const mine = useMeetStore((s) => s.myClubs);
  const cohost = useMeetStore((s) => s.cohost);
  return myClubRoles(myName, mine, cohost);
}
/**
 * 번개 장소를 누구에게 얼마나 보여 줄지 (안전). see: 가게 이름 · 지도 주소 · 상세 주소 · 복사까지 다 봐요.
 * 호스트 · 참여 확정(호스트 승인)된 사람 · 스텝만 see. 그 밖엔(신청만 한 사람 포함) 시 · 구 · 가까운 역만 (area).
 * 백엔드도 같은 규칙: 승인 전엔 placeName · placeAddress · 좌표가 null, area 만 와요.
 */
const regText = (m: Meet) => (m.reg === ALL_REGIONS ? '' : m.reg);
/** 서버 번개는 서버가 정한 대략적인 위치(area) · 가게 이름(확정된 사람만 place 에 와요)을 그대로 써요 */
export const meetPlace = (m: Meet, see: boolean) => {
  const area = m.area ?? areaLine(m.addr, regText(m), m.place);
  return { see, area, place: see ? m.place : area };
};
/** 서버 번개는 서버가 정한 관계(viewer)로, 기기 번개는 기기 상태(joined · asked)로 */
export function useMeetSee(m: Meet) {
  const joinedDev = useMeetStore((s) => !!s.joined[m.id]);
  const askedDev = useMeetStore((s) => !!s.asked[m.id]);
  if (m.viewer) {
    const joined = m.viewer === 'MEMBER';
    return { joined, asked: m.viewer === 'PENDING', see: m.viewer === 'HOST' || joined };
  }
  return { joined: joinedDev, asked: askedDev, see: !!m.mine || joinedDev };
}
/** 지금 인원 — 서버 번개는 서버 수 그대로, 기기 번개는 내가 참여했으면 하나 더 */
export const meetCur = (m: Meet, joined: boolean) => (m.viewer ? m.cur : m.cur + (joined ? 1 : 0));
/** 자리가 다 찼고 내가 참여 중이 아님 — 서버 번개는 서버 판정 */
export const meetFull = (m: Meet, joined: boolean) => (m.viewer ? !!m.full : capFull(meetCur(m, joined), m.max) && !joined);

/** 고른 지점의 것만 · '전 지점' 행사는 늘 (프로토타입 lgBrOk — 여러 지점이면 '가산,연신내' 처럼 쉼표로) */
export const branchOk = (br: string, branch: string) => branchMatches(branch, br);

/** 모집 중인 번개 (닫지 않았고 · 지나지 않음) */
export const isOpenMeet = (m: Meet) => !m.closed && !isPast(m);

/** 지역별 [번개 수, 동아리 수] (프로토타입 lgRegCount) */
export function regionCounts(meets: Meet[], clubs: Club[], branch: string) {
  const c = Object.fromEntries(REGIONS.map(([r]) => [r, [0, 0]])) as Record<Region, [number, number]>;
  meets.forEach((m) => {
    if (m.reg !== ALL_REGIONS && branchOk(m.br, branch) && isOpenMeet(m)) c[m.reg][0]++;
  });
  clubs.forEach((k) => {
    // 지역 '전체' 동아리는 지역별 숫자에 세지 않아요
    if (k.reg === ALL_REGIONS) return;
    if (branchOk(k.br, branch) && !k.wait) c[k.reg][1]++;
  });
  return c;
}

/** 서버 동아리 카테고리(CLUB_CATEGORY code) 아이콘 — 모르는 code 는 grid */
const SERVER_CAT_ICON: Record<string, IconName> = { SPORTS: 'run', STUDY_LANGUAGE: 'cmt', TRAVEL_OUTDOOR: 'map', HOBBY_CRAFT: 'pen', MUSIC_PERFORMANCE: 'film', CULTURE: 'book', ETC: 'grid' };
/** 카테고리 아이콘 (예시 카테고리 · 서버 code 둘 다) */
export const catIcon = (code: string): IconName => (CLUB_CATS.find((k) => k[0] === code)?.[2] as IconName | undefined) ?? SERVER_CAT_ICON[code] ?? 'grid';
/** [code, 이름, 아이콘] — 서버 동아리는 서버가 준 이름 */
export const clubCat = (c: Club): readonly [string, string, IconName] | undefined => {
  const k = CLUB_CATS.find((x) => x[0] === c.cc);
  if (k) return [k[0], k[1], k[2] as IconName];
  return c.catLabel ? [c.cc, c.catLabel, catIcon(c.cc)] : undefined;
};
/** '방금 대화' · '3시간 전 대화' · '어제 대화' · '5일 전 대화' (서버 동아리 게시판 마지막 글) */
const actOf = (iso: string) => {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 6e4));
  if (min < 10) return '방금 대화';
  if (min < 60) return `${min}분 전 대화`;
  if (min < 24 * 60) return `${Math.round(min / 60)}시간 전 대화`;
  const d = Math.round(min / (24 * 60));
  return d === 1 ? '어제 대화' : `${d}일 전 대화`;
};
/** 최근 대화 · 최근 30일 가입 · 새로 생긴 (프로토타입 lgClubX) — 서버 동아리는 서버 값 (최근 30일 가입 수는 아직 없어요 → 0) */
export const clubX = (c: Club) => {
  if (c.viewer) return { act: c.lastPostAt ? actOf(c.lastPostAt) : '', j30: 0, fresh: !!c.fresh };
  const h = hashId(c.id);
  return { act: c.mine ? 'NEW' : CLUB_ACT[h % 6], j30: c.mine ? 0 : 1 + (h % 5), fresh: !!(c.mine || c.wait) };
};
/** '영어로 이야기해요' · 언어 무관이면 '어떤 언어든 함께해요' · 모르면(서버 동아리) 빈 글자 */
export const clubLangLine = (c: Club) => (!c.lang ? '' : c.lang === '무관' || c.lang === '언어 무관' ? '어떤 언어든 함께해요' : `${c.lang}로 이야기해요`);
/** '최대 12명' · '인원 무관' */
export const clubCapLine = (c: Club) => (c.max > 0 ? `최대 ${c.max}명` : '인원 무관');
export const clubDesc = (c: Club) => c.intro || c.memo || DESC[c.id] || `${c.when}에 모여 ${clubLangLine(c)}. 처음 와도 편하게 섞일 수 있어요.`;
export const clubHost = (c: Club) => c.host.split(' ')[0];
export const clubSpot = (c: Club): [string, string] => CLUB_SPOT[c.id] ?? [c.when.split(' · ')[1] || `${c.br} 근처`, '자세한 주소는 호스트가 정하면 보여요'];
export const dayNames = (c: Club) => c.days.map((d) => WEEK[d]).join('·');

export type Member = { n: string; c: string; b: string; t: string; hi: string; me?: boolean };

/**
 * 호스트: 내가 연 번개 중 아직 안 지났고 답할 참여 신청이 있는 것들 (신청 관리 페이지 · 마이 '번개 참여 신청' 숫자).
 * 맞는 API: GET /hangouts/{id}/join-requests (번개마다)
 */
export function useHostRequests() {
  const myMeets = useMeetStore((s) => s.myMeets);
  const reqs = useMeetStore((s) => s.reqs);
  return useMemo(
    () => myMeets.filter((m) => !isPast(m) && (reqs[m.id]?.length ?? 0) > 0).map((m) => ({ meet: m, members: reqMembers(reqs[m.id] ?? [], m.br) })),
    [myMeets, reqs],
  );
}

/** 참여 신청한 사람 이름들 → 신청 줄 (얼굴 색 · 지점은 예시 멤버에서 찾고, 없으면 번개 지점) */
export const reqMembers = (names: string[], br: string): Member[] =>
  names.map((n) => {
    const seed = [...MEMBERS, ...MEMBER_POOL].find(([x]) => x === n);
    return { n, c: seed?.[1] ?? C.sky, b: seed?.[2] ?? br, t: '참여 신청', hi: '' };
  });

type MeArg = { name: string; branch: string };
/**
 * 함께하는 멤버 (프로토타입 lgMembers): 나(참여했으면) → 호스트 → 예시 멤버. staff 는 코호스트 이름들.
 */
/** 호스트 이름만 ('하나 프로' · '매니저 Jay' → '하나' · 'Jay') — 프로필 주소 · 멤버 줄에 써요 */
export const hostName = (host: string) => host.replace(/^매니저 /, '').replace(/ 프로$/, '').trim() || host;

/**
 * 다른 멤버 프로필 이름 옆 글자 — 모임 역할(HOST · CO-HOST)만, 운영 중인 동아리가 1개 이상일 때 (0개면 없어요). 앱엔 계정 역할(PRO · STAFF)이 없어요.
 * 호스트: 그 사람이 호스트인 동아리 · 코호스트: 호스트가 그 사람을 코호스트로 정한 동아리 (닫히면 같이 없어져요).
 */
export function useMemberRoleTags(name: string): { meet: 'host' | 'co' | null; hostN: number; coN: number } {
  const cohost = useMeetStore((s) => s.cohost);
  const mine = useMeetStore((s) => s.myClubs);
  const live = [...mine, ...CLUBS].filter(clubLive);
  const hostN = live.filter((c) => !c.mine && hostName(c.host) === name).length;
  const coN = live.filter((c) => (cohost[c.id] ?? []).includes(name)).length;
  return { meet: hostN ? 'host' : coN ? 'co' : null, hostN, coN };
}

export function membersOf(it: { id: string; host: string; br: string; mine?: boolean }, cur: number, inMe: boolean, myHi: string, me: MeArg, staff: string[] = [], club = false) {
  const h = hashId(it.id);
  const hn = hostName(it.host);
  const L: Member[] = it.mine ? [] : [{ n: hn, c: C.pk, b: it.br === '전 지점' ? '본사' : it.br, t: '호스트', hi: club ? '편하게 와서 편하게 말해요. 반가워요!' : '처음 오는 분도 환영이에요. 입구에서 손 흔들게요!' }];
  if (inMe) L.unshift({ n: me.name, c: C.y, b: me.branch, t: it.mine ? '호스트 · 나' : '나', hi: myHi, me: true });
  const pool = [...MEMBERS, ...MEMBER_POOL].filter(([n]) => n !== hn);
  for (let i = 0; L.length < cur; i++) {
    const [n, c, b] = pool[(h + i) % pool.length];
    L.push({ n: i >= pool.length ? n + (Math.floor(i / pool.length) + 1) : n, c, b, t: '', hi: MEMBER_HI[(h + i) % MEMBER_HI.length] });
  }
  L.forEach((m) => {
    if (!m.t && staff.includes(m.n)) m.t = '코호스트';
  });
  return L.slice(0, cur);
}
/**
 * 잠금 없이 동아리를 다 보는 사람 (게시판 · 사진첩 · 채팅 · 정기 모임 참석): 멤버 · 호스트 · 코호스트(호스트가 정한 뒤).
 * 가입 안 한 사람만 흐린 미리보기 + 잠금 칸이에요. 호스트 권한이 있는 곳엔 잠금이 없어요.
 */
export const clubOpen = (joined: boolean, role: 'host' | 'co' | null) => joined || !!role;

const LANG_NAME: Record<StudyLang, string> = { en: '영어', ja: '일본어', zh: '중국어', es: '스페인어' };
/** '하남점' · '하남' · '대전 둔산점' 을 같은 모양으로 (띄어쓰기 · 끝의 '점' 빼고) */
const brKey = (b: string) => b.replace(/\s+/g, '').replace(/점$/, '');
const lvNum = (lv: string) => Number(/\d+/.exec(lv)?.[0] ?? 0);

/**
 * 동아리 가입 조건에 맞는지 — 안 맞으면 가입을 막고 이유 한 줄을 돌려줘요 (맞으면 null).
 * 조건: '누구나' · '멤버만'(체험 · 연동 전은 guardMember 가 따로 막아요) · '○○점 멤버만' · 'Lv.N 이상' · '○○어 수강생'.
 * 모르는 조건은 막지 않아요. 백엔드가 생기면 서버가 같은 규칙으로 가입(65)을 거절해요.
 */
export function joinBlock(cond: string, me: Pick<Me, 'branch' | 'level' | 'lang' | 'memberAccessLevel'>): string | null {
  const c = cond.trim();
  if (!isMember(me) || !c || c === '누구나' || c === CLUB_MEMBERS) return null;
  let m = /^(.+?)\s*멤버만$/.exec(c);
  if (m) return brKey(m[1]) === brKey(me.branch) ? null : `${m[1]} 멤버만 가입할 수 있어요`;
  m = /^Lv\.?\s*(\d+)\s*이상$/i.exec(c);
  if (m) return lvNum(me.level) >= Number(m[1]) ? null : `Lv.${m[1]} 이상부터 가입할 수 있어요 · 지금 ${me.level}`;
  m = /^(.+?)\s*수강생$/.exec(c);
  if (m) return LANG_NAME[me.lang] === m[1] ? null : `${m[1]} 수강생만 가입할 수 있어요`;
  return null;
}

/** 동아리 코호스트 (예시: 첫 멤버 한 명, 프로토타입 lgStaffOf) — 호스트가 관리에서 정하면 그 이름들(meet-store cohost)로 바뀌어요 */
export function clubStaff(c: Club, cur: number, me: MeArg) {
  if (c.mine) return [];
  const L = membersOf(c, cur, false, '', me, [], true);
  return L.filter((m) => m.t !== '호스트').slice(0, 1).map((m) => m.n);
}

/** made: 호스트 · 코호스트가 만든 일정 (장소 · 메모 · 끝 시간이 있을 수 있어요) */
export type Session = { id: string; k: number; label: string; cap: number; cur: number; me: boolean; day: number; mon: number; no: number; wd: string; tm: string; th: string; made?: boolean; place?: string; memo?: string; end?: string };
/**
 * 다가오는 정기 모임 (기본 4주 안 4회).
 * - 호스트 · 코호스트가 만든 일정(made)이 있으면 그걸 날짜순으로 보여 줘요.
 * - 내가 만든 동아리는 만든 일정만 (예시 일정을 지어내지 않아요). 예시 동아리는 모이는 요일 기준 예시 일정(프로토타입 lgClubSess) + 만든 일정.
 */
export function clubSessions(c: Club, att: Record<string, boolean>, max = 4, span = 29, made: ClubSched[] = []): Session[] {
  const t0 = new Date();
  t0.setHours(0, 0, 0, 0);
  const own: Session[] = made
    .map((m, i) => {
      const d = new Date(m.date + 'T00:00');
      const k = Math.round((d.getTime() - t0.getTime()) / 864e5);
      const me = !!att[m.id];
      return { id: m.id, k, label: `${d.getMonth() + 1}.${d.getDate()}(${WEEK[d.getDay()]}) ${m.time}${m.end ? '~' + m.end : ''}`, cap: m.cap, cur: 1 + (me ? 1 : 0), me, day: d.getDate(), mon: d.getMonth() + 1, no: i + 1, wd: WEEK[d.getDay()], tm: m.time, th: m.title, made: true, place: m.place, memo: m.memo, end: m.end };
    })
    .filter((q) => q.k >= 0 && q.k < span);
  if (c.mine) return own.slice(0, max);
  const out: Session[] = [];
  const h = hashId(c.id);
  const tm = (c.when.match(/\d{1,2}:\d{2}/) || ['20:00'])[0];
  for (let k = 0; k < span && out.length < max; k++) {
    const d = new Date(t0);
    d.setDate(d.getDate() + k);
    if (!c.days.includes(d.getDay())) continue;
    const cap = Math.min(c.max || 8, 8);
    const base = out.length === 1 && h % 3 === 0 ? cap : out.length === 3 ? 1 + (h % 2) : 2 + ((h + k) % (cap - 2));
    const th = (SESSION_THEME[catKey(c)] || SESSION_THEME.study)[out.length % 4];
    const id = `${c.id}@${d.getMonth() + 1}-${d.getDate()}`;
    const me = !!att[id];
    out.push({ id, k, label: `${d.getMonth() + 1}.${d.getDate()}(${WEEK[d.getDay()]}) ${tm}`, cap, cur: base + (me ? 1 : 0), me, day: d.getDate(), mon: d.getMonth() + 1, no: 13 + (h % 40) + out.length, wd: WEEK[d.getDay()], tm, th });
  }
  if (!own.length) return out;
  return [...out, ...own].sort((a, b) => a.k - b.k || a.tm.localeCompare(b.tm)).slice(0, max);
}

/** 정기 모임 날짜마다 참석 멤버 (호스트 + 날짜별로 다른 멤버, 내가 참석하면 나 — 프로토타입 lgSessMem) */
export function sessionMembers(all: Member[], q: Session, me: MeArg, myHi: string) {
  const L = all.filter((m) => !m.me);
  const host = L[0];
  const rest = L.slice(1);
  const out: Member[] = host ? [host] : [];
  for (let i = 0; out.length < q.cur - (q.me ? 1 : 0) && i < rest.length; i++) out.push(rest[(i + q.k) % rest.length]);
  if (q.me) out.unshift({ n: me.name, c: C.y, b: me.branch, t: '나', hi: myHi, me: true });
  return out;
}

/** 동아리 예시 글 · 사진 · 채팅 — H · A~D 를 실제 이름으로, {..} 를 이 동아리 정보로 (프로토타입 lgCX) */
export function clubContent(c: Club) {
  const h = hashId(c.id);
  const hn = clubHost(c);
  const pool = MEMBERS.filter(([n]) => n !== hn);
  const pick = (i: number) => pool[(h + i * 2) % pool.length];
  const who = { H: [hn, C.pk], A: pick(0), B: pick(1), C: pick(2), D: pick(3) } as Record<string, readonly string[]>;
  const m = CLUB_META[c.id];
  const E = CLUB_EXPR[c.lang] || CLUB_EXPR[c.langs?.[0] ?? ''] || CLUB_EXPR['영어'];
  const V: Record<string, string> = { D: c.when, T: m?.thing || c.name, S: m?.spot2 || clubSpot(c)[0], L: c.lang, BR: c.br, N: c.name, E1: E[0], E2: E[1], E3: E[2], E4: E[3], E5: E[4], An: who.A[0], Bn: who.B[0], Cn: who.C[0], Dn: who.D[0], Hn: hn };
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (all, k: string) => V[k] ?? all);
  const R = CLUB_CONTENT[catKey(c)] || CLUB_CONTENT.study;
  const posts = R.posts.map(([k, w, ti, bd, t, lk, cm]): ClubPost => [k, w, fill(ti), fill(bd), t, lk, cm.map(([cw, ct]) => [cw, fill(ct)])]);
  const album = R.album.map(([k, cap]): [AlbumArt, string] => [k, fill(cap)]);
  return { posts, album, chat: R.chat, name: (k: string) => who[k][0], color: (k: string) => who[k][1], fill };
}

/** 번개 · 이벤트까지 남은 날 (정렬용) */
export const meetN = daysUntil;
