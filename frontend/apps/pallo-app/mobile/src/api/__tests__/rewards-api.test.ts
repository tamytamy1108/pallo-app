/**
 * 보상 아이템 서버 응답 → 보상 장부 (api/rewards toRewardRule · api/use-rewards serverBook). 실행: npm test
 */
import type { MyReward } from '@/api/rewards';
import { toRewardRule } from '@/api/rewards';
import { studyTodayOf } from '@/api/use-reward-ledgers';
import { serverBook } from '@/api/use-rewards';
import { rewardStatusOf } from '@/state/reward-status';

const row = (over: Partial<MyReward>): MyReward => ({
  code: 'santa',
  name: '산타 세트',
  description: '12월 출석 7일',
  conditionType: 'ATTENDANCE_DAYS',
  threshold: 7,
  times: 1,
  startsOn: '2026-12-01',
  endsOn: '2026-12-31',
  items: ['h-santa', 'bg:snow'],
  progress: 4,
  need: 7,
  grantedAt: null,
  seen: false,
  phase: 'OPEN',
  daysLeft: 26,
  ...over,
});

describe('toRewardRule', () => {
  it('기간 출석: 단위 일 · 기간 한 줄 · 출석하면', () => {
    expect(toRewardRule(row({}))).toMatchObject({ id: 'santa', type: 'ATTENDANCE_DAYS', need: 7, unit: '일', window: '12.1 ~ 12.31', from: '2026-12-01', to: '2026-12-31', act: '출석하면', rule: '12월 출석 7일' });
  });
  it('주간 랭킹 · 지점 대항전: 기간 없음 · 단위 번', () => {
    const crown = toRewardRule(row({ code: 'crown', conditionType: 'WEEKLY_RANK_TOP', startsOn: null, endsOn: null, need: 1 }));
    expect(crown).toMatchObject({ unit: '번', window: undefined, act: undefined });
    expect(toRewardRule(row({ code: 'medal', conditionType: 'BRANCH_LEAGUE_WIN', threshold: 1, startsOn: null, endsOn: null, need: 1 }))).toMatchObject({ unit: '번', threshold: 1, window: undefined });
  });
});

describe('serverBook', () => {
  it('진행 · 받은 때 · 아직 안 본 보상 하나 · 아이템으로 보상 찾기', () => {
    const book = serverBook([
      row({}),
      row({ code: 'crown', conditionType: 'WEEKLY_RANK_TOP', items: ['h-crown'], progress: 1, need: 1, grantedAt: '2026-12-07T00:30:00+09:00', seen: true }),
      row({ code: 'medal', conditionType: 'BRANCH_LEAGUE_WIN', items: ['a-medal'], progress: 1, need: 1, grantedAt: '2026-12-01T00:30:00+09:00', seen: false }),
    ]);
    expect(book.rules.map((r) => r.id)).toEqual(['santa', 'crown', 'medal']);
    expect(book.progress).toEqual({ santa: 4, crown: 1, medal: 1 });
    expect(Object.keys(book.got)).toEqual(['crown', 'medal']);
    expect(book.got.crown).toBe(Date.parse('2026-12-07T00:30:00+09:00'));
    expect(book.unseen).toBe('medal');
    expect(book.ofItem('bg:snow')?.id).toBe('santa');
    expect(book.byId.crown.items).toEqual(['h-crown']);
  });
  it('받은 게 다 본 것이면 띄울 보상 없음', () => {
    expect(serverBook([row({ grantedAt: '2026-12-08T00:30:00+09:00', seen: true })]).unseen).toBeNull();
  });
});

describe('상태 · 남은 날은 서버 값', () => {
  // 기기 날짜는 12월 20일인데 서버가 정한 값이 이겨요 (기기 시계가 틀려도 같은 화면)
  const now = new Date(2026, 11, 20, 9);
  const at = (over: Partial<MyReward>) => rewardStatusOf(toRewardRule(row(over)), { progress: { santa: 4 }, got: {}, now, weekRank: null });
  it('OPEN: 서버 남은 날 그대로', () => {
    expect(at({ daysLeft: 3 })).toMatchObject({ phase: 'open', daysLeft: 3, timeLeft: '남은 기간 3일', note: '3일 더 출석하면 받아요' });
    expect(at({ daysLeft: 1 }).timeLeft).toBe('오늘 마감');
  });
  it('ENDED: 기기 날짜가 기간 안이어도 끝남', () => {
    expect(at({ phase: 'ENDED', daysLeft: null })).toMatchObject({ phase: 'ended', note: '기간이 끝났어요', timeLeft: null });
  });
  it('UPCOMING: 시작일부터 세어요 · 남은 날 없음', () => {
    expect(at({ phase: 'UPCOMING', daysLeft: null })).toMatchObject({ phase: 'open', note: '12.1부터 세어요', startsOn: '12.1', daysLeft: null, timeLeft: null });
  });
  it('기간 없는 보상: 남은 기간 줄 없음', () => {
    expect(at({ code: 'crown', conditionType: 'WEEKLY_RANK_TOP', startsOn: null, endsOn: null, need: 1, daysLeft: null })).toMatchObject({ phase: 'open', daysLeft: null, timeLeft: null });
  });
});

describe('studyTodayOf — 서버가 센 오늘 학습', () => {
  const s = (date: string, done: number, streak: number) => ({ date, done, goal: 2, streak });
  it('오늘 값이면 그대로', () => {
    expect(studyTodayOf(s('2026-12-06', 1, 4), '2026-12-06')).toEqual({ done: 1, streak: 4 });
  });
  it('자정이 지났으면 오늘 0개 · 어제 공부했으면 연속은 남아요', () => {
    expect(studyTodayOf(s('2026-12-05', 2, 4), '2026-12-06')).toEqual({ done: 0, streak: 4 });
  });
  it('어제 안 했거나 더 오래됐으면 연속 0', () => {
    expect(studyTodayOf(s('2026-12-05', 0, 3), '2026-12-06')).toEqual({ done: 0, streak: 0 });
    expect(studyTodayOf(s('2026-12-03', 2, 5), '2026-12-06')).toEqual({ done: 0, streak: 0 });
  });
  it('달이 바뀌는 자정', () => {
    expect(studyTodayOf(s('2026-11-30', 1, 2), '2026-12-01')).toEqual({ done: 0, streak: 2 });
  });
});

