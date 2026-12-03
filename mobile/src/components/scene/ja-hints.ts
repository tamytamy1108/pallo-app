/**
 * 일본어 상황 맵 힌트 — 전구를 누를 때마다 다른 힌트가 하나씩 (components/lesson/hint-steps).
 * 요미가나가 빠지는 중급 · 고급에서 읽기를 먼저, 그다음 뜻 · 장면 낱말 · 문법 · 첫 마디 · 보기 읽기.
 * 답을 통째로 알려 주는 힌트(문장 전체 읽기 · 상대 말 글자)는 뒤로 미뤄요.
 * 낱말 · 문법은 그 장면의 Word Bank(bank) · 왕기초 문제(q0) 에서 이 문장에 든 것만 골라요.
 */
import type { HintStep } from '@/components/lesson/hint-steps';
import { autoRuby, kanaRuby, noRuby, rubyModeOfTier } from '@/data/ja/furigana';
import type { SceneContent } from '@/data/situation-content';

const KANJI = /[㐀-鿿々]/;
const MAX_HINTS = 5;

/** 장면 낱말 중 이 글에 든 것 (낱말《よみ》 · 뜻) — 긴 낱말 먼저 · 3개까지 */
function sceneWords(c: SceneContent, text: string, skip?: string) {
  const all: [string, string][] = [...c.bank.map(([, w, , ko, m]): [string, string] => [w, m ?? ko]), ...c.q0.flatMap((r): [string, string][] => (r[0] === 'w' ? [[r[3], r[1]]] : []))];
  const seen = new Set<string>();
  return all
    .filter(([w]) => w && w !== skip && text.includes(w) && !seen.has(w) && (seen.add(w), true))
    .sort((a, b) => b[0].length - a[0].length)
    .slice(0, 3)
    .map(([w, ko]) => `${autoRuby(w)} · ${ko}`);
}

/** 이 글에 쓰인 기초 문법 하나 (q0 문법 팁 + 예문) — 긴 말(〜たいです 등)을 먼저 */
function grammarTip(c: SceneContent, text: string, skip?: string) {
  const g = c.q0
    .flatMap((r) => (r[0] === 'g' ? [{ ans: r[3], tip: r[5], ex: r[2].replace('___', r[3]) }] : []))
    // 조사 · 어미는 어절 끝에 붙은 것만 (何ですか 의 'で' 는 조사 で 가 아니에요)
    .filter((x) => x.ans !== skip && new RegExp(`${x.ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s。、？！?!]|$)`).test(text))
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
  const push = (k: string, raw: string | null | undefined, ready = false) => {
    const text = raw && mode === 'kana' && !ready ? raw.split('\n').map(kanaLine).join('\n') : raw;
    if (text && !out.some((h) => h.text === text)) out.push({ k, text });
  };
  const sayRead = x.say && KANJI.test(x.say) && (!allShown || !x.sayShown) ? autoRuby(x.say) : null;
  const sayKo = x.sayKo && !x.sayKoShown ? x.sayKo : null;
  const words = sceneWords(x.c, `${x.ans} ${x.say ?? ''}`, x.blank ? x.ans : undefined);
  const grammar = grammarTip(x.c, x.ans, x.blank ? x.ans : undefined);

  if (x.cards) {
    // 카드 잇기 (미션 익히기): 순서를 알려 주지 않는 힌트부터 — 카드 읽기 → 낱말 → 문법 → 첫 마디 → 문장 전체 읽기
    // 문절째로 읽어요 (낱말만 떼면 何 · 人 · 中 소리가 바뀌어요)
    const kanjiCards = [...new Set(x.ans.split(/\s+/).filter((w) => KANJI.test(w)))].sort((a, b) => a.length - b.length || a.localeCompare(b, 'ja'));
    if (!allShown) push('카드 읽기', kanjiCards.map(autoRuby).join('   '));
    push('낱말', words.join('\n'));
    push('문법', grammar);
    push('첫 마디', firstWords(x.ans));
    if (!allShown && KANJI.test(x.ans)) push('문장 전체 읽기', autoRuby(x.ans));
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
  // 초급은 빈칸 보기도 히라가나라 글자 수 · 첫 글자를 읽기로 세요 (店内 → てんない)
  const blankAns = mode === 'kana' ? noRuby(kanaRuby(autoRuby(x.ans))) : x.ans;
  if (x.blank) push('첫 마디', `「${[...blankAns][0]}」로 시작하는 ${[...blankAns].length}글자`, true);
  else push('첫 마디', firstWords(x.ans));
  if (!allShown && x.opts?.some((o) => KANJI.test(o))) push('보기 읽기', x.opts.map((o) => `· ${autoRuby(o)}`).join('\n'));
  return out.slice(0, MAX_HINTS);
}
