/**
 * 내 리워드 화면 값 (마이 › 내 리워드 · app/(app)/me/rewards.tsx): 스파크 · 포인트 · 보상 세 칸을 한 번에.
 *  - 스파크 잔액 = GET /me/sparks (api/use-sparks). 이번 주 받은 스파크 · 모으는 방법마다 지금 상태 = 기기 장부(state/ledger) ·
 *    오늘 목표(state/today-goal) · 연속 학습(state/progress). 서버가 생기면 GET /me/rewards 로 같은 모양을 채워요.
 *  - 포인트 = 마이 BFF(GET /me/mypage) ranking — 이번 주 내 포인트 · 순위 · 3위 점수. 매주 월요일 0부터 (서버 weekStart · state/me weekKey).
 *  - 보상 = state/reward-status (진행 중 · 받은 보상 · 지난 보상).
 * 화면은 여기서 만든 값을 그리기만 해요.
 */
import { useMyPage } from '@/api/use-my-page';
import { useMySparks } from '@/api/use-sparks';
import { nowDate } from '@/components/home/attendance';
import { ATTEND_POINTS, SPARK_GOAL } from '@/data/home';
import { RANK_TOP_N, SPARK_ATTEND, SPARK_FIRST_POST, SPARK_MEET, SPARK_RANK_TOP, SPARK_STREAK } from '@/data/my';
import { useRewards as useLedger, type RewardEvent } from '@/state/ledger';
import { useMe } from '@/state/me';
import { myStudyStreak, useStudyDays } from '@/state/progress';
import { useRewardStatus, type RewardSections } from '@/state/reward-status';
import { STREAK_SPARK_EVERY } from '@/state/sparks';
import { DAILY_GOAL, dayKey, useTodayDone, weekKey } from '@/state/today-goal';

/** 화면 안 세 칸 (?tab= 값과 같아요) */
export const REWARD_TABS = ['sparks', 'points', 'rewards'] as const;
export type RewardTab = (typeof REWARD_TABS)[number];
export const isRewardTab = (v: unknown): v is RewardTab => typeof v === 'string' && (REWARD_TABS as readonly string[]).includes(v);

/** 스파크 모으는 방법 한 줄 */
export type SparkWay = {
  key: 'goal' | 'streak' | 'attend' | 'meet' | 'post' | 'rank';
  label: string;
  /** 받는 스파크 */
  amount: number;
  /** 지금 상태 한 줄 ('오늘 1/2개' · '받았어요') */
  status: string;
  /** 오늘 · 이번에 받을 몫을 이미 받았는지 */
  done: boolean;
  /** 진행 막대 (있는 것만) */
  progress: { cur: number; need: number } | null;
};

export type SparkOverview = {
  /** 잔액 (아직 못 받았으면 null) */
  balance: number | null;
  /** 이번 주(월요일부터) 받은 스파크 */
  weekEarned: number;
  ways: SparkWay[];
};

export type PointWay = { label: string; value: string };

export type PointOverview = {
  /** 이번 주 포인트 */
  points: number;
  /** 이번 주 순위 (포인트가 없으면 null) */
  rank: number | null;
  /** TOP 3 까지 남은 포인트 (이미 TOP 3 이거나 모르면 null) */
  toTop: number | null;
  /** 순위 한 줄 */
  status: string;
  ways: PointWay[];
  /** 주마다 새로 시작 */
  resetNote: string;
};

export type RewardsOverview = { sparks: SparkOverview; points: PointOverview; rewards: RewardSections };

type SparkInput = {
  balance: number | null;
  events: RewardEvent[];
  now: Date;
  /** 오늘 끝낸 단계 수 */
  todayDone: number;
  /** 연속 학습 일수 */
  streak: number;
  weekRank: number | null;
};

const weekStartMs = (now: Date) => {
  const [y, m, d] = weekKey(now.getTime()).split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

/** 주간 TOP 3 한 줄 (스파크 · 포인트 칸이 같이 써요) */
export function rankLine(rank: number | null) {
  if (rank == null) return `이번 주 TOP ${RANK_TOP_N} 안에 들면 받아요`;
  return rank <= RANK_TOP_N ? `지금 ${rank}위 · 이대로면 월요일에 받아요` : `지금 ${rank}위 · TOP ${RANK_TOP_N} 안에 들면 받아요`;
}

/** 스파크 칸: 이번 주 받은 스파크 · 모으는 방법마다 상태 (규칙 값은 data/my · data/home SPARK_*) */
export function sparkOverview({ balance, events, now, todayDone, streak, weekRank }: SparkInput): SparkOverview {
  const from = weekStartMs(now);
  const sparks = events.filter((e) => e.currency === 'sparks' && e.amount > 0);
  const week = sparks.filter((e) => e.at >= from);
  const has = (id: string) => sparks.some((e) => e.id === id);
  const weekCount = (type: RewardEvent['type']) => week.filter((e) => e.type === type).length;
  const today = dayKey(now.getTime());

  const goalDone = has(`goal:${today}`);
  const streakDone = has(`streak:${today}`);
  // 7일마다: 오늘 받았으면 7/7, 아니면 다음 7일까지 센 날
  const streakCur = streakDone ? STREAK_SPARK_EVERY : streak % STREAK_SPARK_EVERY;
  const attend = weekCount('attend');
  const meet = weekCount('meet');
  const post = has('first-post');

  return {
    balance,
    weekEarned: week.reduce((n, e) => n + e.amount, 0),
    ways: [
      { key: 'goal', label: '오늘 목표 달성', amount: SPARK_GOAL, done: goalDone, status: goalDone ? '오늘 받았어요' : `오늘 ${Math.min(todayDone, DAILY_GOAL)}/${DAILY_GOAL}개`, progress: { cur: goalDone ? DAILY_GOAL : Math.min(todayDone, DAILY_GOAL), need: DAILY_GOAL } },
      { key: 'streak', label: `${STREAK_SPARK_EVERY}일 연속 학습`, amount: SPARK_STREAK, done: streakDone, status: streakDone ? '오늘 받았어요' : `연속 ${streak}일 · ${STREAK_SPARK_EVERY - streakCur}일 더`, progress: { cur: streakCur, need: STREAK_SPARK_EVERY } },
      { key: 'attend', label: '세션 출석', amount: SPARK_ATTEND, done: attend > 0, status: attend ? `이번 주 ${attend}번 받았어요` : '출석할 때마다 받아요', progress: null },
      { key: 'meet', label: '번개 · 정기 모임 참여', amount: SPARK_MEET, done: meet > 0, status: meet ? `이번 주 ${meet}번 받았어요` : '모임마다 받아요', progress: null },
      { key: 'post', label: '게시판 첫 글 · 첫 인사', amount: SPARK_FIRST_POST, done: post, status: post ? '받았어요' : '한 번 받아요', progress: null },
      { key: 'rank', label: `주간 랭킹 TOP ${RANK_TOP_N}`, amount: SPARK_RANK_TOP, done: false, status: rankLine(weekRank), progress: null },
    ],
  };
}

/** 포인트 칸: 이번 주 포인트 · 순위 · TOP 3 까지 (thirdPoints = 3위 포인트 · 동점이면 내가 뒤라서 1 더) */
export function pointOverview({ points, rank, thirdPoints }: { points: number; rank: number | null; thirdPoints: number | null }): PointOverview {
  const inTop = rank != null && rank <= RANK_TOP_N;
  const toTop = inTop || thirdPoints == null ? null : Math.max(1, thirdPoints - points + 1);
  const status = rank == null ? '이번 주 아직 포인트가 없어요' : inTop ? `지금 ${rank}위 · TOP ${RANK_TOP_N} 안이에요` : `지금 ${rank}위${toTop ? ` · TOP ${RANK_TOP_N}까지 ${toTop.toLocaleString()}P` : ''}`;
  return {
    points,
    rank,
    toTop,
    status,
    ways: [
      { label: '단계 처음 끝내기', value: '단계마다 +P' },
      { label: '세션 출석', value: `+${ATTEND_POINTS}P` },
      { label: '빠른 답', value: '시간 안에 맞히면 더' },
    ],
    resetNote: '매주 월요일 새로 시작해요',
  };
}

/** 내 리워드 화면 훅 */
export function useRewardsOverview(): RewardsOverview {
  const now = nowDate();
  const balance = useMySparks().data?.balance ?? null;
  const events = useLedger();
  const todayDone = useTodayDone();
  const done = useStudyDays();
  const page = useMyPage().data;
  const mePoints = useMe((s) => s.weekPoints);
  const rewards = useRewardStatus();
  const rank = page?.ranking.myRank ?? null;
  return {
    sparks: sparkOverview({ balance, events, now, todayDone, streak: myStudyStreak(done, now.getTime()), weekRank: rank }),
    points: pointOverview({ points: page?.ranking.myPoints ?? mePoints, rank, thirdPoints: page?.ranking.podium[RANK_TOP_N - 1]?.pt ?? null }),
    rewards,
  };
}
