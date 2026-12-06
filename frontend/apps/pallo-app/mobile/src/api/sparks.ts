/**
 * 내 스파크 — `GET /app/api/v2/me/sparks` (백엔드 MobileSparkV2Controller). 잔액 · '모으는 방법' 목록.
 * 받은 기록 — `GET /me/sparks/history` (최근 180일 · 받은 줄만).
 * 스파크는 앱이 쌓지 않아요 — 출석 · 모임 참여 같은 원래 동작을 서버가 처리하면서 장부에 남기고, 앱은 잔액을 받아 그리기만 해요.
 * 잔액은 회수(모임 참여 취소)로 음수가 될 수 있어요.
 *
 * 가짜 서버는 기기 잔액(state/me sparks)과 data/my SPARK_EARN 을 그대로 줘요.
 */
import { SPARK_EARN } from '@/data/my';
import { listRewards, type RewardType } from '@/state/ledger';
import { getMe } from '@/state/me';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** PRO = 프로 · 스텝에게만 보이는 줄 (프로로 참여 · 출석률 우수) */
export type SparkAudience = 'MEMBER' | 'PRO';

export type SparkEarnRule = {
  label: string;
  /** 표시 문구 (예: '+50') */
  amount: string;
  audience: SparkAudience;
};

export type MySparks = {
  balance: number;
  earnRules: SparkEarnRule[];
};

const mockSparks = (): MySparks => ({
  balance: getMe().sparks,
  earnRules: SPARK_EARN.map(([label, amount]) => ({ label, amount, audience: 'MEMBER' })),
});

/** GET /me/sparks — 잔액 · 모으는 방법 */
export function fetchMySparks({ signal }: Opts = {}): Promise<MySparks> {
  if (apiConfig.useMock) return mock('mySparks', mockSparks);
  return http.get('/me/sparks', { signal });
}

/** 받은 사유 (백엔드 SparkReason 의 받는 쪽) */
export type SparkEarnReason =
  | 'SESSION_ATTEND'
  | 'PRO_ATTEND'
  | 'DAILY_GOAL'
  | 'HANGOUT_JOIN'
  | 'CLUB_MEETING_ATTEND'
  | 'STUDY_STREAK'
  | 'FIRST_POST'
  /** 이달의 소통 (글 · 댓글 · 후기 · 고마워요 · 가입 인사 중 그 달 처음 하나 · 백엔드에 요청한 새 사유 2026-12-07) */
  | 'MONTHLY_TALK'
  | 'WEEKLY_RANK_TOP'
  | 'PRO_MONTHLY_ATTENDANCE';

export type SparkHistory = {
  /** 이 시각 이후 기록만 와요 */
  since: string;
  /** 받은 줄 — 최근 것부터 · 회수된 줄 · 쓴 줄은 없어요 */
  rows: { reason: SparkEarnReason; amount: number; occurredAt: string }[];
};

/** 기기 장부 종류 → 서버 사유 (가짜 서버가 같은 모양을 만들 때) */
const DEVICE_REASON: Partial<Record<RewardType, SparkEarnReason>> = {
  goal: 'DAILY_GOAL',
  streak: 'STUDY_STREAK',
  attend: 'SESSION_ATTEND',
  meet: 'HANGOUT_JOIN',
  post: 'FIRST_POST',
  rank: 'WEEKLY_RANK_TOP',
};

const mockSparkHistory = (): SparkHistory => ({
  since: new Date(0).toISOString(),
  rows: listRewards('sparks')
    .filter((e) => e.amount > 0 && DEVICE_REASON[e.type])
    .sort((a, b) => b.at - a.at)
    .map((e) => ({ reason: DEVICE_REASON[e.type] as SparkEarnReason, amount: e.amount, occurredAt: new Date(e.at).toISOString() })),
});

/** GET /me/sparks/history — 받은 기록 (내 리워드 '스파크 모으기' 줄마다 상태 · 받은 기록 창) */
export function fetchSparkHistory({ signal }: Opts = {}): Promise<SparkHistory> {
  if (apiConfig.useMock) return mock('sparkHistory', mockSparkHistory);
  return http.get('/me/sparks/history', { signal });
}
