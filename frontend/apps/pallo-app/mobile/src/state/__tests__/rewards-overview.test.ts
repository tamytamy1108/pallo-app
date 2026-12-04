/**
 * 내 리워드 화면 값 (state/rewards-overview): 스파크 모으는 방법마다 상태 · 이번 주 받은 스파크 · 포인트 순위 줄. 실행: npm test
 */
import { SPARK_GOAL } from '@/data/home';
import { SPARK_ATTEND, SPARK_FIRST_POST, SPARK_MEET, SPARK_RANK_TOP, SPARK_STREAK } from '@/data/my';
import type { RewardEvent } from '@/state/ledger';
import { isRewardTab, pointOverview, sparkOverview } from '@/state/rewards-overview';

// 2026-12-04 (금) · 이번 주 월요일 = 12-01
const now = new Date(2026, 11, 4, 15, 0);
const at = (d: number) => new Date(2026, 11, d, 10).getTime();
const ev = (id: string, type: RewardEvent['type'], amount: number, day: number): RewardEvent => ({ id, type, currency: 'sparks', amount, at: at(day) });
const base = { balance: 200, events: [] as RewardEvent[], now, todayDone: 0, streak: 0, weekRank: null };

describe('sparkOverview', () => {
  it('규칙 값은 data 그대로 (+10 · +100 · +50 · +40 · +20 · +150)', () => {
    expect(sparkOverview(base).ways.map((w) => w.amount)).toEqual([SPARK_GOAL, SPARK_STREAK, SPARK_ATTEND, SPARK_MEET, SPARK_FIRST_POST, SPARK_RANK_TOP]);
  });

  it('이번 주 받은 스파크: 월요일부터만 · 쓴 것(-)은 빼요', () => {
    const events = [ev('attend:a', 'attend', 50, 2), ev('meet:m', 'meet', 40, 3), ev('attend:old', 'attend', 50, 29 - 30), { ...ev('shop', 'shop', -300, 3) }];
    const s = sparkOverview({ ...base, events });
    expect(s.weekEarned).toBe(90);
    expect(s.ways.find((w) => w.key === 'attend')?.status).toBe('이번 주 1번 받았어요');
    expect(s.ways.find((w) => w.key === 'meet')?.status).toBe('이번 주 1번 받았어요');
  });

  it('오늘 목표: 1/2개 → 받으면 오늘 받았어요', () => {
    expect(sparkOverview({ ...base, todayDone: 1 }).ways[0]).toMatchObject({ status: '오늘 1/2개', done: false, progress: { cur: 1, need: 2 } });
    const got = sparkOverview({ ...base, todayDone: 2, events: [ev('goal:2026-12-04', 'goal', SPARK_GOAL, 4)] });
    expect(got.ways[0]).toMatchObject({ status: '오늘 받았어요', done: true });
  });

  it('7일 연속: 다음 7일까지 센 날 · 오늘 받았으면 7/7', () => {
    expect(sparkOverview({ ...base, streak: 10 }).ways[1]).toMatchObject({ status: '연속 10일 · 4일 더', progress: { cur: 3, need: 7 } });
    expect(sparkOverview({ ...base, streak: 7, events: [ev('streak:2026-12-04', 'streak', SPARK_STREAK, 4)] }).ways[1]).toMatchObject({ status: '오늘 받았어요', progress: { cur: 7, need: 7 } });
  });

  it('첫 글 · 첫 인사는 한 번', () => {
    expect(sparkOverview(base).ways[4].status).toBe('한 번 받아요');
    expect(sparkOverview({ ...base, events: [ev('first-post', 'post', SPARK_FIRST_POST, 20 - 30)] }).ways[4]).toMatchObject({ status: '받았어요', done: true });
  });
});

describe('pointOverview', () => {
  it('포인트 없으면 순위 없음', () => {
    expect(pointOverview({ points: 0, rank: null, thirdPoints: 360 })).toMatchObject({ rank: null, toTop: 361, status: '이번 주 아직 포인트가 없어요' });
  });
  it('TOP 3 밖이면 3위보다 1P 더 (동점이면 내가 뒤)', () => {
    expect(pointOverview({ points: 300, rank: 5, thirdPoints: 360 })).toMatchObject({ toTop: 61, status: '지금 5위 · TOP 3까지 61P' });
  });
  it('TOP 3 안이면 남은 점수 없음', () => {
    expect(pointOverview({ points: 400, rank: 2, thirdPoints: 360 })).toMatchObject({ toTop: null, status: '지금 2위 · TOP 3 안이에요' });
  });
  it('매주 월요일 새로 시작', () => {
    expect(pointOverview({ points: 0, rank: null, thirdPoints: null }).resetNote).toBe('매주 월요일 새로 시작해요');
  });
});

describe('isRewardTab', () => {
  it('?tab= 값 셋만', () => {
    expect(isRewardTab('sparks')).toBe(true);
    expect(isRewardTab('points')).toBe(true);
    expect(isRewardTab('rewards')).toBe(true);
    expect(isRewardTab('x')).toBe(false);
    expect(isRewardTab(undefined)).toBe(false);
  });
});
