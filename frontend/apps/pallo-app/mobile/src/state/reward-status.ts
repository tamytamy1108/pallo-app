/**
 * 내 보상 화면 값 (마이 › 내 리워드 · app/(app)/me/rewards.tsx): 보상마다 받았는지 · 지금 진행 · 남은 만큼 한 줄.
 * 규칙 · 진행 수 · 받은 때 = api/use-rewards (실서버 GET /me/rewards · 가짜 서버 state/rewards 기기 값).
 *  - 기간 출석 일수: 서버가 기간 첫날부터 오늘까지 출석한 날을 세요.
 *  - 주간 랭킹 TOP n: 한 번이면 되는 보상은 이번 주 내 순위 = 마이 BFF(GET /me/mypage) stats.weekRank 로 한 줄.
 *  - 지점 대항전 우승: 대항전 현황 값은 조건만 보여요.
 * 상태(기간 전 · 세는 중 · 받음 · 끝남) · 남은 날은 실서버면 서버 값(phase · daysLeft), 가짜 서버면 기기 날짜로 정해요.
 */
import { useMyPage } from '@/api/use-my-page';
import { nowDate } from '@/components/home/attendance';
import { useRewardBook } from '@/api/use-rewards';
import { REWARDS, type RewardRule } from '@/data/rewards';
import { eul } from '@/state/rewards';

/** 받음 · 진행 중(기간 안 · 아직 시작 전 포함) · 기간 끝남(못 받음) */
export type RewardPhase = 'got' | 'open' | 'ended';

export type RewardStatus = {
  rule: RewardRule;
  phase: RewardPhase;
  /** 지금까지 센 수 (need 를 넘지 않아요) */
  cur: number;
  need: number;
  /** 0 ~ 1 */
  ratio: number;
  /** 진행 막대를 그릴지 (한 번이면 되는 보상은 막대 대신 한 줄) */
  bar: boolean;
  /** 받은 때 (ms) */
  gotAt: number | null;
  /** 받은 날 한 줄 ('12월 4일에 받았어요') */
  gotLabel: string | null;
  /** 남은 만큼 한 줄 ('3일 더 출석하면 받아요') */
  note: string;
  /** 기간이 있는 보상의 남은 기간 ('남은 기간 28일' · '오늘 마감') — 진행 중일 때만 */
  timeLeft: string | null;
  /** 남은 날 수 (오늘 포함 · 기간이 있고 진행 중일 때만) */
  daysLeft: number | null;
  /** 기간 첫날 전이면 'M.D' (그날부터 세어요) */
  startsOn: string | null;
};

export type RewardSections = { open: RewardStatus[]; got: RewardStatus[]; ended: RewardStatus[]; total: number };

type Input = {
  /** 보여 줄 보상 — 없으면 data/rewards 전부 (가짜 서버) */
  rules?: RewardRule[];
  progress: Record<string, number>;
  got: Record<string, number>;
  now: Date;
  /** 이번 주 내 순위 (없으면 null) */
  weekRank: number | null;
};

const DAY = 24 * 60 * 60 * 1000;
const TOP_N = 3;

/** 주간 랭킹 보상의 TOP n (서버 기준 숫자 · 없으면 3) */
export const rewardTopN = (r: RewardRule) => (r.type === 'WEEKLY_RANK_TOP' && r.threshold ? r.threshold : TOP_N);

/** 대항전 보상 한 줄 — 기준 1이면 '우승', 아니면 'n위 안' */
export const leagueLine = (r: RewardRule) => (r.threshold && r.threshold > 1 ? `우리 지점이 ${r.threshold}위 안에 들면 받아요` : '우리 지점이 우승하면 받아요');

/** 'YYYY-MM-DD' → 그날 0시 (기기 시간대) */
const dayStart = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};
const todayStart = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
const md = (ymd: string) => {
  const [, m, d] = ymd.split('-').map(Number);
  return `${m}.${d}`;
};

/** 한 번이면 되는 보상의 한 줄 (왕관 · 메달 등) */
function onceNote(r: RewardRule, weekRank: number | null) {
  if (r.type === 'WEEKLY_RANK_TOP') {
    const n = rewardTopN(r);
    if (weekRank == null) return `이번 주 TOP ${n} 안에 들면 받아요`;
    return weekRank <= n ? `이번 주 지금 ${weekRank}위 · 이대로면 월요일에 받아요` : `이번 주 지금 ${weekRank}위 · TOP ${n} 안에 들면 받아요`;
  }
  if (r.type === 'BRANCH_LEAGUE_WIN') return leagueLine(r);
  return `${r.rule}${eul(r.rule)} 채우면 받아요`;
}

/** 보상 하나의 상태 (화면 · 테스트가 같이 써요) */
export function rewardStatusOf(r: RewardRule, { progress, got, now, weekRank }: Pick<Input, 'progress' | 'got' | 'now' | 'weekRank'>): RewardStatus {
  const gotAt = got[r.id] ?? null;
  const cur = gotAt ? r.need : Math.min(r.need, Math.max(0, progress[r.id] ?? 0));
  const ratio = r.need > 0 ? cur / r.need : 0;
  const bar = r.need > 1;
  const today = todayStart(now);
  // 실서버는 서버가 정한 상태 · 남은 날을 그대로 써요 (가짜 서버만 기기 날짜로 정해요)
  const ended = r.phase ? r.phase === 'ENDED' : !!r.to && today > dayStart(r.to);
  const notYet = r.phase ? r.phase === 'UPCOMING' : !!r.from && today < dayStart(r.from);
  const phase: RewardPhase = gotAt || r.phase === 'GOT' ? 'got' : ended ? 'ended' : 'open';
  const base = { rule: r, phase, cur, need: r.need, ratio, bar, gotAt };

  if (phase === 'got') {
    const d = new Date(gotAt ?? 0);
    return { ...base, gotLabel: `${d.getMonth() + 1}월 ${d.getDate()}일에 받았어요`, note: '', timeLeft: null, daysLeft: null, startsOn: null };
  }
  if (phase === 'ended') return { ...base, gotLabel: null, note: '기간이 끝났어요', timeLeft: null, daysLeft: null, startsOn: null };

  const left = r.need - cur;
  const note = notYet && r.from ? `${md(r.from)}부터 세어요` : !bar ? onceNote(r, weekRank) : left > 0 ? `${left}${r.unit} 더 ${r.act ?? '채우면'} 받아요` : '다 채웠어요 · 곧 들어와요';
  let timeLeft: string | null = null;
  let daysLeft: number | null = null;
  if (r.phase ? r.daysLeft != null : r.to && !notYet) {
    daysLeft = r.phase ? (r.daysLeft ?? 0) : Math.round((dayStart(r.to ?? '') - today) / DAY) + 1;
    timeLeft = daysLeft <= 1 ? '오늘 마감' : `남은 기간 ${daysLeft}일`;
  }
  return { ...base, gotLabel: null, note, timeLeft, daysLeft, startsOn: notYet && r.from ? md(r.from) : null };
}

/** 보상을 진행 중 · 받은 보상(최근 받은 것 먼저) · 지난 보상으로 나눠요 */
export function rewardSections(input: Input): RewardSections {
  const rules = input.rules ?? REWARDS;
  const list = rules.map((r) => rewardStatusOf(r, input));
  return {
    open: list.filter((s) => s.phase === 'open'),
    got: list.filter((s) => s.phase === 'got').sort((a, b) => (b.gotAt ?? 0) - (a.gotAt ?? 0)),
    ended: list.filter((s) => s.phase === 'ended'),
    total: list.length,
  };
}

/** 내 보상 화면 훅: 보상 장부(서버 · 기기) + 이번 주 순위 → 칸 셋 */
export function useRewardStatus(): RewardSections {
  const { rules, progress, got } = useRewardBook();
  const weekRank = useMyPage().data?.stats.weekRank ?? null;
  return rewardSections({ rules, progress, got, now: nowDate(), weekRank });
}
