/**
 * 실서버 모드에선 기기가 포인트 · 스파크 · 주간 랭킹 마감 · 시즌 보상을 주지 않아요 (state/ledger deviceRewards · 2026-12-03).
 * 서버가 모르는 숫자가 앱에 보이지 않게 — 가짜 서버 모드의 지급 규칙은 weekly-rank · sparks 테스트가 맡아요. 실행: npm test
 */
import { getArrivedNotis } from '@/components/home/noti-state';
import { getOwned } from '@/state/avatar';
import { award, awardPoints, awardSparks, deviceRewards, listRewards, revokeReward } from '@/state/ledger';
import { getMe, updateMe } from '@/state/me';
import { grantReward } from '@/state/rewards';
import { settleLastWeek } from '@/state/weekly-rank';

jest.mock('@/api/config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

beforeEach(() => {
  updateMe({ sparks: 10, weekPoints: 20, lastWeek: undefined });
});

it('실서버 모드면 기기 보상이 꺼져 있어요', () => {
  expect(deviceRewards()).toBe(false);
});

it('포인트 · 스파크를 주지 않고 잔액도 그대로예요', () => {
  expect(awardPoints('step:a', 'step', 20)).toBe(false);
  expect(awardSparks('attend:1', 'attend', 50)).toBe(false);
  expect(award({ id: 'shop:1', type: 'shop', currency: 'sparks', amount: -5 })).toBe(false);
  expect(revokeReward('attend:1', 'sparks')).toBe(false);

  expect(getMe().sparks).toBe(10);
  expect(getMe().weekPoints).toBe(20);
  expect(listRewards()).toEqual([]);
});

it('지난주 기기 점수가 TOP 3 이어도 마감하지 않아요 — 스파크 · 왕관 · 알림 없음', () => {
  updateMe({ lastWeek: { wk: '2026-11-23', points: 500 } });

  expect(settleLastWeek()).toBe(0);
  expect(getMe().sparks).toBe(10);
  expect(getOwned()).not.toContain('h-crown');
  expect(getArrivedNotis().some((n) => n.id.startsWith('rank-'))).toBe(false);
});

it('시즌 보상을 기기에서 주지 않아요 — 아이템 · 알림 없음', () => {
  expect(grantReward('crown')).toBe(false);
  expect(getOwned()).not.toContain('h-crown');
  expect(getArrivedNotis().some((n) => n.id === 'reward-crown')).toBe(false);
});
