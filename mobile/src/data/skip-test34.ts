/**
 * 구간 건너뛰기 레벨 테스트 · Lv.3 TOPIC · Lv.4 DEBATE (data/skip-test 의 규칙 그대로 · 10문제 · 8개 통과).
 * Lv.3 · 4 레슨은 말하기 · AI 대화 위주라 그 회차 콘텐츠로 채점할 수 있는 문제를 따로 만들어요.
 * - Lv.3  예습: 키워드 뜻 · 지문 표현 뜻 · 지문 문장 뜻 / 본학습: 지난주 단어 빈칸 · 독해 질문 / 복습: 일기 빈칸 표현 · 한국어 보고 영어로 말하기
 * - Lv.4  예습: KEY EXPRESSIONS 뜻 · 어느 입장의 근거 / 본학습: 예문 빈칸 표현 · 어느 편에게 하는 질문 / 복습: SAY IT BETTER 업그레이드 고르기 · 말하기
 */
import type { Task } from '@/data/lessons';
import type { Lv3Unit, Lv4Unit, Unit34 } from '@/data/lessons34';

import { assemble, pick, real, type Rng } from './skip-test';

/** 예문 속 표현을 빈칸으로 (대소문자 · ’ ' 무시). 없으면 null */
function blankOut(sentence: string, expr: string): string | null {
  const re = new RegExp(expr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[’']/g, "['’]"), 'i');
  return re.test(sentence) ? sentence.replace(re, '_____') : null;
}

/** 문단 → 문장 */
const sentences = (p: string) =>
  p
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);

function pools3(D: Lv3Unit, sq: Unit34 & { lv: 3 }, rnd: Rng): Task[][][] {
  const kwMeans = D.keywords.map((k) => k[1]);
  const kwQ = D.keywords.map(([w, m, ex, exKo]) => pick(rnd, m, kwMeans, { label: '이 표현의 뜻', q: { en: w }, explain: `${ex}\n${exKo}` }));
  const T = D.topic;
  const exprQ = T.expr.map(([w, m]) => pick(rnd, m, T.expr.map((e) => e[1]), { label: '지문 표현의 뜻', q: { en: w } }));
  const lineQ = T.lines.map(([en, ko]) => pick(rnd, ko, T.lines.map((l) => l[1]), { label: `${T.title} · 알맞은 뜻`, q: { en } }));

  const prevWords = D.prev.map((p) => p[0]);
  const prevQ = D.prev.flatMap(([w, m, ...exs]) =>
    exs.map((ex) => {
      const b = blankOut(ex, w);
      return b ? pick(rnd, w, prevWords, { label: '지난주 단어 · 빈칸에 알맞은 말', q: { en: b }, explain: `${w} · ${m}` }) : null;
    }),
  );
  const checkQ = T.check.map(([q, ko, right, wrongs]) => pick(rnd, right, wrongs?.length ? wrongs : T.check.map((c) => c[2]), { label: `${T.title} · 독해 질문`, q: { en: q, ko } }));

  const J = D.journal;
  const fillQ = J.fill.map(([en, ans, ko]) => pick(rnd, ans, J.fill.map((f) => f[1]), { label: 'JOURNAL · 빈칸에 알맞은 표현', q: { en, ko } }));
  const speakQ: Task[] = sq.sq.map(({ en, ko }) => ({ type: 'shadow', en, ko, kick: '레벨 테스트 · 영어로 말하기' }));

  return [
    [real(kwQ), real(exprQ), real(lineQ)],
    [real(prevQ), real(checkQ)],
    [real(fillQ), speakQ],
  ];
}

function pools4(D: Lv4Unit, rnd: Rng): Task[][][] {
  const B = D.debate;
  const keyMeans = D.key.map((k) => k[1]);
  const keyQ = D.key.map(([w, m]) => pick(rnd, m, keyMeans, { label: 'KEY EXPRESSIONS · 이 표현의 뜻', q: { en: w } }));
  const sides = [B.A.t, B.B.t];
  const argQ = [
    ...sentences(B.A.arg).map((s) => pick(rnd, B.A.t, sides, { label: '어느 입장의 근거일까요?', q: { en: s } })),
    ...sentences(B.B.arg).map((s) => pick(rnd, B.B.t, sides, { label: '어느 입장의 근거일까요?', q: { en: s } })),
  ];

  const keyWords = D.key.map((k) => k[0]);
  const blankQ = D.key.map(([w, m, ex]) => {
    const b = blankOut(ex, w);
    return b ? pick(rnd, w, keyWords, { label: '빈칸에 알맞은 표현', q: { en: b }, explain: `${w} · ${m}` }) : null;
  });
  const askQ = [
    ...B.askA.map((q) => pick(rnd, B.A.t, sides, { label: '이 질문은 어느 편에게 하는 질문일까요?', q: { en: q } })),
    ...B.askB.map((q) => pick(rnd, B.B.t, sides, { label: '이 질문은 어느 편에게 하는 질문일까요?', q: { en: q } })),
  ];

  const ups = D.better.map((b) => b[1]);
  const betterQ = D.better.map(([plain, up, use]) => pick(rnd, up, ups, { label: 'SAY IT BETTER · 업그레이드 표현', q: { en: plain }, explain: use }));
  const betterSay: Task[] = D.better.map(([plain, up]) => ({ type: 'shadow', en: up, ko: `평소 표현: ${plain}`, kick: '레벨 테스트 · SAY IT BETTER' }));

  return [
    [real(keyQ), real(argQ)],
    [real(blankQ), real(askQ)],
    [real(betterQ), betterSay],
  ];
}

/** Lv.3 · 4 한 회차: 구역 stage(0 ~ 2)까지 건너뛰는 테스트 10문제 */
export function skipTest34(U: Unit34, stage: number, rnd: Rng = Math.random): Task[] {
  return assemble(U.lv === 3 ? pools3(U.D, U, rnd) : pools4(U.D, rnd), stage, rnd);
}
