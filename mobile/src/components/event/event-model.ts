/**
 * 이벤트 계산 (프로토타입 lgBody case 'event' · lgEvRow · svOf · lgAcct 를 옮긴 것).
 * 진짜 서버 모드는 서버가 준 값(fromServer)만 그려요. 서버에 없는 값(인원 · 할인 전 금액 · 설문 · 계좌 · 연락처 · 포스터 글자 …)은
 * 가짜 서버 모드에서만 예시 데이터로 채워요(withSampleExtras) — 화면이 어떤 값을 쓰는지 다 보이게.
 */
import { BRANCH_ACCOUNT, EVENT_ADDR, EVENT_DESC, EVENTS, eventContact, SURVEY_LIB, SURVEY_SETS, type EventItem, type SurveyQuestion } from '@/data/events';
import { daysUntil, isPast, MONTHS, WEEK, won } from '@/data/meet';
import type { ServerEvent } from '@/api/events';
import type { CardDesign } from '@/data/poster-colors';

export const findEvent = (id: string) => EVENTS.find((e) => e.id === id);

/** 서버 분류 코드 → 칩 종류 (나머지는 '전체'에서만) */
const KIND_OF: Record<string, EventItem['ev']> = { PARTY: 'party', CLASS: 'class', TRIP: 'trip' };
/** 칩 종류 → 서버 분류 코드 (목록 거르기 GET /events?category=). etc 는 칩이 없어요 */
export const CATEGORY_OF_KIND: Record<EventItem['ev'], string | null> = { party: 'PARTY', class: 'CLASS', trip: 'TRIP', etc: null };
/** 정원 무관일 때 계산용 정원 (화면에는 '인원 무관'으로만 보여요) */
export const NO_CAP = 9999;

/**
 * 서버 이벤트(GET /events) → 이벤트 한 줄. 멤버가 제안해 열린 이벤트면 주최가 그 멤버(hostMember)예요.
 * 함께하는 인원(cur)은 서버 값(주최 1명 + 신청, 나 포함), applied 는 내가 참여 신청했는지.
 */
export function fromServer(r: ServerEvent): EventItem {
  const [y, m, d] = r.date.split('-').map(Number);
  const wd = WEEK[new Date(y, m - 1, d).getDay()];
  const place = r.placeName ?? r.addressDetail ?? '장소는 곧 알려 드려요';
  const addr = [r.placeAddress, r.addressDetail].filter(Boolean).join(' ') || place;
  return {
    id: r.id,
    ev: KIND_OF[r.categoryCode] ?? 'etc',
    kind: r.categoryLabel,
    br: r.branchName,
    year: y,
    mon: MONTHS[m - 1],
    day: String(d),
    wd: `${wd} ${r.startTime}`,
    title: r.title,
    place,
    addr,
    desc: r.description,
    host: r.host?.nickname ?? r.branchName,
    hostMember: r.host ? { name: r.host.nickname, branch: r.branchName } : undefined,
    mine: r.mine,
    cur: r.participantCount,
    applied: r.applied,
    max: r.capacity ?? NO_CAP,
    noCap: r.capacity == null,
    fee: r.fee || undefined,
    posters: r.photos,
    card: r.card ? { color: r.card.color, words: r.card.words, design: (r.card.design ?? undefined) as CardDesign | undefined } : undefined,
  };
}
export const feeText = (e: EventItem) => (e.fee ? won(e.fee) : '무료');
export const eventAddr = (e: EventItem) => e.addr || e.place;
export const eventDesc = (e: EventItem) => e.desc ?? '';
export const surveyOf = (e: EventItem): SurveyQuestion[] => (e.survey ? (SURVEY_SETS[e.survey] || []).map((k) => SURVEY_LIB[k]) : []);
/** 입금 계좌 [은행, 계좌번호, 예금주] — 서버에 아직 없어서 진짜 서버 모드에선 없어요 */
export const accountOf = (e: EventItem) => e.acct;

/**
 * 가짜 서버 모드 전용: 서버 모양(fromServer)에 없는 값을 예시 데이터로 채워요 — 같은 id 의 예시 이벤트(m2 · e1 …)가 있으면 그 값 전부,
 * 없으면(가짜 서버가 승인으로 연 이벤트) 소개 · 계좌 · 연락처만. 진짜 서버 모드에서는 부르지 않아요.
 */
export function withSampleExtras(e: EventItem): EventItem {
  const s = findEvent(e.id);
  // 인원 · 내 신청 여부는 가짜 서버가 신청 · 취소로 바꾸는 값이라 서버 쪽 그대로
  const base: EventItem = s
    ? { ...e, ...s, year: e.year ?? s.year, posters: e.posters ?? s.posters, card: e.card ?? s.card, hostMember: e.hostMember, mine: e.mine, cur: e.cur, applied: e.applied }
    : e;
  return {
    ...base,
    addr: EVENT_ADDR[base.id] || base.addr,
    desc: base.desc || EVENT_DESC[base.id] || `${base.place}에서 만나요. 영어로 먼저 인사하고, 그다음은 편하게 이야기해요. 처음 오는 분도 환영이에요.`,
    acct: base.fee ? BRANCH_ACCOUNT[base.br] || BRANCH_ACCOUNT['연신내'] : undefined,
    contact: base.hostMember ? undefined : eventContact(base),
  };
}

/** 다가오는 이벤트: 마감 임박한 순(날짜 가까운 순, 같은 날이면 남은 자리 적은 순) · 지난 이벤트: 최근에 끝난 순 */
export function splitEvents(list: EventItem[]) {
  const up = list.filter((e) => !isPast(e)).sort((a, b) => daysUntil(a) - daysUntil(b) || a.max - a.cur - (b.max - b.cur));
  const past = list.filter(isPast).sort((a, b) => daysUntil(b) - daysUntil(a));
  return { up, past };
}
