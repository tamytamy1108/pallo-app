/**
 * 시즌 · 기간 보상 규칙 (스파크로 못 사는 '시즌' 아이템). 서버가 조건을 세다가 채우면 자동으로 넣어 줘요.
 * 실서버는 GET /me/rewards (api/rewards · app-hub '보상 관리' 가 정한 규칙)를 같은 모양으로 바꿔 써요 — 여기 목록은 가짜 서버 · 테스트용이에요
 * (서버 시드 migration-app-rewards.sql 이 같은 6개로 시작해요).
 * 아이템 키는 가진 것 목록(own)과 같아요: 아이템 id · 배경은 'bg:' + id.
 */
/** 조건 종류 (백엔드 AppRewardConditionType) — 기간 내 출석 일수 · 주간 랭킹 TOP n · 지점 대항전 우승 (프로 출석률은 12-06 뺐어요) */
/** 서버 보상 상태 — 기간 전 · 세는 중 · 받음 · 기간 끝남 */
export type RewardServerPhase = 'UPCOMING' | 'OPEN' | 'GOT' | 'ENDED';

export type RewardConditionType = 'ATTENDANCE_DAYS' | 'WEEKLY_RANK_TOP' | 'BRANCH_LEAGUE_WIN';

export type RewardRule = {
  /** 보상 코드 (서버 code) */
  id: string;
  /** 조건 종류 — 화면 문구(순위 · 대항전)를 가를 때 */
  type: RewardConditionType;
  /** 서버가 정한 지금 상태 (실서버만 · 가짜 서버는 없어서 기기가 날짜로 정해요) */
  phase?: RewardServerPhase;
  /** 서버가 센 남은 날 (오늘 포함 · 세는 중이고 기간이 있을 때만) */
  daysLeft?: number | null;
  /** 기준 숫자 (서버 threshold) — 주간 랭킹 TOP n · 대항전 n위 안 문구에 써요. 없으면 TOP 3 · 우승 */
  threshold?: number;
  /** 보상 이름 (세트면 '산타 세트') */
  name: string;
  /** 들어오는 아이템 키 */
  items: string[];
  /** 조건 한 줄 (잠긴 칸 · 알림 · 받은 창에 같이 써요) */
  rule: string;
  /** 채워야 하는 수 · 단위 */
  need: number;
  unit: string;
  /** 기간 (없으면 늘) */
  window?: string;
  /** 기간 첫날 · 마지막 날 (YYYY-MM-DD · 보상 화면이 진행 중 · 기간 끝남을 가르고 남은 날을 세요). window 가 있으면 같이 써요 */
  from?: string;
  to?: string;
  /** 남은 만큼 한 줄의 하는 일 ('2일 더 출석하면 받아요'). 없으면 '채우면' */
  act?: string;
};

export const REWARDS: RewardRule[] = [
  { id: 'santa', type: 'ATTENDANCE_DAYS', name: '산타 세트', items: ['h-santa', 'f-beard', 'w-santa', 's-snow', 'bg:snow'], rule: '12월 출석 7일', need: 7, unit: '일', window: '12.1 ~ 12.31', from: '2026-12-01', to: '2026-12-31', act: '출석하면' },
  { id: 'crown', type: 'WEEKLY_RANK_TOP', threshold: 3, name: '황금 왕관', items: ['h-crown'], rule: '주간 랭킹 TOP 3', need: 1, unit: '번' },
  { id: 'medal', type: 'BRANCH_LEAGUE_WIN', threshold: 1, name: '금메달', items: ['a-medal'], rule: '지점 대항전 우승', need: 1, unit: '번' },
];

export const REWARD: Record<string, RewardRule> = Object.fromEntries(REWARDS.map((r) => [r.id, r]));

/** 아이템 키로 그 아이템을 주는 보상 찾기 (꾸미기 잠긴 칸) */
export const rewardOfItem = (key: string) => REWARDS.find((r) => r.items.includes(key));
