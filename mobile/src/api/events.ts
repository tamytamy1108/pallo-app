/**
 * 이벤트 탭 API — 백엔드 `MobileEventController` (`/app/api/v2/events`).
 * - GET /events?branch=&category=             다가오는 이벤트(오늘(KST) 이후), 가까운 날짜순 (멤버 제안이 승인돼 열린 이벤트도 여기 나와요)
 * - GET /events/past?branch=&category=&page=&size=  지난 이벤트 한 쪽, 최근에 끝난 순
 *   branch = 지점 코드(쉼표로 여러 곳, 없으면 전 지점) · category = 이벤트 분류 코드(없으면 전부) — 서버가 걸러요
 * - GET /events/{id}  이벤트 하나 (없거나 닫혔으면 404)
 * - GET /events/{id}/members  함께하는 멤버 (주최가 맨 앞, 그다음 먼저 신청한 순)
 * - POST · DELETE /events/{id}/application  참여 신청 · 취소 → 바뀐 이벤트 (`MobileEventApplicationController`)
 * - PUT /events/{id}/application/greeting  함께하는 멤버 칸 한마디 인사 (빈 글이면 지움)
 * 이벤트는 회원 제안을 지점 매니저가 승인하거나 지점이 직접 열어요 (앱에서 바로 여는 경로는 없어요 — 앱엔 직원 개념이 없어요).
 * 지점이 신청을 마감하면 status CLOSED 로 남고, 날짜 · 장소 · 참가비를 바꾸거나 취소 · 삭제하면 신청자 · 주최에게 알림(종류 EVENT)이 가요.
 * 함께하는 인원(participantCount) = 주최 1명 + 신청, 정원에 닿으면 서버가 신청을 막아요(409).
 *
 * 참여 전 설문(지점이 만든 '신청 설문')은 상세 · 신청 · 취소 응답의 applicationSurvey 로 와요 — 답은 참여 신청 본문(surveyAnswers)으로 함께 보내고
 * (필수 질문을 빼면 400, 신청도 안 돼요), 취소하면 서버가 지워요.
 * 입금 확인은 없어요 — 참가비는 안내 정보이고, 입금 계좌(account)는 지점이 이벤트마다 등록해요. 빈자리 알림 · 후기는 api/event-extras.ts.
 * 가짜 서버(EXPO_PUBLIC_API_MOCK=1)는 이 파일의 목록을 읽어요. 제안이 승인되면(가짜 서버 mockDecideEventProposal) 여기에 한 줄 생겨요.
 */
import { EVENT_ACCOUNT, EVENTS, SAMPLE_EVENT_ACCOUNT, type EventItem } from '@/data/events';
import { MONTHS } from '@/data/meet';
import { MEMBERS } from '@/data/my';
import { getMe } from '@/state/me';

import { http } from './client';
import { apiConfig } from './config';
import type { EventProposal, EventProposalCard } from './event-proposals';
import { ApiError } from './errors';
import { mock, mockNotFound } from './mock';

type Opts = { signal?: AbortSignal };

/** 백엔드 EventResponse — date 는 KST 달력 날짜(YYYY-MM-DD), 시각은 'HH:mm' (끝 '24:00' = 밤 12시) */
export type ServerEvent = {
  id: string;
  branchCode: string;
  branchName: string;
  categoryCode: string;
  categoryLabel: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  placeName: string | null;
  placeAddress: string | null;
  addressDetail: string | null;
  /** 정원 — null 이면 무관 */
  capacity: number | null;
  /** 1인 참가비(원) — 0 이면 무료 */
  fee: number;
  /** 사진 주소 — 0번이 대표 (없으면 card 가 대표) */
  photos: string[];
  card: EventProposalCard | null;
  /** 멤버가 제안해 열린 이벤트의 주최 멤버. 지점이 직접 연 이벤트면 null */
  host: { code: string; nickname: string } | null;
  /** 내가 주최한 이벤트인지 */
  mine: boolean;
  /** OPEN 모집 중 · CLOSED 신청 마감(새 신청은 409, 신청한 사람은 취소할 수 있어요). 취소 · 삭제된 이벤트는 앱에 안 와요(404) */
  status: 'OPEN' | 'CLOSED';
  /** 함께하는 인원 — 주최 멤버 1명(있으면) + 참여 신청 */
  participantCount: number;
  /** 내가 참여 신청했는지 */
  applied: boolean;
  /** 참여 전 설문 — 상세 · 신청 · 취소 응답에만 (목록 · 없으면 null). 가짜 서버는 안 채워요 */
  applicationSurvey?: ServerApplicationSurvey | null;
  /** 입금 계좌 — 상세 · 신청 · 취소 응답에만. 참가비 있는 이벤트에 지점이 등록한 계좌 (무료면 null). 입금 확인 절차는 없어요 */
  account?: { bankName: string; accountNumber: string; holder: string } | null;
  /** 문의 전화 — 상세 · 신청 · 취소 응답에만. 지점이 직접 연 이벤트이고 지점 안내에 전화번호를 적었을 때만 (회원 주최면 null). hours = 통화 가능 시간 */
  contact?: { phone: string; hours: string | null } | null;
};

/** 설문 문항 (백엔드 SurveyQuestion — JSON 문서 그대로). 참여 전 설문엔 RATING 이 없어요. */
export type ServerSurveyQuestion = {
  id: string;
  type: 'TEXT' | 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'RATING';
  title: string;
  description?: string | null;
  required: boolean;
  /** TEXT 최대 글자 수 */
  maxLength?: number;
  /** TEXT 여러 줄로 적는 칸인지 (아니면 한 줄) */
  multiline?: boolean;
  /** 선택형 보기 */
  options?: { id: string; label: string }[];
  /** 선택형: '기타(직접 입력)'를 받는지 */
  allowOther?: boolean;
  /** MULTIPLE_CHOICE 최소 · 최대 고를 수 ('기타'도 하나로 세요 · null 이면 제한 없음). 넘거나 모자라면 신청이 400 */
  minSelect?: number | null;
  maxSelect?: number | null;
};

/** '기타'를 고른 선택형 답 — 고른 보기 id(하나만 고르는 문항은 빈 목록) + 직접 적은 글 (서버 SurveyAnswers.Choice) */
export type ServerSurveyOther = { optionIds: string[]; other: string };

/** 답 하나 (문항 id → 값): TEXT=글 · SINGLE_CHOICE=보기 id · MULTIPLE_CHOICE=보기 id 배열 · '기타'를 고르면 ServerSurveyOther. 답하지 않은 문항은 키를 빼요 */
export type ServerSurveyAnswers = Record<string, string | string[] | ServerSurveyOther>;

/** 백엔드 EventApplicationSurveyResponse — 참여 전 설문. open 이면 신청할 때 답해요. 마감된 설문은 내가 답한 경우에만 와요 */
export type ServerApplicationSurvey = {
  id: string;
  open: boolean;
  definition: { title: string; description: string; questions: ServerSurveyQuestion[] };
  /** 내가 신청할 때 보낸 답 — 없으면 null */
  myAnswers: ServerSurveyAnswers | null;
};

/** 백엔드 EventMemberResponse — 함께하는 멤버 한 줄 */
export type EventMember = {
  code: string;
  displayName: string;
  /** 서버 합성 아바타 얼굴 이미지 주소 (받은 그대로) — 없으면 null 이라 이름으로 지은 얼굴 */
  avatarPath: string | null;
  branchName: string | null;
  /** 남긴 인사 — 없으면 null (주최는 늘 null) */
  greeting: string | null;
  host: boolean;
  me: boolean;
};

/** 예시 이벤트 종류 → 서버 분류 코드 */
const SAMPLE_CATEGORY: Record<EventItem['ev'], string> = { party: 'PARTY', class: 'CLASS', trip: 'TRIP', etc: 'ETC' };

/**
 * 가짜 서버가 처음 들고 있는 이벤트 — 예시 이벤트(data/events EVENTS)를 서버 모양으로 (id 그대로, 다가오는 것 · 지난 것 섞여 있어요).
 * 서버 모양에 없는 예시 값(설문 · 연락처 · 소개 …)은 화면 쪽 withSampleExtras 가 같은 id 로 채워요. 계좌는 이벤트 값이라 여기서 실어요(mockAccount).
 * '전 지점' 이벤트는 지점 코드가 비어 있어요(진짜 서버엔 없는 모양 — 지점을 골라도 늘 보여요).
 */
function sampleEvents(): ServerEvent[] {
  return EVENTS.map((e) => {
    const start = /\d{2}:\d{2}/.exec(e.wd)?.[0] ?? '19:00';
    const end = `${String(Math.min(24, Number(start.slice(0, 2)) + 2)).padStart(2, '0')}:${Number(start.slice(0, 2)) + 2 >= 24 ? '00' : start.slice(3)}`;
    const all = e.br === '전 지점';
    return {
      id: e.id,
      branchCode: all ? '' : e.br.endsWith('점') ? e.br : `${e.br}점`,
      branchName: e.br,
      categoryCode: SAMPLE_CATEGORY[e.ev],
      categoryLabel: e.kind,
      title: e.title,
      description: '',
      date: `${e.year ?? 2026}-${String(MONTHS.indexOf(e.mon) + 1).padStart(2, '0')}-${e.day.padStart(2, '0')}`,
      startTime: start,
      endTime: end,
      placeName: e.place,
      placeAddress: null,
      addressDetail: null,
      capacity: e.max,
      fee: e.fee ?? 0,
      photos: [],
      card: null,
      host: null,
      mine: false,
      status: 'OPEN',
      participantCount: e.cur,
      applied: false,
      account: mockAccount(e.id, e.fee ?? 0),
    };
  });
}

/** 가짜 서버 입금 계좌 — 진짜 서버처럼 이벤트 값(유료만). 예시 이벤트는 EVENT_ACCOUNT, 나머지는 SAMPLE_EVENT_ACCOUNT. */
function mockAccount(id: string, fee: number): ServerEvent['account'] {
  if (fee <= 0) return null;
  const [bankName, accountNumber, holder] = EVENT_ACCOUNT[id] ?? SAMPLE_EVENT_ACCOUNT;
  return { bankName, accountNumber, holder };
}

let mockEvents: ServerEvent[] = apiConfig.useMock ? sampleEvents() : [];

/** 스토리 · 테스트용: 가짜 목록을 통째로 바꿔요 */
export function setMockEvents(rows: ServerEvent[]) {
  mockEvents = rows.map((r) => ({ ...r }));
}

/** 가짜 서버 승인: 제안(매니저가 고친 값이라 치고 그대로)으로 이벤트를 열어요 */
export function openMockEventFrom(p: EventProposal, hostName: string, id = `mock-event-${p.id}`): ServerEvent {
  const ev: ServerEvent = {
    id,
    branchCode: p.branchCode,
    branchName: p.branchName,
    categoryCode: p.categoryCode,
    categoryLabel: p.categoryLabel,
    title: p.title,
    description: p.description,
    date: p.date,
    startTime: p.startTime,
    endTime: p.endTime,
    placeName: p.placeName,
    placeAddress: p.placeAddress,
    addressDetail: p.addressDetail,
    capacity: p.expectedAttendees,
    fee: p.fee,
    photos: p.photos,
    card: p.card,
    host: { code: 'me', nickname: hostName },
    mine: true,
    status: 'OPEN',
    participantCount: 1,
    applied: false,
    // 진짜 서버에선 매니저가 승인할 때 계좌를 넣어요 — 가짜 서버는 예시 계좌로
    account: mockAccount(id, p.fee),
  };
  mockEvents = [...mockEvents.filter((e) => e.id !== id), ev];
  return ev;
}

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 목록 거르기 — 지점 코드(비었으면 전 지점) · 이벤트 분류 코드(null 이면 전부) */
export type EventListParams = { branchCodes: string[]; category: string | null };

/** GET /events/past 한 쪽 */
export type EventPage = { rows: ServerEvent[]; totalCount: number };

/** 지난 이벤트 한 쪽 크기 (서버 최대 50) */
export const PAST_PAGE_SIZE = 30;

const listQuery = (p: EventListParams) => ({ branch: p.branchCodes.length ? p.branchCodes.join(',') : undefined, category: p.category ?? undefined });
/** 가짜 서버: 서버와 같은 거르기 */
const mockHit = (p: EventListParams) => (e: ServerEvent) => (!p.branchCodes.length || !e.branchCode || p.branchCodes.includes(e.branchCode)) && (!p.category || e.categoryCode === p.category);
const byStart = (a: ServerEvent, b: ServerEvent) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);

/** GET /events — 다가오는 이벤트 (가까운 날짜 · 시작 시각 순) */
export function fetchEvents(p: EventListParams, { signal }: Opts = {}): Promise<ServerEvent[]> {
  if (apiConfig.useMock)
    return mock('events', () =>
      mockEvents
        .filter((e) => e.date >= todayIso() && mockHit(p)(e))
        .sort(byStart)
        .map((e) => ({ ...e })),
    );
  return http.get('/events', { signal, query: listQuery(p) });
}

/** GET /events/past — 지난 이벤트 한 쪽 (최근에 끝난 순) · page 는 1부터 */
export function fetchPastEvents(p: EventListParams, page = 1, size = PAST_PAGE_SIZE, { signal }: Opts = {}): Promise<EventPage> {
  if (apiConfig.useMock)
    return mock('pastEvents', () => {
      const rows = mockEvents.filter((e) => e.date < todayIso() && mockHit(p)(e)).sort((a, b) => byStart(b, a));
      const from = (page - 1) * size;
      return { rows: rows.slice(from, from + size).map((e) => ({ ...e })), totalCount: rows.length };
    });
  return http.get('/events/past', { signal, query: { ...listQuery(p), page, size } });
}

/** GET /events/{id} */
export function fetchEvent(id: string, { signal }: Opts = {}): Promise<ServerEvent> {
  if (apiConfig.useMock)
    return mock('event', () => {
      const e = mockEvents.find((r) => r.id === id);
      if (!e) throw mockNotFound();
      return { ...e };
    });
  return http.get(`/events/${id}`, { signal });
}

/** 가짜 서버: 내가 남긴 인사 (이벤트 id → 글) */
const mockGreetings: Record<string, string> = {};

const mockConflict = (message: string) => new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message });

const mockOpen = (id: string) => {
  const e = mockEvents.find((r) => r.id === id);
  if (!e) throw mockNotFound();
  return e;
};

/**
 * POST /events/{id}/application — 참여 신청 → 바뀐 이벤트. 끝난 · 내가 주최 · 이미 신청 · 마감이면 409.
 * surveyAnswers 는 참여 전 설문 답 — 응답 받는 중인 설문이 있으면 서버가 검사해요(필수 누락 등 400, 신청도 안 돼요).
 */
export function applyEvent(id: string, surveyAnswers?: ServerSurveyAnswers): Promise<ServerEvent> {
  if (apiConfig.useMock)
    return mock('applyEvent', () => {
      const e = mockOpen(id);
      if (e.status === 'CLOSED') throw mockConflict('신청이 마감된 이벤트예요.');
      if (e.date < todayIso()) throw mockConflict('끝난 이벤트예요.');
      if (e.mine) throw mockConflict('내가 주최하는 이벤트예요.');
      if (e.applied) throw mockConflict('이미 참여 신청한 이벤트예요.');
      if (e.capacity != null && e.participantCount >= e.capacity) throw mockConflict('자리가 다 찼어요.');
      e.applied = true;
      e.participantCount += 1;
      return { ...e };
    });
  return http.post(`/events/${id}/application`, surveyAnswers ? { surveyAnswers } : undefined);
}

/** DELETE /events/{id}/application — 참여 취소 → 바뀐 이벤트. 신청 안 했으면 404, 끝난 이벤트면 409 */
export function cancelEventApplication(id: string): Promise<ServerEvent> {
  if (apiConfig.useMock)
    return mock('cancelEventApplication', () => {
      const e = mockOpen(id);
      if (!e.applied) throw mockNotFound();
      if (e.date < todayIso()) throw mockConflict('끝난 이벤트예요.');
      e.applied = false;
      e.participantCount -= 1;
      delete mockGreetings[id];
      return { ...e };
    });
  return http.delete(`/events/${id}/application`);
}

/** PUT /events/{id}/application/greeting — 한마디 인사 (빈 글이면 지움). 신청 안 했으면 404 */
export function greetEvent(id: string, greeting: string): Promise<void> {
  if (apiConfig.useMock)
    return mock('greetEvent', () => {
      if (!mockOpen(id).applied) throw mockNotFound();
      const t = greeting.trim();
      if (t) mockGreetings[id] = t;
      else delete mockGreetings[id];
    });
  return http.put(`/events/${id}/application/greeting`, { greeting });
}

/**
 * GET /events/{id}/members — 함께하는 멤버. 가짜 서버는 주최(있으면) → 예시 멤버(인원만큼) → 나(신청했으면) 순으로 만들어요.
 */
export function fetchEventMembers(id: string, { signal }: Opts = {}): Promise<EventMember[]> {
  if (apiConfig.useMock)
    return mock('eventMembers', () => {
      const e = mockOpen(id);
      const me = getMe();
      const row = (code: string, name: string, branch: string | null, over: Partial<EventMember> = {}): EventMember => ({
        code, displayName: name, avatarPath: null, branchName: branch, greeting: null, host: false, me: false, ...over,
      });
      const L: EventMember[] = [];
      if (e.host) L.push(row(e.host.code, e.mine ? me.name : e.host.nickname, e.branchName, { host: true, me: e.mine }));
      const others = e.participantCount - L.length - (e.applied ? 1 : 0);
      for (let i = 0; i < others; i++) {
        const m = MEMBERS[i % MEMBERS.length];
        L.push(row(`sample-${i}`, i < MEMBERS.length ? m.name : `${m.name}${Math.floor(i / MEMBERS.length) + 1}`, m.branch));
      }
      if (e.applied) L.push(row('me', me.name, me.branch || null, { me: true, greeting: mockGreetings[id] ?? null }));
      return L;
    });
  return http.get(`/events/${id}/members`, { signal });
}

/** 가짜 서버: 마이 '참여한 이벤트' — 내가 주최한 것 먼저, 그다음 신청한 것 (GET /me/meets?box=JOINED 의 events) */
export function mockJoinedEvents(): ServerEvent[] {
  return [...mockEvents.filter((e) => e.mine), ...mockEvents.filter((e) => e.applied && !e.mine)].map((e) => ({ ...e }));
}

/** 가짜 서버: 이벤트 하나 (없으면 undefined) — 찜한 모임 목록이 인원 · 내 신청 여부를 가짜 서버 값으로 쓰게 */
export function mockEventById(id: string): ServerEvent | undefined {
  const e = mockEvents.find((r) => r.id === id);
  return e ? { ...e } : undefined;
}
