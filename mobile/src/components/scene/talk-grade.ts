/**
 * AI 미션 대화 채점 · 고치기 (프로토타입 ftGrade · ftFix · ftHTML · blankOne 그대로).
 * 프로토타입은 대본이 정해진 대화예요. 실제 앱은 같은 자리에 AI 응답 · 교정을 붙여요.
 */
import type { Mission } from '@/data/situation-content';
import { fixJa, jaNatural } from '@/lib/ja-fix';
import { isKnownWord } from '@/lib/en-words';
import { isJaText } from '@/lib/study-lang';
import { diffWords } from '@/lib/talk';
import { capFirstWhenFixed, COMMON_WORDS, fitsFlow, fixFlow, grammarFix, neighbours, REAL_WORDS, unreadable, unreadableWhy } from '@/lib/words';

const FT_FILLER = new Set(['haha', 'hahaha', 'hah', 'lol', 'lmao', 'hehe', 'ok', 'okay', 'yes', 'yeah', 'yep', 'no', 'nope', 'hmm', 'hm', 'um', 'uh', 'idk', 'sure', 'maybe', 'thanks', 'thank', 'wow', 'oh', 'cool', 'nice', 'good', 'fine']);

const FT_WORDS = (
  'i you he she it we they me my your his her our their this that these those a an the and but or so because if when what where why how who which do does did done have has had having be is am are was were been being can could will would should may might must not no yes to of in on at for with from by about as up down out over into than then there here very really just too also only more most some any all every each many much one two three good bad big small new old hot cold nice great quiet loud soft hard window bed room hotel view city night ocean mountain coffee machine food pizza pasta package order ordered wrong right store call called ask asked send sent new one refund back usually say said something politely let go small it depends situation like want get got make made eat ate drink went go going come came see saw look looks looked work works worked working wifi wi-fi phone charger password key water air conditioner problem staff front desk please thanks thank sorry okay ok sure think know feel tired busy happy sad today tonight yesterday weekend week time day morning lunch dinner home office cafe shop friend friends family lucky never ever always sometimes often first last next people place thing things kind favorite best better well again still alone sister brother motivation recharge sleep sleeping walk walking weather mood loud places cooking calls guitar lessons blog start try'
).split(' ');

const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

/** 미션 확인 정규식 (프로토타입 SV.D.patterns = 미션 3개의 re) */
export const missionHits = (mis: Mission[], txt: string) => {
  // 일본어는 띄어쓰기 없이 맞춰요 (들린 말 · 쓴 말 모두)
  const t = isJaMis(mis) ? txt.replace(/\s+/g, '') : txt.replace(/[’]/g, "'");
  return mis.map((m) => new RegExp(m.re, 'i').test(t));
};

/** 일본어 장면인지 (미션 문장 글자로) */
export const isJaMis = (mis: Mission[]) => mis.some((m) => isJaText(m.lv[1] ?? m.lv[0]));

export type Grade = { k: 'weak' | 'good' | 'ok'; en?: string; why: string };

/** 일본어 답 채점: 글자 수 · 이유(から · ので) · 미션 표현 */
function gradeJa(v: string, mis: Mission[]): Grade {
  const t = v.replace(/\s+/g, '');
  const ja = (t.match(/[\u3005\u3040-\u30ff\u3400-\u9fff]/g) ?? []).length;
  if (/[가-힣]/.test(t) && ja < 4) return { k: 'weak', why: '일본어로 답해 볼까요?' };
  if (ja < 4 || /^(はい|いいえ|うん|ええ|そう|そうです)[。！？]*$/.test(t)) return { k: 'weak', why: '한 문장으로 답해 볼까요?' };
  if (missionHits(mis, v).some(Boolean)) return { k: 'good', en: pick(['いいですね！', 'すばらしい！']), why: '오늘의 표현을 썼어요' };
  if (/(から|ので|けど|でも|それで|だから)/.test(t)) return { k: 'good', en: pick(['いいですね！', 'なるほど！']), why: '이유까지 말했어요' };
  if (ja >= 12) return { k: 'good', en: pick(['いいですね！', 'そうなんですね！']), why: '' };
  return { k: 'ok', en: pick(['なるほど。', 'そうですか！']), why: '〜から로 이유를 붙여 보면 더 좋아요' };
}

export function grade(v: string, mis: Mission[]): Grade {
  // 알아볼 수 없는 답(한국어 · 자판 두드리기 · 웃음)은 길이와 상관없이 약한 답 — 레슨 대화 gradeTalk 와 같은 규칙 (2026-12-04)
  // 예전엔 세 낱말 장난 글자(asdf qwer zxcv) · 다섯 글자 웃음(ははははは)이 'I see.' · 'なるほど。'로 넘어갔어요
  const ja = isJaMis(mis);
  const bad = unreadable(v, ja);
  if (bad) return { k: 'weak', why: unreadableWhy(bad, ja) };
  if (ja) return gradeJa(v, mis);
  const t = v.toLowerCase().replace(/[’]/g, "'");
  const ws = t.match(/[a-z']+/g) ?? [];
  const real = ws.filter((w) => !FT_FILLER.has(w));
  if (/[가-힣]/.test(t) && ws.length < 3) return { k: 'weak', why: '영어로 답해 볼까요?' };
  if (ws.length < 3 || real.length < 2) return { k: 'weak', why: '한 문장으로 답해 볼까요?' };
  const reason = /\b(because|so|since|that's why|and|but|when|if)\b/.test(t);
  if (missionHits(mis, v).some(Boolean)) return { k: 'good', en: pick(['Great answer!', 'Nice, I like that!']), why: '오늘의 패턴을 썼어요' };
  if (reason) return { k: 'good', en: pick(['Great answer!', 'Oh, that makes sense!']), why: '이유까지 말했어요' };
  if (ws.length >= 7) return { k: 'good', en: pick(['Nice!', 'Oh, I see!']), why: '' };
  return { k: 'ok', en: pick(['I see.', 'Okay!']), why: 'because로 이유를 붙여 보면 더 좋아요' };
}

/** 같은 질문에서 한 번은 '조금 더 말해 줄래요?' */
export const FT_MORE: [string, string][] = [
  ['Haha! Can you tell me a bit more?', '하하! 조금 더 말해 줄래요?'],
  ['Hmm, can you say it in a full sentence?', '음, 한 문장으로 말해 줄래요?'],
];
export const FT_MORE_JA: [string, string][] = [
  ['ははっ！ もう 少し 教えて もらえますか？', '하하! 조금 더 말해 줄래요?'],
  ['うーん、 一つの 文で 言って もらえますか？', '음, 한 문장으로 말해 줄래요?'],
];

const lev = (a: string, b: string) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // 두 글자 자리 바꿈(freind → friend)은 한 번 틀린 걸로 (2026-12-03)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
};

/** 아는 단어: 기본 낱말 + 이 대화의 직원 말 · 추천 답 · 미션 이름 */
export function dictOf(lines: string[], replies: string[][], mis: Mission[]) {
  // 자주 쓰는 영어 낱말도 아는 단어로 — 맞게 쓴 낱말을 비슷한 대화 낱말로 바꾸지 않게 (2026-12-03)
  const set = new Set([...FT_WORDS, ...COMMON_WORDS]);
  const add = (x: string) =>
    x
      .toLowerCase()
      .replace(/[’]/g, "'")
      .split(/[^a-z'-]+/)
      .forEach((w) => {
        if (w) set.add(w.replace(/^'+|'+$/g, ''));
      });
  lines.forEach(add);
  replies.forEach((r) => r.forEach(add));
  mis.forEach((m) => add(m.t));
  return set;
}

export type Piece = { t: string; fix?: string };

/**
 * 고치기 (AI 를 못 쓸 때 · AI 를 기다리는 동안의 규칙 교정): 스펠링(아는 단어와 한두 글자 차이) + 자주 틀리는 문법 몇 가지(grammarFix) + 앞뒤 낱말 규칙(fixFlow).
 * pairs: 이 대화 문장에서 나란한 두 낱말 (pairsOf) — 거리가 같은 오타 후보 중 앞뒤 낱말과 이어지는 것을 골라요 (문장 흐름 · 2026-12-09).
 * 레슨 fixSentence 와 문법 · 앞뒤 낱말 규칙은 같고, 오타 후보 고르기만 달라요 — 여기는 글자 거리만 (세 글자 이하 · 진짜 낱말은 안 고침), 레슨은 자판 실수(slipLike)도 봐요
 */
export function fixParts(text: string, dict: Set<string>, pairs?: ReadonlySet<string>): Piece[] {
  // 일본어: 자주 틀리는 것만 규칙으로 고쳐 글자 단위로 비교해요 (ja-fix · 2026-12-03)
  if (isJaText(text)) {
    const fixed = fixJa(text);
    return fixed === text.trim() ? [{ t: text }] : diffWords(text, fixed);
  }
  const parts: Piece[] = text
    .replace(/[’]/g, "'")
    .split(/(\s+)/)
    .map((t) => ({ t }));
  const W = parts.filter((p) => p.t.trim());
  const core = (p: Piece) => p.t.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '');
  const setFix = (p: Piece, word: string) => {
    const c = core(p);
    if (c) p.fix = p.t.replace(c, word);
  };
  W.forEach((p, k) => {
    const c = core(p);
    const lc = c.toLowerCase();
    const prev = W[k - 1] ? core(W[k - 1]).toLowerCase() : '';
    const prev2 = W[k - 2] ? core(W[k - 2]).toLowerCase() : '';
    if (!c) return;
    const g = grammarFix(c, prev, prev2, W[k + 1] ? core(W[k + 1]) : '');
    if (g) return setFix(p, g);
    // 진짜 낱말(REAL_WORDS: oat · quiet …)은 오타로 고치지 않아요
    const stemKnown = [/s$/, /es$/, /ed$/, /d$/, /ing$/, /ly$/].some((re) => re.test(lc) && dict.has(lc.replace(re, ''))) || dict.has(lc.replace(/ing$/, 'e')) || dict.has(lc.replace(/ies$/, 'y'));
    // 세 글자 낱말은 고치지 않아요 — sky → say 처럼 맞는 낱말을 틀리게 바꾸던 일 (2026-12-03)
    // 흔한 영어 낱말(isKnownWord)도 그대로 — near → hear · station → situation 으로 바꾸던 일 (2026-12-09)
    if (lc.length < 4 || dict.has(lc) || REAL_WORDS.has(lc) || stemKnown || isKnownWord(lc) || (/^[A-Z]/.test(c) && k > 0) || /\d/.test(c)) return;
    const lim = lc.length > 6 ? 2 : 1;
    const nb = neighbours(W, k);
    // 거리 → 같은 거리면 앞뒤 낱말과 이어지는 것 (window 다음 seat · 문장 흐름 2026-12-09)
    // → 길이가 같은 낱말(한 글자 바뀜 — 흔한 오타) → 첫 글자가 같은 낱말 순 (seet → seat, set 아님 · 2026-12-07)
    let best: string | null = null;
    let bs = [9, 9, 9];
    let bestFit = false;
    for (const d of dict) {
      if (Math.abs(d.length - lc.length) > lim) continue;
      const v = lev(d, lc);
      if (v > lim) continue;
      const fit = fitsFlow(pairs, nb.prev, d, nb.next);
      const sc = [v, Math.abs(d.length - lc.length), d[0] === lc[0] ? 0 : 1];
      // 완전히 같으면 예전처럼 첫 글자가 같은 뒤쪽 낱말로 (wnat → want)
      const tie = fit !== bestFit ? fit : sc[1] < bs[1] || (sc[1] === bs[1] && sc[2] <= bs[2] && sc[2] === 0) || (sc[1] === bs[1] && sc[2] < bs[2]);
      if (sc[0] < bs[0] || (sc[0] === bs[0] && tie)) {
        bs = sc;
        best = d;
        bestFit = fit;
      }
    }
    if (best) setFix(p, c[0] === c[0].toUpperCase() ? best[0].toUpperCase() + best.slice(1) : best);
  });
  fixFlow(W);
  capFirstWhenFixed(W);
  return parts;
}

/** 조각 + 미션 표현 형광펜 자리 (프로토타입 ftHTML) */
export function marked(parts: Piece[], mis: Mission[]) {
  const joined = parts.map((p) => p.fix ?? p.t).join('');
  const marks: [number, number][] = [];
  mis.forEach((m) => {
    const re = new RegExp(m.re, 'ig');
    const src = joined.replace(/[’]/g, "'");
    let x: RegExpExecArray | null;
    while ((x = re.exec(src))) {
      marks.push([x.index, x.index + x[0].length]);
      if (!x[0].length) break;
    }
  });
  let pos = 0;
  const out = parts.map((p) => {
    const shown = p.fix ?? p.t;
    const a = pos;
    const b = pos + shown.length;
    pos = b;
    return { ...p, mark: !!shown.trim() && !p.fix && marks.some(([x, y]) => a < y && b > x) };
  });
  return { pieces: out, fixed: parts.some((p) => p.fix), text: joined.replace(/\s+/g, ' ').trim() };
}

/** 상황 맵 힌트: 미션 핵심 단어(또는 뜻이 담긴 가장 긴 단어) 하나를 빈칸으로 (프로토타입 blankOne) */
export function blankOne(x: string, mis?: Mission) {
  if (isJaText(x)) return blankOneJa(x, mis);
  const STOP = /^(please|would|could|there|thanks|thank|about|really|maybe|right|sorry)$/i;
  const w = x.split(' ');
  const misRe = mis ? new RegExp(`^(${mis.re})`, 'i') : null;
  const bare = (t: string) => t.replace(/[^A-Za-z'’-]/g, '');
  if (misRe && w.some((t) => misRe.test(bare(t)))) return w.map((t) => (misRe.test(bare(t)) ? t.replace(/[A-Za-z'’-]+/, '____') : t)).join(' ');
  let bi = -1;
  let bl = 0;
  w.forEach((t, k) => {
    const c = bare(t);
    if (c.length > bl && !STOP.test(c) && !/['’]/.test(c)) {
      bl = c.length;
      bi = k;
    }
  });
  if (bi < 0) return x;
  w[bi] = w[bi].replace(/[A-Za-z'’-]+/, '____');
  return w.join(' ');
}

/** 일본어 힌트: 미션 핵심 말이 든 구절의 그 말을, 없으면 가장 긴 구절을 빈칸으로 */
function blankOneJa(x: string, mis?: Mission) {
  const w = x.split(' ');
  const re = mis ? new RegExp(mis.re) : null;
  const hit = re ? w.findIndex((t) => re.test(t)) : -1;
  if (hit >= 0 && re) {
    w[hit] = w[hit].replace(re, '____');
    return w.join(' ');
  }
  let bi = 0;
  w.forEach((t, k) => {
    if (t.replace(/[。、？！]/g, '').length > w[bi].replace(/[。、？！]/g, '').length) bi = k;
  });
  w[bi] = w[bi].replace(/[^。、？！]+/, '____');
  return w.join(' ');
}

/**
 * 자연스럽게 말하기 (상황 맵 · 2026-12-03): 가게 · 공항 같은 자리에서 더 공손하고 자연스러운 말로.
 * 바른 문장에서 출발해요. 바뀐 게 없으면 null (줄여 말하기 · 마침표만 바뀐 건 안 보여요).
 */
const SCENE_NAT: [RegExp, string][] = [
  [/^\s*i want to\b/i, "I'd like to"],
  [/^\s*i want\b/i, "I'd like"],
  [/^\s*give me\b/i, 'Could I have'],
  [/^\s*i need\b/i, "I'd like"],
  [/\bcan i get\b/i, 'Could I get'],
  [/\bcan i have\b/i, 'Could I have'],
  [/\bcan you\b/i, 'Could you'],
  [/^\s*how much\?*$/i, 'How much is it?'],
];
/** 'I'd like' · 'Could I have' 뒤에 오면 관사 없이도 맞는 말 (관사 · 대명사 · 수 · to 부정사 · 셀 수 없는 것) */
const LIKE_OK = new Set(
  'a an the some any my your his her our their its this that these those it them one two three four five six seven eight nine ten another more to me us him none no each every both all water coffee tea milk juice ice sugar cream help information wifi wi-fi change cash breakfast lunch dinner room service directions advice something anything nothing everything'.split(' '),
);
/** 'I'd like window seat' — 다듬은 말 뒤 첫 낱말이 관사 없는 단수 낱말이면 true (복수 · 숫자 · 위 목록은 괜찮아요) */
export function bareNounAfterLike(s: string) {
  const m = /^\s*(?:i'd like|could i have|could i get)\s+([a-z][a-z'-]*)(\s+[a-z][a-z'-]*)?/i.exec(s.replace(/[’]/g, "'"));
  if (!m) return false;
  const w = m[1].toLowerCase();
  if (LIKE_OK.has(w) || /^\d/.test(w)) return false;
  // 'a window seat' 처럼 두 낱말 이름이면 뒤 낱말 기준 · 복수(-s)면 괜찮아요
  const head = (m[2] ?? '').trim().toLowerCase() || w;
  if (LIKE_OK.has(head) || (/s$/.test(head) && !/ss$/.test(head))) return false;
  return true;
}

/**
 * 첫 문장이 끝나는 자리 — . ! ? 뒤가 빈칸이거나 글 끝일 때만 (2.5 kg · Mr. Kim · 말줄임 ... 은 문장 끝이 아니에요).
 * 없으면 글 끝
 */
const ABBR = /\b(?:mr|mrs|ms|dr|st|no|vs|etc)$/i;
export function firstSentenceEnd(s: string) {
  const re = /[.!?]+(?=\s|$)/g;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (/\.\./.test(m[0])) continue;
    if (m[0] === '.' && ABBR.test(s.slice(0, m.index))) continue;
    return m.index + m[0].length;
  }
  return s.length;
}
/** 부탁하는 말 바로 뒤 — 이미 관사 · 가리키는 말 · 수 · to 부정사가 있으면 그대로 */
const ASK_HEAD = /^(I'd like|Could I have|Could I get)\s+/i;
const HAS_DET = /^(?:a|an|the|some|any|my|your|our|his|her|their|this|that|these|those|one|two|three|four|five|another|more|it|them|to|me|you|\d)\b/i;
/** 이름 덩어리가 끝나는 낱말 (please · for · with …) */
const NP_STOP = new Set(['please', 'for', 'with', 'to', 'in', 'on', 'at', 'from', 'and', 'or', 'by', 'near', 'now', 'today', 'tonight', 'here', 'there']);
/** 상황 맵 장소에서 흔한 '하나 · 둘' 세는 이름 (scene 표현에 없을 때 기대요) — 셀 수 없는 것(water · rice · help …)은 넣지 않아요 */
const COUNTABLE = new Set(['seat', 'ticket', 'room', 'table', 'taxi', 'receipt', 'bag', 'map', 'menu', 'reservation', 'refund', 'towel', 'blanket', 'pillow', 'bottle', 'cup', 'glass', 'box', 'key', 'card', 'charger', 'umbrella', 'sandwich', 'burger', 'coffee', 'latte', 'tea', 'beer', 'cab', 'car', 'locker', 'cart', 'straw', 'fork', 'spoon', 'knife', 'napkin', 'pen', 'size', 'discount', 'upgrade', 'transfer', 'pass']);
const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 부탁하는 말(I'd like to + 동사 뒤도) 뒤 이름에 빠진 a / an 을 채워요 ("I'd like window seat" → "I'd like a window seat", 2026-12-10).
 * 이 장면 표현(models)에 'a window seat' 처럼 관사가 붙어 나오면 그 관사로, 없으면 흔한 세는 이름(COUNTABLE)만.
 * 셀 수 없는 이름 · 여럿(-s) · 모르는 낱말은 그대로 둬요 (틀린 관사를 붙이지 않게).
 */
function fillArticle(out: string, models: readonly string[]): string {
  const ask = ASK_HEAD.exec(out);
  if (!ask) return out;
  // I'd like to check bag → 동사 뒤 이름을 봐요 (I'd like to check a bag)
  const verb = /^to\s+[a-z]+\s+/i.exec(out.slice(ask[0].length));
  const head = ask[0] + (verb?.[0] ?? '');
  const rest = out.slice(head.length);
  if (HAS_DET.test(rest)) return out;
  const np: string[] = [];
  for (const w of rest.split(/\s+/)) {
    const bare = w.replace(/[.,!?]+$/, '');
    if (!/^[a-z][a-z'-]*$/i.test(bare) || NP_STOP.has(bare.toLowerCase())) break;
    np.push(bare);
    if (bare !== w) break;
  }
  if (!np.length || np.length > 3) return out;
  const phrase = np.join(' ');
  const seen = new RegExp(`\\b(a|an)\\s+${escRe(phrase)}\\b`, 'i').exec(models.join('\n'));
  const last = np[np.length - 1].toLowerCase();
  const art = seen ? seen[1].toLowerCase() : COUNTABLE.has(last) ? (/^[aeiou]/i.test(phrase) ? 'an' : 'a') : null;
  return art ? `${head}${art} ${rest}` : out;
}

/** models: 이 장면의 표현 · 모범 답 (빠진 관사를 채울 때 봐요) */
export function sceneNatural(text: string, models: readonly string[] = []): string | null {
  if (isJaText(text)) return jaNatural(text);
  let out = text.replace(/[’]/g, "'").trim();
  let changed = false;
  for (const [re, to] of SCENE_NAT) {
    if (!re.test(out)) continue;
    out = out.replace(re, to);
    changed = true;
  }
  if (!changed) return null;
  out = fillArticle(out, models);
  // 채우지 못한 관사(셀 수 있는지 모르는 낱말)는 그대로 두면 여전히 틀린 문장이에요 ('I'd like window seat.') —
  // 이런 문장은 규칙이 다듬지 않아요 (모범 답 · AI 가 대신 · 사용자 2026-12-09 · fix-sentence-whole-flow)
  if (bareNounAfterLike(out)) return null;
  out = out.charAt(0).toUpperCase() + out.slice(1);
  // 부탁하는 말(Could …)은 그 첫 문장만 물음표로 — 뒤 문장까지 '… look outside?' 가 되던 일 (2026-12-09)
  if (/^could\b/i.test(out)) {
    const ask = out.slice(0, firstSentenceEnd(out));
    out = ask.replace(/[.!]?$/, '?').replace(/\?\?$/, '?') + out.slice(ask.length);
  }
  if (!/[.!?]$/.test(out)) out += '.';
  return out;
}


/**
 * 직원 말을 읽을 열쇠: 대화 기록에서 마지막 직원 말이 몇 번째 줄인지 (없으면 -1).
 * 내 말 · 반응이 뒤에 붙어도 그대로라서, 새 직원 말이 붙을 때만 한 번 읽어요 — 전엔 대화 줄 수를 열쇠에 넣어
 * 답할 때마다 앞 질문을 다시 읽었어요 (대화가 2번 나와요 · 테스트 앱 2026-12-10).
 */
export const staffReadKey = (log: readonly { who: string }[]) => {
  for (let k = log.length - 1; k >= 0; k--) if (log[k].who === 'staff') return k;
  return -1;
};

/** 'AI 확인 중' 표시를 최대 이만큼만 (서버가 늦어도 대화 칸이 계속 기다리는 것처럼 보이지 않게) */
export const AI_CHECK_MAX_MS = 12_000;
