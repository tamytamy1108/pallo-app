/**
 * 내 보상 화면 값 (state/reward-status): 진행 중 · 받음 · 기간 끝남 · 프로 보상 숨김. 실행: npm test
 */
import { REWARD } from '@/data/rewards';
import { rewardSections, rewardStatusOf, rewardVisible } from '@/state/reward-status';

const dec4 = new Date(2026, 11, 4, 10, 0);
const base = { progress: {}, got: {}, now: dec4, weekRank: null };

describe('rewardStatusOf', () => {
  it('진행 중: 12월 출석 4/7일 · 3일 더 · 남은 기간 28일', () => {
    const s = rewardStatusOf(REWARD.santa, { ...base, progress: { santa: 4 } });
    expect(s.phase).toBe('open');
    expect(s.cur).toBe(4);
    expect(s.bar).toBe(true);
    expect(s.note).toBe('3일 더 출석하면 받아요');
    expect(s.timeLeft).toBe('남은 기간 28일');
    expect(rewardStatusOf(REWARD.santa, { ...base, now: new Date(2026, 11, 31, 22) }).timeLeft).toBe('오늘 마감');
  });

  it('받음: 다 채운 수 · 받은 날', () => {
    const at = new Date(2026, 11, 3, 9).getTime();
    const s = rewardStatusOf(REWARD.santa, { ...base, progress: { santa: 2 }, got: { santa: at } });
    expect(s.phase).toBe('got');
    expect(s.cur).toBe(7);
    expect(s.gotLabel).toBe('12월 3일에 받았어요');
    expect(s.timeLeft).toBeNull();
  });

  it('기간 끝남: 12.31 이 지나고 못 받았으면', () => {
    const s = rewardStatusOf(REWARD.santa, { ...base, progress: { santa: 5 }, now: new Date(2027, 0, 1, 0, 5) });
    expect(s.phase).toBe('ended');
    expect(s.note).toBe('기간이 끝났어요');
    // 기간이 끝나도 받은 건 받음
    expect(rewardStatusOf(REWARD.santa, { ...base, got: { santa: 1 }, now: new Date(2027, 0, 1) }).phase).toBe('got');
  });

  it('시작 전: 진행 중 칸에 몇 일부터 세는지', () => {
    const s = rewardStatusOf(REWARD.santa, { ...base, now: new Date(2026, 10, 20) });
    expect(s.phase).toBe('open');
    expect(s.note).toBe('12.1부터 세어요');
    expect(s.timeLeft).toBeNull();
  });

  it('왕관: 이번 주 순위 한 줄 · 막대 없음', () => {
    expect(rewardStatusOf(REWARD.crown, { ...base, weekRank: 5 }).note).toBe('이번 주 지금 5위 · TOP 3 안에 들면 받아요');
    expect(rewardStatusOf(REWARD.crown, { ...base, weekRank: 2 }).note).toBe('이번 주 지금 2위 · 이대로면 월요일에 받아요');
    expect(rewardStatusOf(REWARD.crown, base).note).toBe('이번 주 TOP 3 안에 들면 받아요');
    expect(rewardStatusOf(REWARD.crown, base).bar).toBe(false);
  });
});

describe('프로 보상 숨김', () => {
  it('출시 전: 프로여도 안 보이고, 이미 받은 것만 보여요', () => {
    expect(rewardVisible(REWARD['pro-badge'], false, true, false)).toBe(false);
    expect(rewardVisible(REWARD['pro-badge'], true, false, false)).toBe(true);
    expect(rewardVisible(REWARD.santa, false, false, false)).toBe(true);
  });
  it('출시 뒤: 프로에게 보여요 · 프로가 아니면 받은 것만', () => {
    expect(rewardVisible(REWARD['pro-badge'], false, true, true)).toBe(true);
    expect(rewardVisible(REWARD['pro-badge'], false, false, true)).toBe(false);
  });
  it('칸 나누기: 출시 전엔 시즌 보상 셋만', () => {
    const at = Date.now();
    const s = rewardSections({ ...base, isPro: true, proLaunched: false, got: { crown: at } });
    expect(s.total).toBe(3);
    expect(s.got.map((x) => x.rule.id)).toEqual(['crown']);
    expect(s.open.map((x) => x.rule.id)).toEqual(['santa', 'medal']);
    expect(s.ended).toEqual([]);
  });
});
