/**
 * 내 포인트 — `GET /app/api/v2/me/points` (백엔드 MobilePointV2Controller). 이번 주 · 이번 달 포인트와 이번 주 어디서 모았는지(사유마다).
 * 포인트는 앱이 쌓지 않아요 — 단계 끝내기 · 출석 · 빠른 답을 서버가 처리하면서 장부에 남겨요.
 *
 * 가짜 서버는 기기 장부(state/ledger) 이번 주 줄을 사유마다 더해요.
 */
import { listRewards, type RewardType } from '@/state/ledger';
import { getMe } from '@/state/me';
import { weekKey } from '@/state/today-goal';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 포인트 사유 (백엔드 PointReason) — 학습 단계 · 빠른 답 · 세션 출석 */
export type PointReason = 'STEP_COMPLETE' | 'QUICK_ANSWER_BONUS' | 'SESSION_ATTEND';

export type MyPoints = {
  weekStart: string;
  weekPoints: number;
  monthStart: string;
  monthPoints: number;
  /** 이번 주 사유마다 (없으면 0) */
  weekWays: { reason: PointReason; points: number }[];
};

const DEVICE_REASON: Partial<Record<RewardType, PointReason>> = { step: 'STEP_COMPLETE', skip: 'STEP_COMPLETE', speed: 'QUICK_ANSWER_BONUS', attend: 'SESSION_ATTEND' };

const mockPoints = (): MyPoints => {
  const week = weekKey(Date.now());
  const sum: Record<PointReason, number> = { STEP_COMPLETE: 0, QUICK_ANSWER_BONUS: 0, SESSION_ATTEND: 0 };
  listRewards('points')
    .filter((e) => weekKey(e.at) === week)
    .forEach((e) => {
      const r = DEVICE_REASON[e.type];
      if (r) sum[r] += e.amount;
    });
  const points = getMe().weekPoints;
  return { weekStart: week, weekPoints: points, monthStart: week, monthPoints: points, weekWays: (Object.keys(sum) as PointReason[]).map((reason) => ({ reason, points: sum[reason] })) };
};

/** GET /me/points — 이번 주 · 이번 달 · 이번 주 사유마다 */
export function fetchMyPoints({ signal }: Opts = {}): Promise<MyPoints> {
  if (apiConfig.useMock) return mock('myPoints', mockPoints);
  return http.get('/me/points', { signal });
}
