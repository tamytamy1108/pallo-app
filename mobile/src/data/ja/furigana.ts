/**
 * 요미가나 붙이기 — 교재 문장(어절 띄어쓰기)과 읽기(같은 띄어쓰기)를 짝지어 한자 부분에만 '漢字《かんじ》' 를 달아요.
 * 화면은 PText 가 한자 위에 작은 읽기로 그리고, 읽어 주기 · 채점은 표시를 빼고 써요.
 * 앞뒤로 겹치는 가나(送り仮名 · 조사)는 빼고 한자 덩어리에만: 旅行している《りょこうしている》 → 旅行《りょこう》している
 */
import type { JaLine, JaWord } from './types';

const KANJI = /[㐀-鿿々]/;
const KANA = /[぀-ヿ。、！？!?・ー]/;

/** 한 어절에 읽기 달기 (한자가 없거나 읽기가 같으면 그대로) */
export function rubyToken(tok: string, yomi: string) {
  if (!KANJI.test(tok) || !yomi || yomi === tok) return tok;
  let a = 0;
  while (a < tok.length && a < yomi.length && tok[a] === yomi[a] && KANA.test(tok[a])) a++;
  let b = 0;
  while (b < tok.length - a && b < yomi.length - a && tok[tok.length - 1 - b] === yomi[yomi.length - 1 - b] && KANA.test(tok[tok.length - 1 - b])) b++;
  const base = tok.slice(a, tok.length - b);
  const read = yomi.slice(a, yomi.length - b);
  if (!base || !read) return tok;
  return `${tok.slice(0, a)}${base}《${read}》${tok.slice(tok.length - b)}`;
}

/** 문장에 읽기 달기 — 어절 수가 다르면 달지 않아요 (엇갈려 붙으면 더 헷갈려요) */
export function ruby(ja: string, yomi: string) {
  if (!yomi || !KANJI.test(ja)) return ja;
  const t = ja.trim().split(/\s+/);
  const y = yomi.trim().split(/\s+/);
  if (t.length !== y.length) return y.length === 1 && t.length === 1 ? rubyToken(t[0], y[0]) : ja;
  return t.map((w, i) => rubyToken(w, y[i])).join(' ');
}

export const rubyLine = ([ja, yomi]: JaLine) => ruby(ja, yomi);
export const rubyWord = ([w, yomi]: JaWord) => ruby(w, yomi);
