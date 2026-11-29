/**
 * 구간 건너뛰기 레벨 테스트 (Lv.1 · 2 패턴형 교재) — 홈 스터디 맵 구역 알약 → [테스트 보고 건너뛰기].
 * 건너뛸 구역(예습 · 본학습 · 복습)의 그 과 콘텐츠로 10문제를 만들어요. 8개 맞히면 통과 (처음 고른 답으로 채점).
 * - 예습: 패턴 빈칸 고르기 · Word Bank 뜻 빈칸 · 대화문 다음 대사
 * - 본학습: 상황 대화 알맞은 대답 · 프리토킹 질문에 맞는 답 · 대답 문장 만들기
 * - 복습: 상황에 맞는 말 고르기 · 한국어 보고 영어로 말하기
 * 여러 구역을 건너뛰면 구역마다 나눠 내요 (예습까지 10 · 본학습까지 5 + 5 · 복습까지 4 + 3 + 3).
 * 맞는 API: A5 `GET /me/progress/skip-test` (문제 받기) · 22 `POST /me/progress/skip-test` (제출) — 지금은 앱이 만들고 채점해요.
 */
import { lessonPool, patRe, speakItems, type LessonData, type PickTask, type Task } from '@/data/lessons';

export const SKIP_TEST_SIZE = 10;
export const SKIP_TEST_PASS = 8;

/** 구역 번호(0 예습 · 1 본학습 · 2 복습)까지 건너뛸 때 구역마다 낼 문제 수 */
const SPLIT: Record<number, number[]> = { 0: [10], 1: [5, 5], 2: [4, 3, 3] };

type Rng = () => number;

const shuffle = <T>(a: readonly T[], rnd: Rng): T[] => {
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

const KICK = '레벨 테스트';

function pick(rnd: Rng, right: string, wrongs: string[], rest: Omit<PickTask, 'type' | 'opts' | 'ans'>): PickTask | null {
  const c = choices(right, wrongs, rnd);
  return c ? { type: 'pick', kick: KICK, ...rest, ...c } : null;
}

const real = <T>(a: (T | null)[]): T[] => a.filter((x): x is T => x != null);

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
      L.filter((_, k) => k !== i && k !== i + 1).map((x) => x[1]),
      { label: `${D.dialogue.title} · 다음 대사`, q: { en: `${l[0]}: ${l[1]}`, ko: l[2] } },
    ),
  );
  return [real(patQ), real(bankQ), real(dlgQ)];
}

/** 본학습: 상황 대화 대답 · 프리토킹 대답 · 대답 문장 만들기 */
function mainPool(D: LessonData, rnd: Rng): Task[][] {
  const wc = D.scene?.talks.flatMap((t) => t.lines.map((l) => ({ who: t.who, l }))) ?? [];
  const wcReplies = wc.map((x) => x.l[2]);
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

/** 유형 묶음마다 돌아가며 n개 (한 유형만 몰리지 않게) */
function take(groups: Task[][], n: number, rnd: Rng): Task[] {
  const qs = groups.map((g) => shuffle(g, rnd));
  const out: Task[] = [];
  while (out.length < n && qs.some((q) => q.length)) {
    for (const q of qs) {
      const t = q.shift();
      if (t && out.length < n) out.push(t);
    }
  }
  return out;
}

/** 구역 stage(0 ~ 2)까지 건너뛰는 테스트 10문제. 앞 구역 문제가 모자라면 다른 구역 문제로 채워요 */
export function skipTestTasks(D: LessonData, stage: number, rnd: Rng = Math.random): Task[] {
  const split = SPLIT[stage] ?? SPLIT[2];
  const pools = [prePool, mainPool, postPool].slice(0, split.length).map((f) => f(D, rnd));
  const picked = pools.map((g, i) => take(g, split[i], rnd));
  const used = new Set(picked.flat());
  const spare = shuffle(
    pools.flat(2).filter((t) => !used.has(t)),
    rnd,
  );
  const all = [...picked.flat(), ...spare].slice(0, SKIP_TEST_SIZE);
  return all.map((t, i) => ({ ...t, kick: `${KICK} · ${i + 1}/${all.length}` }));
}

/** 처음 고른 답으로 맞힌 수 → 통과 */
export const skipTestPassed = (right: number) => right >= SKIP_TEST_PASS;
