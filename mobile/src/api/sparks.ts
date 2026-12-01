/**
 * 내 스파크 — `GET /app/api/v2/me/sparks` (백엔드 MobileSparkV2Controller). 잔액 · '모으는 방법' 목록.
 * 스파크는 앱이 쌓지 않아요 — 출석 · 모임 참여 같은 원래 동작을 서버가 처리하면서 장부에 남기고, 앱은 잔액을 받아 그리기만 해요.
 * 잔액은 회수(모임 참여 취소)로 음수가 될 수 있어요.
 *
 * 가짜 서버는 기기 잔액(state/me sparks)과 data/my SPARK_EARN 을 그대로 줘요.
 */
import { SPARK_EARN } from '@/data/my';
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
