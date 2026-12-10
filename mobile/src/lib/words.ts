/*
 * 영어 문장 채점 도우미 (프로토타입 normS · shKey · shLinked 와 같은 규칙).
 * 일본어 문장(상황 맵 일본어 버전)도 같은 길로 채점해요: 카드 = 띄어 쓴 구절, 들린 말은 카드에 맞춰 조각으로 나눠요 (segmentJa).
 */
import { isKnownWord } from '@/lib/en-words';
import { fixJa, notJapanese } from './ja-fix';
import { isJaText } from './study-lang';

/** 전각 영문 · 숫자 · 문장부호 · 띄어쓰기(１００ · ？ · ！ · 　) — 음성 인식이 전각으로 적어도 같은 말로 봐요 (가나 · 한자는 그대로) */
const FULL_WIDTH = /[\uff01-\uff5e\u3000]/g;
const halfOf = (c: string) => (c === '\u3000' ? ' ' : String.fromCharCode(c.charCodeAt(0) - 0xfee0));

/** 소문자 · 따옴표 통일 · 문장부호 빼기 (일본어 가나 · 한자는 남겨요) */
export const normalize = (s: string) =>
  s
    .replace(/《[^》]*》/g, '') // 요미가나 표시는 빼고 비교
    .replace(FULL_WIDTH, halfOf)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    // 가나 범위 안의 문장부호(・ 가운뎃점 · ゠)도 빼요 — 'コーヒー・ラテ' 카드를 음성 인식은 'コーヒーラテ' 로 적어요
    .replace(/[^a-z0-9' \u3005\u3040-\u30ff\u3400-\u9fff]+|[\u30a0\u30fb]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** 카드끼리 비교할 열쇠: I'd 와 Id 를 같게 */
export const wordKey = (w: string) => normalize(w.replace(/-/g, '')).replace(/'/g, ''); // Wi-Fi → wifi

/** 음성 인식이 숫자로 적어도 낱말로 인정 */
const NUMBERS: Record<string, string> = {
  '0': 'zero',
  '1': 'one',
  '2': 'two',
  '3': 'three',
  '4': 'four',
  '5': 'five',
  '6': 'six',
  '7': 'seven',
  '8': 'eight',
  '9': 'nine',
  '10': 'ten',
  '11': 'eleven',
  '12': 'twelve',
  '13': 'thirteen',
  '14': 'fourteen',
  '15': 'fifteen',
  '20': 'twenty',
  '30': 'thirty',
  '100': 'hundred',
};
/**
 * 카드 비교 열쇠 — 숫자 카드도 들린 말처럼 낱말로 ('20' → twenty).
 * 들린 말만 숫자를 낱말로 바꿔서, 숫자가 든 카드('20 kilos')는 맞게 말해도 이어지지 않았어요 (테스트 앱 2026-12-10)
 */
const cardKey = (x: string) => {
  const k = wordKey(x);
  return NUMBERS[k] ?? k;
};
/** 말 사이 군말 — 틀린 말로 보지 않아요 */
const FILLERS = new Set(['um', 'uh', 'umm', 'uhh', 'er', 'erm', 'hmm', 'mm', 'ah', 'oh', 'えー', 'ええと', 'えっと', 'あの', 'あのー', 'うーん', 'んー']);

/** 줄임말은 풀어서 말해도 인정 (I'd ↔ I would) — 열쇠는 wordKey 모양 */
const EXPANDED: Record<string, string[]> = {
  id: ['i would', 'i had'],
  im: ['i am'],
  ive: ['i have'],
  ill: ['i will'],
  youre: ['you are'],
  dont: ['do not'],
  doesnt: ['does not'],
  didnt: ['did not'],
  isnt: ['is not'],
  cant: ['can not', 'cannot'],
  its: ['it is'],
  thats: ['that is'],
  whats: ['what is'],
  lets: ['let us'],
};

/** 소리로는 비교가 안 되는 몇 가지만 따로 (뜻은 달라도 음성 인식이 자주 바꿔 적는 말) */
const SOUNDS_LIKE: string[][] = [
  ['a', 'uh', 'ah'],
  ['an', 'and'],
  ['ask', 'ax'],
  ['one', 'won', 'want'],
  ['wifi', 'wi', 'why'],
];
const ALIKE = new Map<string, Set<string>>();
for (const g of SOUNDS_LIKE) for (const w of g) ALIKE.set(w, new Set([...(ALIKE.get(w) ?? []), ...g]));

/**
 * 낱말의 '소리 열쇠' — 철자가 달라도 소리가 비슷하면 같은 열쇠가 나와요. 모든 낱말에 같은 규칙.
 * 1) 영어 철자 규칙: 묵음(kn · wr · gh · mb · 끝의 e), ph=f, ck=k, c 는 s/k, th · sh · ch 는 한 소리
 * 2) 한국어 말투로 자주 바뀌는 소리는 같게: r=l, v=b, f=p, z=s, th=s
 * 3) 모음은 맨 앞에만 'A' 로 남기고 나머지는 빼요 (an · on · in · Ann · Anne → AN)
 * 4) 겹친 소리는 하나로
 */
export function soundKey(word: string) {
  let x = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!x) return '';
  x = x
    .replace(/^kn|^gn|^pn/, 'n')
    .replace(/^wr/, 'r')
    .replace(/^ps/, 's')
    .replace(/^x/, 's')
    .replace(/mb$/, 'm')
    .replace(/x/g, 'ks')
    .replace(/ph/g, 'f')
    .replace(/^gh/, 'g')
    .replace(/gh/g, '')
    .replace(/tch/g, 'ch')
    .replace(/sch/g, 'sk')
    .replace(/ck/g, 'k')
    .replace(/dg/g, 'j')
    .replace(/th/g, 'S')
    .replace(/sh|ch/g, 'X')
    .replace(/wh/g, 'w')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/[cq]/g, 'k')
    // 한국어 말투
    .replace(/r/g, 'l')
    .replace(/v/g, 'b')
    .replace(/f/g, 'p')
    .replace(/z/g, 's')
    .replace(/S/g, 's');
  // 모음 뒤의 w · h 는 모음처럼 (own · oh · law), 그 밖의 h 는 빼요
  x = x.replace(/([aeiouy])[wh]+/g, '$1');
  // 맨 앞 y 는 자음 (you · yes)
  const first = /^[aeiou]/.test(x) ? 'A' : '';
  const rest = (first ? x.replace(/^[aeiouy]+/, '') : x.replace(/^y/, 'Y')).replace(/(?!^)h/g, '').replace(/[aeiouy]/g, '');
  return (first + rest.toUpperCase()).replace(/(.)\1+/g, '$1');
}

/** 글자 몇 개를 바꾸면 같은 말이 되는지 (편집 거리) */
function editDistance(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

/**
 * 말한 낱말 s 를 정답 낱말 w 로 인정할지. 모든 낱말에 같은 규칙이에요.
 * - 철자가 같거나 소리 열쇠가 같으면 인정 (on · Ann ↔ an, right ↔ light, too ↔ to)
 * - 소리 열쇠가 3소리 이상이면 한 소리 차이까지, 6소리 이상이면 두 소리 차이까지 (iced ↔ ice, order ↔ odor)
 * - 긴 낱말은 철자 한두 글자 차이 · 앞 4글자가 같아도 인정
 * - 모음뿐인 말(a · I)과 짧은 말은 소리가 딱 같아야 해요 → I ↔ I'd, to ↔ do 는 틀림
 */
export function sameWord(s: string, w: string) {
  if (!s || !w) return false;
  if (s === w || ALIKE.get(w)?.has(s)) return true;
  if (isJaText(w)) return sameJa(s, w);
  const ks = soundKey(s);
  const kw = soundKey(w);
  const consonants = kw.replace(/^A/, '');
  if (!consonants) return false; // a · I · oh 처럼 모음뿐인 말은 철자로만
  if (ks === kw) return true;
  if (s.length === 1 && ks === consonants) return true; // n ↔ an (앞 모음이 안 들림)
  if (kw.length >= 3 && editDistance(ks, kw) <= (kw.length >= 6 ? 2 : 1)) return true;
  if (w.length > 3 && s.slice(0, 4) === w.slice(0, 4)) return true;
  if (w.length >= 5) return editDistance(s, w) <= (w.length >= 8 ? 2 : 1);
  return false;
}

/* ───────────── 일본어 (상황 맵 일본어 버전) ───────────── */

/** 가타카나 → 히라가나 (음성 인식이 ジュース · じゅーす 처럼 다르게 적어도 같게) */
const toHira = (s: string) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 일본어 비교 열쇠: 문장부호 · 띄어쓰기를 빼고 히라가나로 */
const jaKey = (s: string) => toHira(normalize(s)).replace(/[\s']/g, '');

/** 몇 글자까지 틀려도 같은 구절로 볼지 (4글자마다 한 글자) */
const jaSlack = (n: number) => Math.floor(n / 4);

/** 들린 조각 s 를 카드 w 로 인정할지: 같거나, 긴 구절은 몇 글자 차이까지 */
function sameJa(s: string, w: string) {
  const a = jaKey(s);
  const b = jaKey(w);
  if (!a || !b) return false;
  return a === b || (b.length >= 4 && editDistance(a, b) <= jaSlack(b.length));
}

/** s 의 at 부터 카드 열쇠 k 가 (조금 틀려도) 나오면 그 길이, 아니면 0 */
function jaPrefix(s: string, at: number, k: string, fuzzy: boolean) {
  if (s.startsWith(k, at)) return k.length;
  if (!fuzzy || k.length < 4) return 0;
  const slack = jaSlack(k.length);
  for (let d = 0; d <= slack; d++)
    for (const L of d ? [k.length - d, k.length + d] : [k.length]) {
      if (L <= 0 || at + L > s.length) continue;
      if (editDistance(s.slice(at, at + L), k) <= slack) return L;
    }
  return 0;
}

/**
 * 일본어 문장을 카드 조각으로 나눠요 (영어처럼 골라 이을 게 생기게 · 사용자 요청 2026-12-03).
 * 데이터의 띄어쓰기(문절)를 먼저 쓰고, 그 안에서 한 번 더: 낱말 + 조사(は が を に で と の へ も や から まで より) · 낱말 + です/でした · 한자 + します/しました….
 * '五日間です。' → 五日間 · です。   '東京に' → 東京 · に   '滞在します。' → 滞在 · します。   히라가나뿐인 말(ありがとうございます)은 그대로.
 */
const JA_WORD = '[\\u3400-\\u9fff\\u3005\\u30a0-\\u30ff0-9０-９]';
/** 한 덩어리로 두는 말: 부사(一緒に · 本当に …) · 따로 읽으면 소리가 바뀌는 말(十分) · す 로 끝나는 동사(出直します) — 리뷰 2026-12-03 */
const JA_KEEP = new Set(['一緒に', '本当に', '意外と', '十分に', '十分', '全然', '出直', '見直', '手直']);
export function jaTiles(text: string) {
  const spaced = text
    .trim()
    // 낱말(한자 · 가타카나 · 숫자 두 글자 이상) 뒤 조사 — 뒤가 문절 끝이거나 다른 낱말일 때만.
    // 한 글자 낱말(先に · 特に · 人に · 何で …)은 붙여 둬요: 따로 떼면 읽는 소리 · 후리가나가 달라져요
    .replace(new RegExp(`(${JA_WORD}{2,})(から|まで|より|は|が|を|に|で|と|の|へ|も|や)(?=${JA_WORD}|[\\s。、！？!?]|$)`, 'g'), (all, w: string, p: string) => (JA_KEEP.has(w + p) ? all : `${w} ${p} `))
    // 두 글자 이상 + です / でした / でしょう / ではありません (何ですか · 時ですか 는 그대로)
    .replace(/(\S{2,}?)(ではありません|でしょう|でした|です)/g, (all, w: string, d: string) => (w.length < 2 || JA_KEEP.has(w) ? all : `${w} ${d}`))
    // 한자 두 글자 이상 + します · しました … (出直します 처럼 す 동사는 그대로)
    .replace(/([㐀-鿿]{2,})(し(?:ましょう|ました|ません|ます|たい|て))/g, (all, w: string, v: string) => (JA_KEEP.has(w) ? all : `${w} ${v}`));
  // 조사만 남은 '。' 같은 조각은 앞 카드에 붙여요
  const out: string[] = [];
  for (const t of spaced.split(/\s+/).filter(Boolean)) {
    if (/^[。、！？!?]+$/.test(t) && out.length) out[out.length - 1] += t;
    else out.push(t);
  }
  return out;
}

/**
 * 띄어쓰기 없이 들린 일본어를 카드(구절) 모양대로 띄어 써요: "窓側の席をお願いします" → "窓側の 席を お願いします".
 * 앞에서부터 카드와 똑같은 조각 → 조금 다른 조각 순으로 찾고, 어느 카드와도 안 맞는 글자는 한 덩어리(틀린 말)로 둬요.
 * 같은 말을 몇 번 다시 나눠도 같은 결과라서, 따라 말하기 화면이 띄어쓰기로 '한 번'을 나눠도 돼요.
 */
export function segmentJa(said: string, words: string[]) {
  // 비교는 히라가나로(s), 보여 주는 조각은 들린 글자 그대로(kept) — 한 글자씩 짝이 맞아요
  const kept = [...said.replace(FULL_WIDTH, halfOf).toLowerCase()].filter((c) => /[a-z0-9\u3005\u3040-\u30ff\u3400-\u9fff]/.test(c) && !/[\u30a0\u30fb]/.test(c)).join('');
  const s = toHira(kept);
  const keys = [...new Set(words.map(jaKey).filter(Boolean))].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let junk = '';
  let at = 0;
  while (at < s.length) {
    let L = 0;
    for (const k of keys) if ((L = jaPrefix(s, at, k, false))) break;
    if (!L) for (const k of keys) if ((L = jaPrefix(s, at, k, true))) break;
    if (L) {
      if (junk) out.push(junk);
      junk = '';
      out.push(kept.slice(at, at + L));
      at += L;
    } else junk += kept[at++];
  }
  if (junk) out.push(junk);
  return out.join(' ');
}

/** 두 낱말을 붙였을 때 같은 글자인지 (끝 한 글자 빠짐까지 인정): "a nice" ↔ "an iced" */
const boundaryShift = (said: string, target: string) =>
  said === target || (said.length === target.length - 1 && target.startsWith(said)) || (soundKey(target).length >= 4 && soundKey(said) === soundKey(target));

/** spoken[j] 부터 단어 w 가 맞으면 몇 칸을 쓰는지 (안 맞으면 0) */
function matchAt(spoken: string[], j: number, w: string) {
  // 한 낱말이 둘로 나뉘어 들린 경우를 먼저: some thing ↔ something
  if (j + 1 < spoken.length && spoken[j] + spoken[j + 1] === w) return 2;
  if (sameWord(spoken[j], w)) return 1;
  // 한 낱말이 둘로 나뉘어 들린 경우: some thing ↔ something (소리로도)
  if (j + 1 < spoken.length && (spoken[j] + spoken[j + 1] === w || (soundKey(w).length >= 4 && soundKey(spoken[j] + spoken[j + 1]) === soundKey(w)))) return 2;
  for (const alt of EXPANDED[w] ?? []) {
    const parts = alt.split(' ');
    if (parts.every((p, k) => spoken[j + k] === p)) return parts.length;
  }
  return 0;
}

type Walk = { count: number; p: number };

/**
 * spoken[p] 부터 words[count] 를 차례로 맞춰 가요. 못 맞추는 낱말에서 멈춰요.
 * 사이에 다른 말이 끼면 틀린 거예요. 단, 이것들은 건너뛰어요:
 * - 음 · 어 같은 군말, 방금 맞힌 말을 다시 한 것 (더듬기)
 * - 고쳐 말하기: 바로 앞 낱말부터 다시 말한 경우 ("to have… to order")
 * - 문장 맨 앞의 잡소리 (free)
 */
function walk(spoken: string[], words: string[], p: number, count: number, opts: { forgive?: number; free?: boolean } = {}, hits: number[] = []): Walk {
  const startCount = count;
  while (count < words.length) {
    const w = cardKey(words[count]);
    if (!w) {
      count++;
      continue;
    }
    const w2 = count + 1 < words.length ? cardKey(words[count + 1]) : '';
    const matched = new Set(words.slice(0, count).map(cardKey));
    const prev = count > 0 ? cardKey(words[count - 1]) : '';
    let found = -1;
    let used = 0;
    let pair = false;
    let clean = true; // p ~ j 사이가 건너뛸 수 있는 말뿐인지
    for (let j = p; j < spoken.length; j++) {
      let u = 0;
      let pr = false;
      // 두 낱말 경계가 다르게 들린 경우: "an iced" ↔ "a nice" (I like ↔ I'd like 같은 진짜 틀림은 안 봐줘요)
      if (w2 && j + 1 < spoken.length && spoken[j] !== w && boundaryShift(spoken[j] + spoken[j + 1], w + w2)) {
        u = 2;
        pr = true;
      } else u = matchAt(spoken, j, w);
      if (u) {
        const free = opts.free && count === startCount;
        const resaid = j > 0 && !!prev && sameWord(spoken[j - 1], prev); // 앞 낱말부터 다시 말함
        if (clean || free || resaid) {
          found = j;
          used = u;
          pair = pr;
          break;
        }
      }
      if (!FILLERS.has(spoken[j]) && !matched.has(spoken[j])) clean = false;
    }
    if (found < 0) {
      // 봐주기: 같은 자리에서 여러 번 틀린 낱말(forgive)은, 바로 그 자리에서 말한 다른 말을 인정해요.
      //   조건: 앞 낱말 바로 뒤에 말했고, 그게 마지막 낱말이거나 그 뒤 낱말이 맞게 이어질 때 (latte 가 nothing 으로 들려도)
      const fits = p < spoken.length && !FILLERS.has(spoken[p]) && (!w2 || (p + 1 < spoken.length && matchAt(spoken, p + 1, w2) > 0));
      if (opts.forgive === count && fits) {
        hits.push(p);
        p += 1;
        count += 1;
        continue;
      }
      break;
    }
    for (let k = found; k < found + used; k++) hits.push(k);
    p = found + used;
    count += pair ? 2 : 1;
  }
  return { count, p };
}

/**
 * 말한 글자에서 문장 단어를 앞에서부터 순서대로 찾아, 몇 장까지 이어졌는지 세요.
 * 중간에 다른 말이 끼어도 괜찮고, 비슷한 소리는 인정해요 (sameWord).
 * - count: 앞에서부터 빠짐없이 이어진 장 수
 * - ahead: 틀린 낱말 뒤에서 맞게 말한 낱말들의 순번 (빠진 낱말만 채우면 바로 이어져요)
 * - wrongAt: 이어지지 못한 곳에서 대신 말한 단어 (said 를 띄어쓰기로 나눈 순번). 말이 거기서 끝났으면 null.
 */
export function matchSpeech(said: string, words: string[], opts: { forgive?: number } = {}) {
  // 일본어는 띄어쓰기 없이 들려요 → 카드 모양대로 조각을 나눠서 같은 길로 봐요
  if (words.some(isJaText)) said = segmentJa(said, words);
  const tokens = said.trim().split(/\s+/).filter(Boolean);
  // 낱말마다 열쇠 (숫자는 영어 낱말로 · 빈 열쇠는 건너뛰어요)
  const keys = tokens.map((t) => {
    const k = wordKey(t).split(' ')[0] ?? '';
    return NUMBERS[k] ?? k;
  });
  const idx = keys.map((k, i) => (k ? i : -1)).filter((i) => i >= 0);
  const spoken = idx.map((i) => keys[i]);
  const hits: number[] = []; // 앞에서부터 순서대로 맞춘 낱말들의 자리
  const { count, p } = walk(spoken, words, 0, 0, { forgive: opts.forgive, free: true }, hits);

  // 틀린 낱말 뒤도 봐요: 그 자리에 다른 말 하나를 했거나(have ↔ order) 빠뜨렸을 때, 그 뒤를 제자리에서 맞게 말했는지.
  //   순서를 바꿔 말한 건(Do you wifi have) 제자리가 아니라서 인정하지 않아요
  const ahead: number[] = [];
  let at = count + 1;
  let from = p;
  while (at < words.length && from < spoken.length) {
    // 빠뜨린 경우(from)로 보려면, 빠진 낱말이 뒤에서 나오지 않아야 해요 (나오면 순서를 바꾼 것)
    const gap = cardKey(words[at - 1]);
    const saidLater = spoken.slice(from).some((t, j) => matchAt(spoken, from + j, gap) > 0);
    const h1: number[] = [];
    const h2: number[] = [];
    const tries = [walk(spoken, words, from + 1, at, {}, h1), saidLater ? { count: at, p: from } : walk(spoken, words, from, at, {}, h2)];
    const first = tries[0].count >= tries[1].count;
    const r = first ? tries[0] : tries[1];
    if (r.count <= at) break;
    for (let k = at; k < r.count; k++) ahead.push(k);
    from = r.p;
    at = r.count + 1;
  }

  // 틀린 낱말 찾기: 음 · 어 같은 군말이나, 방금 맞힌 말을 다시 한 것(더듬기 · 고쳐 말하기)은 틀린 게 아니에요
  const already = new Set(words.slice(0, count).map(cardKey));
  let q = p;
  while (q < spoken.length && (FILLERS.has(spoken[q]) || already.has(spoken[q]))) q++;
  const wrongAt = count < words.length && q < spoken.length ? idx[q] : null;
  // 틀리게 말한 낱말 모두: 앞 순서로 봐서 어긋난 곳부터 끝까지 전부 (뒤에서 맞는 낱말을 말해도 순서가 틀렸으니 오답).
  //   군말(음 · 어)만 빼요
  const wrong: number[] = [];
  if (wrongAt != null) for (let k = q; k < spoken.length; k++) if (!hits.includes(k) && !FILLERS.has(spoken[k])) wrong.push(idx[k]);
  return { count, ahead, wrongAt, wrong, tokens };
}

export const linkedCount = (said: string, words: string[]) => matchSpeech(said, words).count;

/** 섞기 — 처음과 똑같은 순서로 나오면 뒤집어요 */
export function shuffled(n: number) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (n > 1 && a.every((v, i) => v === i)) a.reverse();
  return a;
}

/* ───────────── 스피킹 퀴즈 · My Story · AI 프리토킹 채점 (프로토타입 gradeWords · kwCheck · ftGrade · ftFix) ───────────── */

/** 두 낱말의 편집 거리 (밖에서도 써요) */
export const levenshtein = (a: string, b: string) => editDistance(a, b);

/** 축약형은 펼쳐서 비교 (프로토타입 CONTR) */
const CONTR: Record<string, string> = {
  "i'm": 'i am', "i'd": 'i would', "it's": 'it is', "don't": 'do not', "doesn't": 'does not', "isn't": 'is not', "can't": 'can not', cannot: 'can not',
  "i've": 'i have', "i'll": 'i will', "won't": 'will not', "didn't": 'did not', "couldn't": 'could not', "wasn't": 'was not', "let's": 'let us',
  "what's": 'what is', "that's": 'that is', "there's": 'there is', "you're": 'you are', "we're": 'we are', "they're": 'they are', "she'd": 'she would',
  "he's": 'he is', "she's": 'she is', "aren't": 'are not', "haven't": 'have not', "shouldn't": 'should not', "wouldn't": 'would not', "it'll": 'it will', "we'll": 'we will',
};
const normW = (w: string) => {
  const x = w.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9']/g, '');
  return (CONTR[x] ?? x).split(' ').filter(Boolean);
};

export type WordGrade = { words: string[]; ok: boolean[]; score: number; perfect: boolean };

/** 스피킹 퀴즈: 정답 낱말마다 내 답에 순서대로 있는지 (빠진 낱말은 분홍 칸) */
export function gradeWords(answer: string, key: string): WordGrade {
  const user = answer.split(/\s+/).flatMap(normW);
  const kw = key.split(/\s+/).filter(Boolean);
  let p = 0;
  const ok = kw.map((w) => {
    const parts = normW(w);
    if (!parts.length) return true;
    const at = user.indexOf(parts[0], p);
    if (at < 0) return false;
    if (parts.every((x, k) => user[at + k] === x)) {
      p = at + parts.length;
      return true;
    }
    return false;
  });
  const score = ok.filter(Boolean).length / kw.length;
  return { words: kw, ok, score, perfect: ok.every(Boolean) };
}

/** My Story 키워드 오타 후보에 쓰는 자주 나오는 낱말 (프로토타입 KW_COMMON) */
const KW_COMMON = (
  'home house hotel room office work school cafe coffee shop store mall market restaurant station airport street park gym hospital bank ' +
  'last this next yesterday today tonight morning afternoon evening night week weekend month year monday tuesday wednesday thursday friday saturday sunday lunch dinner breakfast ' +
  'my friend friends family mom dad brother sister boss team online phone laptop order ordered delivery food chicken pizza burger shirt shoes jacket bag ticket tickets seat seats ' +
  'concert movie show train bus taxi flight plane trip travel book booked buy bought get got send sent call called ask asked want wanted return refund exchange change fix broken wrong late ' +
  'cold hot new old big small size color money price free help desk staff manager receipt key password wifi charger battery remote water air how what when where why who'
).split(' ');

const lettersOnly = (w: string) => w.toLowerCase().replace(/[^a-z']/g, '');

/** 아는 낱말과 한두 글자 다르면 오타로 보고 후보 두 개 (없으면 null) */
export function typoSuggest(word: string, extra: string[]) {
  const lw = lettersOnly(word);
  if (lw.length < 3) return null;
  const pool = [...new Set([...extra.map(lettersOnly), ...KW_COMMON])].filter((d) => d.length > 1);
  if (pool.includes(lw)) return null;
  const lim = lw.length > 6 ? 2 : 1;
  const near = pool
    .map((d, k) => ({ d, k, dist: editDistance(d, lw), n: editDistance(d, lw) + (d.startsWith(lw) || lw.startsWith(d) ? -0.5 : 0) + (d[0] === lw[0] ? 0 : 0.3) }))
    .filter((x) => x.dist <= lim)
    .sort((a, b) => a.n - b.n || a.k - b.k)
    .slice(0, 2)
    .map((x) => x.d);
  return near.length ? near : null;
}

export type KeywordCheck =
  | { kind: 'ok' }
  /** 한글 · 영어 낱말이 아닌 것 → 고칠 말 하나 */
  | { kind: 'bad'; msg: string; fix?: string }
  /** 오타 같아요 → 후보 두 개 */
  | { kind: 'typo'; word: string; options: { word: string; value: string }[] };

/**
 * My Story 키워드 검사 (프로토타입 kwCheck). examples: 이 질문 예시 키워드 · allExamples: 주제 상관없이 이 질문의 모든 예시
 */
export function checkKeyword(value: string, examples: string[], allExamples: string[]): KeywordCheck {
  const v = value.trim();
  if (!v) return { kind: 'ok' };
  if (/[ㄱ-ㅎ가-힣]/.test(v)) return { kind: 'bad', msg: '영어로 적어요', fix: examples[0] };
  const bad = v
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => {
      const x = w.replace(/[^a-z']/g, '');
      return x && x !== 'a' && x !== 'i' && (x.length < 2 || !/[aeiouy]/.test(x) || /^(.)\1+$/.test(x));
    });
  if (bad.length) {
    const near = allExamples.flatMap((e) => e.split(' ')).find((w) => editDistance(w.toLowerCase(), bad[0]) <= 1 && bad[0].length > 2);
    return { kind: 'bad', msg: `‘${bad[0]}’는 영어 단어가 아닌 것 같아요`, fix: near ? v.replace(bad[0], near) : examples[0] };
  }
  // 웃음 · 자판 두드리기 (hahaha · ejfhajhdjk · asdf qwer) — 다른 자유 답 화면과 같은 규칙 (2026-12-04)
  if (notEnglish(v)) return { kind: 'bad', msg: '영어 낱말로 적어요', fix: examples[0] };
  const exWords = allExamples.flatMap((e) => e.split(' '));
  for (const w of v.split(/\s+/)) {
    const c = typoSuggest(w, exWords);
    if (!c) continue;
    const cap = /[A-Z]/.test(w[0]);
    return { kind: 'typo', word: w, options: c.map((d) => ({ word: d, value: v.replace(w, cap ? d[0].toUpperCase() + d.slice(1) : d) })) };
  }
  return { kind: 'ok' };
}

/* ───────── 알아볼 수 없는 답 (모든 자유 답 화면이 같이 써요 · 2026-12-04 lesson34/text 에서 옮겨 왔어요) ───────── */

/** 아는 영어 낱말이 하나라도 있나 (asdf · qwer 같은 장난 글자 거르기) — I · my 같은 아주 짧은 말도 쳐요 */
export const hasKnownWord = (v: string) =>
  String(v || '')
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .split(/[^a-z']+/)
    .some((w) => w === 'i' || w === "i'm" || w === 'my' || w === 'a' || COMMON_WORDS.has(w) || COMMON_WORDS.has(w.replace(/(s|ed|ing)$/, '')) || isKnownWord(w));

/** 한 낱말짜리 자판 두드리기 (ejfhajhdjkahdjk · sdkfjsldkfj): 모르는 긴 낱말인데 글자 대부분이 가운데 줄(asdfghjkl)이에요 */
const HOME_ROW = new Set('asdfghjkl');
const mashWord = (w: string) => {
  const x = w.toLowerCase().replace(/[^a-z]/g, '');
  if (x.length < 7 || COMMON_WORDS.has(x) || REAL_WORDS.has(x) || isKnownWord(x)) return false;
  return [...x].filter((c) => HOME_ROW.has(c)).length / x.length >= 0.7;
};

/** 영어가 아닌 답 (한국어로 답했거나 알아볼 수 없는 말) — 고칠 문장이 아니라 다시 묻거나 모범 답을 보여 줘요 */
export function notEnglish(v: string) {
  if (/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(v)) return 'ko' as const;
  const w = String(v || '').replace(/[’‘]/g, "'").trim().split(/\s+/).filter(Boolean);
  if (!w.length || w.every((x) => !/[aeiouy]/i.test(x)) || /^(.)\1{3,}$/.test(w.join(''))) return 'junk' as const;
  // 웃음 · 같은 소리 되풀이 (hahaha · hehehe · lolol · hmmmm) 만 있으면 알아볼 수 없는 답 (2026-12-02)
  const flat = w.join('').toLowerCase().replace(/[^a-z]/g, '');
  if (flat && (/^(.{1,3}?)\1{2,}.?.?$/.test(flat) || /^(h+[aeio]+){2,}h*$/.test(flat) || /^(lo?l|kk+|zz+|hm+|ugh|ah+|oh+)+$/.test(flat))) return 'junk' as const;
  // 두 낱말 이상인데 아는 영어 낱말(I · my · the · is …)이 하나도 없으면 자판 두드리기 (asdf qwer zxcv · 2026-12-02)
  if (w.length >= 2 && !hasKnownWord(v)) return 'junk' as const;
  // 한 낱말 자판 두드리기 (ejfhajhdjkahdjk — 상황 맵 AI 대화에서 아무 교정 없이 넘어가던 것 · 2026-12-04)
  if (w.length === 1 && mashWord(w[0])) return 'junk' as const;
  return null;
}

/**
 * 영어 · 일본어 대화 모두: 알아볼 수 없는 답인지 ('ko' 한국어 · 'junk' 장난 글자 · 웃음). ja = 일본어 대화.
 * 채점(gradeTalk · 상황 맵 grade) · 자연스럽게 말하기(levelUp) · 답하기 화면이 같은 규칙을 써요.
 */
export const unreadable = (v: string, ja = false) => (ja ? notJapanese(v) : notEnglish(v));

/** 알아볼 수 없는 답에 다시 물을 때 한 줄 */
export const unreadableWhy = (bad: 'ko' | 'junk', ja = false) => (bad === 'ko' ? (ja ? '일본어로 답해 볼까요?' : '영어로 답해 볼까요?') : ja ? '일본어 문장으로 답해 볼까요?' : '영어 문장으로 답해 볼까요?');

/* AI 프리토킹 리액션: 답에 맞춰요 (아무 답에나 칭찬하지 않아요) */
const FT_FILLER = new Set(['haha', 'hahaha', 'hah', 'lol', 'lmao', 'hehe', 'ok', 'okay', 'yes', 'yeah', 'yep', 'no', 'nope', 'hmm', 'hm', 'um', 'uh', 'idk', 'sure', 'maybe', 'thanks', 'thank', 'wow', 'oh', 'cool', 'nice', 'good', 'fine']);

export type TalkGrade = { k: 'weak' | 'ok' | 'good'; why: string; reason: boolean; pattern: boolean; words: number };

/**
 * 약함: 2단어 이하 · haha / ok / yes 같은 말뿐 · 영어가 아님 → 칭찬 없이 다시 물어요
 * 보통: 짧은 한 문장 → 'I see.' + 이유를 붙여 보라는 한 줄
 * 좋음: 이유(because · so …)나 오늘의 패턴을 넣었거나 7단어 이상
 * patterns: 오늘의 패턴 정규식 글자 (프로토타입 p.re)
 */
export function gradeTalk(v: string, patterns: string[], ja: boolean = /[\u3040-\u30ff\u3400-\u9fff]/.test(v)): TalkGrade {
  // 알아볼 수 없는 답(한국어 · 장난 글자 · 웃음)은 길이와 상관없이 약한 답 — 세 낱말 장난 글자가 'I see.'로 넘어가던 것 (2026-12-04)
  const bad = unreadable(v, ja);
  if (bad) return { k: 'weak', why: unreadableWhy(bad, ja), reason: false, pattern: false, words: 0 };
  // 일본어 답: 낱말 대신 글자 수 · 이유 말(から · ので · けど · し)로 봐요
  if (ja) {
    const t = v.replace(/《[^》]*》/g, '').replace(/[\s。、！？!?]/g, '');
    const words = t.length;
    const reason = /(から|ので|けど|ため|し、|でも|だから)/.test(v);
    const pattern = patternsUsed(v, patterns).some(Boolean);
    const base = { reason, pattern, words };
    if (/[가-힣]/.test(v) && words < 6) return { ...base, k: 'weak', why: '일본어로 답해 볼까요?' };
    if (words < 5) return { ...base, k: 'weak', why: '한 문장으로 답해 볼까요?' };
    if (pattern) return { ...base, k: 'good', why: '오늘의 패턴을 썼어요' };
    if (reason) return { ...base, k: 'good', why: '이유까지 말했어요' };
    if (words >= 14) return { ...base, k: 'good', why: '' };
    return { ...base, k: 'ok', why: '「〜から」로 이유를 붙여 보면 더 좋아요' };
  }
  const t = String(v || '').toLowerCase().replace(/[’]/g, "'");
  const ws = t.match(/[a-z']+/g) || [];
  const real = ws.filter((w) => !FT_FILLER.has(w));
  const base = { reason: false, pattern: false, words: ws.length };
  if (/[가-힣]/.test(t) && ws.length < 3) return { ...base, k: 'weak', why: '영어로 답해 볼까요?' };
  if (ws.length < 3 || real.length < 2) return { ...base, k: 'weak', why: '한 문장으로 답해 볼까요?' };
  const reason = /\b(because|so|since|that's why|and|but|when|if)\b/.test(t);
  const pattern = patternsUsed(v, patterns).some(Boolean);
  if (pattern) return { ...base, reason, pattern, k: 'good', why: '오늘의 패턴을 썼어요' };
  if (reason) return { ...base, reason, pattern, k: 'good', why: '이유까지 말했어요' };
  if (ws.length >= 7) return { ...base, reason, pattern, k: 'good', why: '' };
  return { ...base, reason, pattern, k: 'ok', why: 'because로 이유를 붙여 보면 더 좋아요' };
}

/** 오늘의 패턴마다 썼는지 */
export const patternsUsed = (text: string, patterns: string[]) => patterns.map((re) => new RegExp(re, 'i').test(String(text).replace(/[’]/g, "'")));

/** 고치기 사전 (프로토타입 FT_WORDS) — 여기에 없는 낱말은 한두 글자 차이 나는 아는 낱말로 고쳐 보여요 */
const FT_WORDS = (
  'i you he she it we they me my your his her our their this that these those a an the and but or so because if when what where why how who which do does did done have has had having be is am are was were been being can could will would should may might must not no yes to of in on at for with from by about as up down out over into than then there here very really just too also only more most some any all every each many much one two three good bad big small new old hot cold nice great quiet loud soft hard window bed room hotel view city night ocean mountain coffee machine food pizza pasta package order ordered wrong right store call called ask asked send sent new one refund back usually say said something politely let go small it depends situation like want get got make made eat ate drink went go going come came see saw look looks looked work works worked working wifi wi-fi phone charger password key water air conditioner problem staff front desk please thanks thank sorry okay ok sure think know feel tired busy happy sad today tonight yesterday weekend week time day morning lunch dinner home office cafe shop friend friends family lucky never ever always sometimes often first last next people place thing things kind favorite best better well again still alone sister brother motivation recharge sleep sleeping walk walking weather mood loud places cooking calls guitar lessons blog start try'
).split(' ');

/**
 * 진짜 영어 낱말인데 작은 사전에 없어서 '오타'로 잘못 고쳐지던 것들 (oat → out · quiet → quite · 2026-12-02).
 * 규칙 교정(fixSentence · lesson34 aiFix)은 이 낱말을 고치지 않아요. 실제 앱은 서버 AI 교정이라 이런 일이 없어요.
 * 비슷하게 생긴 진짜 낱말 짝(than · then, lose · loose …)과 생활 낱말(음식 · 취미 · 일상)을 넣었어요.
 */
/** 자주 쓰는 낱말 (Lv.0~4 규칙 교정이 같이 써요 · 이 낱말은 오타로 고치지 않아요 · love → live 로 바꾸던 것 2026-12-02) */
export const COMMON_WORDS = new Set<string>('two three four five six seven eight nine ten eleven twelve twenty thirty hundred second third a about actually after again all also always am an and annoying any anything are around as ask at away back bad be beach because been before being best better big book bored boring both busy but buy by call came can car care cat change cheap child city class close coffee cold come cook cool could country crazy cute dad day days definitely different do does dog done door down drama drink drive during each early easy eat else end enjoy enough especially even evening ever every everyone everything exactly example family famous far fast favorite feel few find fine first food for free friend friends from fun funny game get give go going good got great had happy hard has have he health hear help her here him his hobby home hope hot hour house how hungry husband idea if important in interesting into is it just keep kind know language last late later learn least leave less let life like little live long look lot love lunch make many maybe me mean meet might mind money more morning most mother movie much music must my name need never new next nice night no not nothing now of off often old on once one only or other our out over own parents party people person phone picture place plan play please popular pretty probably problem quite rain read ready really reason relax remember rest right run same say school see seem should show since sister sleep slow small so some someone something sometimes song soon sorry special spend sport start stay still stop story study such summer sure take talk teacher tell than thank that the their them then there these they thing things think this those though time tired to today together tomorrow too travel tried trip true try understand until up us use usually very visit wait walk want was watch water way we weather week weekend weekends well went were what when where which while who why will winter with without work worry would write wrong year years yes yesterday yet you young your yourself'.split(' '));

export const REAL_WORDS = new Set<string>(
  'accept advice advise affect alive almond angel angle band bands bean beans beer bike biking bitter board bored boss bread breakfast bus cake calm cat cats cheese close clothes cloths cold commute cookie cookies cool coworker coworkers dairy desert dessert diary dog dogs drama dramas effect except farm for fore form four freezing from full game games gym hike hiking hole honey hot hour hungry ice iced idol idols its juice kpop latte lay lie life live loose lose loud mail male matcha meal meat meet meeting meetings milk mocha movie movies noisy oat oats office one our pair peace pear pepper pet pets piece plain plane queue quiet quit quite relaxed relaxing rice right run running salt salty sea see series show shows sleepy snack snacks soda some son song songs sour soy spicy stressed stressful subway sugar sum sun sweet swim swimming tail tale taxi tea than their then there though thought threw through throw tired to too tough train two waist wait ware warm waste weak wear weather week weight were where whether whole wine won write yoga'.split(' '),
);

export type FixPart = { t: string; fix?: string; spelling?: boolean };

/**
 * 고치기 (프로토타입 ftFix): 스펠링(아는 낱말과 한두 글자 차이) + 자주 틀리는 문법 몇 가지
 * (don't ↔ doesn't, he have → has, a + 모음 → an, 소문자 i → I). 실제 앱은 AI 교정으로 바꿔요.
 * known: 이 대화에 나온 낱말 (질문 · 예시 답 · 오늘의 패턴)
 */
/** 자판에서 이웃한 글자 */
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const keyNear = (a: string, b: string) => {
  const r1 = KEY_ROWS.findIndex((r) => r.includes(a));
  const r2 = KEY_ROWS.findIndex((r) => r.includes(b));
  return r1 >= 0 && r2 >= 0 && Math.abs(r1 - r2) <= 1 && Math.abs(KEY_ROWS[r1].indexOf(a) - KEY_ROWS[r2].indexOf(b)) <= 1;
};
/**
 * 오타처럼 보이는 차이만 고쳐요: 같은 길이에서 바뀐 글자는 자판 이웃 글자이거나 두 글자 뒤바뀜이어야 해요
 * (short → sport · shirt 처럼 사전에 없는 진짜 낱말을 바꾸던 것 · 실기기 2026-12-02). 길이가 다르면(빠짐 · 더함) 그대로 오타로 봐요.
 */
/** 모음 하나만 다른 모음으로 (seet → seat · frend → friend 가 아니라 같은 길이) — 철자 실수예요 (2026-12-09) */
const vowelSwap = (typed: string, word: string) => {
  if (typed.length !== word.length) return false;
  const d = [...typed].map((c, i) => (c !== word[i] ? i : -1)).filter((i) => i >= 0);
  return d.length === 1 && /[aeiou]/.test(typed[d[0]]) && /[aeiou]/.test(word[d[0]]);
};
const slipLike = (typed: string, word: string) => {
  // 길이가 다르면 첫 글자는 같아야 해요 (beach → each 처럼 첫 글자를 떼면 다른 낱말이에요)
  if (typed.length !== word.length) return typed[0] === word[0];
  if (vowelSwap(typed, word)) return true;
  const d = [...typed].map((c, i) => (c !== word[i] ? i : -1)).filter((i) => i >= 0);
  if (d.length === 2 && d[1] === d[0] + 1 && typed[d[0]] === word[d[1]] && typed[d[1]] === word[d[0]]) return true;
  return d.every((i) => keyNear(typed[i], word[i]));
};

/** 이웃한 두 글자만 뒤바뀌었나 (wnat ↔ want · freind ↔ friend) */
export const swapped = (typed: string, word: string) => {
  if (typed.length !== word.length) return false;
  const d = [...typed].map((c, i) => (c !== word[i] ? i : -1)).filter((i) => i >= 0);
  return d.length === 2 && d[1] === d[0] + 1 && typed[d[0]] === word[d[1]] && typed[d[1]] === word[d[0]];
};

/**
 * 문장 흐름 (2026-12-09 사용자: 바른 문장은 낱말 하나가 아니라 문장 전체 흐름을 봐요).
 * 실제 앱은 AI 가 문장 전체를 읽고 고쳐요 — 아래는 AI 를 못 쓸 때 · AI 를 기다리는 동안의 규칙 교정이 앞뒤 낱말을 보게 하는 것.
 */
/** 이 화면 문장들에서 나란히 나오는 두 낱말 ('a window' · 'window seat') */
export function pairsOf(texts: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const t of texts) {
    const w = String(t || '')
      .toLowerCase()
      .replace(/[’]/g, "'")
      .split(/[^a-z'-]+/)
      .filter(Boolean);
    for (let i = 1; i < w.length; i++) out.add(`${w[i - 1]} ${w[i]}`);
  }
  return out;
}
/**
 * 오타 고칠 후보가 앞 낱말(고친 판) · 뒤 낱말과 이 화면 문장에서 나란히 나오는지 — 'windo seet' 는 window 다음이라 seat (sweet 아님).
 * 거리가 같은 후보 사이에서만 써요 (더 먼 후보를 앞뒤 낱말 때문에 고르지 않아요 · the · a · I 뒤 낱말은 너무 흔해서)
 */
export const fitsFlow = (pairs: ReadonlySet<string> | undefined, prev: string, cand: string, next: string) =>
  !!pairs && ((!!prev && pairs.has(`${prev} ${cand}`)) || (!!next && pairs.has(`${cand} ${next}`)));

/** want · need 뒤에 바로 오면 to 가 빠진 동사 (I want check → I want to check) — 명사로도 쓰는 낱말(book · change · drink · order)은 빼요 */
const TO_VERBS = new Set('ask buy check eat find get go have know leave make pay see sit stay take try use visit wait'.split(' '));
/** 숫자 뒤 복수로 쓰는 셀 수 있는 낱말 (two bag → two bags) */
const COUNT_NOUNS = new Set('bag ticket night day week hour minute seat room bottle cup glass kilo piece friend box bus coffee sandwich key'.split(' '));
const NUMS = /^(two|three|four|five|six|seven|eight|nine|ten|[2-9]|10)$/i;
/** 숫자 뒤 낱말 다음에 와도 '숫자 + 복수'로 보는 말 — 그 밖의 낱말이 오면 'two day trip' · 'five minute walk' 처럼 꾸미는 말이라 그대로 */
const AFTER_COUNT = new Set('please and or for to in at on with of from left today tonight now here there total each'.split(' '));
/** 이 말 뒤 숫자는 번호 (the 2 bus · room 5 key · gate 3) */
const NUMBER_LABEL = /^(a|the|room|bus|gate|platform|number|no|seat|line|exit|floor)$/i;
/** 이 말 뒤 want · need 는 명사 (my needs · the need) */
const DETERMINER = /^(a|an|the|my|your|his|her|our|their|its|this|that|these|those)$/i;
const ENDS_PUNCT = /[.,!?;:…]$/;
/**
 * 하나 · 둘 세는 이름 — 동사 뒤에 관사 없이 혼자 오면 a / an 을 채워요 (I want window seat → I want a window seat · 2026-12-10).
 * 셀 수 없는 것(water · coffee · rice · help · information …)은 넣지 않아요 — 'I want water' 는 그대로 맞아요.
 */
export const ARTICLE_NOUNS = new Set(
  'seat ticket room table taxi cab receipt bag suitcase map menu reservation refund towel blanket pillow bottle cup glass box key card charger adapter umbrella sandwich burger locker cart straw fork spoon knife napkin pen upgrade discount pass car bike check-in boarding-pass bed view game show drama movie film book song app job house apartment dog cat trip phone laptop computer camera question idea problem plan hobby restaurant cafe concert class course hotel city place day weekend friend picture photo'.split(' '),
);
/** 부탁할 때 쓰는 이름 (처음 목록) — like 뒤에도 a 를 채워요 (I'd like window seat) */
const TRAVEL_NOUNS = new Set('seat ticket room table taxi cab receipt bag suitcase map menu reservation refund towel blanket pillow bottle cup glass box key card charger adapter umbrella sandwich burger locker cart straw fork spoon knife napkin pen upgrade discount pass car bike check-in boarding-pass bed view'.split(' '));
/** 관사와 이름 사이에 올 수 있는 꾸미는 말 (a window seat · an early check-in · a double room) */
const ARTICLE_MODS = new Set('window aisle middle single double twin king queen big small large extra quiet early late cheap new clean ocean sea city garden hotel boarding carry-on hand paper plastic front back corner non-smoking smoking spare luggage phone video mobile online board good great nice bad fun popular famous interesting funny little long short hard easy beautiful busy old korean japanese english spanish american local free'.split(' '));
/** 좋아하는 것(게임 · 드라마 …)은 보통 복수 — I like game 에 a 를 붙이지 않아요 (I like games 가 맞아서 · 바른 문장은 AI 몫) */
/** 문장 첫 이름 덩어리 바로 뒤에 오는 동사 (주어로 보는 때) */
const SUBJ_VERBS = /^(is|was|pulls|makes|helps|keeps|gets|takes|gives|brings|feels|sounds|looks|seems|can|will|would|costs)$/;
const NATION = /^(korean|japanese|english|spanish|american)$/i;
const LIKE_VERBS = /^(like|likes|love|loves|hate|hates|enjoy|enjoys)$/;
/** 전치사 · be 뒤는 꾸미는 말이 있을 때만 (hooked on new game → on a new game · in bed · at home 은 그대로) */
const ART_PREP_BE = /^(on|in|at|to|for|with|about|from|of|into|is|was|it's|that's|he's|she's)$/;
/** 이 동사 바로 뒤 이름 덩어리에 관사가 없으면 채워요 (전치사 뒤는 the 일 때가 많아 건드리지 않아요) */
const ARTICLE_VERBS = new Set("want wants need needs like have has get got book reserve check order buy take rent bring borrow find use keep".split(' '));
/** 이름 덩어리 바로 뒤에 와도 '이름이 여기서 끝난다'로 보는 말 — 그 밖의 낱말이 오면(room service · seat preference) 건드리지 않아요 */
const NP_END = new Set('please and or but so because when if for to in at on with of from near now today tonight tomorrow here there by every this next'.split(' '));
const anOf = (w: string) => (/^[aeiou]/i.test(w) && !/^(uni|use|one|eu)/i.test(w) ? 'an' : 'a');
const pluralOf = (w: string) => (/(s|x|ch|sh)$/i.test(w) ? `${w}es` : /[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);

/**
 * 앞뒤 낱말을 보고 고치는 규칙 — 낱말 하나만 봐서는 안 보이는 것: want · need 뒤 빠진 to, 숫자 뒤 단수 낱말.
 * 확실할 때만 고쳐요: 사이에 문장부호가 있으면(want, go) · 명사 want/need(my needs) · 번호 숫자(the 2 bus) · 꾸미는 말(two day trip)은 그대로.
 * W = 빈칸을 뺀 낱말 조각 (오타를 고친 뒤에 불러요 · 조각을 그대로 고쳐요)
 */
export function fixFlow(W: { t: string; fix?: string }[]) {
  const raw = (p?: { t: string; fix?: string }) => (p ? (p.fix ?? p.t).trim() : '');
  const word = (p?: { t: string; fix?: string }) => raw(p).replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, '');
  W.forEach((p, k) => {
    const w = word(p).toLowerCase();
    const next = word(W[k + 1]).toLowerCase();
    const prev = word(W[k - 1]).toLowerCase();
    const prev2 = word(W[k - 2]).toLowerCase();
    const cur = raw(p);
    const lead = (p.fix ?? p.t).slice(0, (p.fix ?? p.t).indexOf(cur));
    if (/^(want|wants|need|needs)$/.test(w) && TO_VERBS.has(next) && !ENDS_PUNCT.test(cur) && !DETERMINER.test(prev)) {
      p.fix = lead + cur.replace(word(p), `${word(p)} to`);
      return;
    }
    const countEnds = !W[k + 1] || ENDS_PUNCT.test(cur) || AFTER_COUNT.has(next);
    if (NUMS.test(prev) && !ENDS_PUNCT.test(raw(W[k - 1])) && !NUMBER_LABEL.test(prev2) && COUNT_NOUNS.has(w) && countEnds) p.fix = lead + cur.replace(word(p), pluralOf(word(p)));
  });
  // 빠진 a / an (문장 흐름: 동사 + [꾸미는 말] + 세는 이름 하나로 끝나는 덩어리) — want · need + to 와 복수를 고친 뒤에 봐요
  W.forEach((p, k) => {
    const w = word(p).toLowerCase();
    if (!ARTICLE_NOUNS.has(w)) return;
    const next = word(W[k + 1]).toLowerCase();
    const npEnds = !W[k + 1] || ENDS_PUNCT.test(raw(p)) || NP_END.has(next);
    let s = k;
    while (s > 0 && ARTICLE_MODS.has(word(W[s - 1]).toLowerCase()) && !ENDS_PUNCT.test(raw(W[s - 1]))) s--;
    const before = W[s - 1];
    const starts = !before || /[.!?]$/.test(raw(before));
    // 문장 첫머리 주어: Good book pulls me in → A good book pulls me in (꾸미는 말 + 이름 + 동사일 때만 · 나라 말은 복수일 때가 많아 빼요)
    if (starts) {
      if (s === k || !SUBJ_VERBS.test(next) || NATION.test(word(W[s]))) return;
    } else {
      if (!npEnds || ENDS_PUNCT.test(raw(before))) return;
      const verb = word(before).toLowerCase();
      const byVerb = ARTICLE_VERBS.has(verb) && !(LIKE_VERBS.test(verb) && !TRAVEL_NOUNS.has(w));
      const byPrep = ART_PREP_BE.test(verb) && s < k;
      if (!byVerb && !byPrep) return;
      // have room (for …) = 자리가 있다 — 관사 없이 맞아요
      if (w === 'room' && s === k && /^(have|has)$/.test(verb)) return;
    }
    const first = W[s];
    const t = first.fix ?? first.t;
    const at = t.search(/[A-Za-z]/);
    if (at < 0) return;
    const body = t.slice(at);
    // 첫머리 대문자는 관사로 옮겨요 (Good book → A good book)
    first.fix = starts && /^[A-Z][a-z]/.test(body) ? `${t.slice(0, at)}${anOf(body) === 'an' ? 'An' : 'A'} ${body[0].toLowerCase()}${body.slice(1)}` : `${t.slice(0, at)}${anOf(body)} ${body}`;
  });
}

/**
 * 낱말 하나를 앞 낱말과 함께 보는 문법 규칙 (레슨 fixSentence · 상황 맵 fixParts 같아요) — 고칠 낱말이 없으면 null.
 * c = 문장부호를 뗀 낱말 · prev / prev2 = 앞 낱말 둘 · next = 뒤 낱말 (모두 문장부호 뗀 원래 글)
 */
export function grammarFix(c: string, prev: string, prev2: string, next: string): string | null {
  const lc = c.toLowerCase();
  if (lc === 'i' && c === 'i') return 'I';
  if (lc === "don't" && (/^(it|he|she|this|that)$/.test(prev) || /^(the|my|your|his|her|our|this|that)$/.test(prev2))) return "doesn't";
  if (lc === "doesn't" && /^(i|you|we|they)$/.test(prev)) return "don't";
  if (lc === 'have' && /^(he|she|it)$/.test(prev)) return 'has';
  if (lc === 'has' && /^(i|you|we|they)$/.test(prev)) return 'have';
  if (lc === 'a' && next && /^[aeiou]/i.test(next) && !/^(uni|use|one|eu)/i.test(next)) return 'an';
  return null;
}

/** 오타 후보를 고를 때 볼 앞 낱말(이미 고친 판) · 뒤 낱말 — 소문자 · 문장부호 없이 */
export function neighbours(W: { t: string; fix?: string }[], k: number) {
  const bare = (s?: string) => (s ?? '').replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '').toLowerCase();
  return { prev: bare(W[k - 1] && (W[k - 1].fix ?? W[k - 1].t)), next: bare(W[k + 1]?.t) };
}

export function fixSentence(text: string, known: string[]): FixPart[] {
  const dict = new Set([...FT_WORDS, ...REAL_WORDS, ...COMMON_WORDS]);
  known.forEach((x) =>
    String(x || '')
      .toLowerCase()
      .replace(/[’]/g, "'")
      .split(/[^a-z'-]+/)
      .forEach((w) => w && dict.add(w.replace(/^'+|'+$/g, ''))),
  );
  const parts: FixPart[] = String(text)
    .replace(/[’]/g, "'")
    .split(/(\s+)/)
    .map((t) => ({ t }));
  const W = parts.filter((p) => p.t.trim());
  // 이 과 문장에서 나란한 두 낱말 — 오타 후보를 앞뒤 낱말과 이어지는 것으로 골라요
  const pairs = pairsOf(known);
  const core = (p: FixPart) => p.t.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '');
  const setFix = (p: FixPart, word: string) => {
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
    // 아는 낱말의 -s · -es · -ed · -ing · -ly 꼴도 맞는 낱말이에요 (makes → make 로 잘못 고치던 버그 · 2026-12-02)
    const stemKnown = [/s$/, /es$/, /ed$/, /d$/, /ing$/, /ly$/].some((re) => re.test(lc) && dict.has(lc.replace(re, ''))) || dict.has(lc.replace(/ing$/, 'e')) || dict.has(lc.replace(/ies$/, 'y'));
    // 흔한 영어 낱말(isKnownWord)은 사전에 없어도 맞는 낱말 — near → hear · station → situation 으로 바꾸던 일 (2026-12-09)
    if (lc.length < 3 || dict.has(lc) || stemKnown || isKnownWord(lc) || (/^[A-Z]/.test(c) && k > 0) || /\d/.test(c)) return;
    const lim = lc.length > 6 ? 2 : 1;
    const nb = neighbours(W, k);
    let best = '';
    let bd = 9;
    let bestFit = false;
    let bestVs = false;
    for (const d of dict) {
      if (Math.abs(d.length - lc.length) > lim) continue;
      // 두 글자 뒤바뀜(wnat → want)은 한 번 틀린 것 — 0.5 로 쳐서 자판 이웃 글자 바꿈(wnat → what)보다 먼저 골라요 (상황 맵 · 레슨 교정이 다르게 고치던 것 · 2026-12-04)
      const v = swapped(lc, d) ? 0.5 : editDistance(d, lc);
      // 자판 실수 같지 않아도 앞뒤 낱말과 이어지면 후보예요 (window 다음 seet → seat · 문장 흐름 2026-12-09)
      const fit = fitsFlow(pairs, nb.prev, d, nb.next);
      if (v > lim || !(slipLike(lc, d) || fit)) continue;
      // 거리 → 같은 거리면 앞뒤 낱말과 이어지는 것 → 모음 하나만 바뀐 것(seet → seat, sweet 아님) → 첫 글자가 같은 것 → 글자가 빠진 것(lke → like)
      const vs = vowelSwap(lc, d);
      const tie = fit !== bestFit ? fit : vs !== bestVs ? vs : d[0] === lc[0] && (best[0] !== lc[0] || d.length > best.length);
      if (v < bd || (v === bd && tie)) {
        bd = v;
        best = d;
        bestFit = fit;
        bestVs = vs;
      }
    }
    const b = best;
    if (b) {
      setFix(p, c[0] === c[0].toUpperCase() ? b[0].toUpperCase() + b.slice(1) : b);
      p.spelling = true;
    }
  });
  fixFlow(W);
  capFirstWhenFixed(W);
  return parts;
}

/**
 * 고칠 곳이 있으면 첫 낱말 첫 글자도 대문자로 — 바른 문장이 'can I have …' 처럼 소문자로 시작하던 일 (2026-12-09).
 * 다른 고칠 곳이 없으면 그대로예요 (대문자만으로 고칠 곳을 만들지 않아요). W = 빈칸을 뺀 낱말 조각 (조각을 그대로 고쳐요).
 * 문장부호만 있는 앞 조각(...)은 건너뛰고, 숫자로 시작하는 낱말(3pm · 2nd)은 그대로 — 낱말 가운데 글자를 올리지 않아요
 */
export function capFirstWhenFixed(W: { t: string; fix?: string }[]) {
  if (!W.some((p) => p.fix != null)) return;
  const first = W.find((p) => /[A-Za-z0-9\u00C0-\u024F]/.test(p.fix ?? p.t));
  if (!first) return;
  const t = first.fix ?? first.t;
  const m = t.match(/^([^A-Za-z0-9\u00C0-\u024F]*)([a-z\u00DF-\u00FF])/);
  if (m) first.fix = m[1] + m[2].toUpperCase() + t.slice(m[0].length);
}

/**
 * 칭찬은 문장 전체가 맞을 때만 (사용자 요청 2026-12-10) — 규칙 교정이 고칠 데를 찾으면 칭찬 대신 '아까워요' 말을 써요.
 * 대문자 · 문장부호만 다르면 고칠 데 없는 걸로 봐요 (바른 문장 칸이 안 뜨는 것과 같아요).
 */
export function needsFix(text: string, known: string[] = [], ja: boolean = isJaText(text)): boolean {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, '');
  const fixed = ja ? fixJa(text) : fixedText(fixSentence(text, known));
  return plain(fixed) !== plain(text);
}

/**
 * 문장 흐름 규칙(fixFlow: want to · 숫자 뒤 복수 · 빠진 a / an)만 글 한 줄에 — 다른 규칙 교정(Lv.3·4 aiFix 등)이 끝낸 글에 덧붙여요.
 * 돌려주는 edits 는 '낱말 → 고친 낱말' 꼴이에요.
 */
export function flowFix(text: string): { text: string; edits: string[] } {
  const parts: { t: string; fix?: string }[] = text.split(/(\s+)/).map((t) => ({ t }));
  const W = parts.filter((p) => p.t.trim());
  fixFlow(W);
  const edits = W.filter((p) => p.fix != null).map((p) => `${p.t.replace(/[^A-Za-z']+$/, '')} → ${(p.fix ?? '').replace(/[^A-Za-z']+$/, '')}`);
  return { text: parts.map((p) => p.fix ?? p.t).join(''), edits };
}

/** 고칠 데가 있을 때 칭찬 자리에 쓰는 말 (모든 대화 같아요) */
export const almostWord = (ja: boolean) => (ja ? 'おしい！' : 'Almost!');

/** 고친 문장 한 줄 (저장용) */
export const fixedText = (parts: FixPart[]) =>
  parts
    .map((p) => p.fix ?? p.t)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
