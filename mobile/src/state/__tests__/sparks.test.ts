/**
 * 스파크 규칙 (state/sparks · 가짜 서버). 실행: npm test
 */
import { approveMyAsk, leaveMeet } from '@/components/meet/meet-store';
import { listRewards, resetLedger } from '@/state/ledger';
import { getMe, updateMe } from '@/state/me';
import { sparkMonthTalk, sparkMeetJoin, sparkMeetLeave, sparkNote, sparkProCheckIn, sparkStreak } from '@/state/sparks';

beforeEach(() => {
  resetLedger();
  updateMe({ sparks: 0 });
});

describe('번개 · 정기 모임 참여 +40', () => {
  it('모임마다 한 번', () => {
    expect(sparkMeetJoin('m1')).toBe(40);
    expect(sparkMeetJoin('m1')).toBe(0);
    expect(sparkMeetJoin('m2')).toBe(40);
    expect(getMe().sparks).toBe(80);
  });

  it('취소하면 도로 가져가고, 다시 참여하면 또 받아요', () => {
    sparkMeetJoin('m1');
    expect(sparkMeetLeave('m1')).toBe(true);
    expect(getMe().sparks).toBe(0);
    expect(sparkMeetJoin('m1')).toBe(40);
    expect(getMe().sparks).toBe(40);
  });

  it('호스트가 번개 신청을 수락하면 받고, 참여를 취소하면 빠져요', () => {
    approveMyAsk('meet-x');
    expect(getMe().sparks).toBe(40);
    leaveMeet('meet-x');
    expect(getMe().sparks).toBe(0);
  });
});

describe('이달의 소통 +30', () => {
  it('달마다 한 번 — 다음 달엔 또 받아요', () => {
    expect(sparkMonthTalk(new Date(2026, 11, 5))).toBe(30);
    expect(sparkMonthTalk(new Date(2026, 11, 28))).toBe(0);
    expect(sparkMonthTalk(new Date(2027, 0, 2))).toBe(30);
    expect(getMe().sparks).toBe(60);
  });
});

describe('7일 연속 학습 +100', () => {
  it('7의 배수가 된 날만, 그날 한 번', () => {
    expect(sparkStreak(6, '2026-11-29')).toBe(0);
    expect(sparkStreak(7, '2026-11-30')).toBe(100);
    expect(sparkStreak(7, '2026-11-30')).toBe(0);
    expect(sparkStreak(8, '2026-12-01')).toBe(0);
    expect(sparkStreak(14, '2026-12-07')).toBe(100);
    expect(sparkStreak(0, '2026-12-08')).toBe(0);
    expect(getMe().sparks).toBe(200);
  });
});

describe('프로로 참여 +50', () => {
  it('세션마다 한 번', () => {
    expect(sparkProCheckIn('s1', '2026-11-30')).toBe(50);
    expect(sparkProCheckIn('s1', '2026-11-30')).toBe(0);
    expect(listRewards('sparks').map((e) => e.id)).toEqual(['pro-attend:2026-11-30:s1']);
  });
});

describe('토스트 꼬리', () => {
  it('받았을 때만', () => {
    expect(sparkNote(20)).toBe(' · 스파크 +20');
    expect(sparkNote(0)).toBe('');
  });
});
