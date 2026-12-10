/**
 * 구간 건너뛰기 레벨 테스트 — 홈 스터디 맵 구역 알약 → [테스트 보고 건너뛰기]. 모든 레벨 (Lv.0 ~ 4 · 일본어).
 * 건너뛸 구역(예습 · 본학습 · 복습)의 그 과 콘텐츠로 10문제를 만들어요. 8개 맞히면 통과 (처음 고른 답으로 채점).
 * - Lv.1 · 2 (아래 prePool · mainPool · postPool): 예습 패턴 빈칸 · Bank 뜻 · 대화문 다음 대사 / 본학습 상황 대답 · 프리토킹 대답 · 문장 만들기 / 복습 상황에 맞는 말 · 영어로 말하기
 * - Lv.0 · 일본어: 그 구역 단계의 레슨 문제를 테스트용으로 바꿔 써요 (testable: 짝 맞추기 → 뜻 고르기 · 질문에 답하기 → 알맞은 답 고르기)
 * - Lv.3 · 4: data/skip-test34.ts (학습코너를 그대로 돌려서 문제를 뽑아요 — 코너를 고치면 테스트도 따라 바뀌어요)
 * 여러 구역을 건너뛰면 구역마다 나눠 내요 (예습까지 10 · 본학습까지 4 + 6 · 복습까지 3 + 5 + 2 — 본학습이 가장 많아요).
 * 맞는 API: A5 `GET /me/progress/skip-test` (문제 받기) · 22 `POST /me/progress/skip-test` (제출) — 지금은 앱이 만들고 채점해요.
 */
import { jaDefsFor } from '@/data/ja/levels';
import { jaTasks } from '@/data/ja/tasks';
import type { JaLessonContent } from '@/data/ja/types';
import { BASIC_STEPS, step0Tasks, type Lesson0 } from '@/data/lesson-lv0';
import { lessonPool, patRe, speakItems, type LessonData, type PickTask, type Task } from '@/data/lessons';

export const SKIP_TEST_SIZE = 10;
export const SKIP_TEST_PASS = 8;

/** 구역 번호(0 예습 · 1 본학습 · 2 복습)까지 건너뛸 때 구역마다 낼 문제 수 */
// 본학습이 레슨의 중심이라 가장 많이 내요 (2026-11-29)
const SPLIT: Record<number, number[]> = { 0: [10], 1: [4, 6], 2: [3, 5, 2] };

export type Rng = () => number;

export const shuffle = <T>(a: readonly T[], rnd: Rng): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

/** 정답 하나 + 오답들 → 섞인 보기 · 정답 번호. 보기가 둘이 안 되면 문제를 만들지 않아요 */
function choices(right: string, wrongs: string[], rnd: Rng, n = 3): { opts: string[]; ans: number } | null {
  const others = shuffle(
    [...new Set(wrongs)].filter((w) => w !== right),
    rnd,
  ).slice(0, n - 1);
  if (!others.length) return null;
  const opts = shuffle([right, ...others], rnd);
  return { opts, ans: opts.indexOf(right) };
}

export const KICK = '레벨 테스트';

export function pick(rnd: Rng, right: string, wrongs: string[], rest: Omit<PickTask, 'type' | 'opts' | 'ans'>): PickTask | null {
  const c = choices(right, wrongs, rnd);
  return c ? { type: 'pick', kick: KICK, ...rest, ...c } : null;
}

export const real = <T>(a: (T | null)[]): T[] => a.filter((x): x is T => x != null);

/** 예습: 패턴 빈칸 · Bank 뜻 빈칸 · 대화문 다음 대사 */
function prePool(D: LessonData, rnd: Rng): Task[][] {
  const pats = D.patterns.flatMap((p) =>
    p.ex.map(([en, ko]) => {
      const hit = en.match(patRe(p));
      return hit ? { p, en, ko, part: hit[0] } : null;
    }),
  );
  const found = real(pats);
  // 오답은 다른 패턴 것만 (같은 패턴의 It isn't · It's not 은 둘 다 맞을 수 있어요)
  const patQ = found.map((x) =>
    pick(rnd, x.part, found.filter((y) => y.p.id !== x.p.id).map((y) => y.part), {
      label: '빈칸에 알맞은 표현',
      q: { en: x.en.replace(x.part, '_____'), ko: x.ko },
      explain: `${x.p.p} · ${x.p.m}`,
    }),
  );
  const bankQ = D.bank.map(([en, , ko, ans]) =>
    pick(
      rnd,
      ans,
      D.bank.map((b) => b[3]),
      { label: '빈칸에 알맞은 뜻', q: { en, ko } },
    ),
  );
  const L = D.dialogue.lines;
  const dlgQ = L.slice(0, -1).map((l, i) =>
    pick(
      rnd,
      L[i + 1][1],
      // 같은 사람의 다음 대사(i + 3)도 앞 대사에 어울리는 대답이라 오답에서 빼요 (정답 둘 · 점검 2026-12-11)
      L.filter((_, k) => k !== i && k !== i + 1 && k !== i + 3).map((x) => x[1]),
      { label: `${D.dialogue.title} · 다음 대사`, q: { en: `${l[0]}: ${l[1]}`, ko: l[2] } },
    ),
  );
  return [real(patQ), real(bankQ), real(dlgQ)];
}

/** 본학습: 상황 대화 대답 · 프리토킹 대답 · 대답 문장 만들기 */
function mainPool(D: LessonData, rnd: Rng): Task[][] {
  const wc = D.scene?.talks.flatMap((t) => t.lines.map((l) => ({ who: t.who, l }))) ?? [];
  // 오답은 프리토킹 대답에서 — 상황 대화 대답끼리는 사과 · 도와드릴게요가 서로 다 맞는 답이 돼요 (정답 둘 · 점검 2026-12-11)
  const wcReplies = D.talk.replies.flat();
  const wcQ = wc.map(({ who, l }) => pick(rnd, l[2], wcReplies, { label: '알맞은 대답', q: { en: `${who}: ${l[0]}`, ko: l[1] } }));
  const T = D.talk;
  const asks = T.lines.slice(0, T.replies.length);
  const talkQ = asks.map(([en, ko], i) =>
    pick(
      rnd,
      T.replies[i][0],
      T.replies.filter((_, k) => k !== i).map((r) => r[0]),
      { label: '질문에 맞는 대답', q: { en: `${T.who}: ${en}`, ko } },
    ),
  );
  const pool = lessonPool(D);
  const buildQ: Task[] = wc.length
    ? wc.map(({ l }) => ({ type: 'build', en: l[2], ko: l[3], label: '대답 문장 만들기', kick: KICK, pool }))
    : asks.map(([en], i) => ({ type: 'build', en: T.replies[i][0], ko: en, label: '대답 문장 만들기', kick: KICK, pool }));
  return [real(wcQ), real(talkQ), buildQ];
}

/** 복습: 상황에 맞는 말 · 한국어 보고 영어로 말하기 */
function postPool(D: LessonData, rnd: Rng): Task[][] {
  const chalQ = D.chal.map(([sit, model]) =>
    pick(
      rnd,
      model,
      D.chal.map((c) => c[1]),
      { label: '이 상황에 알맞은 말', q: { ko: sit } },
    ),
  );
  const speakQ: Task[] = speakItems(D).map(({ en, ko }) => ({ type: 'shadow', en, ko, kick: `${KICK} · 영어로 말하기` }));
  return [real(chalQ), speakQ];
}

/**
 * 문제 묶음 하나. whole: 통째로만 내는 묶음 (한 편의 글 · 이어지는 흐름) — 순서 그대로 다 넣거나, 자리가 모자라면 아예 빼요.
 * whole 이 아닌 묶음은 문제를 하나씩 섞어 뽑아요.
 */
export type Group = Task[] | { tasks: Task[]; whole: true };
const tasksOf = (g: Group): Task[] => (Array.isArray(g) ? g : g.tasks);
const isWhole = (g: Group) => !Array.isArray(g);

/** 유형 묶음마다 돌아가며 n개 (한 유형만 몰리지 않게) · 통째 묶음은 자리가 남을 때 한꺼번에 */
function take(groups: Group[], n: number, rnd: Rng): Task[] {
  const qs = groups.map((g) => ({ whole: isWhole(g), q: isWhole(g) ? [...tasksOf(g)] : shuffle(tasksOf(g), rnd) }));
  const out: Task[] = [];
  while (out.length < n && qs.some((x) => x.q.length)) {
    for (const x of qs) {
      if (x.whole) {
        if (x.q.length && out.length + x.q.length <= n) out.push(...x.q);
        x.q = [];
        continue;
      }
      const t = x.q.shift();
      if (t && out.length < n) out.push(t);
    }
  }
  return out;
}

/**
 * 구역마다 문제 묶음(유형 · 단계마다 한 묶음) → stage(0 ~ 2)까지 건너뛰는 테스트 10문제.
 * pools[구역] = 묶음 목록. 앞 구역 문제가 모자라면 건너뛰는 다른 구역 문제로 채워요 (통째 묶음은 낱개로 채우지 않아요).
 */
export function assemble(pools: Group[][], stage: number, rnd: Rng): Task[] {
  const split = SPLIT[stage] ?? SPLIT[2];
  // 같은 문제(같은 낱말 · 같은 문장)가 여러 단계에 있으면 한 번만 — 통째 묶음은 한 문제라도 겹치면 묶음을 빼요
  const seen = new Set<string>();
  const once = (g: Group): Group | null => {
    const ts = tasksOf(g);
    const keys = ts.map(sameKey);
    if (isWhole(g)) {
      if (keys.some((k) => seen.has(k))) return null;
      keys.forEach((k) => seen.add(k));
      return g;
    }
    const left = ts.filter((_, i) => {
      if (seen.has(keys[i])) return false;
      seen.add(keys[i]);
      return true;
    });
    return left.length ? left : null;
  };
  const use = pools.slice(0, split.length).map((gs) => gs.map(once).filter((g): g is Group => g != null && tasksOf(g).length > 0));
  const picked = use.map((g, i) => take(g, split[i], rnd));
  const used = new Set(picked.flat());
  const spare = shuffle(
    use.flat().flatMap((g) => (isWhole(g) ? [] : tasksOf(g))).filter((t) => !used.has(t)),
    rnd,
  );
  const all = capTwoChoice([...picked.flat(), ...spare], new Set(use.flat().flatMap((g) => (isWhole(g) ? tasksOf(g) : [])))).slice(0, SKIP_TEST_SIZE);
  return all.map((t, i) => ({ ...t, kick: `${KICK} · ${i + 1}/${all.length}` }));
}

/** 보기가 둘뿐인 고르기(A/B · O/X)는 한 테스트에 이만큼까지 — 찍어도 반은 맞아서 많으면 8개 통과가 쉬워져요 (2026-12-02) */
export const TWO_CHOICE_MAX = 3;
const isTwoChoice = (t: Task) => t.type === 'pick' && t.opts.length <= 2;

/**
 * 두 보기 문제가 TWO_CHOICE_MAX 를 넘으면 뒤의 것을 빼요 (뒤 문제가 앞으로 당겨져 채워요 · 통째 묶음 문제는 빼지 않아요).
 * 다른 문제가 모자라 10문제를 못 채우면 그만큼은 더 남겨요 (Lv.4 #102 예습: 보기 셋인 문제가 6개뿐)
 */
function capTwoChoice(ts: Task[], keep: Set<Task>): Task[] {
  const others = ts.filter((t) => !isTwoChoice(t) || keep.has(t)).length;
  const max = Math.max(TWO_CHOICE_MAX, SKIP_TEST_SIZE - others);
  let n = 0;
  return ts.filter((t) => {
    if (!isTwoChoice(t) || keep.has(t)) return true;
    n += 1;
    return n <= max;
  });
}

/** 같은 문제인지 가리는 열쇠: 문제 글자 (고르기는 묻는 말 · 문장 만들기 · 말하기는 문장) */
function sameKey(t: Task): string {
  switch (t.type) {
    case 'pick':
      return `pick|${t.head?.pattern ?? ''}|${t.q?.en ?? ''}|${t.q?.ko ?? ''}|${t.play ?? ''}`;
    case 'build':
    case 'shadow':
      return `say|${t.en}`;
    case 'order':
      return `order|${t.lines.map((l) => l.en).join('|')}`;
    default:
      return `${t.type}|${JSON.stringify(t)}`;
  }
}

/** Lv.1 · 2 패턴형 과: 구역 stage(0 ~ 2)까지 건너뛰는 테스트 10문제 */
export function skipTestTasks(D: LessonData, stage: number, rnd: Rng = Math.random): Task[] {
  return assemble([prePool(D, rnd), mainPool(D, rnd), postPool(D, rnd)], stage, rnd);
}

/* ───────────── 레슨 문제 → 테스트 문제 (Lv.0 · 일본어) ───────────── */

/**
 * 한 단계의 레슨 문제를 채점할 수 있는 테스트 문제로:
 * - 고르기(정답 있는 것) · 문장 만들기 · 따라 말하기 · 짧은 순서 맞추기는 그대로
 * - 짝 맞추기 → 짝마다 '알맞은 짝' 고르기 (뜻 · 발음)
 * - 질문에 답하기 → 예시 답이 있으면 '질문에 맞는 대답' 고르기 (다른 질문의 예시 답이 오답)
 * - 역할 고르기 · 정답 없는 고르기(질문 n개 고르기 · 편 고르기 같은 것) · 문단 따라 읽기는 빼요
 */
export function testable(tasks: Task[], rnd: Rng, lesson: Spare = { answers: [], rights: [] }): Task[] {
  const step = spareOf(tasks);
  // 오답은 같은 단계 것부터, 보기가 3개가 안 되면 같은 과 다른 단계 것까지
  const wrongsFrom = (own: string[], mine: string[], all: string[]) => {
    const near = [...new Set(own.concat(mine))];
    return near.length >= 3 ? near : near.concat(all);
  };
  return tasks.flatMap((t): Task[] => {
    switch (t.type) {
      case 'pick':
        return t.ans >= 0 && t.opts.length > 1 ? [t] : [];
      case 'build':
        return [t];
      case 'shadow':
        return t.para || t.ctx ? [] : [t];
      case 'order':
        return t.lines.length <= 6 ? [t] : [];
      case 'match': {
        const own = t.pairs.map((x) => x[1]);
        const wrongs = wrongsFrom(own, step.rights, lesson.rights);
        return real(t.pairs.map(([a, b]) => pick(rnd, b, wrongs, { label: '알맞은 짝을 골라요', q: { en: a } })));
      }
      case 'answer': {
        if (!t.q.hint) return [];
        const q = pick(rnd, t.q.hint, wrongsFrom([], step.answers, lesson.answers), { label: '질문에 맞는 대답', q: { en: t.q.en, ko: t.q.ko } });
        return q ? [q] : [];
      }
      case 'role':
        return [];
    }
  });
}

/** 오답으로 빌려 쓸 것: 질문에 답하기 예시 답 · 짝 맞추기 오른쪽 */
type Spare = { answers: string[]; rights: string[] };
const spareOf = (tasks: Task[]): Spare => ({
  answers: tasks.flatMap((t) => (t.type === 'answer' && t.q.hint ? [t.q.hint] : [])),
  rights: tasks.flatMap((t) => (t.type === 'match' ? t.pairs.map((p) => p[1]) : [])),
});

/** 구역마다 단계 문제 → 테스트 묶음 (단계 하나 = 묶음 하나) */
export function stagePools(stepsByStage: Task[][][], rnd: Rng): Task[][][] {
  const lesson = spareOf(stepsByStage.flat(2));
  return stepsByStage.map((steps) => steps.map((ts) => testable(ts, rnd, lesson)).filter((g) => g.length));
}

const STAGE_KEYS = ['pre', 'main', 'post'] as const;
/** 답 저장 자리 (테스트는 답을 남기지 않아요 · 질문에 답하기는 고르기로 바뀌어서 안 써요) */
const NO_KEY = 'skiptest';

/** Lv.0 한 과: 키워드 · 퍼즐 / Our Story · 스스로 변형하기 / 문장 연습 · 프리토킹 */
export function skipTest0(D: Lesson0, stage: number, rnd: Rng = Math.random): Task[] {
  return assemble(
    stagePools(
      STAGE_KEYS.map((k) => BASIC_STEPS[k].map((s) => step0Tasks(D, s.id, NO_KEY))),
      rnd,
    ),
    stage,
    rnd,
  );
}

/** 일본어 디베이트 의견 단계 (data/ja/steps jaDebate) */
const OPINION_STEPS = new Set(['jr1', 'jr2', 'jshake', 'jfinal']);

/** 일본어 한 과 (가나 · 패턴 · 프리토크 · 디베이트): 그 과 단계 구성 그대로 */
export function skipTestJa(D: JaLessonContent, stage: number, rnd: Rng = Math.random): Task[] {
  const defs = jaDefsFor(D);
  // 디베이트 라운드 · 흔드는 질문 · 최종 입장은 내 생각을 말하는 문제라 정답이 없어요 → 답하기는 빼요 (어휘 짝 맞추기는 남아요)
  const own = (id: string, ts: Task[]) => (OPINION_STEPS.has(id) ? ts.filter((t) => t.type !== 'answer') : ts);
  return assemble(
    stagePools(
      STAGE_KEYS.map((k) => defs.filter((s) => s.stage === k).map((s) => own(s.id, jaTasks(D, s.id, NO_KEY)))),
      rnd,
    ),
    stage,
    rnd,
  );
}

/** 처음 고른 답으로 맞힌 수 → 통과 */
export const skipTestPassed = (right: number) => right >= SKIP_TEST_PASS;
