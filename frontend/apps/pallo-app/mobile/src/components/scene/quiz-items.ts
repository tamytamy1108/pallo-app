/**
 * 상황 퀴즈 문제 만들기 (프로토타입 sitQuizItems 그대로).
 * 같은 상황 15개를 레벨마다 다른 방식 · 다른 보기로 물어요.
 * - Lv.0 왕기초: 장면 단어 8개(한국어 → 영어 단어) + 기초 문법 7개(빈칸) · 답하면 문법 팁
 * - Lv.1 입문: 한국어 뜻 → 표현 · 쉬운 빈칸 (3문제마다 하나)
 * - Lv.2 기초: 한국어 상황(+상대의 말) → 표현 · 빈칸
 * - Lv.3 중급: 상대의 영어 말을 듣고 답 (한국어 없음) · 말이 없는 상황은 딱 맞는 말 고르기
 * - Lv.4 고급: 글자 없이 듣기만 하고 답 · 가장 자연스러운 말 고르기
 * 한국어식 직역 보기(awkward)는 보기로 쓰지 않아요 — 오답은 그럴듯한 말(near) + 다른 문제의 정답만.
 */
import type { QuizLevel } from '@/data/situation';
import type { QuizRow, SceneContent } from '@/data/situation-content';

import { isJaText, langNameOf } from '@/lib/study-lang';

import { QUIZ_LINE_KO } from '@/data/scenes/quiz-line-ko';

import { enOptKoMap } from './en-opt-ko';
import { shuffle } from './parts';
import { blankGloss, optGloss } from './quiz-gloss';

/** 문제 위 칸 · 아래 칸에 들어가는 것 */
export type QuizPart =
  | { k: 'word'; text: string } // .sq-word 큰 한국어 낱말
  | { k: 'prompt'; text: string } // .st-prompt 굵은 글씨 (뜻)
  | { k: 'ctx'; text: string } // .sq-ctx 상황 설명
  | { k: 'blank'; before: string; after: string } // 빈칸 문장 (.st-blk)
  | { k: 'bubble'; who: string; line: string; hide: boolean; /** 대답한 뒤 보여 줄 한국어 뜻 (data/scenes/quiz-line-ko) */ ko?: string; /** 읽어 주는 목소리 = 이 장면 직원(flow.who · 예: Logan) */ voice?: string }; // .sq-bub 상대의 말 (Lv.4 는 글자 없이)

export type QuizItem = {
  kick: string;
  top: QuizPart;
  q?: QuizPart;
  ans: string;
  /** 오답 보기 후보 (앞에서부터 3개) */
  opts: string[];
  /** 문법 팁 (Lv.0 문법) */
  tip?: string;
  /** 빈칸 낱말의 한국어 뜻 — 답한 뒤에만 정답 보기 아래에 (よんで → 불러) */
  gloss?: string;
  /** 빈칸 문제 보기마다 한국어 뜻 (정답 + 오답) — 문제를 끝낸 뒤에만 모든 보기 아래에 */
  optKo?: Record<string, string>;
  /** 결과 · 저장에 쓰는 [영어 문장, 뜻] */
  mk: [string, string];
  /** 문제가 나오면 읽어 줄 상대의 말 */
  auto?: string;
};

/** 문장에서 빈칸 단어 하나를 빈칸으로 (처음 나오는 곳) */
function blankOf(sentence: string, word: string): QuizPart {
  const at = sentence.indexOf(word);
  if (at < 0) return { k: 'blank', before: sentence, after: '' };
  return { k: 'blank', before: sentence.slice(0, at), after: sentence.slice(at + word.length) };
}

export function quizItems(c: SceneContent, lv: QuizLevel): QuizItem[] {
  // 말풍선 이름은 롤플레이와 같은 사람으로 ('Emi · 입국 심사관') — 목소리(flow.who)와 이름이 달라 보였어요 (점검 2026-12-05)
  const who = c.flow.role ? `${c.flow.who} · ${c.flow.role}` : c.flow.who;
  if (lv === 0 && c.q0.length) {
    return c.q0.map((row) => {
      if (row[0] === 'w') {
        const [, ko, x, ans, wr] = row;
        return withEnKo(c, { kick: `이 단어를 ${langNameOf(ans)}로 하면?`, top: { k: 'word', text: ko }, ans, opts: wr, mk: [x, `${ko} = ${ans}`] });
      }
      const [, ko, x, ans, wr, tip] = row;
      const [before, after] = x.split('___');
      return { kick: '빈칸에 맞는 말을 골라요 · 기초 문법', top: { k: 'prompt', text: ko }, q: { k: 'blank', before, after: after ?? '' }, ans, opts: wr, tip, mk: [x.replace('___', ans), `${ko} · ${tip}`] };
    });
  }
  const Q = c.quiz;
  const others = (i: number) => shuffle(Q.filter((_, k) => k !== i).map((q) => q[2]));
  // 영어 직원 말은 대답한 뒤 회색 뜻 줄 (QUIZ_LINE_KO) · 일본어는 화면에서 뜻 조각(sceneGloss)으로 그려요
  const bubble = (line: string, hide = false): QuizPart => ({ k: 'bubble', who, line, hide, voice: c.flow.who, ko: QUIZ_LINE_KO[line] });
  const ctx = (text: string): QuizPart => ({ k: 'ctx', text });
  const item = (q: QuizRow, i: number): QuizItem => {
    const [cx, l, a, k, b, near, , wb] = q;
    const mk: [string, string] = [a, k];
    if (b && i % 3 === 2 && lv <= 2) {
      // 빈칸 오답: 그 문제의 오답 2개 + 다른 문제의 빈칸 단어 (정답 문장에 없는 것)
      const more = Q.map((_, n) => Q[(i + 5 + n) % Q.length][4]).filter((x): x is string => !!x && x !== b && !wb.includes(x) && (isJaText(x) ? x.length > 1 && !!optGloss(c, a, b, x) : x.length > 3) && !a.includes(x));
      // 영어는 4자 이상(관사 · 전치사 빼기) · 일본어는 2자 이상이고 뜻이 있는 낱말만 — 일본어 빈칸 단어는 2~3자가 많아서 오답이 3개보다 적게 나왔어요 (점검 2026-12-05)
      // 문장 첫 단어 빈칸이면 빌려 온 영어 오답도 첫 글자를 대문자로 — 정답만 대문자라 답이 티 났어요 (cafe-1 Light · 점검 2026-12-05)
      const cap = (x: string) => (!isJaText(x) && /^[A-Z]/.test(b) && /^[a-z]/.test(x) ? x[0].toUpperCase() + x.slice(1) : x);
      const shown = new Map<string, string>(); // 보이는 낱말 → 뜻을 찾을 원래 낱말
      for (const x of wb.filter(Boolean)) shown.set(x, x);
      for (const x of more) if (!shown.has(cap(x)) && cap(x) !== b) shown.set(cap(x), x);
      const opts = [...shown.keys()].slice(0, 3);
      const optKo: Record<string, string> = {};
      for (const o of [b, ...opts]) {
        const ko = optGloss(c, a, b, shown.get(o) ?? o);
        if (ko) optKo[o] = ko;
      }
      return {
        kick: lv === 1 ? '빈칸에 들어갈 말을 골라요' : '빈칸을 채워 이 상황에 맞는 문장을 완성해요',
        top: lv === 1 ? { k: 'prompt', text: k } : ctx(cx),
        q: blankOf(a, b),
        ans: b,
        opts,
        gloss: blankGloss(c, a, b),
        optKo,
        mk,
      };
    }
    if (lv === 1) return { kick: '뜻에 맞는 표현을 골라요', top: { k: 'prompt', text: k }, ans: a, opts: others(i).slice(0, 3), mk };
    if (lv === 2) return { kick: '이 상황에서 뭐라고 할까요?', top: ctx(cx), q: l ? bubble(l) : undefined, ans: a, opts: [near[0], ...others(i).slice(0, 2)], mk };
    if (lv === 3)
      return l
        ? { kick: '상대의 말에 알맞게 답해요', top: bubble(l), ans: a, opts: [...near, others(i)[0]], mk, auto: l }
        : { kick: '이 상황에 딱 맞는 말을 골라요', top: ctx(cx), ans: a, opts: [...near, others(i)[0]], mk };
    return l
      ? { kick: '듣고 가장 자연스럽게 답해요', top: bubble(l, true), q: ctx(cx), ans: a, opts: [...near, others(i)[0]], mk: [a, `${who}: ${l} → ${k}`], auto: l }
      : { kick: '원어민처럼 가장 자연스러운 말을 골라요', top: ctx(cx), ans: a, opts: [...near, others(i)[0]], mk };
  };
  return Q.map((q, i) => withEnKo(c, item(q, i)));
}

/**
 * 영어 문제(빈칸 · 왕기초 문법 빈칸 빼고)는 보기마다 한국어 뜻 한 문장 — 답한 뒤에만 모든 보기 아래 회색 줄에.
 * 일본어는 조각 뜻(GlossLine)이라 그대로 둬요 (사용자 요청 2026-12-04: 영어는 그냥 한국어 뜻 문장으로 쭉)
 */
function withEnKo(c: SceneContent, it: QuizItem): QuizItem {
  if (it.optKo || it.q?.k === 'blank' || isJaText(it.ans)) return it;
  return { ...it, optKo: enOptKoMap(c, [it.ans, ...it.opts]) };
}

/** 보기 4개: 정답 + 오답 앞에서 3개를 섞어요 */
/**
 * look: 화면에 보이는 모양 — 일본어 초급은 한자를 히라가나로 보여서 初めて · 始めて 가 둘 다 'はじめて' 예요.
 * 보이는 모양이 정답 · 다른 보기와 같은 오답은 빼요 (같은 보기가 두 개 나왔어요 · 2026-12-03)
 */
export const optionsOf = (it: QuizItem, look: (s: string) => string = (s) => s) => {
  const seen = new Set([look(it.ans)]);
  const wrong = it.opts.filter((x) => {
    if (!x || seen.has(look(x))) return false;
    seen.add(look(x));
    return true;
  });
  return shuffle([it.ans, ...wrong.slice(0, 3)]);
};

