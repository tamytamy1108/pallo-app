/**
 * 일본어 레슨 진행기 문제 — 영어 레슨과 같은 문제 모양(짝 맞추기 · 고르기 · 단어 카드 · 순서 · 역할 · 답하기)으로 만들어요.
 * 단어 카드는 띄어쓰기로 나뉘어요. 교재 Lv.0 ~ 2 문장은 어절마다 띄어 써 두었고, Lv.3 · 4 긴 문장은 쉼표 · 마침표에서 나눠요.
 */
import type { AnswerTask, BuildTask, MatchTask, OrderTask, PickTask, RoleTask, ShadowTask, Task } from '@/data/lessons';

import { firstRuby, ruby, rubyFor, rubyLine, rubyWord, type RubyMode } from './furigana';
import type { JaDebateUnit, JaFreeQ, JaFreeUnit, JaKanaLesson, JaLessonContent, JaLine, JaPatternLesson, JaWord } from './types';

/** Lv.2 (레벨 코드 12) 까지는 한자마다 요미가나 · Lv.1 (11) 까지는 힌트를 더 줘요 */
const FURI_MAX_LV = 12;
const HINT_MAX_LV = 11;
const furiOn = (lv: number) => lv <= FURI_MAX_LV;
const hintOn = (lv: number) => lv <= HINT_MAX_LV;
/**
 * 상황 맵 난이도와 같은 요미가나 규칙: Lv.0 · 1 (초급) 한자마다 · Lv.2 (중급) 단계마다 처음 나온 한자만 · Lv.3 · 4 (고급) 없음.
 * 빠진 읽기는 전구 힌트(hints)에서 볼 수 있어요.
 */
/** 초급(Lv.0 · 1): 레슨 화면이 한자 없이 히라가나 + 로마자 (lessonja 의 JaRubyProvider kana) */
const kanaOnly = (lv: number) => lv <= 11;
const rubyModeOf = (lv: number): RubyMode => (lv <= 11 ? 'all' : lv === FURI_MAX_LV ? 'first' : 'none');
/** 중급: 요미가나가 다 붙지 않으니 읽기 힌트를 줘요 */
const readHintOn = (lv: number) => rubyModeOf(lv) !== 'all';

/** 힌트 차례: 빈 힌트는 빼요 */
const hintsOf = (...hs: [string, string | null | undefined][]) => {
  const out = hs.filter((h): h is [string, string] => !!h[1]).map(([k, text]) => ({ k, text }));
  return out.length ? out : undefined;
};
/** 문장 통째 읽기 힌트 (요미가나 모두) */
const readOf = (line: JaLine) => (line[1] && hasKanji(line[0]) ? rubyLine(line) : null);
/**
 * 카드 읽기: 한자가 든 낱말의 읽기만 짧은 것부터 (문장 순서는 알려 주지 않아요).
 * 따라 말하기 · 단어 카드 문제에 '문장 읽기'를 주면 정답 문장이 차례대로 다 보였어요 (마지막 점검 2026-12-07 · 상황 맵 미션 익히기와 같은 규칙)
 */
const cardReadOf = (line: JaLine) => {
  const r = readOf(line);
  if (!r) return null;
  // 한자 부분 + 읽기만 (元気《げんき》 — 뒤 가나는 빼요): 낱말을 통째로 늘어놓으면 문장이 차례대로 다 보일 때가 있었어요
  const parts = [...new Set([...r.matchAll(/((?:[ァ-ヿ]+)?[㐀-鿿々〆ヶ0-9０-９][^\s\u200b《》]*?)《([^》]+)》/g)].map((m) => m[0]))];
  parts.sort((a, b) => a.length - b.length || a.localeCompare(b, 'ja'));
  return parts.length ? parts.join('   ') : null;
};

/**
 * 중급(처음 나온 한자만): 단계 문제를 차례로 보며 이미 나온 한자 낱말의 요미가나를 빼요.
 * 문제 하나 안에서는 같은 낱말이 같은 모양이 되게 — 단어 카드(pool)는 그 문제 전까지 나온 낱말만 빼요. 힌트(hints)는 그대로 (읽기를 보여 주려고).
 */
function firstRubyTasks(tasks: Task[]): Task[] {
  const seen = new Set<string>();
  return tasks.map((t) => {
    const before = new Set(seen);
    const walk = (v: unknown, pool: boolean): unknown => {
      if (typeof v === 'string') return firstRuby(v, pool ? new Set(before) : seen);
      if (Array.isArray(v)) return v.map((x) => walk(x, pool));
      if (v && typeof v === 'object' && !(v instanceof RegExp)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'hints' ? x : walk(x, pool || k === 'pool')]));
      return v;
    };
    const w = walk(t, false) as Task;
    // 문제 글에 요미가나가 하나도 안 빠졌으면(이 화면에서 처음 나온 한자뿐) '읽기' 힌트는 화면과 같아요 → 빼요 (마지막 점검 2026-12-07)
    if (w.type === 'pick' && t.type === 'pick' && w.hints?.length && t.q?.en && w.q?.en) {
      const n0 = (t.q.en.match(/《/g) ?? []).length;
      if (n0 > 0 && (w.q.en.match(/《/g) ?? []).length === n0) w.hints = w.hints.filter((h) => h.k !== '읽기');
    }
    // 카드 읽기: 카드에 이미 요미가나가 달린 한자(처음 나온 것)는 빼요 — 남는 게 없으면 힌트도 빼요 (마지막 점검 2026-12-07 · 美味《おい》 가 카드 위와 힌트에 두 번 나왔어요)
    if (w.type === 'shadow' && w.hints?.length) {
      const shown = w.en;
      w.hints = w.hints.flatMap((h) => {
        if (h.k !== '카드 읽기') return [h];
        const left = h.text.split(/\s{3}/).filter((part) => !shown.includes(part));
        return left.length ? [{ ...h, text: left.join('   ') }] : [];
      });
      if (!w.hints.length) w.hints = undefined;
    }
    return w;
  });
}

const shuffle = <T>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const words = (s: string) => s.split(/\s+/).filter(Boolean);
const chunks = <T>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const hasKanji = (s: string) => /[\u3400-\u9fff]/.test(s);
/** 앞면 · 뒷면이 겹치지 않게 한 번씩만 */
function uniqBy<T>(a: T[], left: (x: T) => string, right: (x: T) => string) {
  const L = new Set<string>();
  const R = new Set<string>();
  return a.filter((x) => {
    const l = left(x);
    const r = right(x);
    if (!l || !r || L.has(l) || R.has(r)) return false;
    L.add(l);
    R.add(r);
    return true;
  });
}

/** 뜻 줄: 요미가나를 안 다는 레벨에선 읽기를 먼저 (よみ · 뜻) */
const koOf = ([, yomi, ko]: JaLine, furi: boolean) => (yomi && !furi ? `${yomi}\n${ko}` : ko);
/** 낱말 카드 앞면: 요미가나를 다는 레벨은 한자 위에, 아니면 읽기를 괄호로 */
const faceOf = (furi: boolean) => (w: JaWord) => (furi ? rubyWord(w) : w[1] && w[1] !== w[0] ? `${w[0]} (${w[1]})` : w[0]);
const wordFace = faceOf(false);
/** 문장: 요미가나를 다는 레벨이면 한자 위에 읽기 */
const jaOf = (line: JaLine, furi: boolean) => (furi ? rubyLine(line) : line[0]);

/**
 * 긴 문장을 카드로 (Lv.3 · 4 처럼 띄어쓰기 없는 문장): 쉼표 · 마침표 뒤, 그리고 조사(は · が · を · に · で · と · も · へ · の · から · まで) 뒤에서
 * 나눠요 — 한 카드가 너무 짧지(4글자 미만) 않게, 14글자가 넘으면 그 자리에서 나눠요. 띄어쓰기가 이미 있으면 그대로.
 */
const PARTICLE = /^(では|には|とは|から|まで|より|って|は|が|を|に|で|と|も|へ|や)/;
/** 조사 앞이 낱말 끝(한자 · 가타카나 · 숫자 · 닫는 괄호)일 때만 조사로 봐요 — 'ようです' 의 で, 'たまりやすい' 의 や 는 낱말 안이에요 */
const NOUN_END = /[\u3400-\u9fff\u30a0-\u30ff0-9０-９）)」』]/;
export const cardText = (s: string) => {
  const t = s.trim();
  if (/\s/.test(t)) return t;
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < t.length; ) {
    const punct = /[、。！？!?）)」』]/.test(t[i]);
    const m = punct || !NOUN_END.test(t[i - 1] ?? '') ? null : t.slice(i).match(PARTICLE);
    const step = m ? m[0].length : 1;
    cur += t.slice(i, i + step);
    i += step;
    // 문장부호 뒤는 늘, 조사 뒤는 카드가 4글자 이상일 때 · 다음이 문장부호면 붙여 둬요
    const nextPunct = /[、。！？!?）)」』]/.test(t[i] ?? '');
    if (!nextPunct && i < t.length && (punct || (m && cur.length >= 4) || cur.length >= 14)) {
      out.push(cur);
      cur = '';
    }
  }
  if (cur) out.push(cur);
  return out.join(' ');
};

/** 보기 4개: 정답 + 다른 정답에서 3개 */
function optsOf(ans: string, others: string[], n = 4) {
  const opts = shuffle([ans, ...shuffle([...new Set(others.filter((o) => o && o !== ans))]).slice(0, n - 1)]);
  return { opts, ans: opts.indexOf(ans) };
}

/* ───────────── 히라가나 · 카타카나 ───────────── */

const kanaGroups = (D: JaKanaLesson, re: RegExp) => D.groups.filter((g) => re.test(g.title));

/** 짝 맞추기 판 수 · 판마다 시간: 한 단계에 8 ~ 9판씩 25초가 이어지면 지쳐서, 단계마다 4판 · 판마다 40초 */
const KANA_ROUNDS = 4;
// 모든 시계는 최대 30초 (사용자 결정 2026-12-02 · 예전 40초)
const KANA_TIME = 30;
/** 고르게 뽑기: 교재 차례(あ행 → わ행)를 지키며 n개 — 판마다 이웃한 행 두어 개씩 묶여요 */
const spread = <T>(a: T[], n: number) => (a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.floor((i * a.length) / n)]));

function kanaMatch(D: JaKanaLesson, re: RegExp, kick: string, side: 'pron' | 'ko'): Task[] {
  const groups = kanaGroups(D, re);
  // 단계 안 판 수를 그룹 낱말 수대로 나눠요 (오십음도 하나면 4판 · 탁음 · 반탁음 · 요음이면 2 · 1 · 1 판 …)
  const all = groups.map((g) => uniqBy(g.words, (w) => w[0], (w) => (side === 'pron' ? w[1] : w[2])));
  const total = all.reduce((n, ws) => n + ws.length, 0);
  return groups.flatMap((g, gi) => {
    const ws = all[gi];
    const rounds = Math.max(1, Math.round((KANA_ROUNDS * ws.length) / Math.max(1, total)));
    const picked = spread(ws, rounds * 6);
    const cs = chunks(picked, 6);
    return cs.map((c, i): MatchTask => ({
      type: 'match',
      id: `${g.title}-${i}`,
      pairs: c.map(([k, pron, ko]) => [k, side === 'pron' ? pron : ko]),
      time: KANA_TIME,
      kick: `${kick} · ${g.title}${cs.length > 1 ? ` ${i + 1}/${cs.length}` : ''}`,
    }));
  });
}

/** 낱말 퍼즐: 교재처럼 칸을 한 글자씩 채우는 문제(글자 카드)와 뜻 보고 고르기를 번갈아 */
function kanaPuzzle(D: JaKanaLesson): Task[] {
  const all = D.puzzle.map(([, a]) => a);
  const letters = [...new Set(all.flatMap((a) => [...a]))];
  return D.puzzle.map(([ko, a], i): Task =>
    i % 2 === 0 && a.length >= 2
      ? { type: 'build', en: [...a].join(' '), ko: `${ko}\n「${a[0]}」로 시작하는 ${a.length}글자`, label: '낱말 퍼즐', kick: '낱말 퍼즐 · 칸 채우기', pool: letters }
      : { type: 'pick', kick: '낱말 퍼즐', label: '뜻에 맞는 낱말을 골라요', q: { ko }, ...optsOf(a, all), explain: `${ko} → ${a}`, hint: `「${a[0]}」로 시작하는 ${a.length}글자` },
  );
}

function kanaListen(D: JaKanaLesson): PickTask[] {
  const all = D.groups.flatMap((g) => g.words);
  const ks = all.map((w) => w[0]);
  return shuffle(all)
    .slice(0, 10)
    .map(([k, pron, ko]) => {
      const o = optsOf(k, ks);
      return { type: 'pick', kick: '듣고 고르기', label: '들리는 낱말은?', play: k, ...o, explain: `${k} · ${pron} · ${ko}`, hint: `뜻은 「${ko}」`, readAlt: { type: 'pick', kick: '보고 고르기', label: `'${pron}' 은 어느 글자일까요?`, ...o, explain: `${k} · ${ko}` } };
    });
}

const kanaShiritori = (D: JaKanaLesson): OrderTask[] =>
  D.shiritori.map((row, i) => ({ type: 'order', what: '낱말', lines: row.map(([k, ko]) => ({ who: ko, en: k })), kick: `しりとり ${i + 1} · 끝 글자로 이어지게`, after: i + 1 < D.shiritori.length ? '다음 끝말잇기예요' : undefined }));

function kanaTasks(D: JaKanaLesson, id: string): Task[] {
  switch (id) {
    case 'kread':
      return kanaMatch(D, /오십음/, '오십음도 읽기', 'pron');
    case 'kmark':
      return kanaMatch(D, /탁음|요음/, '탁음 · 반탁음 · 요음', 'pron');
    case 'ksmall':
      return kanaMatch(D, /촉음|발음|장음/, '촉음 · 발음 · 장음', 'ko');
    case 'kpuz':
      return kanaPuzzle(D);
    case 'klisten':
      return kanaListen(D);
    case 'kshiri':
      return kanaShiritori(D);
    default:
      return [];
  }
}

/* ───────────── 패턴 과 ───────────── */

/** 단어 카드에 섞을 낱말: 이 과 예문 · 대화 */
const poolOf = (D: JaPatternLesson) => {
  const f = furiOn(D.lv);
  return [...D.patterns.flatMap((p) => p.ex.flatMap((e) => words(jaOf(e, f)))), ...D.dialogue.lines.flatMap((l) => words(f ? ruby(l[1], l[2]) : l[1]))];
};
/** 뜻 줄 — 예전 '첫 카드 · 今' 힌트는 정답 첫 카드를 알려 줘서 뺐어요 (사용자 결정 2026-12-03 · 정답을 알려 주는 힌트 없음) */
const firstHint = (_D: JaPatternLesson, ko: string, _ja: string) => ko;

/** 형광펜: 영어처럼 패턴의 말 부분 — 일본어 패턴은 '동사 + ている' 의 뒤 'ている' (앞이 품사) */
const patternTail = (p: string) => (/^[가-힣『(（]/.test(p.trim()) && p.includes('+') ? (p.split('+').pop()?.trim() ?? '') : '');
/** AI 대화 패턴 칩: 오늘 패턴 3개 (찾는 글자 · 칩 이름) */
export const jaTalkPatterns = (D: JaPatternLesson) => D.patterns.map((p) => ({ re: patternFocus(p.p)?.source ?? '$^', short: patternTail(p.p) || p.p }));

/** 문장 카드 밑줄 · AI 대화 패턴 칩: 패턴 말이 들어 있는지 ('だ / です' → だ 또는 です) */
const patternFocus = (p: string) => {
  if (!(/^[가-힣『(（]/.test(p.trim()) && p.includes('+'))) return null;
  // '동사 + ながら + 동사 + します' 처럼 말 부분이 여럿이면 품사가 아닌 첫 부분(ながら)이 패턴이에요 (끝의 します 가 아니라)
  const part = p.split('+').map((x) => x.trim()).find((x) => x && !/[가-힣]/.test(x)) ?? '';
  const alts = part
    .split(/[/／]/)
    .map((x) => x.replace(/[-~〜]/g, '').trim())
    .filter((x) => x && !/[가-힣]/.test(x));
  return alts.length ? new RegExp(alts.map(jaPatternSource).join('|')) : null;
};

/** 활용하는 끝말 → 활용형까지 (くる → きた · いく → いきます · する → した) */
const IRREG_END: [string, string][] = [
  ['くる', '(?:く|き|こ)'],
  ['来る', '来'],
  ['いく', 'い(?:く|き|か|っ)'],
  ['行く', '行(?:く|き|か|っ)'],
  ['する', '(?:す|し|さ)'],
  ['なる', 'な(?:る|り|ら|っ)'],
];
/** 같은 말 다른 글자 (ほう ↔ 方 · すぎ ↔ 過ぎ) · 활용에 따라 앞이 바뀌는 패턴 (描こう · 歩けば · 壊れちゃう) */
const JA_SAME: [RegExp, string][] = [
  [/ほう/g, '(?:ほう|方)'],
  [/すぎ/g, '(?:すぎ|過ぎ)'],
  [/^よう/, '(?:よ)?う'],
  [/^れば/, '(?:れ)?ば'],
  [/^しちゃ/, '(?:し)?ちゃ'],
];
/** 끝 낱말의 어간: 정중 어미 · だ · た 를 떼고, 남은 끝 가나(る · 연용형 り · き …)도 떼요 */
const jaStem = (w: string, alone: boolean): string => {
  for (const [end, rx] of IRREG_END) if (w.endsWith(end)) return esc(w.slice(0, -end.length)) + rx;
  let t = w;
  for (const end of ['ました', 'ません', 'ましょう', 'ます', 'です', 'だ', 'た']) if (t.endsWith(end) && t.length - end.length >= 1) { t = t.slice(0, -end.length); break; }
  if (t !== w && t.endsWith('し')) return esc(t.slice(0, -1)) + '(?:す|し|さ)';
  const min = alone ? 3 : 2;
  if (/[うくぐすつぬぶむるりきしちにびみいぎ]$/.test(t) && t.length >= min) {
    // 一段 る 를 뗐으면 뒤에 활용 글자가 와야 해요 — 'ている' 가 'これでいいです' 의 'でい' 에 걸리지 않게
    const ru = t.endsWith('る') && t === w;
    return esc(t.slice(0, -1)) + (ru ? '(?=[るれろよまたてなさずっじだでらち])' : '');
  }
  return esc(t);
};
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 패턴 한 개 → 찾는 글자. 패턴은 사전형(が 好きだ · ている · ように なる)인데 말은 활용해서 해요 (好きでした · 待っています · ようになった).
 * - 띄어쓰기 · 문장부호(。？、)는 없어도 돼요 (음성 인식은 띄어 쓰지 않아요) · 떨어진 조각 사이엔 다른 말이 조금 와도 돼요 (の中で 肉が 一番)
 * - 앞 조사 が · は 는 서로 바꿔 써도 · 빠져도 돼요
 * - 끝 낱말은 활용 어미를 떼고 찾아요 (好きだ → 好き · 行く → 行き · くる → きた · ことになりました → ことになった)
 * - て · た 로 시작하면 で · だ 도 (読んで · 飲んだら)
 * 'が 上手だ' 가 들린 말 'ダンスが上手でした' 와 안 맞아 AI 대화에서 패턴을 안 쓴 걸로 보던 것 (2026-12-10)
 */
export const jaPatternSource = (x: string) => {
  let segs = x.replace(/[。、？！?!]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const lead = segs.length > 1 && /^(が|は)$/.test(segs[0]);
  if (lead) segs = segs.slice(1);
  const last = segs.length - 1;
  let src = segs.map((w, k) => (k === last ? jaStem(w, segs.length === 1) : esc(w))).join('[^。？！]{0,12}?');
  for (const [re, to] of JA_SAME) src = src.replace(re, to);
  if (/^[てた]/.test(src)) src = `[${src[0]}${src[0] === 'て' ? 'で' : 'だ'}]${src.slice(1)}`;
  return lead ? `(?:が|は)?\\s*${src}` : src;
};

/** 오늘의 패턴: 패턴마다 예문 2개 따라 말하기 */
const patternTasks = (D: JaPatternLesson): ShadowTask[] =>
  D.patterns.flatMap((p, pi) =>
    p.ex.slice(0, 2).map((e, k) => ({
      type: 'shadow' as const,
      en: jaOf(e, furiOn(D.lv)),
      ko: koOf(e, furiOn(D.lv)),
      kick: `오늘의 패턴 · ${p.p}`,
      head: { kicker: `오늘의 패턴 ${pi + 1} · 예문 ${k + 1}/2`, pattern: p.p, short: patternTail(p.p), meaning: p.m },
      focus: patternFocus(p.p),
      // 패턴 · 뜻은 위 머리(head)에 크게 보여서 힌트로 다시 주지 않아요 (마지막 점검 2026-12-07)
      hints: readHintOn(D.lv) ? hintsOf(['카드 읽기', cardReadOf(e)]) : undefined,
    })),
  );

/** 대화문: 대화 듣고 순서 맞추기 → 역할 골라 내 대사 → (4줄 넘으면) 마지막 대사 만들기 */
function dialogueTasks(D: JaPatternLesson): Task[] {
  const G = D.dialogue;
  const f = furiOn(D.lv);
  const lines = G.lines.map(([who, ja, yomi, ko]) => [who, f ? ruby(ja, yomi) : ja, yomi && !f ? `${yomi}\n${ko}` : ko] as [string, string, string]);
  const pool = lines.flatMap((l) => words(l[1]));
  const roles = Object.fromEntries(G.cast.map((c) => [c, c]));
  const last = lines[lines.length - 1];
  const lastKo = G.lines[G.lines.length - 1]?.[3] ?? '';
  const out: Task[] = [
    { type: 'order', lines: lines.map((l) => ({ who: l[0], en: l[1] })), kick: '대화문 · ① 듣고 순서 맞추기', after: '이제 역할을 골라 연기해요', listen: true },
  ];
  if (G.cast.length > 1) out.push({ type: 'role', cast: G.cast, roles, lines, kick: '대화문 · ② 역할 고르기', pool } satisfies RoleTask);
  if (last) out.push({ type: 'build', en: last[1], ko: firstHint(D, lastKo, last[1]), label: `마지막 대사 · ${last[0]}`, kick: '대화문 · ③ 마지막 대사 만들기', pool } satisfies BuildTask);
  return out;
}

/** 같은 앞면 · 같은 뜻은 한 번만 (짝 맞추기에서 헷갈리지 않게) */
const wordMatch = (list: JaWord[], kick: string, id: string, furi = false): MatchTask[] => {
  const face = faceOf(furi);
  const ws = uniqBy(list, face, (w) => w[2]);
  return chunks(ws, 6).map((c, i) => ({ type: 'match', id: `${id}-${i}`, pairs: c.map((w) => [face(w), w[2]]), time: 25, kick: `${kick}${ws.length > 6 ? ` · ${i + 1}/${Math.ceil(ws.length / 6)}` : ''}` }));
};

/** 예문 연습: 패턴마다 3개 · 한국어 보고 카드로 */
const exampleTasks = (D: JaPatternLesson): BuildTask[] => {
  const pool = poolOf(D);
  return D.patterns.flatMap((p) => p.ex.slice(2, 5).map((e) => {
    const en = jaOf(e, furiOn(D.lv));
    return { type: 'build' as const, en, ko: firstHint(D, e[2], en), label: p.p, kick: `예문 연습 · ${p.m}`, pool };
  }));
};

/** ACTIVITY 01: 개념 예문 따라 읽기 → 문제 (보기는 다른 줄 정답) */
function actTasks(D: JaPatternLesson, key: string): Task[] {
  const A = D.act;
  const f = furiOn(D.lv);
  const ex: ShadowTask[] = A.ex.slice(0, 3).map((e, i) => ({ type: 'shadow', en: jaOf(e, f), ko: koOf(e, f), kick: `${A.title} · 예문 ${i + 1}`, hints: readHintOn(D.lv) ? hintsOf(['알아 두기', A.note], ['카드 읽기', cardReadOf(e)]) : undefined }));
  // 漢字 읽기 문제(정답이 읽기)는 문제에 요미가나를 달면 답이 보여서 한자만 · 나머지는 문제 · 보기에 요미가나
  const readQuiz = A.rows.every(([, a]) => !hasKanji(a) && /^[\u3040-\u309f・ー\s]+$/.test(a));
  const r = (t: string, y?: string) => (f && !readQuiz && y ? ruby(t, y) : t);
  // 초급은 화면에 한자가 없어서 읽기 고르기 문제(정답이 읽기)는 빼요 (사용자 결정 2026-12-03)
  const picks: PickTask[] = kanaOnly(D.lv) && readQuiz ? [] : A.rows.map(([q, a, why, qy, ay]) => {
    const ans = r(a, ay);
    const hint = hintOn(D.lv) || !readQuiz ? A.note : undefined;
    // 중급: 고르는 법 → 문제 읽기 (읽기 고르기 문제는 읽기가 답이라 첫 글자만) 를 하나씩
    const hints = readHintOn(D.lv) ? hintsOf(['고르는 법', hint], readQuiz ? ['첫 글자', `「${a[0]}」로 시작하는 ${a.length}글자`] : ['읽기', qy && hasKanji(q) ? ruby(q, qy) : null]) : undefined;
    return { type: 'pick', kick: A.title, label: '알맞은 답을 골라요', q: { en: r(q, qy) }, ...optsOf(ans, A.rows.map((x) => r(x[1], x[4]))), noSay: readQuiz, explain: why || `${q} → ${a}`, hint, hints };
  });
  // Lv.2 漢字: (2) 文章を作ってください — 한자 낱말 둘로 내 문장
  const make: AnswerTask[] = readQuiz
    ? [0, 1].map((i) => {
        const [a, b] = [A.rows[i * 2], A.rows[i * 2 + 1]];
        return { type: 'answer', q: { en: [a, b].filter(Boolean).map((r) => (f ? ruby(r?.[0] ?? '', r?.[1] ?? '') : r?.[0])).join(' ・ '), ko: '이 낱말로 문장을 만들어요', hint: A.ex[i] ? jaOf(A.ex[i], f) : '' }, qi: 50 + i, key, kick: `${A.title} · 문장 만들기 ${i + 1}/2`, pool: poolOf(D) };
      })
    : [];
  return [...ex, ...shuffle(picks).slice(0, 10), ...make];
}

/** 말해 보기: 질문마다 모범 답을 카드로 · 내 답 저장 */
const talkTasks = (D: JaPatternLesson, key: string): AnswerTask[] =>
  D.talk.qs.map((q, qi) => ({
    type: 'answer',
    q: { en: furiOn(D.lv) ? ruby(q.q, q.qYomi ?? '') : q.q, ko: q.frame ? `${q.qKo}\n${q.frame}` : q.qKo, hint: jaOf(q.ex, furiOn(D.lv)) },
    qi,
    key,
    kick: `${D.talk.title} · ${qi + 1}/${D.talk.qs.length}`,
    pool: [...poolOf(D), ...q.hints.map((h) => (furiOn(D.lv) ? rubyWord(h) : h[0]))],
  }));

/** 스피킹 퀴즈: 듣고 뜻 고르기 4 → 한국어 보고 일본어 4 */
function quizTasks(D: JaPatternLesson): Task[] {
  const f = furiOn(D.lv);
  const ex = D.patterns.flatMap((p) => p.ex.slice(5).map((e) => ({ e: [jaOf(e, f), e[1], e[2]] as JaLine, p })));
  const kos = D.patterns.flatMap((p) => p.ex.map((e) => e[2]));
  const pool = poolOf(D);
  const s = shuffle(ex);
  // 뜻 고르기: 소리를 못 듣는 곳에서도 풀 수 있게 처음부터 일본어 문장(요미가나)을 보여 주고, 옆 듣기 버튼으로 들어요
  const listen: PickTask[] = s.slice(0, 4).map(({ e, p }) => {
    const o = optsOf(e[2], kos);
    const hints = readHintOn(D.lv) ? hintsOf(['읽기', e[1] && hasKanji(e[0]) ? ruby(e[0].replace(/《[^》]*》/g, ''), e[1]) : null], ['패턴', `${p.p} · ${p.m}`]) : undefined;
    return { type: 'pick', kick: '스피킹 퀴즈 · 뜻 고르기', label: '이 문장의 뜻은?', q: { en: e[0] }, ...o, explain: p.p, hint: hintOn(D.lv) ? `${p.p} · ${p.m}` : undefined, hints };
  });
  const build: BuildTask[] = s.slice(4, 8).map(({ e, p }) => ({ type: 'build', en: e[0], ko: firstHint(D, e[2], e[0]), label: p.p, kick: '스피킹 퀴즈 · 한국어 보고 일본어로', pool }));
  return [...listen, ...build];
}

/** 단어장: 뜻 짝 맞추기 → 한자 낱말은 읽기 고르기 */
function vocabTasks(D: JaPatternLesson): Task[] {
  const v = D.vocab.length ? D.vocab : D.words;
  const kanji = v.filter((w) => hasKanji(w[0]) && w[1]);
  const yomis = kanji.map((w) => w[1]);
  const reads: PickTask[] = shuffle(kanji)
    .slice(0, 5)
    .map(([w, y, ko]) => ({
      type: 'pick',
      kick: '단어장 · 한자 읽기',
      label: '읽는 법을 골라요',
      q: { en: w, ko },
      ...optsOf(y, yomis),
      noSay: true,
      explain: `${w} · ${y} · ${ko}`,
      hint: hintOn(D.lv) ? `첫 글자는 「${y[0]}」 · ${y.length}글자` : undefined,
      // 중급: 글자 수 → 첫 글자 차례로
      hints: readHintOn(D.lv) ? hintsOf(['글자 수', `읽기는 ${y.length}글자`], ['첫 글자', `「${y[0]}」로 시작해요`]) : undefined,
    }));
  // 뜻 짝 맞추기는 요미가나를 달고, 한자 읽기 고르기는 한자만 (읽기가 정답이라서)
  // 초급은 화면에 한자가 없어서(히라가나 + 로마자) 한자 읽기 문제는 빼요 (사용자 결정 2026-12-03)
  return [...wordMatch(v, '단어장 · 뜻 짝 맞추기', 'voc', furiOn(D.lv)), ...(kanaOnly(D.lv) ? [] : reads)];
}

/** ACTIVITY 02: 표현 짝 맞추기 → 한국어 보고 일본어로 */
/**
 * 내 문장 만들기 (교재 '단어와 패턴을 조합해 한 명씩 문장' · 言葉を作ろう): 오늘 낱말 하나 + 오늘 패턴으로 내 문장.
 * 예시 답은 그 패턴 예문 (요미가나 달린 채로 카드가 돼요).
 */
function mySentenceTasks(D: JaPatternLesson, words0: JaWord[], key: string, from: number, kick: string): AnswerTask[] {
  const f = furiOn(D.lv);
  const ws = words0.filter((w) => w[0] && !/^[0-9]+$/.test(w[0]));
  return D.patterns.slice(0, 2).map((p, i) => {
    const w = ws[(i * 5) % Math.max(1, ws.length)];
    return {
      type: 'answer',
      q: { en: w ? `${faceOf(f)(w)} ＋ ${p.p}` : p.p, ko: w ? `${w[2]} · ${p.m}` : p.m, hint: p.ex[0] ? jaOf(p.ex[0], f) : '' },
      qi: from + i,
      key,
      kick: `${kick} · ${i + 1}/2`,
      pool: poolOf(D),
    };
  });
}

function extraTasks(D: JaPatternLesson, key: string): Task[] {
  const X = D.extra;
  if (!X) return [];
  const pool = [...poolOf(D), ...X.rows.flatMap((r) => words(jaOf(r, furiOn(D.lv))))];
  return [
    ...wordMatch(X.expr, X.title, 'extra', furiOn(D.lv)),
    ...X.rows.map((r, i): BuildTask => {
      const en = jaOf(r, furiOn(D.lv));
      return { type: 'build', en, ko: firstHint(D, r[2], en), label: `${i + 1}/${X.rows.length}`, kick: `${X.title} · 한국어 보고 일본어로`, pool };
    }),
    // Lv.1 言葉を作ろう: 돌아가며 내 문장 만들기 · Lv.2 フリートーク 질문 3개 + 自由文に挑戦
    ...(X.free?.length
      ? [
          ...X.free.map((q, i): AnswerTask => ({ type: 'answer', q: { en: jaOf(q, furiOn(D.lv)), ko: q[2], hint: '' }, qi: 30 + i, key, kick: `フリートーク · ${i + 1}/${X.free?.length ?? 0}`, pool })),
          { type: 'answer', q: { en: '自由文に 挑戦！', ko: '오늘 표현으로 내 문장 하나', hint: X.rows[0] ? jaOf(X.rows[0], furiOn(D.lv)) : '' }, qi: 40, key, kick: '自由文に挑戦', pool } satisfies AnswerTask,
        ]
      : mySentenceTasks(D, X.expr, key, 30, `${X.title} · 내 문장`)),
  ];
}

function patternStepTasks(D: JaPatternLesson, id: string, key: string): Task[] {
  switch (id) {
    case 'jpat':
      return patternTasks(D);
    case 'jdlg':
      return dialogueTasks(D);
    case 'jword':
      // Lv.0 · 0.5 는 교재처럼 오늘 단어 + 패턴으로 내 문장까지
      return [...wordMatch(D.words, '오늘의 단어', 'word', furiOn(D.lv)), ...(D.extra ? [] : mySentenceTasks(D, D.words, key, 0, '오늘의 단어 · 내 문장'))];
    case 'jex':
      return exampleTasks(D);
    case 'jact':
      return actTasks(D, key);
    case 'jtalk':
      return talkTasks(D, key);
    case 'jquiz':
      return quizTasks(D);
    case 'jextra':
      return extraTasks(D, key);
    case 'jvoc':
      return vocabTasks(D);
    default:
      return [];
  }
}

/* ───────────── Lv.3 · 4 프리토크 ───────────── */

const freePool = (qs: JaFreeQ[]) => qs.flatMap((q) => words(cardText(q.ex)));

const freeAnswers = (qs: JaFreeQ[], kick: string, key: string, from = 0): AnswerTask[] =>
  qs.map((q, i) => ({ type: 'answer', q: { en: q.q, ko: q.qKo, hint: cardText(q.ex) }, qi: from + i, key, kick: `${kick} · ${i + 1}/${qs.length}`, pool: freePool(qs) }));

/** 본문: 한 문장씩 카드로 이어 읽기 */
const readLines = (lines: [string, string][], kick: string): ShadowTask[] => lines.map(([ja, ko], i) => ({ type: 'shadow', en: cardText(ja), ko, kick: `${kick} · ${i + 1}/${lines.length}` }));

/** 다른 단계에서 저장한 내 답 (단계 id → 답 배열) */
export type PrevAnswers = (stepId: string) => string[];

/** Before / After: 처음(ウォームアップ · ディスカッション) 답을 보고 더 길게 다시 답해요 — 처음 답이 없으면 예시 답 */
const beforeAfter = (D: JaFreeUnit, key: string, prev: PrevAnswers): AnswerTask[] => {
  const before = [...prev('jwarm').slice(0, D.warm.length), ...D.discuss.map((_, i) => prev('jdisc')[D.warm.length + i] ?? '')];
  return [...D.warm, ...D.discuss].map((q, i, all) => ({
    type: 'answer',
    q: { en: q.q, ko: before[i] ? `처음 답 · ${before[i]}` : q.qKo, hint: cardText(q.ex) },
    qi: i,
    key,
    kick: `Before / After · ${i + 1}/${all.length}`,
    pool: freePool(all),
  }));
};

const sampleTasks = (D: JaFreeUnit | JaDebateUnit): ShadowTask[] =>
  [...D.warm, ...D.discuss].map((q, i, all) => ({ type: 'shadow', en: cardText(q.ex), ko: q.exKo, kick: `모범 답 따라 말하기 · ${i + 1}/${all.length}` }));

function freeTasks(D: JaFreeUnit, id: string, key: string, prev: PrevAnswers): Task[] {
  const J = D.journal;
  switch (id) {
    case 'jwarm':
      return freeAnswers(D.warm, 'ウォームアップ', key);
    case 'jjread':
      return [
        ...readLines(J.lines, `ジャーナル · ${J.title}`),
        { type: 'match', id: 'expr', pairs: J.expr.map(([w, y, ko]) => [`${w} (${y})`, ko]), time: 20, kick: '今日の表現 · 짝 맞추기' },
        ...J.expr.map(([w, , ko, ex]): ShadowTask => ({ type: 'shadow', en: cardText(ex), ko: `${w} · ${ko}`, kick: '今日の表現 · 예문' })),
      ];
    case 'jdisc':
      return freeAnswers(D.discuss, 'ディスカッション', key, D.warm.length);
    case 'jcheck':
      return [
        ...J.check.map(([q, a, wrong]): PickTask => ({ type: 'pick', kick: '内容確認', label: '본문에 맞는 답을 골라요', q: { en: q }, ...optsOf(a, wrong, 3), explain: a })),
        ...J.think.map((q, i): AnswerTask => ({ type: 'answer', q: { en: q, ko: J.thinkKo?.[i] ?? '', hint: J.thinkEx?.[i] ? cardText(J.thinkEx[i]) : '' }, qi: 20 + i, key, kick: `内容確認 · 생각 질문 ${i + 1}/${J.think.length}`, pool: J.lines.flatMap(([ja]) => words(cardText(ja))) })),
      ];
    case 'jsample':
      return sampleTasks(D);
    case 'jba':
      return beforeAfter(D, key, prev);
    default:
      return [];
  }
}

/** 私の立場 에서 고른 입장 (jside 답 0번 · '立場 A · …') — 아직 안 골랐으면 없어요 */
export const jaSideOf = (prev: PrevAnswers): 'A' | 'B' | undefined => {
  const v = prev('jside')[0] ?? '';
  return v.startsWith('立場 A') ? 'A' : v.startsWith('立場 B') ? 'B' : undefined;
};

/**
 * Lv.4 ディベート. 私の立場(jside)에서 고른 입장을 뒤 라운드가 이어 써요 (영어 Lv.4 lesson34 corners 의 sideOf 와 같은 흐름):
 * 1R 내 입장 이유 세 가지 → 2R 상대편 근거에만 반론 → 3R 내 편에 온 반론에 답하기(talk.ts) → ゆさぶり 내 입장에 온 질문 → 最終 처음 입장과 비교.
 * 입장을 안 고른 예전 진도는 양쪽을 다 보여 줘요.
 */
function debateTasks(D: JaDebateUnit, id: string, key: string, prev: PrevAnswers): Task[] {
  const B = D.debate;
  const argPool = [...B.A.args, ...B.B.args].flatMap((a) => words(cardText(a)));
  const frameAns = (q: string, ko: string, hint: string, qi: number, kick: string): AnswerTask => ({ type: 'answer', q: { en: q, ko, hint: cardText(hint) }, qi, key, kick, pool: argPool });
  const side = jaSideOf(prev);
  const mine = side ? B[side] : undefined;
  const op = side === 'A' ? 'B' : side === 'B' ? 'A' : undefined;
  const sideLine = (s: 'A' | 'B') => `立場 ${s} · ${B[s].t}`;
  switch (id) {
    case 'jwarm':
      return freeAnswers(D.warm, 'ウォームアップ', key);
    case 'jdread':
      return [...readLines(B.lines, '本文'), { type: 'match', id: 'expr', pairs: B.expr.map((w) => [wordFace(w), w[2]]), time: 25, kick: '今日の表現 · 짝 맞추기' }];
    case 'jside':
      return [
        ...B.A.args.map((a, i): ShadowTask => ({ type: 'shadow', en: cardText(a), ko: `立場 A · ${B.A.ko}`, kick: `立場 A 근거 ${i + 1}/${B.A.args.length}` })),
        ...B.B.args.map((a, i): ShadowTask => ({ type: 'shadow', en: cardText(a), ko: `立場 B · ${B.B.ko}`, kick: `立場 B 근거 ${i + 1}/${B.B.args.length}` })),
        { type: 'pick', kick: '私の立場', label: '나는 어느 편? (중립은 고를 수 없어요 · 뒤 라운드는 이 입장으로 해요)', q: { en: B.q, ko: B.qKo }, opts: [sideLine('A'), sideLine('B')], ans: -1, save: { key, qi: 0 } },
      ];
    case 'jdisc':
      return freeAnswers(D.discuss, 'ディスカッション', key, D.warm.length);
    case 'jr1': {
      // 교재 '理由は三つまで' — 이유 하나에 답 칸 하나씩 (예시 답은 내 편 근거)
      const r = B.rounds[0];
      const args = (mine ?? B.A).args;
      const lead = ['まず', '次に', '最後に'];
      const ko = mine ? `내 입장 · ${mine.ko}` : r.rule;
      return [0, 1, 2].map((i) =>
        frameAns(
          i === 0 ? `${r.t} — ${mine ? `私は${side}の立場です。` : '私は○○の立場です。'}理由は三つあります。${lead[i]}、` : `${r.t} — ${lead[i]}、`,
          `${ko}\n이유 ${i + 1}/3`,
          `${i === 0 && side ? `私は立場${side}です。理由は三つあります。` : ''}${lead[i]}、${args[i] ?? ''}`,
          10 + i,
          `${r.t} · 이유 ${i + 1}/3`,
        ),
      );
    }
    case 'jr2': {
      // 반론은 상대편 근거에만 (내 편 근거에 반론하지 않게)
      const r2 = B.rounds[1];
      const other = op ? B[op].args.map((a) => ({ a, s: op })) : [...B.A.args.slice(0, 2).map((a) => ({ a, s: 'A' as const })), ...B.B.args.slice(0, 2).map((a) => ({ a, s: 'B' as const }))];
      return other.map(({ a, s }, i) => frameAns(`「${a}」に反論します。`, `立場 ${s} 근거에 반론 · ${r2?.rule ?? ''}`, r2?.frames[i % (r2?.frames.length || 1)] ?? '', 11 + i, `${r2?.t ?? '2R'} · ${i + 1}/${other.length}`));
    }
    case 'jshake': {
      // ゆさぶり: 내 입장에 온 질문만 (立場 A 라고 한 사람에게 → shakeA)
      const qsOf = (s: 'A' | 'B') => (s === 'A' ? B.shakeA : B.shakeB).map((q, i) => ({ q, s, i, ko: (s === 'A' ? B.shakeAKo : B.shakeBKo)?.[i] }));
      const qs = side ? qsOf(side) : [...qsOf('A'), ...qsOf('B')];
      return qs.map(({ q, s, i, ko }) => frameAns(q, `${ko ?? ''}\n立場 ${s} と言った人へ`.trim(), B.rounds[2]?.frames[i % (B.rounds[2]?.frames.length || 1)] ?? '', (s === 'A' ? 16 : 18) + i, `ゆさぶり質問 · ${s} ${i + 1}`));
    }
    case 'jfinal':
      return [
        { type: 'match', id: 'vA', pairs: B.vocabA.map((w) => [wordFace(w), w[2]]), time: 25, kick: '使える語彙 · 立場 A' },
        { type: 'match', id: 'vB', pairs: B.vocabB.map((w) => [wordFace(w), w[2]]), time: 25, kick: '使える語彙 · 立場 B' },
        { type: 'pick', kick: '最終質問 · 私の立場', label: side ? `처음 입장은 立場 ${side} · 지금은?` : '지금 내 입장은?', q: { en: B.q, ko: mine ? `처음 입장 · 立場 ${side} · ${mine.ko}` : B.qKo }, opts: ['立場 A', '立場 B', '変わった', '変わらなかった'], ans: -1 },
        frameAns('最終質問 — 最初と今、あなたの立場は変わりましたか。', mine ? `처음 입장 · 立場 ${side} · ${mine.ko}\n지금 입장 · 바뀐 이유` : '처음 ↔ 지금 입장 · 바뀐 이유', B.final[0], 20, '最終質問'),
      ];
    default:
      return [];
  }
}

/** 단계 하나의 문제 (key = 내 답 저장 자리) */
export function jaTasks(D: JaLessonContent, id: string, key: string, prev: PrevAnswers = () => []): Task[] {
  // 한 낱말짜리 문장(分かった。)은 카드로 만들 게 없어서 따라 말하기로
  const tasks = rawTasks(D, id, key, prev).map((t): Task => (t.type === 'build' && words(t.en).length < 2 ? { type: 'shadow', en: t.en, ko: t.ko, kick: t.kick } : t));
  return rubyModeOf(D.lv) === 'first' ? firstRubyTasks(tasks) : tasks;
}

function rawTasks(D: JaLessonContent, id: string, key: string, prev: PrevAnswers): Task[] {
  switch (D.kind) {
    case 'kana':
      return kanaTasks(D, id);
    case 'pattern':
      return patternStepTasks(D, id, key);
    case 'free':
      return freeTasks(D, id, key, prev);
    case 'debate':
      return debateTasks(D, id, key, prev);
  }
}

/** 리스닝 룸 문장 (일본어 → 뜻) */
export function jaListenItems(D: JaLessonContent): { en: string; ko: string; tag: string }[] {
  // 리스닝 룸 글자도 레슨 화면과 같은 요미가나 규칙 (Lv.0 · 1 모두 · Lv.2 처음 나온 한자만 · Lv.3 · 4 없음)
  const seen = new Set<string>();
  const r = (ja: string, yomi: string) => rubyFor(furiOn(D.lv) ? ruby(ja, yomi) : ja, rubyModeOf(D.lv), seen);
  switch (D.kind) {
    case 'kana':
      return D.groups.flatMap((g) => g.words.map(([k, pron, ko]) => ({ en: k, ko: `${pron} · ${ko}`, tag: g.title })));
    case 'pattern':
      return [...D.dialogue.lines.map(([, ja, yomi, ko]) => ({ en: r(ja, yomi), ko, tag: '대화문' })), ...D.patterns.flatMap((p) => p.ex.map(([ja, yomi, ko]) => ({ en: r(ja, yomi), ko, tag: p.p })))];
    case 'free':
      return [...[...D.warm, ...D.discuss].map((q) => ({ en: q.ex, ko: q.exKo, tag: 'フリートーク 예시 답' })), ...D.journal.lines.map(([en, ko]) => ({ en, ko, tag: 'ジャーナル' }))];
    case 'debate':
      return [...D.debate.lines.map(([en, ko]) => ({ en, ko, tag: '本文' })), ...[...D.debate.A.args, ...D.debate.B.args].map((en, i) => ({ en, ko: i < D.debate.A.args.length ? D.debate.A.ko : D.debate.B.ko, tag: '立場' }))];
  }
}
