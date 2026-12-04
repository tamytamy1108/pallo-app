/**
 * 홈 스터디 맵의 계절 (프로토타입 seasonOf 와 같아요) — 휴대폰 날짜로 정해요 (서버 설정 없이 날짜가 바뀌면 저절로).
 * 11월 22일 ~ 12월 31일은 크리스마스 맵, 1월 1일 ~ 31일은 새해 맵, 2월은 겨울.
 */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter' | 'xmas' | 'newyear';

/** 계절 장식(season-deco) 대신 따로 그리는 특별 계절 (크리스마스 · 새해) */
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

/** 새해 맵 색 — 쨍한 핫핑크 파티: 흰 물방울 점 · 진한 테두리 선 (글자는 다른 계절처럼 진한 색) */
export const NEWYEAR = {
  bg: '#FF8FC0',
  top: '#FF8FC0',
  mid: '#FF80B8',
  bottom: '#FF6FAD',
  hill: '#FF4D94',
  ink: '#1E1A2B',
  paper: '#FFFDF7',
  red: '#E5414B',
  orange: '#FFB020',
  green: '#3FA65A',
  blue: '#5B8FE0',
  // 핑크 바탕에 묻히지 않게 장식은 분홍 대신 보라
  purple: '#8B6CFF',
  gold: '#FFC93C',
};

/** 어두운 바탕을 까는 계절 (지금은 크리스마스만) — 카드 바탕 · 글자 그림자 · 밝은 글자 */
export const DARK_THEME: Partial<Record<Season, { bg: string; top: string; cream: string }>> = { xmas: XMAS };

/** 십이지 (띠) — 2027 정미년 = 양 (자 · 축 · 인 · 묘 · 진 · 사 · 오 · 미 · 신 · 유 · 술 · 해) */
export const ZODIAC = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'sheep', 'monkey', 'rooster', 'dog', 'pig'] as const;
export type Zodiac = (typeof ZODIAC)[number];
/** 그해의 띠 (서기 4년 = 쥐띠 기준). 엄밀히는 설날부터 바뀌지만 새해 맵(1월)은 그해 띠로 */
export const zodiacOf = (year: number): Zodiac => ZODIAC[(((year - 4) % 12) + 12) % 12];
