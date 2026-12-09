/**
 * 라운지 '번개 · 동아리' 탭 · 번개 상세 · 동아리 상세 (백엔드 /app/api/v2 — MobileMeetLounge · Hangout · Club v2 컨트롤러).
 * - `GET /meet-lounge?branch=&region=` — 칩 숫자 · 지도 지역별 숫자 · 다가오는 / 지난 번개 · 동아리 첫 쪽을 한 번에 (BFF).
 *   거르기(지점 · 지역) · 나누기 · 정렬 · 개수는 서버가 해요. 날짜 고르기 · 전체/번개/동아리 칩은 받은 걸 나눠 보여 주기만 해요.
 * - `GET /clubs/lounge?branch=&region=&category=&sort=&page=&size=` — 동아리 목록 (카테고리 · 정렬 · 더보기)
 * - `GET /hangouts/{id}` 상세, `POST /hangouts/{id}/participants` 참여 신청 · `DELETE …/participants/me` 취소,
 *   `GET /hangouts/{id}/join-requests` · `POST …/{participantId}/approve|reject` (호스트), `POST /hangouts/{id}/recruit/close` 모집 닫기,
 *   `PUT /hangouts/{id}/participants/me/greeting` 인사말 (호스트 · 확정 참여자 · 빈 글이면 지움)
 * - `GET /clubs/{id}` 동아리 상세 첫머리 (게시판 · 사진첩 · 채팅 · 정기 모임은 아직 기기 예시)
 * 지역은 서버 코드(SEOUL …)로 주고받고, 화면은 한국어 이름(data/meet Region)을 써요.
 *
 * 가짜 서버는 예시 번개 · 동아리(data/meet MEETS · CLUBS)와 기기 상태(meet-store: 내가 연 번개 · 만든 동아리 · 참여 · 신청)로 같은 모양을 만들어요.
 * 화면 컴포넌트는 불러오지 않아요 (jest 가 깨지지 않게 — 순수 판정은 components/meet/club-roles · area).
 */
import { areaLine } from '@/components/meet/area';
import { clubLive, findClub, findMeet } from '@/components/meet/club-roles';
import { askJoin, decideReq, getMeetStore, leaveMeet, updateMyMeet } from '@/components/meet/meet-store';
import { ALL_REGIONS, CLUB_CATS, CLUBS, daysUntil, MEETS, MONTHS, REGION_CODE, REGIONS, regionOfCode, WEEK, type Club, type Meet, type MeetViewerRole, type Region } from '@/data/meet';

import { planFieldsOf, type ClubPlanFields } from './club-plan';
import { http } from './client';
import { capOfServer, capToServer, cardToServer, endToServer, meetExtrasOf, type HangoutCardExtras, type HangoutDetailExtras } from './hangout-fields';
import { apiConfig } from './config';
import { ApiError } from './errors';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/* ───────── 서버 모양 ───────── */

/** 번개 카드 한 장 — 백엔드 MeetLoungeHangoutCard */
export type HangoutCard = HangoutCardExtras & {
  id: string;
  branchCode: string;
  branchName: string;
  title: string;
  /** 가게 이름 — 호스트 · 확정 참여자만, 그 밖엔 null (안전) */
  placeName: string | null;
  /** 대략적인 위치 (시 · 구 · 가까운 역) — 누구에게나. 주소에서 못 뽑으면 null (서버 PlaceArea.of · 2026-12-07 점검) */
  area: string | null;
  /** 지역 코드 — 주소에서 못 뽑으면 null */
  region: string | null;
  /** 'YYYY-MM-DD' */
  meetDate: string;
  /** 'HH:mm:ss' */
  meetTime: string;
  hostCode: string;
  hostNickname: string;
  participantCount: number;
  maxCapacity: number;
  /** 1인 비용 (null · 0 = 무료) */
  fee: number | null;
  recruitClosed: boolean;
  full: boolean;
  past: boolean;
  viewerRole: MeetViewerRole;
};

/** 동아리 목록 한 줄 — 백엔드 MeetLoungeClubRow */
/** 언어 · 요일 · 시간 · 카드는 ClubPlanFields (계획 도입 전 동아리는 비어 있어요) */
export type ClubRow = ClubPlanFields & {
  id: string;
  name: string;
  emoji: string | null;
  categoryCode: string;
  categoryLabel: string;
  tagline: string | null;
  branchCode: string | null;
  branchName: string | null;
  /** 지역 코드 · null = 전체 (어느 지역을 골라도 보여요) */
  region: string | null;
  memberCount: number;
  /** null = 인원 무관 */
  maxMembers: number | null;
  imagePath: string | null;
  thumbnailPath: string | null;
  /** 게시판 마지막 글 때 (ISO) — '최근 대화' */
  lastPostAt: string | null;
  /** 만든 지 14일 안 (NEW) */
  fresh: boolean;
  viewerRole: MeetViewerRole;
};

export type ClubCategoryCount = { code: string; label: string; count: number };

export type MeetLoungeResponse = {
  /** 칩 숫자 — 지점만 적용 (지역 무관) */
  counts: { meet: number; club: number };
  /** 지도 — 18개 지역 전부(0 포함), 지점만 적용 */
  map: { region: string; meet: number; club: number }[];
  hangouts: { upcoming: HangoutCard[]; past: HangoutCard[]; openCount: number };
  clubs: { categories: ClubCategoryCount[]; total: number; items: ClubRow[] };
};

export type ClubSort = 'REC' | 'BIG' | 'NEW';
export type ClubPage = { rows: ClubRow[]; totalCount: number };

/** 번개 참여자 (호스트 · 확정 참여자). greeting: 인사말 — 내가 함께하는 사람(호스트 · 확정 참여자)일 때만 서버가 주고, 그 밖엔 null */
export type HangoutParticipant = { code: string; nickname: string; avatarPath: string | null; role: 'HOST' | 'MEMBER'; joinedAt: string; greeting?: string | null };

/** 번개 상세 — 백엔드 MobileHangoutDetailResponse */
export type HangoutDetail = HangoutDetailExtras & {
  id: string;
  branchCode: string;
  branchName: string;
  title: string;
  description: string | null;
  status: string;
  hostCode: string;
  hostNickname: string;
  hostAvatarPath: string | null;
  meetDate: string;
  meetTime: string;
  placeName: string | null;
  area: string | null;
  placeAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  participantCount: number;
  minCapacity: number;
  maxCapacity: number;
  minAge: number | null;
  maxAge: number | null;
  estimatedCost: number | null;
  rules: string | null;
  full: boolean;
  viewerRole: MeetViewerRole;
  /** 승인 대기일 때만 — 이때까지 답이 없으면 신청이 끝나요 */
  viewerRequestExpiresAt: string | null;
  /** 거절됐을 때만 — 신청자에게 보이는 고정 문구 */
  viewerRejectReason: string | null;
  viewerCanReapply: boolean;
  createdAt: string;
  updatedAt: string;
  participants: HangoutParticipant[];
  region: string | null;
  recruitClosed: boolean;
  past: boolean;
};

/** 호스트가 보는 참여 신청 한 건 — id 는 참여 행 id (수락 · 거절에 그대로) */
export type HangoutJoinRequest = { id: number; memberCode: string; memberName: string; avatarPath: string | null; requestedAt: string; expiresAt: string };

export type HangoutRejectBody = { reasonCode: 'SCHEDULE' | 'CONDITION' | 'OTHER'; reasonText?: string };

/** 마이 › 번개 참여 신청 관리 — 내가 연 번개 하나 + 승인 대기 신청 (백엔드 MyHangoutJoinRequestsV2Response). date 'YYYY-MM-DD' · time 'HH:mm:ss' (KST) */
export type MyHangoutJoinRequests = { hangoutId: string; title: string; branchName: string; date: string; time: string; requests: HangoutJoinRequest[] };

/** 동아리 상세 첫머리 — 백엔드 ClubV2DetailResponse (옛 상세 칸 + 모임 계획 · 포스터 전체 ClubPlanFields) */
export type ClubDetail = ClubPlanFields & {
  id: string;
  name: string;
  emoji: string | null;
  /** 카테고리 이름 */
  category: string;
  categoryCode: string;
  tagline: string | null;
  description: string | null;
  memberCount: number;
  maxMembers: number | null;
  monthlyFee: number | null;
  openChatUrl: string | null;
  imagePath: string | null;
  thumbnailPath: string | null;
  bannerImagePath: string | null;
  status: string;
  hostCode: string;
  hostName: string;
  /** 서버 합성 아바타 얼굴 이미지 주소 (받은 그대로) — 없으면 null 이라 이름으로 지은 얼굴 */
  hostAvatarPath: string | null;
  viewerRole: MeetViewerRole;
  rejectionReason: string | null;
  statusReason: string | null;
  branchCode: string | null;
  branchName: string | null;
  region: string | null;
  /** 호스트 소개 숫자(이 동아리 기준, v2 상세만) — 운영 중일 때만, 검토 중 · 거절 신청은 null */
  hostStats?: ClubHostStats | null;
  /** 걸려 있는 호스트 넘기기 요청(v2 상세만) — 방장 · 받는 사람에게만, 그 밖엔 null */
  hostHandover?: ClubHostHandover | null;
  /** 게시판 전체 글 수(v2 상세만, 차단한 사람 글 제외) — 가입 전엔 게시판 목록이 미리보기 2개만 와서 '글 N개 더 있어요'를 이 값으로 */
  boardPostCount?: number;
};

/** 걸려 있는 호스트 넘기기 요청 — 서버 ClubHostHandoverV2Response */
export type ClubHostHandover = {
  toCode: string;
  toName: string;
  fromName: string;
  requestedAt: string;
  /** 요청이 끝나는 때 (요청 + 7일) */
  expiresAt: string;
  /** 내가 받는 사람 — 수락 · 거절 (방장이면 false · '요청 중 · 취소') */
  toMe: boolean;
};

/** 호스트 소개 숫자 — 서버 ClubHostStatsV2Response (서버가 센 그대로 그려요) */
export type ClubHostStats = {
  /** 운영 몇 개월째 (시작한 달 = 1) — 시작 날짜 전이면 null */
  runningMonths: number | null;
  /** 지금까지 연 정기 모임 수 (오늘 회차 포함) */
  meetingCount: number;
  /** 이번 달 회차에 참석한 사람 수 (겹치면 한 번) */
  attendeesThisMonth: number;
};

/** 고른 지점 · 지역. branchNames 는 가짜 서버만 써요 (예시 데이터가 지점 이름으로 되어 있어서) */
export type MeetLoungeParams = { branchCodes: string[]; branchNames: string[]; region: Region | null };
export type ClubLoungeParams = MeetLoungeParams & { category: string | null; sort: ClubSort; page: number; size: number };

/* ───────── 화면 모양으로 (UI 의 Meet · Club) ───────── */

/** 'YYYY-MM-DD' + 'HH:mm:ss' → year · mon · day · wd('금 20:00') */
export function dateParts(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return { year: y, mon: MONTHS[m - 1], day: String(d).padStart(2, '0'), wd: `${WEEK[dow]} ${time.slice(0, 5)}` };
}

/** 서버 번개 카드 → 화면 번개 (MeetCard · DateStrip 이 그대로 그려요) */
export function meetOfCard(c: HangoutCard): Meet {
  return {
    id: c.id,
    br: c.branchName,
    reg: regionOfCode(c.region) ?? ALL_REGIONS,
    ...dateParts(c.meetDate, c.meetTime),
    title: c.title,
    place: c.placeName ?? c.area ?? c.branchName,
    area: c.area ?? undefined,
    host: c.hostNickname,
    cur: c.participantCount,
    max: capOfServer(c.maxCapacity),
    mine: c.viewerRole === 'HOST',
    closed: c.recruitClosed,
    fee: c.fee ?? undefined,
    full: c.full,
    viewer: c.viewerRole,
    ...meetExtrasOf(c, c.meetDate, c.meetTime),
  };
}

/** 서버 번개 상세 → 화면 번개 (상세 화면 공통 칸) */
export function meetOfDetail(d: HangoutDetail): Meet {
  return {
    id: d.id,
    br: d.branchName,
    reg: regionOfCode(d.region) ?? ALL_REGIONS,
    ...dateParts(d.meetDate, d.meetTime),
    title: d.title,
    place: d.placeName ?? d.area ?? d.branchName,
    area: d.area ?? undefined,
    addr: d.placeAddress ?? undefined,
    host: d.hostNickname,
    cur: d.participantCount,
    max: capOfServer(d.maxCapacity),
    mine: d.viewerRole === 'HOST',
    closed: d.recruitClosed,
    fee: d.estimatedCost ?? undefined,
    full: d.full,
    viewer: d.viewerRole,
    ...meetExtrasOf(d, d.meetDate, d.meetTime),
  };
}

const NO_DAYS: number[] = [];

/** 서버 동아리 줄 → 화면 동아리 (ClubRow 가 그대로 그려요) */
export function clubOfRow(r: ClubRow): Club {
  return {
    id: r.id,
    cc: r.categoryCode,
    catLabel: r.categoryLabel,
    reg: regionOfCode(r.region) ?? ALL_REGIONS,
    name: r.name,
    lang: '',
    br: r.branchName ?? '',
    branchCode: r.branchCode,
    when: '',
    n: r.memberCount,
    max: r.maxMembers ?? 0,
    cond: '',
    host: '',
    days: NO_DAYS,
    intro: r.tagline ?? undefined,
    tagline: r.tagline ?? undefined,
    posters: r.thumbnailPath ? [r.thumbnailPath] : undefined,
    mine: r.viewerRole === 'HOST',
    lastPostAt: r.lastPostAt,
    fresh: r.fresh,
    viewer: r.viewerRole,
    ...planFieldsOf(r, r.branchName ?? ''),
  };
}

/** 서버 동아리 상세 → 화면 동아리 (상세 화면이 그대로 그려요) */
export function clubOfDetail(d: ClubDetail): Club {
  // 포스터: 서버가 준 전체(첫 장 = 대표). 배너가 있으면 맨 앞 (없으면 대표 사진이 배너 자리를 채워요)
  const photos = d.photoPaths?.length ? d.photoPaths : d.imagePath ? [d.imagePath] : [];
  const posters = d.bannerImagePath ? [d.bannerImagePath, ...photos] : photos;
  return {
    id: d.id,
    cc: d.categoryCode,
    catLabel: d.category,
    reg: regionOfCode(d.region) ?? ALL_REGIONS,
    name: d.name,
    lang: '',
    br: d.branchName ?? '',
    branchCode: d.branchCode,
    when: '',
    n: d.memberCount,
    max: d.maxMembers ?? 0,
    cond: '',
    host: d.hostName,
    hostCode: d.hostCode,
    hostFace: d.hostAvatarPath,
    hostStats: d.hostStats ?? null,
    handover: d.hostHandover ?? null,
    boardPosts: d.boardPostCount,
    days: NO_DAYS,
    intro: d.description || d.tagline || undefined,
    tagline: d.tagline ?? undefined,
    memo: undefined,
    mine: d.viewerRole === 'HOST',
    wait: d.status === 'PENDING',
    rejected: d.status === 'REJECTED' ? { reason: d.rejectionReason ?? '', at: 0 } : undefined,
    // 방장이 닫으면(POST /clubs/{id}/close) 서버는 사유 없이 CLOSED 만 — 관리자 닫기 · 일시 중지는 사유가 꼭 있어요
    closed:
      d.status === 'CLOSED' || d.status === 'SUSPENDED'
        ? { at: 0, by: d.status === 'SUSPENDED' || d.statusReason ? 'admin' : 'host', reason: d.statusReason ?? undefined }
        : undefined,
    viewer: d.viewerRole,
    ...planFieldsOf(d, d.branchName ?? ''),
    posters: posters.length ? posters : undefined,
  };
}

/* ───────── 가짜 서버 ───────── */

const ymd = (m: Meet) => `${m.year ?? 2026}-${String(MONTHS.indexOf(m.mon) + 1).padStart(2, '0')}-${m.day.padStart(2, '0')}`;
const hms = (m: Meet) => `${(/\d{1,2}:\d{2}/.exec(m.wd)?.[0] ?? '00:00').padStart(5, '0')}:00`;

/** 고른 지점에 맞는지 (components/lounge/branch-select branchMatches 와 같은 규칙 — 화면을 불러오지 않으려고 따로 둬요) */
function branchHit(names: string[], br: string | undefined) {
  if (!names.length) return true;
  const b = br ?? '';
  if (!b || b.includes('전 지점')) return true;
  return names.some((x) => b.includes(x.replace(/점$/, '')));
}

/** 가짜 서버는 지점 이름으로 걸러요 (예시 데이터가 이름으로 되어 있어요) */
const namesOf = (p: MeetLoungeParams) => p.branchNames;

function mockViewer(m: Meet): MeetViewerRole {
  const s = getMeetStore();
  return m.mine ? 'HOST' : s.joined[m.id] ? 'MEMBER' : s.asked[m.id] ? 'PENDING' : 'NONE';
}

/** 'wd' 의 끝 시간 ('금 20:00~22:00' → '22:00:00', 자정 '24:00' → '00:00:00') — 없으면 null */
const mockEnd = (m: Meet) => {
  const e = /~(\d{2}:\d{2})/.exec(m.wd)?.[1];
  return e ? `${endToServer(e)}:00` : null;
};

function mockCard(m: Meet): HangoutCard {
  const viewerRole = mockViewer(m);
  const cur = m.cur + (viewerRole === 'MEMBER' ? 1 : 0);
  const see = viewerRole === 'HOST' || viewerRole === 'MEMBER';
  return {
    id: m.id,
    branchCode: m.br,
    branchName: m.br,
    title: m.title,
    placeName: see ? m.place : null,
    area: areaLine(m.addr, m.reg === ALL_REGIONS ? '' : m.reg, m.place),
    region: m.reg === ALL_REGIONS ? null : REGION_CODE[m.reg],
    meetDate: ymd(m),
    meetTime: hms(m),
    hostCode: m.host,
    hostNickname: m.host,
    participantCount: cur,
    maxCapacity: capToServer(m.max),
    fee: null,
    recruitClosed: !!m.closed,
    full: m.max > 0 && cur >= m.max && !see,
    past: daysUntil(m) < 0,
    viewerRole,
    meetEndTime: mockEnd(m),
    coverPath: m.posters?.[0] ?? null,
    card: cardToServer(m.card),
  };
}

const allMeets = () => {
  const mine = getMeetStore().myMeets;
  return mine.length ? [...mine, ...MEETS] : MEETS;
};
const allClubs = () => [...getMeetStore().myClubs.filter(clubLive), ...CLUBS];

function mockRow(c: Club): ClubRow {
  const s = getMeetStore();
  const cat = CLUB_CATS.find((k) => k[0] === c.cc);
  return {
    id: c.id,
    name: c.name,
    emoji: null,
    categoryCode: c.cc,
    categoryLabel: cat?.[1] ?? c.catLabel ?? '',
    tagline: c.tagline ?? c.intro ?? null,
    branchCode: c.br,
    branchName: c.br,
    region: c.reg === ALL_REGIONS ? null : REGION_CODE[c.reg],
    memberCount: c.n + (s.club[c.id] === 'in' ? 1 : 0),
    maxMembers: c.max > 0 ? c.max : null,
    imagePath: null,
    thumbnailPath: null,
    lastPostAt: null,
    fresh: !!c.mine || !!c.at,
    viewerRole: c.mine ? 'HOST' : s.club[c.id] === 'in' ? 'MEMBER' : s.club[c.id] === 'ask' ? 'PENDING' : 'NONE',
  };
}

const PAST_DAYS = 14;

/** 지점 · 지역으로 거른 운영 중 동아리 (지역 '전체' 동아리는 어느 지역에서나) */
function mockClubs(p: MeetLoungeParams) {
  const names = namesOf(p);
  return allClubs().filter((c) => branchHit(names, c.br) && (!p.region || c.reg === p.region || c.reg === ALL_REGIONS));
}

function mockClubPage(p: ClubLoungeParams): ClubPage {
  const rows = mockClubs(p)
    .filter((c) => !p.category || c.cc === p.category)
    .map(mockRow)
    .sort(p.sort === 'BIG' ? (a, b) => b.memberCount - a.memberCount : p.sort === 'NEW' ? (a, b) => Number(b.fresh) - Number(a.fresh) : () => 0);
  const from = (p.page - 1) * p.size;
  return { rows: rows.slice(from, from + p.size), totalCount: rows.length };
}

function mockLounge(p: MeetLoungeParams): MeetLoungeResponse {
  const names = namesOf(p);
  const inBranch = allMeets().filter((m) => branchHit(names, m.br));
  const cards = inBranch.map(mockCard);
  const inReg = (c: HangoutCard) => !p.region || c.region === REGION_CODE[p.region];
  const open = (c: HangoutCard) => !c.past && !c.recruitClosed;
  const upcoming = cards
    .filter((c) => inReg(c) && !c.past)
    .sort((a, b) => Number(a.recruitClosed) - Number(b.recruitClosed) || (a.meetDate + a.meetTime).localeCompare(b.meetDate + b.meetTime));
  const past = cards
    .filter((c) => inReg(c) && c.past && daysUntil(meetOfCard(c)) >= -PAST_DAYS)
    .sort((a, b) => (b.meetDate + b.meetTime).localeCompare(a.meetDate + a.meetTime));
  const clubsAllReg = allClubs().filter((c) => branchHit(names, c.br));
  const clubs = mockClubs(p);
  return {
    counts: { meet: cards.filter(open).length, club: clubsAllReg.length },
    map: REGIONS.map(([r]) => ({
      region: REGION_CODE[r],
      meet: cards.filter((c) => open(c) && c.region === REGION_CODE[r]).length,
      club: clubsAllReg.filter((c) => c.reg === r).length,
    })),
    hangouts: { upcoming, past, openCount: upcoming.filter((c) => !c.recruitClosed).length },
    clubs: {
      categories: CLUB_CATS.map(([code, label]) => ({ code, label, count: clubs.filter((c) => c.cc === code).length })),
      total: clubs.length,
      items: mockClubPage({ ...p, category: null, sort: 'REC', page: 1, size: 5 }).rows,
    },
  };
}

const notFound = () => new ApiError({ kind: 'server', status: 404, code: 'not_found', message: '모임을 찾을 수 없어요' });

/** 가짜 서버: 번개마다 내 인사말 (기기 번개는 내가 호스트라 호스트 줄에 붙여요) */
const mockGreetings: Record<string, string> = {};

function mockDetail(id: string): HangoutDetail {
  const m = findMeet(id, getMeetStore().myMeets);
  if (!m) throw notFound();
  const c = mockCard(m);
  return {
    ...c,
    description: null,
    status: 'ACTIVE',
    hostAvatarPath: null,
    placeAddress: c.placeName ? (m.addr ?? null) : null,
    latitude: null,
    longitude: null,
    minCapacity: 2,
    estimatedCost: null,
    minAge: null,
    maxAge: null,
    rules: null,
    viewerRequestExpiresAt: null,
    viewerRejectReason: null,
    viewerCanReapply: c.viewerRole === 'NONE',
    createdAt: new Date(m.at ?? 0).toISOString(),
    updatedAt: new Date(m.at ?? 0).toISOString(),
    participants: [{ code: m.host, nickname: m.host, avatarPath: null, role: 'HOST', joinedAt: new Date(0).toISOString(), greeting: mockGreetings[id] ?? null }],
    placeDetail: c.placeName ? (m.addr2 ?? null) : null,
    photoPaths: m.posters ?? [],
  };
}

function mockClubDetail(id: string): ClubDetail {
  const c = findClub(id, getMeetStore().myClubs);
  if (!c) throw notFound();
  const r = mockRow(c);
  return {
    id: c.id,
    name: c.name,
    emoji: null,
    category: r.categoryLabel,
    categoryCode: r.categoryCode,
    tagline: c.tagline ?? c.intro ?? null,
    description: c.intro ?? null,
    memberCount: r.memberCount,
    maxMembers: r.maxMembers,
    monthlyFee: null,
    openChatUrl: null,
    imagePath: null,
    thumbnailPath: null,
    bannerImagePath: null,
    status: c.wait ? 'PENDING' : c.rejected ? 'REJECTED' : c.closed ? 'CLOSED' : 'ACTIVE',
    hostCode: c.host,
    hostName: c.host,
    hostAvatarPath: null,
    viewerRole: r.viewerRole,
    rejectionReason: c.rejected?.reason ?? null,
    statusReason: c.closed?.reason ?? null,
    branchCode: c.br,
    branchName: c.br,
    region: r.region,
  };
}

/* ───────── API ───────── */

const branchQuery = (codes: string[]) => (codes.length ? codes.join(',') : undefined);
const hangoutPath = (id: string) => `/hangouts/${encodeURIComponent(id)}`;

/** GET /meet-lounge?branch=&region= — 탭 첫 화면 한 번에 */
export function fetchMeetLounge(p: MeetLoungeParams, { signal }: Opts = {}): Promise<MeetLoungeResponse> {
  if (apiConfig.useMock) return mock('meetLounge', () => mockLounge(p));
  return http.get('/meet-lounge', { signal, query: { branch: branchQuery(p.branchCodes), region: p.region ? REGION_CODE[p.region] : undefined } });
}

/** GET /clubs/lounge — 동아리 목록 한 쪽 (카테고리 · 정렬 · 더보기) */
export function fetchClubLounge(p: ClubLoungeParams, { signal }: Opts = {}): Promise<ClubPage> {
  if (apiConfig.useMock) return mock('clubLounge', () => mockClubPage(p));
  return http.get('/clubs/lounge', {
    signal,
    query: { branch: branchQuery(p.branchCodes), region: p.region ? REGION_CODE[p.region] : undefined, category: p.category ?? undefined, sort: p.sort, page: p.page, size: p.size },
  });
}

/** GET /hangouts/{id} — 번개 상세 */
export function fetchHangoutDetail(id: string, { signal }: Opts = {}): Promise<HangoutDetail> {
  if (apiConfig.useMock) return mock('hangoutDetail', () => mockDetail(id));
  return http.get(hangoutPath(id), { signal });
}

/** POST /hangouts/{id}/participants — 참여 신청 (호스트가 수락하면 확정). 모집 닫힘 · 꽉 참 · 이미 신청이면 409 */
export function joinHangout(id: string): Promise<HangoutDetail> {
  if (apiConfig.useMock)
    return mock('hangoutJoin', () => {
      askJoin(id);
      return mockDetail(id);
    });
  return http.post(`${hangoutPath(id)}/participants`);
}

/** DELETE /hangouts/{id}/participants/me — 신청 취소 · 참여 취소 */
export function leaveHangout(id: string): Promise<HangoutDetail> {
  if (apiConfig.useMock)
    return mock('hangoutLeave', () => {
      leaveMeet(id);
      return mockDetail(id);
    });
  return http.delete(`${hangoutPath(id)}/participants/me`);
}

/** GET /hangouts/{id}/join-requests — 호스트만 (아니면 403) */
export function fetchHangoutJoinRequests(id: string, { signal }: Opts = {}): Promise<HangoutJoinRequest[]> {
  if (apiConfig.useMock)
    return mock('hangoutJoinRequests', () =>
      (getMeetStore().reqs[id] ?? []).map((n, i) => ({ id: i + 1, memberCode: n, memberName: n, avatarPath: null, requestedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e5).toISOString() })),
    );
  return http.get(`${hangoutPath(id)}/join-requests`, { signal });
}

/** 가짜 서버: 기기 신청 목록에서 참여 행 id(1부터 · fetchHangoutJoinRequests 와 같은 번호)로 신청자를 찾아 답해요 */
function mockDecide(id: string, participantId: number, ok: boolean) {
  const name = getMeetStore().reqs[id]?.[participantId - 1];
  if (name) decideReq(id, name, ok);
}

/**
 * GET /me/hangout-join-requests — 내가 연 아직 시작 안 한 번개 가운데 답할 신청이 있는 것만, 번개별 묶음(모임 일시 순 · 묶음 안은 신청 순).
 * 수락 · 거절은 그 번개의 approveHangoutJoin · rejectHangoutJoin.
 */
export function fetchMyHangoutJoinRequests({ signal }: Opts = {}): Promise<MyHangoutJoinRequests[]> {
  if (apiConfig.useMock)
    return mock('myHangoutJoinRequests', () => {
      const st = getMeetStore();
      return st.myMeets
        .filter((m) => daysUntil(m) >= 0 && (st.reqs[m.id]?.length ?? 0) > 0)
        .map((m) => ({ m, date: `${m.year ?? 2026}-${String(MONTHS.indexOf(m.mon) + 1).padStart(2, '0')}-${m.day.padStart(2, '0')}` }))
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ m, date }) => ({
          hangoutId: m.id,
          title: m.title,
          branchName: m.br,
          date,
          time: '19:00:00',
          requests: (st.reqs[m.id] ?? []).map((n, i) => ({ id: i + 1, memberCode: n, memberName: n, avatarPath: null, requestedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e5).toISOString() })),
        }));
    });
  return http.get('/me/hangout-join-requests', { signal });
}

/** POST /hangouts/{id}/join-requests/{participantId}/approve — 정원이 차 있으면 409 */
export function approveHangoutJoin(id: string, participantId: number): Promise<HangoutDetail> {
  if (apiConfig.useMock)
    return mock('hangoutApprove', () => {
      mockDecide(id, participantId, true);
      return mockDetail(id);
    });
  return http.post(`${hangoutPath(id)}/join-requests/${participantId}/approve`);
}

/** POST /hangouts/{id}/join-requests/{participantId}/reject — 사유 코드 필수 (OTHER 면 글도) */
export function rejectHangoutJoin(id: string, participantId: number, body: HangoutRejectBody): Promise<HangoutDetail> {
  if (apiConfig.useMock)
    return mock('hangoutReject', () => {
      mockDecide(id, participantId, false);
      return mockDetail(id);
    });
  return http.post(`${hangoutPath(id)}/join-requests/${participantId}/reject`, body);
}

/** POST /hangouts/{id}/recruit/close — 모집 닫기 (호스트만 · 되돌릴 수 없어요 · 여러 번 보내도 같아요) */
export function closeHangoutRecruit(id: string): Promise<HangoutDetail> {
  if (apiConfig.useMock)
    return mock('hangoutRecruitClose', () => {
      updateMyMeet(id, { closed: true });
      return mockDetail(id);
    });
  return http.post(`${hangoutPath(id)}/recruit/close`);
}

/** PUT /hangouts/{id}/participants/me/greeting — 인사말 남기기 · 고치기 (빈 글이면 지워요 · 100자). 승인 대기 · 거절이면 409, 관계 없으면 404 */
export function greetHangout(id: string, greeting: string): Promise<HangoutDetail> {
  if (apiConfig.useMock)
    return mock('hangoutGreet', () => {
      const t = greeting.trim();
      if (t) mockGreetings[id] = t;
      else delete mockGreetings[id];
      return mockDetail(id);
    });
  return http.put(`${hangoutPath(id)}/participants/me/greeting`, { greeting });
}

/** 인사말 길이 상한 — 백엔드 HangoutParticipant.GREETING_MAX 와 같아요 */
export const HANGOUT_GREETING_MAX = 100;

/** GET /clubs/{id} — 동아리 상세 첫머리 (검토 중 · 거절은 만든 사람만, 아니면 404) */
export function fetchClubDetail(id: string, { signal }: Opts = {}): Promise<ClubDetail> {
  if (apiConfig.useMock) return mock('clubDetail', () => mockClubDetail(id));
  return http.get(`/clubs/${encodeURIComponent(id)}`, { signal });
}
