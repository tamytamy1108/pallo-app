/**
 * 주간 랭킹 TOP 3 정산 (state/weekly-rank · 가짜 서버). 실행: npm test
 * 예시 멤버 이번 주 점수: Mina 420 · Jun 395 · Sora 360 · Hyun 310 …
 */
import { getOwned } from '@/state/avatar';
import { listRewards, resetLedger } from '@/state/ledger';
import { getMe, updateMe } from '@/state/me';
import { resetRewards } from '@/state/rewards';
import { settleLastWeek, weekPlaceOf } from '@/state/weekly-rank';

beforeEach(() => {
  resetLedger();
  resetRewards();
  updateMe({ sparks: 0, lastWeek: undefined });
});

describe('weekPlaceOf', () => {
  it('랭킹 화면과 같은 순위 (동점이면 내가 뒤)', () => {
    expect(weekPlaceOf(500)).toBe(1);
    expect(weekPlaceOf(400)).toBe(2);
    expect(weekPlaceOf(360)).toBe(4);
    expect(weekPlaceOf(361)).toBe(3);
  });
});

describe('settleLastWeek', () => {
  it('TOP 3 면 +150 · 처음이면 황금 왕관', () => {
    updateMe({ lastWeek: { wk: '2026-11-23', points: 400 } });
    expect(settleLastWeek()).toBe(2);
    expect(getMe().sparks).toBe(150);
    expect(getOwned()).toContain('h-crown');
    expect(listRewards('sparks').map((e) => e.id)).toEqual(['rank:2026-11-23']);
  });

  it('같은 주는 한 번만', () => {
    updateMe({ lastWeek: { wk: '2026-11-23', points: 400 } });
    settleLastWeek();
    expect(settleLastWeek()).toBe(0);
    expect(getMe().sparks).toBe(150);
  });

  it('다음 주에 또 TOP 3 면 스파크만 또', () => {
    updateMe({ lastWeek: { wk: '2026-11-23', points: 450 } });
    settleLastWeek();
    updateMe({ lastWeek: { wk: '2026-11-30', points: 450 } });
    expect(settleLastWeek()).toBe(1);
    expect(getMe().sparks).toBe(300);
  });

  it('4위 아래 · 기록 없음 · 0점이면 없어요', () => {
    expect(settleLastWeek()).toBe(0);
    updateMe({ lastWeek: { wk: '2026-11-23', points: 300 } });
    expect(settleLastWeek()).toBe(0);
    updateMe({ lastWeek: { wk: '2026-11-16', points: 0 } });
    expect(settleLastWeek()).toBe(0);
    expect(getMe().sparks).toBe(0);
  });
});
