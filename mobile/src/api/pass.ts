/**
 * 이용권 · 남은 세션 — `GET /app/api/v2/me/pass` · `GET /me/pass/usage` (백엔드 MobilePassV2Controller · MyPassV2Response · PassUsagePageV2Response).
 * 기준 이용권은 마이 내 스터디(GET /me/mypage study)와 같은 멤버십 하나(가장 최근에 가입한 이용 중 멤버십). 이용 중이 없으면 이 화면만
 * 연기 중 멤버십을 보여 줘요(status 'DEFERRED' · deferral 에 기간). 둘 다 없으면 membership 이 null.
 * 남은 횟수 · 유료/무료 나누기(유료분부터 써요) · D-day · 연기 · 변경 남은 횟수는 서버가 계산해요. 금액은 오지 않아요.
 * 사용 내역은 사용 횟수를 쓴 수업(출석 · 결석)만, 최근 수업 순 · cursor 로 이어 받아요 (홀딩 중 결석은 빠져요).
 *
 * 가짜 서버는 data/account 의 예시 이용권(getMembership) · 사용 내역(PASS_LOG)으로 같은 모양을 만들어요.
 */
import { getMembership, PASS_LOG, TODAY } from '@/data/account';

import { http, type Page } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type PassMembership = {
  id: number;
  name: string;
  branchName: string;
  /** 'ACTIVE' 이용 중 · 'DEFERRED' 연기 중 */
  status: 'PENDING' | 'ACTIVE' | 'DEFERRED' | 'SUSPENDED' | 'EXHAUSTED' | 'REFUNDED' | 'REPLACED' | 'REVOKED' | 'TRANSFERRED';
  /** 'YYYY-MM-DD' — 없으면 null */
  startDate: string | null;
  endDate: string | null;
  /** 오늘부터 만료일까지 남은 날 (지났으면 0) — 만료일이 없으면 null */
  daysLeft: number | null;
  sessions: {
    /** 총 횟수(유료 + 무료) — 무제한이면 null */
    total: number | null;
    used: number;
    /** 남은 횟수 — 무제한이면 null */
    remaining: number | null;
  };
  /** 유료 · 무료 구성 — 상품을 못 찾으면 null. 횟수 칸은 나눌 수 없으면(무제한 · 횟수를 다시 잡은 멤버십) null */
  composition: {
    paidSessions: number | null;
    freeSessions: number | null;
    paidRemaining: number | null;
    freeRemaining: number | null;
    paidDays: number;
    freeDays: number;
  } | null;
  /** 주당 최대 참여 — 없으면 null (제한 없음) */
  weeklyMaxSessions: number | null;
  premium: boolean;
  /** 지금 걸려 있는 연기 ('YYYY-MM-DD', 종료일까지 멈추고 returnDate 에 돌아와요) — 연기 중이 아니거나 기간을 모르면 null */
  deferral: { startDate: string; endDate: string; returnDate: string } | null;
  /** 남은 횟수 — null 이면 제한 없음. combined 가 있으면 연기 · 변경이 같이 쓰는 한도 */
  changes: { holding: number | null; courseChange: number | null; combined: number | null; combinedLimit: number | null };
};

export type MyPass = { membership: PassMembership | null };

export type PassUsageItem = {
  id: number;
  /** 수업 날짜 'YYYY-MM-DD' */
  date: string;
  /** 'HH:mm' */
  time: string;
  courseTitle: string;
  languageLabel: string;
  branchName: string;
  status: 'ATTENDED' | 'ABSENT';
};

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** 가짜 서버는 한 달을 30일로 (상품 기간은 일 단위로 와요) */
const MONTH_DAYS = 30;

/** 가짜 서버: 예시 이용권 (data/account getMembership) */
function mockPass(): MyPass {
  const ms = getMembership();
  const P = ms.plan;
  const unlimitedChanges = ms.pp === Infinity;
  return {
    membership: {
      id: 1,
      name: ms.name,
      branchName: '영등포점',
      status: 'ACTIVE',
      startDate: iso(ms.start),
      endDate: iso(ms.exp),
      daysLeft: Math.max(0, Math.round((ms.exp.getTime() - TODAY.getTime()) / 864e5)),
      sessions: { total: ms.total, used: ms.used, remaining: ms.left },
      composition: {
        paidSessions: ms.paidN,
        freeSessions: ms.freeN,
        paidRemaining: ms.paidL,
        freeRemaining: ms.freeL,
        paidDays: P.paidMonths * MONTH_DAYS,
        freeDays: P.freeMonths * MONTH_DAYS,
      },
      weeklyMaxSessions: ms.wk,
      premium: !!P.fixed,
      deferral: null,
      changes: {
        holding: null,
        courseChange: null,
        combined: unlimitedChanges ? null : ms.pp,
        combinedLimit: unlimitedChanges ? null : P.changes,
      },
    },
  };
}

/** 가짜 서버: 예시 사용 내역 (PASS_LOG 의 '11.13 금' → 올해 날짜) 을 cursor(쪽 번호)로 나눠요 */
function mockUsage(cursor: string | null | undefined, limit: number): Page<PassUsageItem> {
  const all: PassUsageItem[] = PASS_LOG.map((x, i) => {
    const [m, d] = x.d.split(' ')[0].split('.').map(Number);
    return {
      id: i + 1,
      date: `${TODAY.getFullYear()}-${pad(m)}-${pad(d)}`,
      time: '19:30',
      courseTitle: x.ls,
      languageLabel: '영어',
      branchName: x.br,
      status: x.ok ? 'ATTENDED' : 'ABSENT',
    };
  });
  const page = cursor ? Number(cursor) || 0 : 0;
  const items = all.slice(page * limit, (page + 1) * limit);
  return { items, nextCursor: (page + 1) * limit < all.length ? String(page + 1) : null };
}

/** GET /me/pass */
export function fetchMyPass({ signal }: Opts = {}): Promise<MyPass> {
  if (apiConfig.useMock) return mock('myPass', mockPass);
  return http.get('/me/pass', { signal });
}

export type PassUsageParams = { membershipId: number; cursor?: string | null; limit?: number };

/** GET /me/pass/usage?membershipId&cursor&limit — 사용 내역 한 쪽 (nextCursor 가 null 이면 끝) */
export function fetchPassUsage({ membershipId, cursor, limit = 20 }: PassUsageParams, { signal }: Opts = {}): Promise<Page<PassUsageItem>> {
  if (apiConfig.useMock) return mock('passUsage', () => mockUsage(cursor, limit));
  return http.get('/me/pass/usage', { query: { membershipId, cursor: cursor ?? undefined, limit }, signal });
}
