/**
 * 일본어 상황 맵 힌트 — 전구를 누를 때마다 다른 힌트가 하나씩 (components/lesson/hint-steps).
 * 요미가나가 빠지는 고급에서 읽기를 먼저, 그다음 뜻 · 장면 낱말 · 문법 · (카드 잇기만) 첫 마디 · 보기 읽기.
 * 정답을 알려 주는 힌트(문장 전체 읽기 · 고르기 문제의 첫 마디)는 없어요 (사용자 요청 2026-12-03).
 * 낱말 · 문법은 그 장면의 Word Bank(bank) · 왕기초 문제(q0) 에서 이 문장에 든 것만 골라요.
 */
import type { HintStep } from '@/components/lesson/hint-steps';
import { autoRuby, kanaRuby, noRuby, rubyModeOfTier, rubyPieces } from '@/data/ja/furigana';
import type { SceneContent } from '@/data/situation-content';

const KANJI = /[㐀-鿿々]/;
const MAX_HINTS = 5;

/** 장면 낱말 중 이 글에 든 것 (낱말《よみ》 · 뜻) — 긴 낱말 먼저 · 3개까지 · ok 로 더 거를 수 있어요 */
function sceneWords(c: SceneContent, text: string, skip?: string, ok: (w: string) => boolean = () => true) {
  const all: [string, string][] = [...c.bank.map(([, w, , ko, m]): [string, string] => [w, m ?? ko]), ...c.q0.flatMap((r): [string, string][] => (r[0] === 'w' ? [[r[3], r[1]]] : []))];
  const seen = new Set<string>();
  return all
    .filter(([w]) => w && w !== skip && text.includes(w) && ok(w) && !seen.has(w) && (seen.add(w), true))
    .sort((a, b) => b[0].length - a[0].length)
    .slice(0, 3)
    .map(([w, ko]) => `${autoRuby(w)} · ${ko}`);
}

/** 이 글에 쓰인 기초 문법 하나 (q0 문법 팁 + 예문) — 긴 말(〜たいです 등)을 먼저 */
function grammarTip(c: SceneContent, text: string, skip?: string, others: string[] = []) {
  // 조사 · 어미는 어절 끝에 붙은 것만 (何ですか 의 'で' 는 조사 で 가 아니에요)
  const has = (pat: string, t: string) => new RegExp(`${pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s。、？！?!]|$)`).test(t);
  const g = c.q0
    .flatMap((r) => (r[0] === 'g' ? [{ ans: r[3], tip: r[5], ex: r[2].replace('___', r[3]) }] : []))
    // others(다른 보기)에도 다 든 문법만 — 정답에만 든 문법이면 그 보기가 정답인 게 보여요
    .filter((x) => x.ans !== skip && has(x.ans, text) && others.every((o) => has(x.ans, o)))
    .sort((a, b) => b.ans.length - a.ans.length)[0];
  return g ? `${g.tip}\n${autoRuby(g.ex)}` : null;
}

const firstWords = (s: string) => {
  const w = s.trim().split(/\s+/);
  return w.length >= 2 ? `${autoRuby(w[0])} …` : null;
};

export type JaHintInput = {
  c: SceneContent;
  /** 난이도 레벨 (1 초급 · 2 중급 · 3 고급) */
  lv: number;
  /** 상대(직원)의 말 · 뜻 */
  say?: string | null;
  sayKo?: string | null;
  /** 상대 말 글자가 화면에 보이는지 · 뜻이 보이는지 */
  sayShown?: boolean;
  sayKoShown?: boolean;
  /** 상대 말 대신 문제 문장 (빈칸 문장) 이면 '문장 읽기' 로 */
  sayIsQuestion?: boolean;
  /** 화면에 이미 한자마다 읽기가 다 보이는지 (고급은 처음 나온 한자만 읽기라 문제마다 달라요) — 그러면 읽기 힌트는 빼요 */
  sayReadShown?: boolean;
  optsReadShown?: boolean;
  /** 화면에 보이는 한국어 (상황 설명 · 돌발 설명 등) — 여기에 뜻이 있는 낱말은 힌트에서 빼요 */
  koShown?: string[];
  /** 정답 (문장 또는 빈칸 낱말) · 빈칸 문제인지 */
  ans: string;
  blank?: boolean;
  /** 보기 (중급 · 고급은 보기 읽기 힌트) */
  opts?: string[];
  /** 정답 문장을 카드로 잇는 문제 (미션 익히기) */
  cards?: boolean;
};

/** 고르기 · 따라 말하기 문제의 힌트 차례 */
export function jaHints(x: JaHintInput): HintStep[] {
  const mode = rubyModeOfTier(x.lv);
  // 화면에 읽기가 다 보이는 난이도 (초급 히라가나 · 중급 요미가나) — 읽기 힌트는 고급만
  const allShown = mode === 'all' || mode === 'kana';
  const out: HintStep[] = [];
  // 초급: 힌트도 화면처럼 한자 없이(가타카나는 그대로) + 로마자 — 줄마다 요미가나를 새로 달고(이미 반쯤 달린 줄도) 히라가나로
  const kanaLine = (line: string) => kanaRuby(autoRuby(noRuby(line)));
  const push = (k: string, raw: string | null | undefined) => {
    const text = raw && mode === 'kana' ? raw.split('\n').map(kanaLine).join('\n') : raw;
    if (text && !out.some((h) => h.text === text)) out.push({ k, text });
  };
  const sayRead = x.say && KANJI.test(x.say) && (!allShown || !x.sayShown) && !(x.sayShown && x.sayReadShown) ? autoRuby(x.say) : null;
  const sayKo = x.sayKo && !x.sayKoShown ? x.sayKo : null;
  // 정답을 가리키지 않게 (사용자 요청 2026-12-03 · 정답을 그대로 알려 주는 힌트 없애기):
  // - 빈칸: 상대 말에 든 낱말만 · 빈칸 답과 겹치는 낱말은 빼요 · 문법 힌트 없음 (빈칸 답 모양이 보여서)
  // - 고르기: 상대 말 낱말 + 모든 보기에 다 든 낱말 · 문법만 (정답 보기에만 든 낱말이면 정답이 보여요)
  // - 카드 잇기: 카드가 다 보이니까 정답 문장의 낱말 · 문법 그대로
  const others = !x.cards && !x.blank ? (x.opts ?? []).filter((o) => o !== x.ans) : [];
  const inAll = (w: string) => others.every((o) => o.includes(w));
  // 상대 말 뜻이 이미 화면에 보이면(초급 롤플레이 뜻 조각) 상대 말 낱말은 힌트에 또 넣지 않아요 (사용자 요청 2026-12-06 — 같은 뜻이 두 번 나왔어요)
  const sayForWords = x.sayKoShown ? '' : (x.say ?? '');
  const words0 = x.blank
    ? sceneWords(x.c, sayForWords, x.ans, (w) => !x.ans.includes(w) && !w.includes(x.ans))
    : x.cards
      ? sceneWords(x.c, `${x.ans} ${x.say ?? ''}`)
      : [...new Set([...sceneWords(x.c, sayForWords), ...sceneWords(x.c, x.ans, undefined, inAll)])].slice(0, 3);
  // 뜻이 이미 화면(한국어 상황 설명)이나 앞 힌트(상대 말 뜻)에 있는 낱말은 빼요 (사용자 요청 2026-12-06 — 여권 · パスポート 가 두 번 나왔어요)
  // 상대 말 뜻 힌트는 낱말보다 앞에 열릴 때만 (듣고 답하기는 낱말 → 뜻 순서라 넣지 않아요 · 점검 2026-12-07)
  const koSeen = [...(x.koShown ?? []), ...(x.cards || x.sayShown === false ? [] : [sayKo ?? ''])].filter(Boolean);
  const meaningOf = (line: string) => line.slice(line.indexOf(' · ') + 3).trim();
  const words = (x.cards ? words0 : words0.filter((w) => !koSeen.some((k) => k.includes(meaningOf(w)))));
  const grammar = x.blank ? null : grammarTip(x.c, x.ans, undefined, others);

  if (x.cards) {
    // 카드 잇기 (미션 익히기): 순서를 알려 주지 않는 힌트부터 — 카드 읽기 → 낱말 → 문법 → 첫 마디
    // 문절째로 읽어요 (낱말만 떼면 何 · 人 · 中 소리가 바뀌어요)
    // 읽기는 문장 전체로 달아 어절대로 나눠요 (試験の 時 · お忙しい 中 처럼 앞 낱말로 읽기가 바뀌어요)
    const toks = x.ans.trim().split(/\s+/);
    const rubied = rubyPieces(x.ans, toks);
    const read = new Map(toks.map((w, k) => [w, rubied[k]] as const));
    const kanjiCards = [...new Set(toks.filter((w) => KANJI.test(w)))].sort((a, b) => a.length - b.length || a.localeCompare(b, 'ja'));
    if (!allShown) push('카드 읽기', kanjiCards.map((w) => read.get(w) ?? autoRuby(w)).join('   '));
    push('낱말', words.join('\n'));
    push('문법', grammar);
    push('첫 마디', firstWords(x.ans));
    // '문장 전체 읽기'는 뺐어요 — 정답 문장을 통째로 알려 줘서 (사용자 요청 2026-12-03)
    return out.slice(0, MAX_HINTS);
  }
  if (x.sayShown === false) {
    // 듣고 답하기 (고급): 낱말 → 뜻 → 글자 순으로 조금씩
    push('낱말', words.join('\n'));
    push('상대 말 뜻', sayKo);
    push('상대 말 글자', sayRead);
  } else {
    push(x.sayIsQuestion ? '문장 읽기' : '상대 말 읽기', sayRead);
    push('상대 말 뜻', sayKo);
    push('낱말', words.join('\n'));
  }
  push('문법', grammar);
  // 고르기 문제의 '첫 마디'(정답 첫 낱말 · 빈칸 첫 글자와 글자 수)는 뺐어요 — 보기 중 정답이 바로 보여서 (사용자 요청 2026-12-03)
  // 마지막 거름: 정답 보기에만 든 낱말(두 글자 이상)이 든 낱말 · 문법 힌트는 빼요 — 상대 말 낱말이나 문법 예문이 정답과 거의 같을 때
  const plain = (t: string) => noRuby(t).replace(/[\s。、？！?!…・·]/g, '');
  const a = plain(x.ans);
  const rest = others.map(plain);
  const pointsAtAnswer = (h: HintStep) =>
    !x.cards && !x.blank && (h.k === '낱말' || h.k === '문법') && noRuby(h.text).split(/[\n\s·]+/).map(plain).some((w) => w.length >= 2 && a.includes(w) && rest.every((o) => !o.includes(w)));
  const kept = out.filter((h) => !pointsAtAnswer(h));
  if (!allShown && !x.optsReadShown && x.opts?.some((o) => KANJI.test(o))) kept.push({ k: '보기 읽기', text: x.opts.map((o) => `· ${autoRuby(o)}`).join('\n') });
  return kept.slice(0, MAX_HINTS);
}
