import { isSpecialSeason, seasonOf, zodiacOf } from '@/constants/season';

const on = (m: number, d: number) => seasonOf(new Date(2026, m - 1, d, 12));

describe('홈 스터디 맵 계절 (휴대폰 날짜)', () => {
  it.each([
    [11, 21, 'autumn'],
    [11, 22, 'xmas'],
    [12, 31, 'xmas'],
    [1, 1, 'newyear'],
    [1, 31, 'newyear'],
    [2, 1, 'winter'],
    [3, 1, 'spring'],
    [6, 1, 'summer'],
    [9, 1, 'autumn'],
  ])('%i월 %i일 → %s', (m, d, want) => expect(on(m, d)).toBe(want));

  it('12월 31일 밤 → 1월 1일 0시가 지나면 바로 새해 맵', () => {
    expect(seasonOf(new Date(2026, 11, 31, 23, 59, 59))).toBe('xmas');
    expect(seasonOf(new Date(2027, 0, 1, 0, 0, 1))).toBe('newyear');
  });

  it('크리스마스 · 새해만 특별 계절 (계절 장식 대신 따로 그려요)', () => {
    expect(isSpecialSeason('xmas')).toBe(true);
    expect(isSpecialSeason('newyear')).toBe(true);
    expect(isSpecialSeason('winter')).toBe(false);
  });

  it('띠: 2027 정미년 = 양 · 2026 병오년 = 말 · 2024 = 용', () => {
    expect(zodiacOf(2027)).toBe('sheep');
    expect(zodiacOf(2026)).toBe('horse');
    expect(zodiacOf(2024)).toBe('dragon');
  });
});
