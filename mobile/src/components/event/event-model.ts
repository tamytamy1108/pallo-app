/**
 * 이벤트 계산 (프로토타입 lgBody case 'event' · lgEvRow · svOf · lgAcct 를 옮긴 것).
 * 진짜 서버 모드는 서버가 준 값(fromServer)만 그려요 — 입금 계좌 · 주최 문의 전화도 서버(지점 안내 설정) 값이에요.
 * 가짜 서버 모드는 예시 이벤트의 값(설문 · 계좌 · 연락처 · 소개 …)을 얹어요(withSampleExtras) — 화면이 어떤 값을 쓰는지 다 보이게.
 */
import { EVENT_ADDR, EVENT_DESC, EVENTS, eventContact, SURVEY_LIB, SURVEY_SETS, type EventItem, type SurveyQuestion } from '@/data/events';
import { daysUntil, isPast, MONTHS, WEEK, won } from '@/data/meet';
import type { ServerApplicationSurvey, ServerEvent, ServerSurveyAnswers } from '@/api/events';
import type { SurveyAnswers, SurveyOther } from '@/components/meet/meet-store';
import { cardWordsOf, knownDesign } from '@/data/poster-colors';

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
    hostMember: r.host ? { name: r.host.nickname, code: r.host.code, branch: r.branchName } : undefined,
    mine: r.mine,
    cur: r.participantCount,
    applied: r.applied,
    closed: r.status === 'CLOSED',
    max: r.capacity ?? NO_CAP,
    noCap: r.capacity == null,
    fee: r.fee || undefined,
    posters: r.photos,
    card: r.card ? { color: r.card.color, words: cardWordsOf(r.card.words), design: knownDesign(r.card.design) } : undefined,
    ...surveyFields(r.applicationSurvey),
    acct: r.account ? [r.account.bankName, r.account.accountNumber, r.account.holder] : undefined,
    contact: r.contact ? [`PALLO ${r.branchName}`, r.contact.phone, r.contact.hours ?? ''] : undefined,
  };
}

/** 서버 참여 전 설문 → 앱 질문(보기 순서로 답하는 모양) · 열림 · 내 답. 앱 시트가 그리지 않는 평점 문항은 빼요(서버도 막아요). */
function surveyFields(s: ServerApplicationSurvey | null | undefined): Pick<EventItem, 'surveyQs' | 'surveyOpen' | 'myAnswers'> {
  if (!s) return {};
  const qs: SurveyQuestion[] = s.definition.questions
    .filter((q) => q.type !== 'RATING')
    .map((q) => ({
      id: q.id,
      q: q.title,
      t: q.type === 'TEXT' ? 'text' : q.type === 'MULTIPLE_CHOICE' ? 'multi' : 'one',
      opts: (q.options ?? []).map((o) => o.label),
      optIds: (q.options ?? []).map((o) => o.id),
      req: q.required,
      max: q.maxLength,
      multiline: q.multiline || undefined,
      other: q.allowOther || undefined,
      minSel: q.minSelect ?? undefined,
      maxSel: q.maxSelect ?? undefined,
    }));
  return { surveyQs: qs, surveyOpen: s.open, myAnswers: s.myAnswers ? fromServerAnswers(qs, s.myAnswers) : undefined };
}

/** '기타'를 고른 답인지 */
export const isSurveyOther = (a: SurveyAnswers[number] | undefined): a is SurveyOther => typeof a === 'object' && !Array.isArray(a);

/** 앱 답(질문 순서 → 보기 순서 · 글) → 서버 답(문항 id → 보기 id · 글 · '기타'는 { optionIds, other }). 빈 답은 빼요 */
export function toServerAnswers(Q: SurveyQuestion[], A: SurveyAnswers): ServerSurveyAnswers {
  const out: ServerSurveyAnswers = {};
  Q.forEach((q, i) => {
    const a = A[i];
    if (!q.id) return;
    if (q.t === 'text') {
      if (typeof a === 'string' && a.trim()) out[q.id] = a.trim();
    } else if (isSurveyOther(a)) {
      // '기타' — 글이 비었으면 고른 보기만 보내요 (서버도 빈 기타는 없는 답으로 쳐요)
      const ids = q.t === 'multi' ? a.picks.flatMap((j) => (q.optIds?.[j] ? [q.optIds[j]] : [])) : [];
      const other = a.other.trim();
      if (other) out[q.id] = { optionIds: ids, other };
      else if (ids.length) out[q.id] = ids;
    } else if (q.t === 'multi') {
      if (Array.isArray(a) && a.length) out[q.id] = a.map((j) => q.optIds?.[j] ?? '');
    } else if (typeof a === 'number' && q.optIds?.[a]) {
      out[q.id] = q.optIds[a];
    }
  });
  return out;
}

/** 서버 답 → 앱 답 ('내 신청' 카드에 그리기용). 모르는 보기(그사이 바뀐 설문)는 빼요 */
function fromServerAnswers(Q: SurveyQuestion[], raw: ServerSurveyAnswers): SurveyAnswers {
  const out: SurveyAnswers = {};
  Q.forEach((q, i) => {
    const v = q.id ? raw[q.id] : undefined;
    if (v == null) return;
    // '기타'를 고른 답 { optionIds, other }
    if (typeof v === 'object' && !Array.isArray(v)) {
      const picks = q.t === 'multi' ? v.optionIds.map((id) => q.optIds?.indexOf(id) ?? -1).filter((j) => j >= 0) : [];
      out[i] = { picks, other: v.other };
      return;
    }
    if (q.t === 'text') {
      if (typeof v === 'string') out[i] = v;
    } else if (q.t === 'multi') {
      const picked = (Array.isArray(v) ? v : []).map((id) => q.optIds?.indexOf(id) ?? -1).filter((j) => j >= 0);
      if (picked.length) out[i] = picked;
    } else if (typeof v === 'string') {
      const j = q.optIds?.indexOf(v) ?? -1;
      if (j >= 0) out[i] = j;
    }
  });
  return out;
}
export const feeText = (e: EventItem) => (e.fee ? won(e.fee) : '무료');
export const eventAddr = (e: EventItem) => e.addr || e.place;
export const eventDesc = (e: EventItem) => e.desc ?? '';
/** 신청 설문 질문 전부 — 서버 참여 전 설문이 있으면 그것, 없으면 예시 설문(가짜 서버 모드) */
export const surveyOf = (e: EventItem): SurveyQuestion[] =>
  e.surveyQs ?? (e.survey ? (SURVEY_SETS[e.survey] || []).map((k) => SURVEY_LIB[k]) : []);
/** 참여 확인 시트에서 답할 질문 — 서버 설문이 마감됐으면 없어요(답 없이 신청) */
export const joinSurveyOf = (e: EventItem): SurveyQuestion[] => (e.surveyQs && !e.surveyOpen ? [] : surveyOf(e));
/** 입금 계좌 [은행, 계좌번호, 예금주] — 유료 이벤트에 지점이 등록한 계좌(계좌 도입 전 이벤트는 없을 수 있어요) */
export const accountOf = (e: EventItem) => e.acct;

/**
 * 가짜 서버 모드 전용: 가짜 서버가 안 채우는 값을 예시 데이터로 채워요 — 같은 id 의 예시 이벤트(m2 · e1 …)가 있으면 그 값 전부,
 * 없으면(가짜 서버가 승인으로 연 이벤트) 소개 · 연락처만. 계좌는 가짜 서버가 이벤트에 실어요(진짜 서버처럼 이벤트 값). 진짜 서버 모드에서는 부르지 않아요.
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
    contact: base.hostMember ? undefined : eventContact(base),
  };
}

/** 다가오는 이벤트: 마감 임박한 순(날짜 가까운 순, 같은 날이면 남은 자리 적은 순) · 지난 이벤트: 최근에 끝난 순 */
export function splitEvents(list: EventItem[]) {
  const up = list.filter((e) => !isPast(e)).sort((a, b) => daysUntil(a) - daysUntil(b) || a.max - a.cur - (b.max - b.cur));
  const past = list.filter(isPast).sort((a, b) => daysUntil(b) - daysUntil(a));
  return { up, past };
}
