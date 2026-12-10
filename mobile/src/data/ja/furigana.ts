/**
 * 요미가나 붙이기 — 교재 문장(어절 띄어쓰기)과 읽기(같은 띄어쓰기)를 짝지어 한자 부분에만 '漢字《かんじ》' 를 달아요.
 * 화면은 PText 가 한자 위에 작은 읽기로 그리고, 읽어 주기 · 채점은 표시를 빼고 써요.
 * 앞뒤로 겹치는 가나(送り仮名 · 조사)는 빼고 한자 덩어리에만: 旅行している《りょこうしている》 → 旅行《りょこう》している
 */
import type { JaLine, JaWord } from './types';

const KANJI = /[㐀-鿿々]/;
// 괄호(「」『』（）)도 읽기와 같이 붙어 있으면 떼요 — 「酷いね」 의 읽기가 괄호까지 덮었어요 (마지막 점검 2026-12-07)
// 말줄임표(… ‥)도 — 困るけど…《こまるけど…》 처럼 읽기가 뒤 가나까지 덮었어요 (리스닝 룸 점검 2026-12-11)
const KANA = /[぀-ヿ。、！？!?・ー「」『』（）…‥〜~]/;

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

/* ───────────── 난이도별 요미가나 (상황 맵 · 교재) ───────────── */

/**
 * 요미가나 다는 정도 — kana: 히라가나만 + 로마자 · all: 한자마다 · first: 처음 나온 한자만 (같은 한자 낱말이 다시 나오면 빼요) · none: 없음 (교재 고급).
 * 상황 맵은 초급 kana · 중급 all · 고급 first (rubyModeOfTier). 빠진 읽기는 힌트(전구)에서 볼 수 있어요.
 */
export type RubyMode = 'kana' | 'all' | 'first' | 'none';
/**
 * 상황 맵 난이도 레벨 (1 초급 · 2 중급 · 3 고급) → 요미가나 (듀오링고처럼 · 사용자 요청 2026-12-03)
 * 초급: 한자는 히라가나로 · 가타카나 외래어는 그대로 + 글자 위 영어 발음(로마자) · 중급: 가타카나 · 한자 + 요미가나 · 고급: 처음 나온 한자만 요미가나
 */
export const rubyModeOfTier = (lv: number): RubyMode => (lv <= 1 ? 'kana' : lv === 2 ? 'all' : 'first');

/** 요미가나 붙은 낱말의 한자 부분 (처음 나온 한자인지 셀 때 써요) */
const RUBY_PART = /((?:[ァ-ヿ]+)?[㐀-鿿々〆ヶ0-9０-９][^\s\u200b《》]*?)《([^》]+)》/g;
const KANJI_TAIL = /[㐀-鿿々〆ヶ0-9０-９]+$/;
const baseOf = (b: string) => b.match(KANJI_TAIL)?.[0] ?? b;

/**
 * 중급: 이미 나온 한자 낱말의 요미가나를 빼요. seen 에 새로 나온 낱말을 적어요.
 * 한 글 안에서 같은 낱말이 두 번 나오면 처음 것만 남겨요.
 */
export function firstRuby(text: string, seen: Set<string>) {
  if (!text.includes('《')) return text;
  return text.replace(RUBY_PART, (all, b: string, r: string) => {
    const key = `${baseOf(b)}《${r}》`;
    if (seen.has(key)) return b;
    seen.add(key);
    return all;
  });
}

/** 요미가나를 모두 빼요 (고급) */
export const noRuby = (s: string) => s.replace(/《[^》]*》/g, '');

/** 글 하나를 난이도대로: all 그대로 · first 처음 나온 한자만 · none 빼기 */
export const rubyFor = (text: string, mode: RubyMode, seen: Set<string>) =>
  mode === 'kana' ? kanaRuby(text) : mode === 'all' ? text : mode === 'none' ? noRuby(text) : firstRuby(text, seen);

/* ───────────── 초급: 히라가나 + 로마자 ───────────── */

const ROMA: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n', ゔ: 'vu',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
};
const SMALL_Y: Record<string, string> = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
/** 외래어 작은 모음 (チェ che · ファ fa · ティ ti · ウェ we) */
const SMALL_V: Record<string, string> = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
const STEM: Record<string, string> = { i: 'y', chi: 'ch', shi: 'sh', ji: 'j', fu: 'f', tsu: 'ts', te: 't', de: 'd', u: 'w', vu: 'v', to: 't', do: 'd' };
/** 문장부호 (문절 끝을 볼 때 건너뛰어요) */
const JA_PUNCT = /^[。、！？!?…」』）)]+$/;
const JA_PUNCT_G = /[。、！？!?…」』）)]/g;
/** 조사 한 글자 카드는 조사 소리로 (は → wa · へ → e · を → o) */
const PARTICLE: Record<string, string> = { は: 'wa', へ: 'e', を: 'o' };
const hiraOf = (s: string) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 히라가나 낱말 → 소리마디 [글자, 로마자] (きゃ · っ · ー 는 옆 마디에 붙여요) */
function morae(word: string): [string, string][] {
  const out: [string, string][] = [];
  let gem = '';
  const ch = [...word];
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    if (c === 'っ' || c === 'ッ') {
      gem += c;
      continue;
    }
    if (c === 'ー' && out.length) {
      const last = out[out.length - 1];
      last[0] += c;
      last[1] += last[1].slice(-1);
      continue;
    }
    let kana = c;
    // 가타카나는 글자는 그대로 두고 소리만 히라가나 표로 읽어요
    let r = ROMA[hiraOf(c)];
    const y = ch[i + 1] && SMALL_Y[hiraOf(ch[i + 1])];
    if (r && y) {
      kana += ch[++i];
      r = r === 'shi' ? `sh${y}` : r === 'chi' ? `ch${y}` : r === 'ji' ? `j${y}` : `${r.slice(0, -1)}y${y}`;
    }
    const v = r && !y && ch[i + 1] && SMALL_V[hiraOf(ch[i + 1])];
    if (r && v) {
      kana += ch[++i];
      r = `${STEM[r] ?? r.slice(0, -1)}${v}`;
    }
    if (!r) {
      out.push([gem + kana, '']);
      gem = '';
      continue;
    }
    if (gem) r = (r.startsWith('ch') ? 't' : r[0]).repeat(gem.length) + r;
    out.push([gem + kana, r]);
    gem = '';
  }
  if (gem) out.push([gem, '']);
  return out;
}

/** 초급: 한자는 읽기(히라가나)로 · 가타카나 외래어는 그대로 (ホテル · 사용자 결정 2026-12-03) · 마디마다 로마자 '《mi》' (글 위에 작게 그려요) */
export function kanaRuby(text: string) {
  // 읽기로 바꿀 때 한자 앞 가타카나는 남겨요 (タクシー乗り場《のりば》 → タクシーのりば)
  const kana = text.replace(RUBY_PART, (_all, b: string, r: string) => (b.match(/^[ァ-ヿ]*/)?.[0] ?? '') + r);
  return kana
    .split(/(\s+)/)
    .map((tok) => {
      if (/\s/.test(tok) || !/[\u3041-\u309f\u30a1-\u30fa]/.test(tok)) return tok;
      const bare = tok.replace(JA_PUNCT_G, '');
      if (PARTICLE[bare]) return tok.replace(bare, `${bare}《${PARTICLE[bare]}》`);
      const ms = morae(tok);
      // 문절 끝 は · へ 는 조사 소리 (目的は mokuteki wa · 大阪へ oosaka e · こんにちは · では)
      const end = ms.map(([, r]) => !!r).lastIndexOf(true);
      if (end > 0 && ms.slice(end + 1).every(([k]) => JA_PUNCT.test(k))) {
        if (ms[end][0] === 'は') ms[end][1] = 'wa';
        else if (ms[end][0] === 'へ') ms[end][1] = 'e';
        // 渋谷へは: へ도 조사
        if (ms[end][0] === 'は' && ms[end - 1]?.[0] === 'へ') ms[end - 1][1] = 'e';
      }
      return ms.map(([k, r]) => (r ? `${k}《${r}》` : k)).join('');
    })
    .join('');
}

/* ───────────── 읽기 사전으로 요미가나 (읽기 데이터가 없는 상황 맵 장면) ───────────── */


/** 읽기 사전(약 0.1MB)은 처음 쓸 때 만들어요 — 홈 지도가 이 파일을 거쳐 가서, 위에서 만들면 앱을 켤 때 실행됐어요 (2026-12-08) */
let dictCache: { dict: Map<string, string>; maxKey: number } | null = null;
function yomiDict() {
  if (dictCache) return dictCache;
  const dict = new Map(Object.entries((require('./scene-yomi') as typeof import('./scene-yomi')).SCENE_YOMI));
  dictCache = { dict, maxKey: Math.max(...[...dict.keys()].map((k) => k.length)) };
  return dictCache;
}
const IS_KANJI = /[㐀-鿿々〆ヶ]/;
const IS_DIGIT = /[0-9０-９]/;
/** 사전이 문맥을 못 가리는 말 (글 전체에서 고쳐요) */
const PHRASE_FIX: [string, string][] = [
  ['いて 十分《じゅうぶん》', 'いて 十分《じゅっぷん》'],
  // もう 十分 いただきました: 10분이 아니라 '충분히'
  ['もう 十分《じゅっぷん》', 'もう 十分《じゅうぶん》'],
  // 사전에 없는 말 (초급 히라가나에 한자가 남았어요 · 2026-12-03): 試着 · バス停 의 停 (가타카나 뒤 한자는 사이에 안 보이는 칸을 두고 한자에만 읽기)
  ['試着', '試着《しちゃく》'],
  // 문맥으로 읽기가 바뀌는 한 글자 (낱말별 뜻 요미가나 점검 · 2026-12-04)
  ['相手《あいて》の 方《ほう》', '相手《あいて》の 方《かた》'],
  ['試着《しちゃく》室', '試着室《しちゃくしつ》'],
  ['バス停', 'バス\u200b停《てい》'],
  // 가타카나 조수사 앞 何 는 なん (何ページ · 何ポイント)
  ['何《なに》ペ', '何《なん》ペ'],
  ['何《なに》ポ', '何《なん》ポ'],
  // 상황 맵 읽기 점검 (2026-12-05): り 없이 홀로 쓴 辺 은 へん (この辺で · どの 辺) · 辺り 는 그대로 あた り
  ['辺《あたり》', '辺《へん》'],
  ['一本《いっぽん》締《し》め', '一本《いっぽん》締《じ》め'],
  ['私《わたし》ども', '私《わたくし》ども'],
  ['新歓', '新歓《しんかん》'],
  ['イン時《とき》', 'イン時《じ》'],
  ['___時《とき》', '___時《じ》'],
  ['ない 分《ふん》', 'ない 分《ぶん》'],
  // 가타카나까지 덮던 읽기 → 한자에만 (紙カップ · 生クリーム)
  ['紙カップ《かみかっぷ》', '紙《かみ》カップ'],
  ['生クリーム《なまくりーむ》', '生《なま》クリーム'],
];

/**
 * 앞 어절이 가나로 끝나는 홀로 선 中 · 時 는 なか · とき (試験の 時 · 忙しい 時 · お忙しい 中 · 店の 中).
 * 숫자 · 한자 뒤 (五時 · 勉強 中) 는 그대로 じ · ちゅう (콘텐츠 검토 2026-12-04).
 */
const CONTEXT_FIX: [RegExp, string][] = [
  [/([ぁ-ゖ]) 中《ちゅう》/g, '$1 中《なか》'],
  [/([ぁ-ゖ]) 時《じ》/g, '$1 時《とき》'],
];

/** 한자 덩어리를 사전 낱말로 빈틈없이 덮어요 (긴 낱말 먼저 · 못 덮으면 null) */
function cover(tok: string, p: number, end: number, bare = false): [string, string][] | null {
  if (p >= end) return [];
  const { dict, maxKey } = yomiDict();
  for (let L = Math.min(maxKey, tok.length - p); L > 0; L--) {
    const k = tok.slice(p, p + L);
    const r = dict.get(k);
    if (!r || !(IS_KANJI.test(k[0]) || IS_DIGIT.test(k[0]))) continue;
    // 숫자 뒤 조수사는 뒤 가나 문맥 낱말(人です → ひとです)을 안 써요: 3人です 는 にん
    if (bare && !/^[㐀-鿿々〆ヶ]+$/.test(k)) continue;
    // 낱말이 한자 덩어리 한가운데서 끝나면 다음 낱말이 이어서 덮어야 해요
    const rest = cover(tok, p + L, end, bare);
    if (rest) return [[k, r], ...rest];
  }
  return null;
}

/** 어절 하나: 한자 덩어리마다 사전으로 요미가나 (모르는 한자 덩어리는 그대로) */
function autoToken(tok: string) {
  let out = '';
  let i = 0;
  while (i < tok.length) {
    const c = tok[i];
    const digitStart = IS_DIGIT.test(c) && (i === 0 || !IS_DIGIT.test(tok[i - 1]));
    if (!IS_KANJI.test(c) && !digitStart) {
      out += c;
      i++;
      continue;
    }
    // 덮어야 할 곳: 이어진 한자 끝까지 (숫자로 시작하면 숫자 + 뒤 한자, 예: 1人 · 5日)
    let e = i;
    while (e < tok.length && IS_DIGIT.test(tok[e])) e++;
    const digits = e > i;
    while (e < tok.length && IS_KANJI.test(tok[e])) e++;
    const parts = digits ? (e > i && IS_KANJI.test(tok[e - 1] ?? '') ? cover(tok, i, e) : null) : cover(tok, i, e);
    if (!parts) {
      // 숫자 + 조수사가 사전에 없으면 숫자는 그대로 두고 조수사부터 다시
      if (digits) {
        while (i < tok.length && IS_DIGIT.test(tok[i])) out += tok[i++];
        // 숫자는 루비 밖에 두려고 보이지 않는 칸(U+200B)으로 끊어요 — 3人 → 3​人《にん》
        let k = i;
        while (k < tok.length && IS_KANJI.test(tok[k])) k++;
        const counter = cover(tok, i, k, true);
        if (counter) out += '\u200b' + counter.map(([w, r]) => rubyToken(w, r)).join('');
        else out += tok.slice(i, k);
        i = k;
        continue;
      }
      out += tok.slice(i, e);
      i = e;
      continue;
    }
    for (const [k, r] of parts) out += rubyToken(k, r);
    i += parts.reduce((n, [k]) => n + k.length, 0);
  }
  return out;
}

const autoCache = new Map<string, string>();
/** 읽기 데이터 없이 사전으로 요미가나를 모두 달아요 (상황 맵 장면 · AI 대화) */
export function autoRuby(text: string) {
  if (!IS_KANJI.test(text) || text.includes('《')) return text;
  const hit = autoCache.get(text);
  if (hit != null) return hit;
  let out = text
    .split(/(\s+)/)
    .map((t) => (/\s/.test(t) ? t : autoToken(t)))
    .join('');
  for (const [a, b] of PHRASE_FIX) out = out.split(a).join(b);
  for (const [re, to] of CONTEXT_FIX) out = out.replace(re, to);
  autoCache.set(text, out);
  return out;
}

/** 요미가나 붙은 글의 한 덩어리: 한자 + 읽기 (text.tsx RUBY 와 같은 모양) */
const RUBY_UNIT = /((?:[ァ-ヿ]+)?[㐀-鿿々〆ヶ0-9０-９][^\s​《》]*?)《([^》]+)》/g;

/**
 * 문장 요미가나를 조각(카드 · 어절)대로 나눠요 — 조각만 따로 달면 앞뒤 문맥을 못 봐서 읽기가 틀려요
 * (相手の 方が → 方《かた》が · 試験の 時、 → 時《とき》、). 조각을 이으면 (띄어쓰기 빼고) 문장과 같아야 해요.
 * 한자 읽기 한 덩어리가 조각 경계에 걸리면 그 조각만 따로 달아요.
 */
export function rubyPieces(sentence: string, pieces: string[]): string[] {
  const own = () => pieces.map(autoRuby);
  if (pieces.join('').replace(/\s/g, '') !== sentence.replace(/\s/g, '')) return own();
  // 글자 자리 (띄어쓰기 · 보이지 않는 칸 빼고) [시작, 끝, 내보낼 글]
  const units: [number, number, string][] = [];
  let at = 0;
  const plain = (s: string) => {
    for (const ch of s) {
      if (/\s/.test(ch)) continue;
      if (ch === '​') units.push([at, at, ch]);
      else units.push([at, ++at, ch]);
    }
  };
  const ruby = autoRuby(sentence);
  let last = 0;
  for (const m of ruby.matchAll(RUBY_UNIT)) {
    plain(ruby.slice(last, m.index));
    const len = m[1].length;
    units.push([at, at + len, m[0]]);
    at += len;
    last = (m.index ?? 0) + m[0].length;
  }
  plain(ruby.slice(last));
  let ps = 0;
  return pieces.map((piece) => {
    const pe = ps + piece.replace(/\s/g, '').length;
    const inside = units.filter(([s, e]) => s >= ps && e <= pe && !(s === e && s === pe));
    const cut = units.some(([s, e]) => s < pe && e > ps && (s < ps || e > pe));
    ps = pe;
    return cut ? autoRuby(piece) : inside.map((u) => u[2]).join('');
  });
}
