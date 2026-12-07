/**
 * 이용권 · 남은 세션 화면 훅 — GET /me/pass (이용권) · GET /me/pass/usage (사용 내역) 을 화면 글자 모양으로 바꿔 줘요.
 * 숫자(남은 횟수 · 유료/무료 · D-day · 연기 · 변경 남은 횟수)는 서버가 계산한 값 그대로이고, 여기서는 글자만 만들어요.
 */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { fetchMyPass, fetchPassUsage, type MyPass, type PassMembership, type PassUsageItem } from './pass';

/** 사용 내역 한 번에 받는 줄 수 — 처음 6줄, [더 보기]마다 6줄씩 */
const USAGE_PAGE = 6;

const passKeys = {
  pass: ['me', 'pass'] as const,
  usage: (membershipId: number | null) => ['me', 'pass', 'usage', membershipId ?? 'none'] as const,
};

const WD = '일월화수목금토';

/** 'YYYY-MM-DD' → '2026.11.13' */
const dotted = (iso: string) => iso.split('-').join('.');
/** 일 → '5개월' (30일 단위가 아니면 '45일') */
const daysText = (days: number) => (days > 0 && days % 30 === 0 ? `${days / 30}개월` : `${days}일`);
/** 남은 횟수 → '3번' · null 이면 '무제한' */
const timesText = (n: number | null) => (n === null ? '무제한' : `${n}번`);

/** 내 이용권 표 한 줄 [이름, 값, 아래 작은 글] */
export type PassInfoRow = [string, string, string?];

export type PassView = {
  id: number;
  name: string;
  /** 남은 횟수 — 무제한이면 null */
  left: number | null;
  total: number | null;
  used: number;
  /** 남은 유료 · 무료 — 나눌 수 없으면 null (유료 · 무료 줄을 안 그려요) */
  paidLeft: number | null;
  freeLeft: number | null;
  /** 막대 채움 0~100 — 무제한이면 null (막대를 안 그려요) */
  usedPercent: number | null;
  /** '2026.07.01 ~ 2026.10.29' — 날짜가 없으면 null */
  period: string | null;
  /** 'D-111' — 만료일이 없으면 null */
  dDay: string | null;
  /** 연기 중이면 '연기 중 · 7월 22일에 돌아와요' (기간을 모르면 '연기 중'), 아니면 null */
  deferredText: string | null;
  info: PassInfoRow[];
};

/** 'YYYY-MM-DD' → '7월 22일' */
const monthDay = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일`;
};

function deferredText(m: PassMembership): string | null {
  if (m.status !== 'DEFERRED') return null;
  return m.deferral ? `연기 중 · ${monthDay(m.deferral.returnDate)}에 돌아와요` : '연기 중';
}

function changesRow(c: PassMembership['changes']): PassInfoRow {
  if (c.combined !== null) return ['연기 · 변경', `${c.combined}번 남음`, c.combinedLimit !== null ? `${c.combinedLimit}번 중` : undefined];
  if (c.holding === null && c.courseChange === null) return ['연기 · 변경', '무제한'];
  return ['연기 · 변경', `연기 ${timesText(c.holding)} · 변경 ${timesText(c.courseChange)} 남음`];
}

/** 서버 이용권 → 화면 모양 (테스트도 써요) */
export function toPassView(m: PassMembership): PassView {
  const { total, used, remaining } = m.sessions;
  const c = m.composition;
  const split = c && c.paidSessions !== null && c.freeSessions !== null && c.paidRemaining !== null && c.freeRemaining !== null ? c : null;
  const info: PassInfoRow[] = [];
  if (c) info.push(['총 기간', daysText(c.paidDays + c.freeDays), c.freeDays > 0 ? `유료 ${daysText(c.paidDays)} + 무료 ${daysText(c.freeDays)}` : undefined]);
  info.push(['총 횟수', total === null ? '무제한' : `${total}회`, split ? `유료 ${split.paidSessions}회 + 무료 ${split.freeSessions}회` : undefined]);
  if (remaining !== null) info.push(['남은 횟수', `${remaining}회`, split ? `유료 ${split.paidRemaining}회 · 무료 ${split.freeRemaining}회` : undefined]);
  info.push(['주 참여', m.weeklyMaxSessions !== null ? `주 ${m.weeklyMaxSessions}회` : '제한 없음']);
  info.push(changesRow(m.changes));
  if (m.endDate) info.push(['만료일', dotted(m.endDate), '연기하면 밀려요']);
  return {
    id: m.id,
    name: m.name,
    left: remaining,
    total,
    used,
    paidLeft: split ? split.paidRemaining : null,
    freeLeft: split ? split.freeRemaining : null,
    usedPercent: total ? Math.min(100, Math.round((used / total) * 100)) : null,
    period: m.startDate && m.endDate ? `${dotted(m.startDate)} ~ ${dotted(m.endDate)}` : null,
    dDay: m.daysLeft !== null ? `D-${m.daysLeft}` : null,
    deferredText: deferredText(m),
    info,
  };
}

/** 이용권 — data 가 null 이면 이용 중인 이용권이 없어요 (빈 상태) */
export function useMyPass() {
  return useQuery({
    queryKey: passKeys.pass,
    queryFn: ({ signal }) => fetchMyPass({ signal }),
    select: (d) => (d.membership ? toPassView(d.membership) : null),
  });
}

/** 연기로 쉬는 중 — 복귀일 'M.DD' (기간을 모르면 null) */
export type DeferralView = { returnShort: string | null };

/** 서버 이용권 → 연기 중이면 복귀일, 아니면 null (테스트도 써요) */
export function toDeferral(d: MyPass): DeferralView | null {
  const m = d.membership;
  if (!m || m.status !== 'DEFERRED') return null;
  if (!m.deferral) return { returnShort: null };
  const [, mo, day] = m.deferral.returnDate.split('-').map(Number);
  return { returnShort: `${mo}.${String(day).padStart(2, '0')}` };
}

/**
 * 연기로 쉬는 중인지 (홈 출석 카드) — 이용권 화면과 같은 GET /me/pass.
 * 서버는 이용 중인 멤버십이 없을 때만 연기 중 멤버십을 줘요 — 그때는 출석 · 사전 출석이 모두 막혀요 (AttendancePolicy).
 * member 가 아니면 부르지 않아요.
 */
export function useDeferral(member: boolean) {
  return useQuery({ queryKey: passKeys.pass, queryFn: ({ signal }) => fetchMyPass({ signal }), select: toDeferral, enabled: member });
}

/** 사용 내역 한 줄 — '11.13 금' · 수업 · 지점 · 출석/결석 */
export type PassUsageRow = { id: number; day: string; course: string; branch: string; attended: boolean };

export function toPassUsageRow(x: PassUsageItem): PassUsageRow {
  const [y, m, d] = x.date.split('-').map(Number);
  return { id: x.id, day: `${m}.${String(d).padStart(2, '0')} ${WD[new Date(y, m - 1, d).getDay()]}`, course: x.courseTitle, branch: x.branchName, attended: x.status === 'ATTENDED' };
}

/** 사용 내역 — 이용권 id 를 받은 뒤에 불러요. fetchNextPage 로 [더 보기] */
export function usePassUsage(membershipId: number | null) {
  return useInfiniteQuery({
    queryKey: passKeys.usage(membershipId),
    queryFn: ({ pageParam, signal }) => fetchPassUsage({ membershipId: membershipId as number, cursor: pageParam, limit: USAGE_PAGE }, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: membershipId !== null,
    select: (data) => data.pages.flatMap((p) => p.items).map(toPassUsageRow),
  });
}
