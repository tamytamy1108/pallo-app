/**
 * 내 리워드 화면 값 (마이 › 내 리워드 · app/(app)/me/rewards.tsx): 스파크 · 포인트 · 보상 세 칸을 한 번에.
 *  - 스파크 잔액 = GET /me/sparks (api/use-sparks). 이번 주 받은 스파크 · 모으는 방법마다 받았는지 · 받은 기록 = GET /me/sparks/history
 *    (api/use-reward-ledgers — 가짜 서버는 기기 장부). 오늘 목표 진행 · 연속 학습 일수도 서버 값(GET /me/progress today · 가짜 서버는 기기 값).
 *  - 포인트 = 마이 BFF(GET /me/mypage) ranking — 이번 주 내 포인트 · 순위 · 3위 점수. 매주 월요일 0부터 (서버 weekStart · state/me weekKey).
 *    학습 · 출석 · 빠른 답 칩마다 이번 주 모은 포인트 = GET /me/points weekWays.
 *  - 보상 = state/reward-status (진행 중 · 받은 보상 · 지난 보상) → 가로로 넘기는 보상 카드 줄(stickers: 진행 중 → 받음 → 기간 끝남).
 * 화면은 여기서 만든 값을 그리기만 해요.
 */
import type { PointReason } from '@/api/points';
import { useMyPage } from '@/api/use-my-page';
import { useSparkEvents, useStudyToday, useWeekPointWays } from '@/api/use-reward-ledgers';
import { useMySparks } from '@/api/use-sparks';
import { nowDate } from '@/components/home/attendance';
import { ATTEND_POINTS, SPARK_GOAL } from '@/data/home';
import { RANK_TOP_N, SPARK_ATTEND, SPARK_MEET, SPARK_MONTH_TALK, SPARK_RANK_TOP, SPARK_STREAK } from '@/data/my';
import type { RewardEvent } from '@/state/ledger';
import { useMe } from '@/state/me';
import { avBgs, avItem } from '@/state/av-catalog';
import { leagueLine, rewardTopN, useRewardStatus, type RewardSections, type RewardStatus } from '@/state/reward-status';
import { monthKey, STREAK_SPARK_EVERY } from '@/state/sparks';
import { DAILY_GOAL, dayKey, weekKey } from '@/state/today-goal';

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
  /** 줄 아래 짧은 한 줄 ('2일 더' · '오늘 완료') */
  short: string;
  /** 이번 몫을 다 받아서 흐리게 (오늘 목표 · 연속 학습 · 이달의 소통 — 출석 · 모임은 매번 받으니 안 흐려요) */
  faded: boolean;
  /** 오늘 · 이번에 받을 몫을 이미 받았는지 */
  done: boolean;
  /** 진행 막대 (있는 것만) */
  progress: { cur: number; need: number } | null;
  /** 모으러 가는 곳 (기록 창의 '모으러 가기' 버튼) */
  href: string;
  /** 이 방법으로 받은 스파크 기록 (최근 것부터 · 줄을 누르면 뜨는 기록 창) */
  history: { at: number; amount: number }[];
  /** 기록 창 아래 버튼 글 ('학습하러 가기') */
  goLabel: string;
};

export type SparkOverview = {
  /** 잔액 (아직 못 받았으면 null) */
  balance: number | null;
  /** 이번 주(월요일부터) 받은 스파크 */
  weekEarned: number;
  ways: SparkWay[];
};

/** 포인트 모으는 방법 한 칸 — href = 모으러 가는 곳 (칸을 누르면) · week = 이번 주 이 방법으로 모은 포인트 (모르면 null) */
export type PointWay = { key: 'step' | 'attend' | 'speed'; label: string; value: string; href: string; week: number | null };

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

/** 보상 카드 한 장 (가로 줄 · 모두 보기) */
export type RewardSticker = {
  s: RewardStatus;
  /** 그림을 그대로 (받음 · 진행 중). false = 시작 전 · 기간 끝남 → 같은 색 그림을 조금 흐리게 */
  lit: boolean;
  /** 가는 진행 막대 + 오른쪽 글자 ('4/7' · '5위'). 셀 수 없으면 null */
  bar: { ratio: number; label: string; tone: 'ink' | 'purple' } | null;
  /** 아래 짧은 한 줄 ('3일 더 · 28일 남음' · '80P 더' · '12월 4일 받음' · '기간 끝남') */
  line: { text: string; tone: 'rose' | 'purple' | 'mute' } | null;
  /** 카드를 누르면 뜨는 자세히 보기 창 값 */
  detail: RewardDetail;
};

/** 자세히 보기 창의 진행: 칸 수(산타 7일 · 프로 무대 3달) · 이번 주 순위(왕관) · 없음(금메달처럼 셀 값이 없으면 조건만) */
export type RewardProgress =
  | {
      kind: 'count';
      /** 1 ~ need 칸: done = 채움 · next = 다음에 채워질 칸(테두리) */
      boxes: { n: number; done: boolean; next: boolean }[];
      unit: string;
      /** '3일 더 출석하면 받아요 · 남은 기간 28일' (진행 중일 때만) */
      line: string | null;
    }
  | {
      kind: 'rank';
      /** '이번 주 지금 8위 · TOP 3까지 181P' */
      line: string;
      /** TOP 3 까지 막대 (모르면 null) */
      ratio: number | null;
    };

/** 자세히 보기 창 (보상 카드를 누르면) */
export type RewardDetail = {
  /** 맨 위 한 줄 ('진행 중' · '12월 4일에 받았어요' · '기간 끝남' · '12.1부터 세어요') */
  status: { text: string; tone: 'ink' | 'purple' | 'mute' };
  /** 조건 + 기간 ('12월 출석 7일 · 12.1 ~ 12.31') */
  condition: string;
  progress: RewardProgress | null;
  /** 들어오는 아이템 (bg = 배경) */
  items: { key: string; name: string; bg: boolean }[];
  /** 아래 버튼 (받음 → 입어 보기 · 왕관 진행 중 → 랭킹 보기). 할 게 없으면 null — 닫기만 */
  action: { label: string; href: string } | null;
};

export type RewardsOverview = {
  sparks: SparkOverview;
  points: PointOverview;
  rewards: RewardSections;
  /** 진행 중 → 받음 → 기간 끝남 */
  stickers: RewardSticker[];
};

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

/**
 * 스파크 모으러 가는 곳 (줄을 누르면 · 다 받은 줄도 같은 곳으로):
 * 오늘 목표 · 연속 학습 = 홈 스터디 맵까지 내려가요(?go=study), 출석 = 홈 출석 시트(?go=attend), 모임 = 라운지 번개 · 동아리 탭,
 * 이달의 소통 = 라운지 (글 · 댓글 · 후기 다 거기서), 랭킹 = 랭킹 화면
 */
/** 기록 창 아래 버튼 글 */
const WAY_GO: Record<SparkWay['key'], string> = {
  // 좁은 화면에서도 한 줄 — 짧게 (사용자 요청 2026-12-05)
  goal: '학습하러 가기',
  streak: '학습하러 가기',
  attend: '출석하러 가기',
  meet: '모임 보러 가기',
  post: '라운지 가기',
  rank: '랭킹 보기',
};
const WAY_HREF: Record<SparkWay['key'], string> = { goal: '/home?go=study', streak: '/home?go=study', attend: '/home?go=attend', meet: '/lounge?tab=meet', post: '/lounge', rank: '/me/ranking' };

/** 스파크 칸: 이번 주 받은 스파크 · 모으는 방법마다 상태 (규칙 값은 data/my · data/home SPARK_*) */
export function sparkOverview({ balance, events, now, todayDone, streak, weekRank }: SparkInput): SparkOverview {
  const from = weekStartMs(now);
  const sparks = events.filter((e) => e.currency === 'sparks' && e.amount > 0);
  const week = sparks.filter((e) => e.at >= from);
  const weekCount = (type: RewardEvent['type']) => week.filter((e) => e.type === type).length;
  const today = dayKey(now.getTime());
  // 받았는지는 종류 · 받은 때로 봐요 (서버 기록에는 기기 장부 id 가 없어요)
  const gotToday = (type: RewardEvent['type']) => sparks.some((e) => e.type === type && dayKey(e.at) === today);

  const goalDone = gotToday('goal');
  const streakDone = gotToday('streak');
  // 7일마다: 오늘 받았으면 7/7, 아니면 다음 7일까지 센 날
  const streakCur = streakDone ? STREAK_SPARK_EVERY : streak % STREAK_SPARK_EVERY;
  const attend = weekCount('attend');
  const meet = weekCount('meet');
  const post = sparks.some((e) => e.type === 'post' && monthKey(new Date(e.at)) === monthKey(now));

  // 방법마다 받은 기록 (최근 30개) — 줄을 누르면 기록 창 (사용자 요청 2026-12-05)
  const historyOf = (key: SparkWay['key']) =>
    sparks
      .filter((e) => e.type === key)
      .sort((a, b) => b.at - a.at)
      .slice(0, 30)
      .map((e) => ({ at: e.at, amount: e.amount }));
  const withLog = (w: Omit<SparkWay, 'history' | 'goLabel'>): SparkWay => ({ ...w, history: historyOf(w.key), goLabel: WAY_GO[w.key] });
  return {
    balance,
    weekEarned: week.reduce((n, e) => n + e.amount, 0),
    ways: [
      withLog({ key: 'goal', label: '오늘 목표 달성', amount: SPARK_GOAL, done: goalDone, faded: goalDone, status: goalDone ? '오늘 받았어요' : `오늘 ${Math.min(todayDone, DAILY_GOAL)}/${DAILY_GOAL}개`, short: goalDone ? '오늘 완료' : `오늘 ${Math.min(todayDone, DAILY_GOAL)}/${DAILY_GOAL}개`, progress: { cur: goalDone ? DAILY_GOAL : Math.min(todayDone, DAILY_GOAL), need: DAILY_GOAL }, href: WAY_HREF.goal }),
      withLog({ key: 'streak', label: `${STREAK_SPARK_EVERY}일 연속 학습`, amount: SPARK_STREAK, done: streakDone, faded: streakDone, status: streakDone ? '오늘 받았어요' : `연속 ${streak}일 · ${STREAK_SPARK_EVERY - streakCur}일 더`, short: streakDone ? '오늘 받음' : `${STREAK_SPARK_EVERY - streakCur}일 더`, progress: { cur: streakCur, need: STREAK_SPARK_EVERY }, href: WAY_HREF.streak }),
      withLog({ key: 'attend', label: '세션 출석', amount: SPARK_ATTEND, done: attend > 0, faded: false, status: attend ? `이번 주 ${attend}번 받았어요` : '출석할 때마다 받아요', short: attend ? `이번 주 ${attend}번 받음` : '출석할 때마다', progress: null, href: WAY_HREF.attend }),
      withLog({ key: 'meet', label: '모임 참여', amount: SPARK_MEET, done: meet > 0, faded: false, status: meet ? `이번 주 ${meet}번 받았어요` : '모임마다 받아요', short: meet ? `이번 주 ${meet}번 받음` : '참여할 때마다', progress: null, href: WAY_HREF.meet }),
      withLog({ key: 'post', label: '이달의 소통', amount: SPARK_MONTH_TALK, done: post, faded: post, status: post ? '이번 달 받았어요' : '글 · 댓글 · 후기 · 고마워요 중 한 번', short: post ? '이번 달 완료' : '글 · 댓글 · 후기 중 한 번', progress: null, href: WAY_HREF.post }),
      withLog({ key: 'rank', label: `주간 랭킹 TOP ${RANK_TOP_N}`, amount: SPARK_RANK_TOP, done: false, faded: false, status: rankLine(weekRank), short: weekRank == null ? `TOP ${RANK_TOP_N} 안에 들면` : `지금 ${weekRank}위`, progress: null, href: WAY_HREF.rank }),
    ],
  };
}

/** 포인트 칸: 이번 주 포인트 · 순위 · TOP 3 까지 (thirdPoints = 3위 포인트 · 동점이면 내가 뒤라서 1 더) · ways = 이번 주 사유별 포인트 (GET /me/points) */
export function pointOverview({
  points,
  rank,
  thirdPoints,
  ways = null,
}: {
  points: number;
  rank: number | null;
  thirdPoints: number | null;
  ways?: Partial<Record<PointReason, number>> | null;
}): PointOverview {
  const week = (r: PointReason) => (ways ? (ways[r] ?? 0) : null);
  const inTop = rank != null && rank <= RANK_TOP_N;
  const toTop = inTop || thirdPoints == null ? null : Math.max(1, thirdPoints - points + 1);
  const status = rank == null ? '이번 주 아직 포인트가 없어요' : inTop ? `지금 ${rank}위 · TOP ${RANK_TOP_N} 안이에요` : `지금 ${rank}위${toTop ? ` · TOP ${RANK_TOP_N}까지 ${toTop.toLocaleString()}P` : ''}`;
  return {
    points,
    rank,
    toTop,
    status,
    ways: [
      { key: 'step', label: '학습', value: '단계마다 +P', href: '/home?go=study', week: week('STEP_COMPLETE') },
      { key: 'attend', label: '출석', value: `+${ATTEND_POINTS}P`, href: '/home?go=attend', week: week('SESSION_ATTEND') },
      { key: 'speed', label: '빠른 답', value: '시간 안에 맞히면 더', href: '/home?go=study', week: week('QUICK_ANSWER_BONUS') },
    ],
    resetNote: '매주 월요일 새로 시작해요',
  };
}

/** 막대 칸 비율: TOP 3 까지 남은 만큼 (이미 TOP 3 면 꽉 · 모르면 null) */
export function topRatio(p: Pick<PointOverview, 'points' | 'rank' | 'toTop'>) {
  if (p.rank != null && p.rank <= RANK_TOP_N) return 1;
  if (p.toTop == null) return null;
  return p.points / (p.points + p.toTop);
}

const gotDay = (at: number) => {
  const d = new Date(at);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 받음`;
};

/** 아이템 이름 (서버 카탈로그 → 없으면 키) · 배경은 'bg:' 키 */
export const rewardItemName = (key: string) => (key.startsWith('bg:') ? (avBgs().find((b) => b.id === key.slice(3))?.name ?? key.slice(3)) : (avItem(key)?.name ?? key));

/** 진행 중 보상의 '하러 가기' 버튼 (사용자 요청 2026-12-04 · 자세히 보기 창에서 바로 모으러 가요) */
function goAction(r: RewardStatus['rule']): RewardDetail['action'] {
  if (r.type === 'WEEKLY_RANK_TOP' || r.type === 'BRANCH_LEAGUE_WIN') return { label: '학습하러 가기', href: '/home?go=study' };
  if (r.act === '출석하면' || r.unit === '일') return { label: '출석하러 가기', href: '/home?go=attend' };
  return { label: '학습하러 가기', href: '/home?go=study' };
}

/**
 * 주간 랭킹 보상의 TOP n 진행 — n 은 서버 기준 숫자. 'n 까지 몇 P' 는 3위 점수(마이 BFF podium)만 알아서 n = 3 일 때만 셀 수 있어요.
 * 다른 n 이면 순위만 보여요 (안이면 막대 꽉 · 밖이면 막대 없음).
 */
function topOf(r: RewardStatus['rule'], p: PointOverview) {
  const n = rewardTopN(r);
  const inTop = p.rank != null && p.rank <= n;
  if (n === RANK_TOP_N) return { n, inTop, toTop: inTop ? null : p.toTop, ratio: topRatio(p) };
  return { n, inTop, toTop: null, ratio: inTop ? 1 : null };
}

/** 자세히 보기 창 값: 상태 한 줄 · 조건(기간) · 진행 · 아이템 · 버튼 */
export function rewardDetail(s: RewardStatus, p: PointOverview): RewardDetail {
  const r = s.rule;
  const status: RewardDetail['status'] =
    s.phase === 'got' ? { text: s.gotLabel ?? '받았어요', tone: 'purple' } : s.phase === 'ended' ? { text: '기간 끝남', tone: 'mute' } : s.startsOn ? { text: `${s.startsOn}부터 세어요`, tone: 'mute' } : { text: '진행 중', tone: 'ink' };
  const open = s.phase === 'open';

  let progress: RewardProgress | null = null;
  if (s.bar) {
    // 다음 칸은 진행 중 · 기간이 시작됐을 때만 (cur 다음 칸)
    const nextN = open && !s.startsOn && s.cur < s.need ? s.cur + 1 : 0;
    const line = open ? [s.note, s.startsOn ? null : s.timeLeft].filter(Boolean).join(' · ') : null;
    progress = { kind: 'count', boxes: Array.from({ length: s.need }, (_, i) => ({ n: i + 1, done: i < s.cur, next: i + 1 === nextN })), unit: r.unit, line: line || null };
  } else if (r.type === 'WEEKLY_RANK_TOP' && open) {
    const t = topOf(r, p);
    const inTop = t.inTop;
    const toTop = t.toTop != null ? ` · TOP ${t.n}까지 ${t.toTop.toLocaleString()}P` : '';
    // 순위가 아직 없어도 3위 점수를 알면 TOP 3 까지 포인트 (카드의 '361P 더' 와 같은 값)
    const line = p.rank == null ? (t.toTop != null ? `이번 주 TOP ${t.n}까지 ${t.toTop.toLocaleString()}P` : `이번 주 TOP ${t.n} 안에 들면 받아요`) : inTop ? `이번 주 지금 ${p.rank}위 · 이대로면 월요일에 받아요` : `이번 주 지금 ${p.rank}위${toTop}`;
    progress = { kind: 'rank', line, ratio: t.ratio };
  }

  // 받은 보상 = 입어 보기 · 진행 중 = 그 보상을 모으러 가는 곳 (출석 = 홈 출석 시트, 순위 · 대항전 = 스터디 맵에서 포인트 쌓기)
  const action = s.phase === 'got' ? { label: '입어 보기', href: `/me/customize?try=${r.id}` } : open ? goAction(r) : null;
  return {
    status,
    condition: r.window ? `${r.rule} · ${r.window}` : r.rule,
    progress,
    items: r.items.map((key) => ({ key, name: rewardItemName(key), bg: key.startsWith('bg:') })),
    action,
  };
}

/** 보상 카드 한 장: 색 · 막대 · 아래 한 줄 (왕관은 이번 주 순위 · TOP 3 까지 포인트로) */
export function rewardSticker(s: RewardStatus, p: PointOverview): RewardSticker {
  const lit = s.phase === 'got' || (s.phase === 'open' && !s.startsOn);
  return { ...stickerFace(s, p), lit, detail: rewardDetail(s, p) };
}

function stickerFace(s: RewardStatus, p: PointOverview): Omit<RewardSticker, 'detail' | 'lit'> {
  const r = s.rule;
  if (s.phase === 'got') return { s, bar: null, line: { text: gotDay(s.gotAt ?? 0), tone: 'mute' } };
  if (s.phase === 'ended') return { s, bar: null, line: { text: '기간 끝남', tone: 'mute' } };
  if (r.type === 'WEEKLY_RANK_TOP' && !s.bar) {
    const t = topOf(r, p);
    return {
      s,
      bar: p.rank != null && t.ratio != null ? { ratio: t.ratio, label: `${p.rank}위`, tone: 'purple' } : null,
      line: t.inTop ? { text: `TOP ${t.n} 안이에요`, tone: 'purple' } : t.toTop != null ? { text: `${t.toTop.toLocaleString()}P 더`, tone: 'purple' } : null,
    };
  }
  // 셀 값이 없는 보상(금메달)도 받는 법 한 줄은 보여요 — 빈 카드처럼 보였어요 (2026-12-04)
  if (!s.bar) return { s, bar: null, line: r.type === 'BRANCH_LEAGUE_WIN' ? { text: leagueLine(r), tone: 'purple' } : null };
  const left = s.need - s.cur;
  const days = s.daysLeft == null ? null : s.daysLeft <= 1 ? '오늘 마감' : `${s.daysLeft}일 남음`;
  const text = s.startsOn ? `${s.startsOn}부터 세어요` : left > 0 ? [`${left}${r.unit} 더`, days].filter(Boolean).join(' · ') : '다 채웠어요';
  return { s, bar: { ratio: s.ratio, label: `${s.cur}/${s.need}`, tone: 'ink' }, line: { text, tone: 'rose' } };
}

/** 카드 줄 순서: 진행 중 → 받음(최근 것 먼저) → 기간 끝남 */
export const rewardStickers = (r: RewardSections, p: PointOverview) => [...r.open, ...r.got, ...r.ended].map((s) => rewardSticker(s, p));

/** 내 리워드 화면 훅 */
export function useRewardsOverview(): RewardsOverview {
  const now = nowDate();
  const balance = useMySparks().data?.balance ?? null;
  const events = useSparkEvents();
  const study = useStudyToday();
  const page = useMyPage().data;
  const mePoints = useMe((s) => s.weekPoints);
  const rewards = useRewardStatus();
  const rank = page?.ranking.myRank ?? null;
  const ways = useWeekPointWays();
  const points = pointOverview({ points: page?.ranking.myPoints ?? mePoints, rank, thirdPoints: page?.ranking.podium[RANK_TOP_N - 1]?.pt ?? null, ways });
  return {
    sparks: sparkOverview({ balance, events, now, todayDone: study.done, streak: study.streak, weekRank: rank }),
    points,
    rewards,
    stickers: rewardStickers(rewards, points),
  };
}
