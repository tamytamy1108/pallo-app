/**
 * 시즌 · 기간 보상 규칙 (스파크로 못 사는 '시즌' · '프로' 아이템). 서버가 조건을 세다가 채우면 자동으로 넣어 줘요.
 * 맞는 API (제안 · docs/frontend/api-additions.md '시즌 보상 자동 지급' · '프로 출석률 보상 아이템'):
 *   GET /me/rewards — 규칙마다 진행(n/need) · 받았는지 · 아직 안 본 보상
 *   POST /me/rewards/{id}/seen — 받은 보상 창을 본 뒤
 * 아이템 키는 가진 것 목록(own)과 같아요: 아이템 id · 배경은 'bg:' + id.
 */
export type RewardRule = {
  id: string;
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
  /** 프로만 받는 보상 — 프로가 아니면 꾸미기에 안 보여요 (이미 받은 건 계속 보여요) */
  pro?: true;
  /** 좁은 칸에 쓰는 짧은 조건 (출석률 박스 아래 아이템 칸) */
  short?: string;
};

/** 출석률 보상 기준 (100% · 90% 이상) */
const PRO_RATE_TOP = 100;
const PRO_RATE_GOOD = 90;
/** 프로 무대: 출석률 우수 달이 이만큼 이어지면 */
export const PRO_STAGE_MONTHS = 3;

export const REWARDS: RewardRule[] = [
  { id: 'santa', name: '산타 세트', items: ['h-santa', 'f-beard', 'w-santa', 's-snow', 'bg:snow'], rule: '12월 출석 7일', need: 7, unit: '일', window: '12.1 ~ 12.31', from: '2026-12-01', to: '2026-12-31', act: '출석하면' },
  { id: 'crown', name: '황금 왕관', items: ['h-crown'], rule: '주간 랭킹 TOP 3', need: 1, unit: '번' },
  { id: 'medal', name: '금메달', items: ['a-medal'], rule: '지점 대항전 우승', need: 1, unit: '번' },
  // 프로 출석률 보상 (2026-11-30) — 맡은 세션이 4개 이상인 달만 세요. 달이 끝나면(다음 달 1일) 지급
  { id: 'pro-badge', name: '프로 배지', items: ['a-probadge'], rule: `한 달 출석률 ${PRO_RATE_GOOD}% 이상`, need: 1, unit: '달', pro: true, short: `${PRO_RATE_GOOD}% 이상 한 달` },
  { id: 'pro-trophy', name: '개근 트로피', items: ['d-trophy'], rule: `한 달 출석률 ${PRO_RATE_TOP}%`, need: 1, unit: '달', pro: true, short: `${PRO_RATE_TOP}% 한 달` },
  { id: 'pro-stage', name: '프로 무대', items: ['bg:prostage'], rule: `출석률 ${PRO_RATE_GOOD}% 이상 ${PRO_STAGE_MONTHS}달 연속`, need: PRO_STAGE_MONTHS, unit: '달', pro: true, short: `${PRO_RATE_GOOD}% ${PRO_STAGE_MONTHS}달 연속` },
];

export const REWARD: Record<string, RewardRule> = Object.fromEntries(REWARDS.map((r) => [r.id, r]));
export const SEASON_REWARDS = REWARDS.filter((r) => !r.pro);
export const PRO_REWARDS = REWARDS.filter((r) => r.pro);

/** 아이템 키로 그 아이템을 주는 보상 찾기 (꾸미기 잠긴 칸) */
export const rewardOfItem = (key: string) => REWARDS.find((r) => r.items.includes(key));
/** 프로만 받는 아이템인지 (아이템 키 · 배경은 'bg:' + id) */
export const isProRewardItem = (key: string) => !!rewardOfItem(key)?.pro;
