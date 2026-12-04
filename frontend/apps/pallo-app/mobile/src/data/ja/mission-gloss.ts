/**
 * 일본어 미션 익히기 카드 아래 작은 뜻 (사용자 요청 2026-12-03 · 일본어만).
 * 열쇠 = 카드 글자에서 문장부호를 뺀 것 (lib/words jaTiles 가 나눈 조각). 없는 카드는 뜻 없이 보여요.
 */
import GLOSS from './mission-gloss.json';

const PUNCT = /[。、！？!?…」』）)「『（(]/g;
const TABLE: Record<string, string> = GLOSS;

/**
 * 같은 카드라도 문장에 따라 뜻이 달라요 — [카드, 문장에 든 말, 이 문장에서의 뜻] (콘텐츠 검토 2026-12-04).
 * 迷って: 디저트 고를 때는 '고민하고' (표 그대로) · 길에서는 '헤매'.
 */
const IN_SENTENCE: [card: string, inSentence: string, ko: string][] = [
  ['迷って', '道に 迷って', '헤매 (길을 잃어)'],
  ['出しますか', 'ゴミ', '내놔요?'],
  ['どうぞ', 'どうぞ よろしく', '부디 (잘)'],
];

/** 카드 한 장의 뜻 (없으면 undefined) — sentence 를 주면 그 문장 속 뜻이 먼저예요 */
export const jaGloss = (card: string, sentence?: string): string | undefined => {
  const key = card.replace(PUNCT, '');
  const own = sentence ? IN_SENTENCE.find(([c, inS]) => c === key && sentence.includes(inS)) : undefined;
  return own?.[2] ?? TABLE[key];
};
