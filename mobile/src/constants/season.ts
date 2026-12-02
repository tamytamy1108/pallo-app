/**
 * 홈 스터디 맵의 계절 (프로토타입 seasonOf 와 같아요) — 휴대폰 날짜로 정해요 (서버 설정 없이 날짜가 바뀌면 저절로).
 * 11월 22일 ~ 12월 31일은 크리스마스 맵, 1월 1일 ~ 31일은 새해 맵, 2월은 겨울.
 */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter' | 'xmas' | 'newyear';

/** 어두운 바탕을 까는 특별 계절 (크리스마스 · 새해) — 글자를 밝게 바꿔요 */
export type SpecialSeason = Extract<Season, 'xmas' | 'newyear'>;
export const isSpecialSeason = (s: Season): s is SpecialSeason => s === 'xmas' || s === 'newyear';

export function seasonOf(d: Date = new Date()): Season {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  if (m === 12 || (m === 11 && day >= 22)) return 'xmas';
  if (m === 1) return 'newyear';
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

/** 크리스마스 맵 색 */
export const XMAS = {
  bg: '#1B4A3A',
  top: '#143A2F',
  mid: '#1D5440',
  bottom: '#236048',
  cream: '#FFF8E8',
  paper: '#FFFDF7',
  red: '#E5414B',
  green: '#3FA65A',
  gold: '#FFD23F',
};

/** 새해 맵 색 — 남색 새벽 하늘이 아래로 갈수록 해 뜨는 빛으로 */
export const NEWYEAR = {
  bg: '#1F2A5C',
  top: '#161F48',
  mid: '#2A3570',
  bottom: '#6A4E86',
  cream: '#FFF8E8',
  paper: '#FFFDF7',
  red: '#E5414B',
  gold: '#FFD23F',
  sun: '#FF8A4C',
};

/** 특별 계절의 카드 색 (바탕 · 글자 그림자 · 밝은 글자) */
export const SPECIAL_THEME: Record<SpecialSeason, { bg: string; top: string; cream: string }> = { xmas: XMAS, newyear: NEWYEAR };
