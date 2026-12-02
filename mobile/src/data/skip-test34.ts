/**
 * 구간 건너뛰기 레벨 테스트 · Lv.3 TOPIC · Lv.4 DEBATE (data/skip-test 의 규칙 그대로 · 10문제 · 8개 통과).
 * 학습코너(components/lesson34/corners)를 그대로 돌려서 문제를 뽑아요 — 코너를 고치면 테스트도 따라 바뀌어요 (2026-12-02).
 * - 구역(예습 · 본학습 · 복습)마다 STEPS34 의 단계를 차례로: 코너가 있는 단계는 코너 문제 중 채점할 수 있는 것만 테스트 문제로 바꿔요
 *   (정답 있는 고르기 · 짝 맞추기 → 짝마다 뜻 고르기 · 일기 빈칸 → 빈칸 고르기 · 단어 카드 문장 · '말하기가 어려워요' 고르기)
 * - 정답 없는 고르기(편 고르기 · 질문 고르기) · 자유 말하기 · 설명 · 점수 화면은 빠져요
 * - 코너가 아닌 단계 화면(지문 읽기 · 스피킹 퀴즈)과 코너에서 문제로 내지 않는 자료(토론 근거 · 반박 줄)는 아래 EXTRA 로 더해요
 * - 단계마다 내는 방법은 TEST_USE 표: 하나씩 섞어 뽑기 · 통째로만 · 안 내기 (답할 질문만 고르는 단계는 안 내요)
 */
import { corner34, type CornerEnv } from '@/components/lesson34/corners';
import type { Task34 } from '@/components/lesson34/types';
import type { BuildTask, Task } from '@/data/lessons';
import { STEPS34, type Lv3Unit, type Lv4Unit, type Unit34 } from '@/data/lessons34';

import { assemble, KICK, pick, real, shuffle, type Group, type Rng } from './skip-test';

const STAGES = ['pre', 'main', 'post'] as const;

/** 코너 kick → 문제 이름: 번호(1/4) · 순서 표시(①) · 시간 안내(30초 타임어택) · 묶음 이름(FREE TALK · DEBATE)은 빼요 */
const labelOf = (kick?: string) =>
  (kick ?? '')
    .split(' · ')
    .map((s) => s.replace(/\s*\d+\/\d+$/, '').replace(/^[①-⑩]\s*/, '').trim())
    .filter((s) => s && !/타임어택|^\d+초|^(FREE TALK|DEBATE)$/.test(s))
    .join(' · ') || undefined;

/** 보기 겹침 없이 섞어 정답 번호를 다시 매겨요 (코너는 정답이 늘 첫 칸이에요) */
function reshuffle(opts: string[], right: string, rnd: Rng): { opts: string[]; ans: number } | null {
  const uniq = shuffle([...new Set(opts)], rnd);
  return uniq.length > 1 ? { opts: uniq, ans: uniq.indexOf(right) } : null;
}

/**
 * 코너 문제 하나 → 채점할 수 있는 테스트 문제 (없으면 빈 목록).
 * 새 문제 종류가 생기면 여기서 타입 검사가 멈춰요 — 그 종류를 테스트에 어떻게 낼지 정해 주세요.
 */
export function toTest(t: Task34, rnd: Rng): Task[] {
  switch (t.type) {
    case 'pick': {
      const right = t.opts[t.ans];
      if (t.ans < 0 || right == null || t.then) return [];
      const c = reshuffle(t.opts, right, rnd);
      if (!c) return [];
      const q = t.q;
      // 큰 낱말(KEYWORDS)이 있으면 낱말을 묻고 예문은 해설로, 빈칸 문장이 있으면 빈칸 문장을 물어요
      const en = q?.blank ?? q?.big ?? q?.en ?? t.head?.p;
      const ex = q?.big && q.en && q.en !== q.big ? q.en : undefined;
      // 문장 없는 고르기('말하기가 어려워요' · 바르게 쓴 문장은?)는 묻는 말을 문제 칸에 (고르기 화면은 label 을 보여 주지 않아요)
      return [{ type: 'pick', kick: KICK, label: t.label ?? labelOf(t.kick), q: en || q?.ko ? { en, ko: q?.ko } : { ko: t.label }, play: t.play, explain: t.explain ?? ex, ...c }];
    }
    case 'match': {
      const rights = t.pairs.map((p) => p[1]);
      return real(t.pairs.map(([a, b]) => pick(rnd, b, rights, { label: `${labelOf(t.kick) ?? '짝 맞추기'} · 알맞은 뜻`, q: { en: a } })));
    }
    case 'fill': {
      const answers = t.lines.map((l) => l[1]);
      return real(t.lines.map(([en, ans, ko]) => pick(rnd, ans, answers, { label: `${labelOf(t.kick)?.split(' · ')[0] ?? '빈칸'} · 빈칸에 알맞은 표현`, q: { en, ko } })));
    }
    case 'build': {
      const ko = t.card?.kind === 'plain' ? `${t.card.label}: ${t.card.en}` : (t.head?.m ?? '');
      const b: BuildTask = { type: 'build', en: t.en, ko, label: labelOf(t.kick), kick: KICK, pool: t.pool };
      return [b];
    }
    case 'say':
      // 말하기는 정답이 정해져 있지 않아요 — 쓰기 대신 내는 고르기(alt)만
      return t.alt ? toTest({ ...t.alt, kick: t.alt.kick ?? t.kick }, rnd) : [];
    case 'explain':
    case 'choose':
    case 'score':
    case 'exprs':
      return [];
  }
}

/** 테스트용 env: 답을 남기지 않는 열쇠 (코너 문제를 만들기만 하고 풀지 않아요) */
const envOf = (u: Unit34): CornerEnv => ({ uk: `${u.lv}:${u.no}:skiptest`, key: `${u.lv}:${u.no}:skiptest`, source: KICK, noSpeak: false });

/* ───────────── 코너 밖 자료 (단계 화면 · 코너가 문제로 내지 않는 것) ───────────── */

type Extra<D> = (D: D, rnd: Rng) => Task[];

/** 문단 → 문장 */
const sentences = (p: string) =>
  p
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);

const EXTRA3: Record<string, Extra<Lv3Unit>> = {
  // TOPIC 지문 읽기 (단계 화면): 지문 문장 뜻
  tread: (D, rnd) => {
    const T = D.topic;
    return real(T.lines.map(([en, ko]) => pick(rnd, ko, T.lines.map((l) => l[1]), { label: `${T.title} · 알맞은 뜻`, q: { en } })));
  },
};

const EXTRA4: Record<string, Extra<Lv4Unit>> = {
  // 내 입장 정하기: 양쪽 근거 (편 고르기는 정답이 없어요)
  side: (D, rnd) => {
    const B = D.debate;
    const sides = [B.A.t, B.B.t];
    return real([
      ...sentences(B.A.arg).map((s) => pick(rnd, B.A.t, sides, { label: '어느 입장의 근거일까요?', q: { en: s } })),
      ...sentences(B.B.arg).map((s) => pick(rnd, B.B.t, sides, { label: '어느 입장의 근거일까요?', q: { en: s } })),
    ]);
  },
  // DEBATE: Logan 이 반박할 때 하는 말이 어느 편 말인지 (반박은 자유 말하기라 채점할 수 없어요)
  deb: (D, rnd) => {
    const B = D.debate;
    const R = B.rebut;
    if (!R) return [];
    const sides = [B.A.t, B.B.t];
    return real([
      ...sentences(R.A).map((s) => pick(rnd, B.A.t, sides, { label: '어느 편의 반박일까요?', q: { en: s } })),
      ...sentences(R.B).map((s) => pick(rnd, B.B.t, sides, { label: '어느 편의 반박일까요?', q: { en: s } })),
    ]);
  },
};

/** 스피킹 퀴즈 (Lv.3 단계 화면): 한국어 보고 영어로 말하기 */
const speak3 = (u: Unit34): Task[] => (u.lv === 3 ? u.sq.map(({ en, ko }) => ({ type: 'shadow', en, ko, kick: `${KICK} · 영어로 말하기` })) : []);

/**
 * 단계마다 테스트에 내는 방법 (사용자 결정 2026-12-02 · 아무거나 섞어 뽑으면 안 되는 단계가 있어요)
 * - each : 문제를 하나씩 섞어 뽑아도 돼요 (뜻 고르기 · 빈칸 · 독해 질문처럼 한 문제로 끝나는 것)
 * - whole: 통째로만 — 순서 그대로 다 내거나, 자리가 모자라면 아예 빼요 (한 편의 글 · 이어지는 흐름)
 * - none : 내지 않아요 (답할 질문 · 편만 고르는 단계 · AI 대화 · 자유 말하기)
 * 표에 없는 단계는 none — 새 단계가 생기면 여기에 정해 주세요 (테스트가 빠진 단계를 알려 줘요).
 */
export type TestUse = 'each' | 'whole' | 'none';
export const TEST_USE: Record<3 | 4, Record<string, TestUse>> = {
  3: {
    kwl: 'each',
    tread: 'each',
    match: 'each',
    pick6: 'none', // 오늘의 질문 미리 보기: 답할 질문만 골라요
    warm: 'each',
    dtalk: 'none',
    ttalk: 'each', // 독해 질문만 (꼬리 질문 · 예문 만들기는 말하기)
    quiz: 'each',
    journal: 'none', // 일기 한 편(빈칸 6개): 떼어 내면 글이 끊기고, 통째로는 10문제 중 6개를 차지해요 · 표현은 KEYWORDS · USEFUL EXPRESSIONS 로 나와요
    ba: 'none',
  },
  4: {
    free: 'none', // FREE TALK 준비: 답할 질문 3개만 골라요
    key: 'each',
    side: 'each', // 편 고르기는 빠지고 양쪽 근거 문제만
    free2: 'none',
    deb: 'each', // 반박은 말하기라 빠지고 Logan 반박 줄 문제만
    fq: 'none', // FOLLOW-UP: 질문할 말 고르기 · Logan 질문에 답하기
    better: 'each',
    krecall: 'each',
    final: 'none',
  },
};

/** 단계 하나 → 테스트 문제 (코너 문제 + 코너 밖 자료) */
function stepTasks(u: Unit34, id: string, rnd: Rng): Task[] {
  const corner = corner34(u, id, envOf(u));
  const fromCorner = corner ? corner.build().flatMap((t) => toTest(t, rnd)) : [];
  const extra = u.lv === 3 ? (EXTRA3[id]?.(u.D, rnd) ?? (id === 'quiz' ? speak3(u) : [])) : (EXTRA4[id]?.(u.D, rnd) ?? []);
  return [...fromCorner, ...extra];
}

/** 구역마다 단계 묶음 (단계 하나 = 묶음 하나 · 문제가 없거나 none 인 단계는 빠져요) */
export function pools34(u: Unit34, rnd: Rng): Group[][] {
  return STAGES.map((st) =>
    STEPS34[u.lv][st].flatMap((s): Group[] => {
      const use = TEST_USE[u.lv][s.id] ?? 'none';
      if (use === 'none') return [];
      const ts = stepTasks(u, s.id, rnd);
      if (!ts.length) return [];
      return [use === 'whole' ? { tasks: ts, whole: true } : ts];
    }),
  );
}

/** Lv.3 · 4 한 회차: 구역 stage(0 ~ 2)까지 건너뛰는 테스트 10문제 */
export function skipTest34(U: Unit34, stage: number, rnd: Rng = Math.random): Task[] {
  return assemble(pools34(U, rnd), stage, rnd);
}
