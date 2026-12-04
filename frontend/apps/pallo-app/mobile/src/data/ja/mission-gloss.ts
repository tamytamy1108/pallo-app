/**
 * 일본어 미션 익히기 카드 아래 작은 뜻 (사용자 요청 2026-12-03 · 일본어만).
 * 열쇠 = 카드 글자에서 문장부호를 뺀 것 (lib/words jaTiles 가 나눈 조각). 없는 카드는 뜻 없이 보여요.
 */
import GLOSS from './mission-gloss.json';

const PUNCT = /[。、！？!?…」』）)「『（(]/g;
const TABLE: Record<string, string> = GLOSS;

/** 카드 한 장의 뜻 (없으면 undefined) */
export const jaGloss = (card: string): string | undefined => TABLE[card.replace(PUNCT, '')];
