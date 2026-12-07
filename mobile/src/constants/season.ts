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

/** 새해 맵 색 — 붉은 양의 해 노을 하늘 (라벤더 → 장밋빛 → 금빛) · 흰 물방울 점 · 눈 덮인 언덕 · 진한 테두리 선 (글자는 다른 계절처럼 진한 색) */
export const NEWYEAR = {
  bg: '#F3B3B8',
  top: '#B3A6E6',
  mid: '#F3B3B8',
  bottom: '#FFD59E',
  hill: '#F4F8FF',
  // 눈 언덕 아래쪽 옅은 푸른 그늘
  snowShade: '#E1EAF7',
  // 붉은 양 털 (고깔모자 · 목도리 빨강과 구별되게 조금 더 주홍빛)
  wool: '#F0645A',
  woolCurl: '#F89A8E',
  ink: '#1E1A2B',
  paper: '#FFFDF7',
  red: '#E5414B',
  orange: '#FFB020',
  green: '#3FA65A',
  blue: '#5B8FE0',
  // 장식 색 (보라)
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
