import { isoDay, isoDayAfter } from '@/lib/dates';

describe('날짜 문자열 (lib/dates)', () => {
  it('기기 날짜를 YYYY-MM-DD 로 (KST 새벽에도 하루 밀리지 않아요)', () => {
    expect(isoDay(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
    expect(isoDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
  it('n일 뒤 · 지난 날 · 달 · 해 넘김', () => {
    const from = new Date(2026, 11, 30, 12, 0);
    expect(isoDayAfter(0, from)).toBe('2026-12-30');
    expect(isoDayAfter(2, from)).toBe('2027-01-01');
    expect(isoDayAfter(-30, from)).toBe('2026-11-30');
  });
});
