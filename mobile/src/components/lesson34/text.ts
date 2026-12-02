/*
 * Lv.3 · 4 문장 도우미 — 프로토타입 규칙(nrm · wordRe · phraseRe · splitAnswer · polish …) 그대로.
 * 실제 앱은 '칸 나누기 · 교정 · 업그레이드'를 AI(`/ai/feedback`)가 해요. 여기는 프로토타입과 같은 규칙 기반이에요.
 */
import { endMark } from '@/lib/end-mark';
import type { LiveFix } from '@/data/lessons34';
import { REAL_WORDS } from '@/lib/words';

export const nrm = (v: string) => String(v || '').replace(/[’‘]/g, "'");
export const escRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]");
/** 낱말 수 */
export const words = (s: string) => (s || '').trim().split(/\s+/).filter(Boolean).length;
/** 문장 수 (because · and then 같은 이음말도 문장 경계로) — 프로토타입 sentN */
export const sentN = (v: string) =>
  String(v || '')
    .split(/[.!?]+|\s(?=(?:because|and then|so|but|also|for example|plus)\b)/i)
    .filter((x) => words(x) >= 2).length;
/** 마침표로 나눈 문장 수 — 프로토타입 sentences */
export const sentences = (s: string) => (s || '').split(/[.!?]+/).filter((x) => x.trim().split(/\s+/).length >= 2).length;
/** 프리토킹 레벨 말하기 · 쓰기는 2문장 이상 · 필수 (짧은 · 정답형 문제는 빼고 · 2026-11-29 3 → 2, 못 채우면 다음으로 못 넘어가요) */
export const MIN_SENT = 2;
/** 레벨마다 필수 문장 수 (사용자 결정 2026-12-01): Lv.3 은 1문장 · Lv.4 는 2문장 */
export const minSentOf = (lv?: number) => (lv === 3 ? 1 : MIN_SENT);
export const fmtS = (n: number) => `${Math.floor(Math.max(n, 0) / 60)}:${String(Math.max(n, 0) % 60).padStart(2, '0')}`;
export const capFirst = (v: string) => String(v).replace(/(^|[.!?]\s+)([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());

/** 키워드 첫 낱말로 찾기 (stay → stay, restore → restor) */
export const wordRe = (w: string) => new RegExp('\\b' + escRe(w.split(' ')[0].replace(/e$/, '')), 'i');
// 표현은 느슨하게 찾아요 (be obsessed with → was obsessed with)
const PH_STOP = new Set(['be', 'a', 'an', 'the', 'to', 'onto', 'of', 'go', 'change', 'create']);
const stemW = (x: string) => x.replace(/(ies|es|s|ed|ing|e)$/, '') || x;
/** 불규칙 동사 (came clean · took a peek · held …) — 표현 찾기에서 과거형도 찾아요 (2026-12-02) */
const IRREG: Record<string, string> = { come: 'c[oa]m', take: 't(?:ak|ook)', make: 'ma(?:k|d)', get: 'g[eo]t', give: 'g[ia]v', keep: 'ke(?:ep|pt)', hold: 'h[oe]ld', feel: 'fe(?:el|lt)', tell: 't(?:ell|old)', think: 'th(?:ink|ought)', sneak: 'sn(?:eak|uck)', grow: 'gr[eo]w', run: 'r[au]n', fall: 'f[ae]ll', break: 'br(?:eak|ok)', catch: 'ca(?:tch|ught)', hang: 'h[au]ng', say: 'sa(?:y|id)', see: 's(?:ee|aw)', play: 'play' };
/** 표현 안의 자리 낱말 (count your blessings → my · her 도 · hold someone’s attention → the class’s 도) */
const PH_SLOT = new Set(['your', 'my', 'his', 'her', 'their', 'our', 'someone', "someone's", 'something', "one's"]);
export const phraseRe = (w: string) =>
  new RegExp(
    nrm(w)
      .toLowerCase()
      .replace(/[.?!,]/g, '')
      .split(/\s+/)
      .filter((x) => x && !PH_STOP.has(x))
      .map((x) => (PH_SLOT.has(x) ? "[\\w’']+" : IRREG[x] ?? escRe(stemW(x))))
      .join('\\w*\\s+(?:\\w+\\s+){0,2}') + '\\w*',
    'i',
  );

/** 표현 자리 통째로 찾기 (빈칸 · 형광펜): 낱말 그대로 이어서 (be → was · 자리 낱말 your · someone → my · the class’s · goes · moving 같은 활용형까지) */
const SLOT_W = new Set(['your', 'my', 'his', 'her', 'their', 'our', 'someone', 'someone’s', "someone's", 'something', 'one’s', "one's"]);
export const fullPhraseRe = (w: string) =>
  new RegExp(
    '\\b' +
      w
        .toLowerCase()
        .split(/\s+/)
        .map((x) => (x === 'be' ? '\\w+' : SLOT_W.has(x) ? "(?:[\\w’']+\\s+)?[\\w’']+" : escRe(x.replace(/(e|s)$/, '')) + '\\w*'))
        .join('\\s+'),
    'i',
  );

export function shuffle<T>(a: readonly T[]) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
export const pickOne = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

/** 형광펜 조각: 내 말에서 키워드 · 표현 부분 (프로토타입 markWords) */
export function markParts(v: string, res: RegExp[] = []) {
  const hits: [number, number][] = [];
  res.forEach((re) => {
    const g = new RegExp('(' + re.source + '[a-z]*)', 'ig');
    let m: RegExpExecArray | null;
    while ((m = g.exec(v))) {
      if (!m[0].length) break;
      hits.push([m.index, m.index + m[0].length]);
    }
  });
  hits.sort((a, b) => a[0] - b[0]);
  const out: { t: string; on: boolean }[] = [];
  let pos = 0;
  hits.forEach(([a, b]) => {
    if (a < pos) return;
    if (a > pos) out.push({ t: v.slice(pos, a), on: false });
    out.push({ t: v.slice(a, b), on: true });
    pos = b;
  });
  if (pos < v.length) out.push({ t: v.slice(pos), on: false });
  return out;
}

// ---- 답을 칸으로 나눠 보기 (선택 · 이유 · 예시 · 사회적 관점) — 프로토타입 SPLIT_RULES · splitAnswer ----
export type SlotKey = 'choice' | 'reason' | 'example' | 'society';
const SPLIT_RULES: Record<SlotKey, [string, RegExp | null]> = {
  choice: ['답', null],
  reason: ['이유', /\b(because|since|that's why|the reason|so that|as it|it helps|makes me)\b/i],
  example: ['예시', /\b(for example|for instance|like when|once|last (week|year|month|summer|weekend)|when i was|the other day|one time|a few (days|weeks|years) ago)\b/i],
  society: ['사회적 관점', /\b(people|society|young people|generation|koreans?|culture|most of us|nowadays|these days|everyone)\b/i],
};
export type Split = { slots: { key: SlotKey; label: string; text?: string; ex?: string }[]; missing: string[]; got: number; size: number };

export function splitAnswer(v: string, keys: SlotKey[], ex?: string[]): Split {
  const ss = nrm(v)
    .split(/(?<=[.!?])\s+|,?\s+(?=(?:because|since|for example|for instance|so)\b)/i)
    .map((x) => x.trim())
    .filter(Boolean);
  const got: Partial<Record<SlotKey, string>> = {};
  const used = new Set<number>();
  keys.forEach((k) => {
    const re = SPLIT_RULES[k][1];
    if (!re) return;
    const i = ss.findIndex((x, j) => !used.has(j) && re.test(x));
    if (i >= 0) {
      got[k] = ss[i];
      used.add(i);
    }
  });
  const ci = ss.findIndex((_, j) => !used.has(j));
  if (keys.includes('choice') && ci >= 0) got.choice = ss[ci];
  const missing = keys.filter((k) => !got[k]).map((k) => SPLIT_RULES[k][0]);
  return {
    slots: keys.map((key, i) => ({ key, label: SPLIT_RULES[key][0], text: got[key], ex: ex?.[i] })),
    missing,
    got: Object.keys(got).length,
    size: keys.length,
  };
}

// ---- 문장 업그레이드 (쉬운 말 → 자연스러운 말 · 앱에서는 AI가 내 문장 하나를 골라 다듬어요) — 프로토타입 UPG ----
const UPG: [RegExp, string, string][] = [
  [/\bit(?:'s| is) (?:so |very )?quiet\b/i, 'it helps me unwind', '조용하다 → 마음이 풀린다'],
  [/\bmakes? me (?:feel )?(?:happy|good)\b/i, 'lifts my mood', '기분 좋게 해 준다 → 기분을 끌어올려 준다'],
  [/\bi (?:really )?like\b/i, 'I’m really into', '좋아해요 → 푹 빠져 있어요'],
  [/\bi think\b/i, 'I’d say', '생각해요 → ~라고 할 수 있죠'],
  [/\bvery (?:good|nice|fun)\b/i, 'a blast', '아주 좋다 → 정말 신난다'],
  [/\bi want to\b/i, 'I’d love to', '하고 싶어요 → 정말 해 보고 싶어요'],
  [/\b(?:good for (?:my )?health|healthy)\b/i, 'keeps me in shape', '건강에 좋다 → 몸을 지켜 준다'],
  [/\brelax\b/i, 'unwind', 'relax → unwind (긴장을 풀다)'],
  [/\bexpensive\b/i, 'pricey', 'expensive → pricey (값이 좀 나가는)'],
  [/\bvery busy\b|\bbusy\b/i, 'swamped', 'busy → swamped (일에 파묻힌)'],
];
export function upgradeOf(v: string) {
  const ss = nrm(v)
    .split(/(?<=[.!?])\s+|,?\s+(?=(?:because|since|for example|so)\b)/i)
    .map((x) => x.trim())
    .filter(Boolean);
  for (const [re, to, ko] of UPG) {
    const x = ss.find((y) => re.test(y));
    if (x) {
      let up = x.replace(re, to);
      up = up[0].toUpperCase() + up.slice(1);
      if (!/[.!?]$/.test(up)) up += endMark(up);
      return { from: x, to: up, ko };
    }
  }
  return null;
}

// ---- 저널 다듬기: 어색한 말 → 자연스러운 말, 대소문자 · 마침표 — 프로토타입 polish · polishLive ----
export function polish(v: string, pairs: [string, string][] = []) {
  let out = nrm(v).trim();
  const fixes: [string, string][] = [];
  pairs.forEach(([a, b]) => {
    const core = a.replace(/[.!?]$/, '');
    const re = new RegExp(escRe(core), 'i');
    if (re.test(out)) {
      out = out.replace(re, b.replace(/[.!?]$/, ''));
      fixes.push([core, b.replace(/[.!?]$/, '')]);
    }
  });
  (
    [
      [/\bvery very\b/i, 'really'],
      [/\bi think so that\b/i, 'I think that'],
      [/\bmore better\b/i, 'better'],
      [/\bin weekend\b/i, 'on weekends'],
      [/\bvisit to\b/i, 'visit'],
    ] as [RegExp, string][]
  ).forEach(([re, b]) => {
    const m = out.match(re);
    if (m) {
      out = out.replace(re, b);
      fixes.push([m[0], b]);
    }
  });
  const capped = out.replace(/(^|[.!?]\s+)([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase()).replace(/\bi\b/g, 'I');
  if (capped !== out && fixes.length < 2) fixes.push(['소문자 i · 문장 첫 글자', '대문자로']);
  out = capped;
  if (!/[.!?]$/.test(out)) out += endMark(out);
  return { text: out, fixes };
}
export function polishLive(v: string, live: LiveFix[]) {
  const fx: [string, string][] = [];
  const txt = nrm(v)
    .split(/(?<=[.!?])\s+/)
    .map((x) => {
      for (const [re, f] of live)
        if (re.test(x)) {
          const y = capFirst(f(x));
          fx.push([x.replace(/[.!?]$/, ''), y.replace(/[.!?]$/, '')]);
          return y;
        }
      return x;
    })
    .join(' ');
  const P = polish(txt, []);
  return { text: P.text, fixes: fx.concat(P.fixes) };
}

// ---- 낱말별 채점 (정답이 하나인 말하기 · 바꿔 말하기) — 프로토타입 gradeWords · normW ----
// 줄임말 풀기 (프로토타입 CONTR)
const CONTR: Record<string, string> = { "i'm": 'i am', "i'd": 'i would', "it's": 'it is', "don't": 'do not', "doesn't": 'does not', "isn't": 'is not', "can't": 'can not', cannot: 'can not', "i've": 'i have', "i'll": 'i will', "won't": 'will not', "didn't": 'did not', "couldn't": 'could not', "wasn't": 'was not', "let's": 'let us', "what's": 'what is', "that's": 'that is', "there's": 'there is', "you're": 'you are', "we're": 'we are', "they're": 'they are', "she'd": 'she would', "he's": 'he is', "she's": 'she is', "aren't": 'are not', "haven't": 'have not', "shouldn't": 'should not', "wouldn't": 'would not', "it'll": 'it will', "we'll": 'we will' };
const normW = (w: string) => {
  const x = w
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9']/g, '');
  return (CONTR[x] || x).split(' ').filter(Boolean);
};
export function gradeWords(ans: string, key: string) {
  const user = ans.split(/\s+/).flatMap(normW);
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

// ---- AI 대화 답 교정 (실제 앱은 AI 가 해요 · 프로토타입 v503 aiFix 와 같은 규칙) ----
/** 고친 까닭 갈래 — 교정 말풍선 이름표 (줄임말 · 맞춤법 · 문법 · 대문자 · 문장부호) */
export type FixTag = '줄임말' | '맞춤법' | '문법' | '대문자' | '문장부호';
const TAG_ORDER: FixTag[] = ['줄임말', '맞춤법', '문법', '대문자', '문장부호'];
const AI_TYPO: [RegExp, string, FixTag][] = [
  // 줄임말 · 채팅 말투 (cuz · gonna · u …)
  [/\b(cuz|coz|cos|bc)\b/gi, 'because', '줄임말'], [/\bgonna\b/gi, 'going to', '줄임말'], [/\bwanna\b/gi, 'want to', '줄임말'], [/\bgotta\b/gi, 'have to', '줄임말'],
  [/\bu\b/g, 'you', '줄임말'], [/\bur\b/g, 'your', '줄임말'], [/\bthru\b/gi, 'through', '줄임말'], [/\btho\b/gi, 'though', '줄임말'],
  [/\bpls\b|\bplz\b/gi, 'please', '줄임말'], [/\bidk\b/gi, "I don't know", '줄임말'], [/\bsth\b/gi, 'something', '줄임말'], [/\bppl\b/gi, 'people', '줄임말'],
  // 아포스트로피 빠짐 (dont → don't)
  [/\bdont\b/gi, "don't", '문장부호'], [/\bdoesnt\b/gi, "doesn't", '문장부호'], [/\bdidnt\b/gi, "didn't", '문장부호'], [/\bcant\b/gi, "can't", '문장부호'], [/\bwont\b/gi, "won't", '문장부호'], [/\bisnt\b/gi, "isn't", '문장부호'],
  [/\bim\b/gi, "I'm", '문장부호'], [/\bive\b/gi, "I've", '문장부호'], [/\bthats\b/gi, "that's", '문장부호'],
  [/\bwasnt\b/gi, "wasn't", '문장부호'], [/\bwouldnt\b/gi, "wouldn't", '문장부호'], [/\bcouldnt\b/gi, "couldn't", '문장부호'], [/\bshouldnt\b/gi, "shouldn't", '문장부호'], [/\barent\b/gi, "aren't", '문장부호'], [/\bhavent\b/gi, "haven't", '문장부호'], [/\btheyre\b/gi, "they're", '문장부호'], [/\byoure\b/gi, "you're", '문장부호'], [/\bwhats\b/gi, "what's", '문장부호'],
  // 맞춤법 (자주 틀리는 철자)
  [/\balot\b/gi, 'a lot', '맞춤법'], [/\bvirall\b/gi, 'viral', '맞춤법'], [/\bthier\b/gi, 'their', '맞춤법'],
  [/\b(beacuse|becuase|becasue)\b/gi, 'because', '맞춤법'], [/\bdefinately\b/gi, 'definitely', '맞춤법'], [/\bwierd\b/gi, 'weird', '맞춤법'], [/\brecieve\b/gi, 'receive', '맞춤법'], [/\buntill\b/gi, 'until', '맞춤법'], [/\btommorow\b/gi, 'tomorrow', '맞춤법'],
  [/\b(alway)\b/gi, 'always', '맞춤법'], [/\brealy\b/gi, 'really', '맞춤법'], [/\bbecuse\b|\bbecaus\b/gi, 'because', '맞춤법'], [/\bwanto\b/gi, 'want to', '맞춤법'], [/\bfavourit\b|\bfavorit\b/gi, 'favorite', '맞춤법'],
  [/\bfreind\b/gi, 'friend', '맞춤법'], [/\bwich\b/gi, 'which', '맞춤법'], [/\balright\b/gi, 'all right', '맞춤법'],
  [/\bbecause of i\b/gi, 'because I', '문법'],
];
/** -ing 붙이기: e 빼기 · 짧은 자음+모음+자음은 끝 자음 두 번 (swim → swimming) */
const ingOf = (v: string) => (/^[^aeiou]*[aeiou][^aeiouwxy]$/i.test(v) && v.length <= 4 ? `${v}${v.slice(-1)}ing` : `${v.replace(/([^e])e$/, '$1')}ing`);
const third = (v: string) => (v === 'have' ? 'has' : v === 'do' ? 'does' : v === 'go' ? 'goes' : `${v}s`);
const AI_GRAM: [RegExp, string | ((...m: string[]) => string), string][] = [
  [/\b(he|she|it|this|that)\s+don't\b/gi, (_m, a) => `${a} doesn't`, 'he · she · it 뒤엔 doesn’t'],
  [/\bI\s+(is|are)\b/g, 'I am', 'I 뒤엔 am'],
  [/\bI\s+am\s+agree\b/gi, 'I agree', 'agree 는 am 없이'],
  [/\bevery\s+(weekends|days|weeks|mornings|nights|months)\b/gi, (_m, w) => `every ${w.replace(/s$/, '')}`, 'every 뒤엔 단수'],
  // 앞에 do/does/did · 조동사 · to · make/let/help/see 가 오면 동사 원형이 맞아요 (Does she like · make it work · let it go)
  [/(?<!\b(?:do|does|did|don't|doesn't|didn't|can|can't|could|couldn't|will|won't|would|should|must|may|might|to|make|makes|made|let|lets|help|helps|helped|see|saw|watch|watched|hear|heard|have|has|had)\s+)\b(he|she|it)\s+((?:just|really|always|never|also|usually)\s+)?(like|want|need|taste|look|feel|make|seem|work|get|have|do|go)\b/gi, (_m, a, adv, v) => `${a} ${adv || ''}${third(v)}`, 'he · she · it 뒤 동사엔 -s'],
  [/\bmore\s+(better|easier|bigger|faster|happier|worse)\b/gi, '$1', '비교급엔 more 없이'],
  [/\bvery\s+very\b/gi, 'really', 'very very → really'],
  [/\bin\s+(weekend|weekends)\b/gi, 'on weekends', 'on weekends'],
  // 글자는 모음이어도 소리가 자음이면 a (a one-hour · a European · a once-in-a-lifetime)
  [/\ba\s+(?=[aeio]\w)(?!one\b|one-|once\b|eu)/gi, 'an ', '모음 앞엔 an'],
  // had had · that that 은 맞는 영어라 지우지 않아요
  [/\b(?!(?:had|that)\s)(\w{2,})\s+\1\b/gi, '$1', '같은 단어가 두 번'],
  [/\bits\s+(?=(so|very|really|a|an|the|not|just|kind|pretty|too|getting|been|hard|easy|fun|okay|ok|good|bad|nice|great|boring|annoying|weird|funny|crazy|my|your)\b)/gi, "it's ", 'it is 줄임 → it’s'],
  [/\bthere\s+is\s+(many|lots|a lot|so many|some)\b/gi, (_m, w) => `there are ${w}`, '여럿이면 there are'],
  [/\b(people|they|we|my friends|my parents)\s+is\b/gi, (_m, w) => `${w} are`, '여럿이면 are'],
  [/\b(everyone|everybody|someone|nobody)\s+are\b/gi, (_m, w) => `${w} is`, 'everyone 은 is'],
  [/\bI\s+has\b/g, 'I have', 'I 뒤엔 have'],
  [/\b(didn't|did not|don't|doesn't|can't|cannot|will|would|should|could|to)\s+(went|goes|ate|eats|saw|sees|took|takes|made|makes|got|gets|came|comes)\b/gi,
    (_m, a, v) => `${a} ${({ went: 'go', goes: 'go', ate: 'eat', eats: 'eat', saw: 'see', sees: 'see', took: 'take', takes: 'take', made: 'make', makes: 'make', got: 'get', gets: 'get', came: 'come', comes: 'come' } as Record<string, string>)[v.toLowerCase()]}`, '조동사 · to 뒤엔 동사 원형'],
  [/\b(yesterday|last (?:night|week|weekend|month|year|sunday|saturday|friday)|ago)\b([^.!?]*?)\bI\s+(go|eat|see|have|do|come|take|make|buy|watch|play|meet|visit)\b|\bI\s+(go|eat|see|have|do|come|take|make|buy|watch|play|meet|visit)\b([^.!?]*?)\b(yesterday|last (?:night|week|weekend|month|year)|ago)\b/gi,
    (m) => m.replace(/\bI\s+(go|eat|see|have|do|come|take|make|buy|watch|play|meet|visit)\b/i, (_x, v: string) => `I ${({ go: 'went', eat: 'ate', see: 'saw', have: 'had', do: 'did', come: 'came', take: 'took', make: 'made', buy: 'bought', watch: 'watched', play: 'played', meet: 'met', visit: 'visited' } as Record<string, string>)[v.toLowerCase()]}`), '지난 일은 과거형'],
  [/\bmore\s+(easy|happy|busy|big|fast|cheap|hard)\b/gi, (_m, w) => `${({ easy: 'easier', happy: 'happier', busy: 'busier', big: 'bigger', fast: 'faster', cheap: 'cheaper', hard: 'harder' } as Record<string, string>)[w.toLowerCase()]}`, '짧은 말은 -er'],
  [/\bgo\s+to\s+home\b/gi, 'go home', 'go home (to 없이)'],
  [/\bmakes?\s+me\s+to\b/gi, (m) => m.replace(/\s+to$/i, ''), 'make me + 동사 원형'],
  [/\bdiscuss\s+about\b/gi, 'discuss', 'discuss 는 about 없이'],
  [/\bexplain\s+me\b/gi, 'explain to me', 'explain to me'],
  [/\bmarried\s+with\b/gi, 'married to', 'married to'],
  [/\b(enjoy|finish|stop|keep|mind)\s+to\s+(\w+)\b/gi, (_m, a, v) => `${a} ${ingOf(v)}`, `enjoy · finish 뒤엔 -ing`],
];
/** 영어가 아닌 답 (한국어로 답했거나 알아볼 수 없는 말) — AI 가 다시 물어요 */
export function notEnglish(v: string) {
  if (/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(v)) return 'ko' as const;
  const w = nrm(v).trim().split(/\s+/).filter(Boolean);
  if (!w.length || w.every((x) => !/[aeiouy]/i.test(x)) || /^(.)\1{3,}$/.test(w.join(''))) return 'junk' as const;
  // 웃음 · 같은 소리 되풀이 (hahaha · hehehe · lolol · hmmmm) 만 있으면 알아볼 수 없는 답 (2026-12-02)
  const flat = w.join('').toLowerCase().replace(/[^a-z]/g, '');
  if (flat && (/^(.{1,3}?)\1{2,}.?.?$/.test(flat) || /^(h+[aeio]+){2,}h*$/.test(flat) || /^(lo?l|kk+|zz+|hm+|ugh|ah+|oh+)+$/.test(flat))) return 'junk' as const;
  // 두 낱말 이상인데 아는 영어 낱말(I · my · the · is …)이 하나도 없으면 자판 두드리기 (asdf qwer zxcv · 2026-12-02)
  if (w.length >= 2 && !hasKnownWord(v)) return 'junk' as const;
  return null;
}
/** 자주 쓰는 낱말 — 한 글자만 틀린 오타를 고칠 때 이 중 하나로만 (이름 · 새 낱말은 건드리지 않아요) */
const COMMON = new Set('a about actually after again all also always am an and annoying any anything are around as ask at away back bad be beach because been before being best better big book bored boring both busy but buy by call came can car care cat change cheap child city class close coffee cold come cook cool could country crazy cute dad day days definitely different do does dog done door down drama drink drive during each early easy eat else end enjoy enough especially even evening ever every everyone everything exactly example family famous far fast favorite feel few find fine first food for free friend friends from fun funny game get give go going good got great had happy hard has have he health hear help her here him his hobby home hope hot hour house how hungry husband idea if important in interesting into is it just keep kind know language last late later learn least leave less let life like little live long look lot love lunch make many maybe me mean meet might mind money more morning most mother movie much music must my name need never new next nice night no not nothing now of off often old on once one only or other our out over own parents party people person phone picture place plan play please popular pretty probably problem quite rain read ready really reason relax remember rest right run same say school see seem should show since sister sleep slow small so some someone something sometimes song soon sorry special spend sport start stay still stop story study such summer sure take talk teacher tell than thank that the their them then there these they thing things think this those though time tired to today together tomorrow too travel tried trip true try understand until up us use usually very visit wait walk want was watch water way we weather week weekend weekends well went were what when where which while who why will winter with without work worry would write wrong year years yes yesterday yet you young your yourself'.split(' '));
/** 아는 영어 낱말이 하나라도 있나 (asdf · qwer 같은 장난 글자 거르기) — I · my 같은 아주 짧은 말도 쳐요 */
export const hasKnownWord = (v: string) =>
  nrm(v)
    .toLowerCase()
    .split(/[^a-z']+/)
    .some((w) => w === 'i' || w === "i'm" || w === 'my' || w === 'a' || COMMON.has(w) || COMMON.has(w.replace(/(s|ed|ing)$/, '')));
/** 한 글자 넣기 · 빼기 · 바꾸기 · 이웃 두 글자 바꾸기로 같아지나 */
function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  if (a.length === b.length) {
    const d = [...a].map((c, i) => (c !== b[i] ? i : -1)).filter((i) => i >= 0);
    return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]);
  }
  const [l, sh] = a.length > b.length ? [a, b] : [b, a];
  for (let i = 0; i < l.length; i += 1) if (l.slice(0, i) + l.slice(i + 1) === sh) return true;
  return false;
}
/** 낱말 오타: 같은 글자 셋 이상 늘인 것(donnnt) 줄이기 · 자주 쓰는 낱말과 한 글자만 다르면 그 낱말로 (후보가 하나일 때만) */
const known = (w: string) => COMMON.has(w) || REAL_WORDS.has(w) || [/s$/, /es$/, /ed$/, /d$/, /ing$/, /ly$/, /er$/].some((re) => re.test(w) && COMMON.has(w.replace(re, ''))) || COMMON.has(w.replace(/ing$/, 'e')) || COMMON.has(w.replace(/ies$/, 'y'));
/** 같은 글자 셋 이상 늘인 것 줄이기 (donnnt → dont) */
const squeeze = (t: string) => t.replace(/([a-z])\1{2,}/gi, '$1');
/** 자판에서 이웃한 글자 (thonk → think: o 와 i 는 붙어 있어요) */
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const keyAt = (c: string) => {
  const r = KEY_ROWS.findIndex((row) => row.includes(c));
  return r < 0 ? null : { r, i: KEY_ROWS[r].indexOf(c) };
};
const nearKey = (a: string, b: string) => {
  const p = keyAt(a);
  const q = keyAt(b);
  return !!p && !!q && Math.abs(p.r - q.r) <= 1 && Math.abs(p.i - q.i) <= 1;
};
/** 후보가 여럿이면 한 글자를 자판 이웃 글자로 잘못 누른 것 하나만 골라요 */
const slipOf = (low: string, cand: string[]) => {
  const near = cand.filter((c) => {
    if (c.length !== low.length) return false;
    const d = [...low].findIndex((ch, i) => ch !== c[i]);
    return d >= 0 && nearKey(low[d], c[d]);
  });
  return near.length === 1 ? near[0] : null;
};
function fixWordTypos(text: string) {
  const pairs: string[] = [];
  const out = text.replace(/[A-Za-z']+/g, (w) => {
    let x = w;
    const low = x.toLowerCase();
    if (low.length >= 4 && !known(low) && !low.includes("'")) {
      const cand = [...COMMON].filter((c) => c.length >= 3 && oneEdit(low, c));
      const pick = cand.length === 1 ? cand[0] : slipOf(low, cand);
      if (pick) x = /^[A-Z]/.test(x) ? pick[0].toUpperCase() + pick.slice(1) : pick;
    }
    if (x !== w) pairs.push(`${w} → ${x}`);
    return x;
  });
  return { out, changed: pairs.length > 0, pairs };
}

/**
 * 답 교정: 줄임말 · 맞춤법 · 자주 틀리는 문법 · 대문자 · 마침표.
 * why = 고친 까닭(예전 그대로) · tags = 무엇을 고쳤는지 갈래 · edits = 고친 자리 (cuz → because · 문법 설명)
 */
export function aiFix(v: string, live: LiveFix[]) {
  let out = nrm(v).trim();
  const why: string[] = [];
  const tags = new Set<FixTag>();
  const edits: string[] = [];
  for (const [re, fx, w] of live)
    if (re.test(out)) {
      out = fx(out);
      why.push(w);
      tags.add('문법');
      edits.push(w);
      break;
    }
  const sq = squeeze(out);
  let typo = sq !== out;
  if (typo) tags.add('맞춤법');
  out = sq;
  for (const [re, b, tag] of AI_TYPO) {
    const y = out.replace(re, (m: string) => {
      edits.push(`${m} → ${b}`);
      return b;
    });
    if (y !== out) {
      out = y;
      typo = true;
      tags.add(tag);
    }
  }
  const wt = fixWordTypos(out);
  out = wt.out;
  if (wt.changed) tags.add('맞춤법');
  edits.push(...wt.pairs);
  typo = typo || wt.changed;
  if (typo) why.push('맞춤법');
  for (const [re, b, w] of AI_GRAM) {
    const y = typeof b === 'string' ? out.replace(re, b) : out.replace(re, b as (...m: string[]) => string);
    if (y !== out) {
      out = y;
      why.push(w);
      tags.add(/it’s$/.test(w) ? '문장부호' : '문법');
      edits.push(w);
    }
  }
  const cap = capFirst(out).replace(/\bi\b/g, 'I');
  if (cap !== out) tags.add('대문자');
  if (cap !== out && !why.length) why.push('대문자');
  const noEnd = !/[.!?]$/.test(cap);
  out = noEnd ? `${cap}.` : cap;
  const same = out.replace(/[.!?]$/, '').toLowerCase() === nrm(v).trim().replace(/[.!?]$/, '').toLowerCase();
  const changed = !same || why.length > 0;
  if (changed && noEnd) tags.add('문장부호');
  return {
    text: out,
    why: [...new Set(why)],
    tags: TAG_ORDER.filter((t) => tags.has(t)),
    edits: [...new Set(edits)],
    changed,
  };
}

// ---- 더 자연스럽게 (교정한 답 → 말할 때 쓰는 말 · 실제 앱은 AI 가 해요) ----
/** 문장 첫머리면 대문자 그대로 */
const keepCap = (m: string, to: string) => (/^[A-Z]/.test(m) && !/^I\b/.test(m) ? to[0].toUpperCase() + to.slice(1) : to);
// 말할 땐 줄여 말해요 (문장 끝 'what it is.' 처럼 뒤에 말이 없으면 그대로)
const CONTRACT: [RegExp, string][] = [
  [/\bI am(?=\s+\w)/g, "I'm"],
  [/\bit is(?=\s+\w)/gi, "it's"],
  [/\bthat is(?=\s+\w)/gi, "that's"],
  [/\bthere is(?=\s+\w)/gi, "there's"],
  [/\bdo not\b/gi, "don't"],
  [/\bdoes not\b/gi, "doesn't"],
  [/\bdid not\b/gi, "didn't"],
  [/\b(?:can not|cannot)\b/gi, "can't"],
  [/\bis not\b/gi, "isn't"],
  [/\bare not\b/gi, "aren't"],
  [/\bI would(?=\s+\w)/g, "I'd"],
  [/\bI will(?=\s+\w)/g, "I'll"],
  [/\b(they|we|you) are(?=\s+\w)/gi, "$1're"],
];
/**
 * 교정한 답을 더 자연스럽게: Because 로만 끝난 반쪽 문장 이어 주기 · 줄여 말하기 · 쉬운 말 → 자연스러운 말(UPG).
 * 바뀐 게 없으면 null. ko = 무엇이 나아졌는지
 */
export function naturalOf(v: string) {
  const ko: string[] = [];
  let ss = nrm(v)
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);
  ss = ss.map((x) => {
    if (/^because\b/i.test(x) && !x.includes(',')) {
      ko.push('Because 만 쓰면 문장이 끊겨요 · That’s because 로 이어요');
      return x.replace(/^because\b/i, "That's because");
    }
    return x;
  });
  let out = ss.join(' ');
  const before = out;
  for (const [re, to] of CONTRACT) out = out.replace(re, (m: string, g?: string) => keepCap(m, typeof g === 'string' && to.includes('$1') ? to.replace('$1', g.toLowerCase()) : to));
  if (out !== before) ko.push('말할 땐 줄여 말해요 (it is → it’s)');
  for (const [re, to, k] of UPG) {
    if (to === 'I’d say' || !re.test(out)) continue;
    out = out.replace(re, (m: string) => keepCap(m, to));
    ko.push(k);
    break;
  }
  out = capFirst(out);
  if (!/[.!?]$/.test(out)) out += endMark(out);
  return out === nrm(v).trim() || !ko.length ? null : { text: out, ko: ko.join(' · ') };
}

// ---- 키워드를 썼나 (내 답에서 그대로 찾아요 · 대소문자 무시 · -s · -ed · -ing 정도는 같은 말로) ----
const KW_PLAIN = new Set(['the', 'a', 'an', 'of', 'on', 'to', 'in', 'up', 'down', 'off', 'out', 'for', 'with', 'at', 'by', 'my', 'your']);
const KW_IRREG: Record<string, string> = {
  grow: 'grow|grows|grew|grown|growing',
  get: 'get|gets|got|gotten|getting',
  "can't": "can['’]?t|cannot|can not",
  take: 'take|takes|took|taken|taking',
  give: 'give|gives|gave|given|giving',
  feel: 'feel|feels|felt|feeling',
};
const kwPart = (w: string) => {
  const x = nrm(w).toLowerCase();
  if (KW_IRREG[x]) return `(?:${KW_IRREG[x]})`;
  if (x.includes("'") || KW_PLAIN.has(x) || x.length < 3) return escRe(x);
  const stem = x.replace(/(?:ing|ed|es|s|e)$/, '') || x;
  return `${escRe(stem)}(?:e|es|s|ed|d|ing)?`;
};
/** 키워드(표현 전체)를 찾는 정규식 — 'the norm' 은 the 와 norm 이 붙어 있을 때만 (think · the 하나로는 안 돼요) */
export const keywordRe = (w: string) =>
  new RegExp(
    '\\b' +
      nrm(w)
        .trim()
        .split(/[\s-]+/)
        .filter(Boolean)
        .map(kwPart)
        .join('[\\s-]+') +
      '\\b',
    'i',
  );

/** 꼬리 질문에 짚을 말: 방금 답의 첫 문장 앞부분 (7단어까지) */
export const bitOf = (v: string) => {
  const first = nrm(v)
    .split(/[.!?]/)[0]
    .replace(/^\s*(yes|yeah|no|well|um+|uh+|so|i think|actually)[,\s]+/i, '')
    .trim();
  const w = first.split(/\s+/);
  return (w.length > 7 ? `${w.slice(0, 7).join(' ')}…` : first).replace(/^./, (c) => c.toLowerCase());
};
/** 짧은 답 꼬리 질문 — 방금 한 말을 짚어서, 질문마다 다르게 돌아가며 */
export const NUDGE: ((b: string) => [string, string])[] = [
  (b) => [`You said “${b}” — why do you feel that way?`, `“${b}” — 왜 그렇게 느껴요?`],
  (b) => [`“${b}” — can you tell me about one time that happened?`, '그런 일이 있었던 때를 하나 말해 줄래요?'],
  (b) => [`Interesting! How does “${b}” change your day?`, '그게 하루를 어떻게 바꾸나요?'],
  (b) => [`Tell me a bit more about “${b}”. What do you mean?`, '조금 더 자세히 말해 줄래요?'],
];

/** 소리 낼 수 있는 낱말처럼 보이나 (asdf · qwer · zxcv · lkj 같은 자판 막치기는 아니에요) */
const CC_OK = new Set('str spr scr spl thr chr sch ght tch nch nth rst rld mpt nds nts rts lth ngs rch rth dth ckl ndl nst xtr ndr ntr mbl rld lls rds lds sts cks nks rks pts'.split(' '));
const sayable = (w: string) => {
  if (!/[aeiouy]/.test(w)) return false;
  if (/q(?!u)/.test(w)) return false;
  const runs = w.match(/[^aeiouy']{3,}/g) ?? [];
  return runs.every((r) => r.length <= 4 && (r.length < 3 || [...Array(r.length - 2).keys()].every((k) => CC_OK.has(r.slice(k, k + 3)))));
};

/**
 * 표현만 넣고 나머지는 엉터리인 문장 (dodge asdf qwer): 표현을 뺀 나머지 낱말 절반 이상이 자판 막치기면 엉터리예요.
 * 예문 만들기에서 '완벽해요'가 나오던 일을 막아요 (2026-12-02). 한국어 · 웃음 같은 알아볼 수 없는 말도 엉터리.
 */
export function junkWith(v: string, phrase: string) {
  if (notEnglish(v)) return true;
  const rest = nrm(v).replace(phraseRe(phrase), ' ');
  const ws = rest.toLowerCase().split(/[^a-z']+/).filter(Boolean);
  const unknown = ws.filter((w) => !known(w.replace(/'s$/, '')));
  const bad = unknown.filter((w) => !sayable(w)).length;
  // 자판 막치기가 절반 이상이거나, 나머지 낱말을 하나도 모르면 (hjk uyt rew)
  return (bad > 0 && bad * 2 >= ws.length) || (ws.length >= 2 && unknown.length === ws.length);
}
