/**
 * 보상 아이템 (시즌 · 기간) — `GET /app/api/v2/me/rewards` · `POST /me/rewards/seen` (백엔드 MobileRewardV2Controller).
 * 규칙은 app-hub '보상 관리' 가 정하고, 서버가 밤마다(00:30 KST) 조건을 세어 채운 사람에게 넣어 줘요 — 받으면 인앱 알림 + 푸시(type REWARD).
 * 받은 아이템은 서버 카탈로그(GET /asset-catalog)에서 owned=true 가 돼요. 앱은 진행 · 받음을 그리고, 받은 창을 띄운 보상만 본 것으로 보내요.
 *
 * 가짜 서버는 부르지 않아요 — 기기 값(state/rewards · data/rewards)을 그대로 써요 (api/use-rewards).
 */
import type { RewardConditionType, RewardRule, RewardServerPhase } from '@/data/rewards';

import { http } from './client';

type Opts = { signal?: AbortSignal };

export type MyReward = {
  /** 보상 코드 — 알림 referenceId · 본 것으로 보낼 때 · 꾸미기 ?try= 에 쓰는 키 */
  code: string;
  name: string;
  /** 조건 한 줄 ('12월 출석 7일') */
  description: string;
  conditionType: RewardConditionType;
  /** 기준 숫자 — 출석 일수 · TOP n · 우승 등수 · 출석률 % */
  threshold: number;
  /** 채울 횟수 — 주 · 달 단위 보상이 몇 번 */
  times: number;
  /** 기간 (YYYY-MM-DD) — 없으면 늘 */
  startsOn: string | null;
  endsOn: string | null;
  /** 들어오는 아이템 키 (배경은 'bg:' + code) */
  items: string[];
  /** 지금까지 센 수 · 채워야 하는 수 (받았으면 progress = need) */
  progress: number;
  need: number;
  /** 받은 시각 — 못 받았으면 null */
  grantedAt: string | null;
  /** 받은 창을 봤는지 */
  seen: boolean;
  /** 지금 상태 — 서버가 오늘(KST)로 정해요 */
  phase: RewardServerPhase;
  /** 남은 날 (오늘 포함) — 기간이 있고 세는 중일 때만 */
  daysLeft: number | null;
};

/** GET /me/rewards — 보이는 보상 + 내가 가진 보상 (콘솔 순서) */
export function fetchMyRewards({ signal }: Opts = {}): Promise<MyReward[]> {
  return http.get('/me/rewards', { signal });
}

/** POST /me/rewards/seen — 받은 창을 띄운 보상 */
export function postRewardsSeen(codes: string[]): Promise<void> {
  return http.post<void>('/me/rewards/seen', { codes });
}

const UNIT: Record<RewardConditionType, string> = { ATTENDANCE_DAYS: '일', WEEKLY_RANK_TOP: '번', BRANCH_LEAGUE_WIN: '번' };
const md = (ymd: string) => {
  const [, m, d] = ymd.split('-').map(Number);
  return `${m}.${d}`;
};

/** 서버 보상 → 보상 규칙 모양 (화면 · 상태 훅은 이 모양만 봐요) */
export function toRewardRule(r: MyReward): RewardRule {
  const window = r.startsOn && r.endsOn ? `${md(r.startsOn)} ~ ${md(r.endsOn)}` : undefined;
  return {
    id: r.code,
    type: r.conditionType,
    threshold: r.threshold,
    name: r.name,
    items: r.items,
    rule: r.description,
    need: r.need,
    unit: UNIT[r.conditionType],
    window,
    from: r.startsOn ?? undefined,
    to: r.endsOn ?? undefined,
    act: r.conditionType === 'ATTENDANCE_DAYS' ? '출석하면' : undefined,
    phase: r.phase,
    daysLeft: r.daysLeft,
  };
}
