/**
 * 내 보상 화면 값 (마이 › 내 리워드 · app/(app)/me/rewards.tsx): 보상마다 받았는지 · 지금 진행 · 남은 만큼 한 줄.
 * 진행 수 · 받은 때는 state/rewards 기기 값이에요 — 서버가 생기면 GET /me/rewards 응답으로 같은 모양을 채워요.
 *  - 산타 세트(12월 출석 n일): 앱에 이번 달 출석 수가 아직 없어서 샘플 값이에요 (오늘 스터디 API 는 오늘 것만 줘요).
 *  - 황금 왕관(주간 랭킹 TOP 3): 이번 주 내 순위 = 마이 BFF(GET /me/mypage) stats.weekRank.
 *  - 금메달(지점 대항전 우승): 대항전 현황 값이 아직 없어서 조건만 보여요.
 * 프로 보상은 LAUNCH.proRewards 가 꺼져 있으면 숨겨요 — 이미 받은 것만 보여요 (꾸미기 useShowsAvItem 과 같은 규칙).
 */
import { useMyPage } from '@/api/use-my-page';
import { nowDate } from '@/components/home/attendance';
import { LAUNCH } from '@/constants/launch';
import { REWARDS, type RewardRule } from '@/data/rewards';
import { isPro as isProOf } from '@/state/access';
import { useMe } from '@/state/me';
import { eul, useRewards } from '@/state/rewards';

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
  progress: Record<string, number>;
  got: Record<string, number>;
  now: Date;
  isPro: boolean;
  /** 이번 주 내 순위 (없으면 null) */
  weekRank: number | null;
  /** LAUNCH.proRewards (테스트에서 바꿔요) */
  proLaunched?: boolean;
};

const DAY = 24 * 60 * 60 * 1000;
const TOP_N = 3;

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

/** 보여 줄 보상인지: 프로 보상은 출시 전엔 이미 받은 것만 · 출시 뒤엔 프로이거나 받은 것 */
export const rewardVisible = (r: RewardRule, got: boolean, isPro: boolean, proLaunched: boolean = LAUNCH.proRewards) => !r.pro || got || (proLaunched && isPro);

/** 한 번이면 되는 보상의 한 줄 (왕관 · 메달 등) */
function onceNote(r: RewardRule, weekRank: number | null) {
  if (r.id === 'crown') {
    if (weekRank == null) return `이번 주 TOP ${TOP_N} 안에 들면 받아요`;
    return weekRank <= TOP_N ? `이번 주 지금 ${weekRank}위 · 이대로면 월요일에 받아요` : `이번 주 지금 ${weekRank}위 · TOP ${TOP_N} 안에 들면 받아요`;
  }
  if (r.id === 'medal') return '우리 지점이 우승하면 받아요';
  return `${r.rule}${eul(r.rule)} 채우면 받아요`;
}

/** 보상 하나의 상태 (화면 · 테스트가 같이 써요) */
export function rewardStatusOf(r: RewardRule, { progress, got, now, weekRank }: Pick<Input, 'progress' | 'got' | 'now' | 'weekRank'>): RewardStatus {
  const gotAt = got[r.id] ?? null;
  const cur = gotAt ? r.need : Math.min(r.need, Math.max(0, progress[r.id] ?? 0));
  const ratio = r.need > 0 ? cur / r.need : 0;
  const bar = r.need > 1;
  const today = todayStart(now);
  const ended = !!r.to && today > dayStart(r.to);
  const notYet = !!r.from && today < dayStart(r.from);
  const phase: RewardPhase = gotAt ? 'got' : ended ? 'ended' : 'open';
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
  if (r.to && !notYet) {
    daysLeft = Math.round((dayStart(r.to) - today) / DAY) + 1;
    timeLeft = daysLeft <= 1 ? '오늘 마감' : `남은 기간 ${daysLeft}일`;
  }
  return { ...base, gotLabel: null, note, timeLeft, daysLeft, startsOn: notYet && r.from ? md(r.from) : null };
}

/** 보상을 진행 중 · 받은 보상(최근 받은 것 먼저) · 지난 보상으로 나눠요 */
export function rewardSections(input: Input): RewardSections {
  const list = REWARDS.filter((r) => rewardVisible(r, !!input.got[r.id], input.isPro, input.proLaunched)).map((r) => rewardStatusOf(r, input));
  return {
    open: list.filter((s) => s.phase === 'open'),
    got: list.filter((s) => s.phase === 'got').sort((a, b) => (b.gotAt ?? 0) - (a.gotAt ?? 0)),
    ended: list.filter((s) => s.phase === 'ended'),
    total: list.length,
  };
}

/** 내 보상 화면 훅: 기기 보상 값 + 이번 주 순위 → 칸 셋 */
export function useRewardStatus(): RewardSections {
  const { progress, got } = useRewards();
  const isPro = useMe(isProOf);
  const weekRank = useMyPage().data?.stats.weekRank ?? null;
  return rewardSections({ progress, got, now: nowDate(), isPro, weekRank });
}
