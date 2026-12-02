import { repeatDates } from '../repeat-dates';

describe('repeatDates', () => {
  // 2026-12-01 은 화요일
  it('매주 화 · 목 · 일 4번 → 12개, 날짜순', () => {
    const out = repeatDates('2026-12-01', 'weekly', [2, 4, 0], 4);
    expect(out).toHaveLength(12);
    expect(out.slice(0, 4)).toEqual(['2026-12-01', '2026-12-03', '2026-12-06', '2026-12-08']);
    expect(out[11]).toBe('2026-12-27');
  });

  it('매주 6번 · 주 3일 → 18개', () => {
    expect(repeatDates('2026-12-01', 'weekly', [2, 4, 0], 6)).toHaveLength(18);
  });

  it('격주 화요일 3번 → 2주 간격', () => {
    expect(repeatDates('2026-12-01', 'biweekly', [2], 3)).toEqual(['2026-12-01', '2026-12-15', '2026-12-29']);
  });

  it('매월 31일 → 없는 달은 마지막 날', () => {
    expect(repeatDates('2027-01-31', 'monthly', [], 3)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('시작 날짜 요일을 안 골랐으면 그날은 빠지고, 달이 넘어가도 이어서 세요', () => {
    expect(repeatDates('2026-12-29', 'weekly', [3], 2)).toEqual(['2026-12-30', '2027-01-06']);
  });

  it('요일이나 횟수가 없으면 빈 목록', () => {
    expect(repeatDates('2026-12-01', 'weekly', [], 4)).toEqual([]);
    expect(repeatDates('2026-12-01', 'monthly', [], 0)).toEqual([]);
  });
});
