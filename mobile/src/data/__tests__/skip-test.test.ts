import { getJaLesson, JA_LEVELS } from '@/data/ja/levels';
import { getLesson0 } from '@/data/lesson-lv0';
import { LV1_01 } from '@/data/lesson-lv1';
import { findUnit34, STEPS34, type Unit34 } from '@/data/lessons34';
import { getLesson, type Task } from '@/data/lessons';
import { assemble, TWO_CHOICE_MAX, SKIP_TEST_PASS, SKIP_TEST_SIZE, skipTest0, skipTestJa, skipTestPassed, skipTestTasks } from '@/data/skip-test';
import { pools34, skipTest34, TEST_USE } from '@/data/skip-test34';

/** 늘 같은 순서로 섞이게 (작은 선형 합동 생성기) */
const seeded = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

const types = (ts: Task[]) => new Set(ts.map((t) => t.type));

describe('구간 건너뛰기 레벨 테스트', () => {
  it.each([0, 1, 2])('구역 %i까지: 10문제', (stage) => {
    expect(skipTestTasks(LV1_01, stage, seeded(stage + 1))).toHaveLength(SKIP_TEST_SIZE);
  });

  it('Lv.2 교재로도 10문제', () => {
    const D = getLesson(2, 1);
    expect(D).not.toBeNull();
    if (D) [0, 1, 2].forEach((st) => expect(skipTestTasks(D, st, seeded(7))).toHaveLength(SKIP_TEST_SIZE));
  });

  it('고르기 문제는 정답이 보기 안에 있고 보기가 겹치지 않아요', () => {
    for (let seed = 1; seed < 30; seed++) {
      for (const t of skipTestTasks(LV1_01, 2, seeded(seed))) {
        if (t.type !== 'pick') continue;
        expect(t.opts.length).toBeGreaterThanOrEqual(2);
        expect(new Set(t.opts).size).toBe(t.opts.length);
        expect(t.ans).toBeGreaterThanOrEqual(0);
        expect(t.ans).toBeLessThan(t.opts.length);
      }
    }
  });

  it('패턴 빈칸: 오답은 다른 패턴 표현이에요', () => {
    const ts = skipTestTasks(LV1_01, 0, seeded(11)).filter((t) => t.type === 'pick' && t.label === '빈칸에 알맞은 표현');
    expect(ts.length).toBeGreaterThan(0);
    for (const t of ts) {
      if (t.type !== 'pick') continue;
      const own = LV1_01.patterns.find((p) => p.ex.some(([en]) => en.replace(t.opts[t.ans], '_____') === t.q?.en));
      const sameFamily = t.opts.filter((o, i) => i !== t.ans && own?.ex.some(([en]) => en.startsWith(o)));
      expect(sameFamily).toEqual([]);
    }
  });

  it('예습만 건너뛰면 예습 문제만 (말하기 · 문장 만들기 없음)', () => {
    expect([...types(skipTestTasks(LV1_01, 0, seeded(3)))]).toEqual(['pick']);
  });

  it('복습까지 건너뛰면 말하기 문제도 섞여요', () => {
    expect(types(skipTestTasks(LV1_01, 2, seeded(5))).has('shadow')).toBe(true);
  });

  it('같은 문제가 두 번 나오지 않아요', () => {
    const ts = skipTestTasks(LV1_01, 1, seeded(9));
    const keys = ts.map((t) => (t.type === 'pick' ? `${t.q?.en}|${t.q?.ko}` : t.type === 'build' || t.type === 'shadow' ? t.en : t.type));
    expect(new Set(keys).size).toBe(ts.length);
  });

  it('8개부터 통과', () => {
    expect(SKIP_TEST_PASS).toBe(8);
    expect(skipTestPassed(7)).toBe(false);
    expect(skipTestPassed(8)).toBe(true);
  });

  it('본학습까지 건너뛰면 본학습 문제가 더 많아요', () => {
    const ts = skipTestTasks(LV1_01, 1, seeded(4));
    const main = ts.filter((t) => t.type === 'build' || (t.type === 'pick' && (t.label === '알맞은 대답' || t.label === '질문에 맞는 대답'))).length;
    expect(main).toBe(6);
  });
});

/** 채점할 수 있는 문제인지: 정답 있는 고르기 · 문장 만들기 · 따라 말하기 · 순서 맞추기만 */
const sameKey = (t: Task) => (t.type === 'pick' ? `${t.head?.pattern}|${t.q?.en}|${t.q?.ko}|${t.play}` : t.type === 'build' || t.type === 'shadow' ? t.en : t.type === 'order' ? t.lines.map((l) => l.en).join('|') : t.type);

function checkGradable(ts: Task[]) {
  expect(ts).toHaveLength(SKIP_TEST_SIZE);
  // 같은 문제가 한 테스트에 두 번 나오지 않아요
  expect(new Set(ts.map(sameKey)).size).toBe(ts.length);
  for (const t of ts) {
    expect(['pick', 'build', 'shadow', 'order']).toContain(t.type);
    if (t.type === 'pick') {
      expect(t.ans).toBeGreaterThanOrEqual(0);
      expect(t.ans).toBeLessThan(t.opts.length);
      expect(new Set(t.opts).size).toBe(t.opts.length);
    }
  }
}

describe('모든 레벨 레벨 테스트', () => {
  it.each([1, 2])('Lv.0 %i과 · 구역마다 10문제', (unit) => {
    const D = getLesson0(unit);
    expect(D).not.toBeNull();
    if (D) [0, 1, 2].forEach((st) => checkGradable(skipTest0(D, st, seeded(st + 3))));
  });

  it('Lv.0 퍼즐 빈칸은 무엇으로 바꾸는지 적혀 있어요 (I ___ happy. 과거 · 미래)', () => {
    const D = getLesson0(1);
    if (!D) throw new Error('Lv.0 1과 없음');
    const puz = Array.from({ length: 30 }, (_, i) => skipTest0(D, 0, seeded(i + 1)))
      .flat()
      .filter((t) => t.type === 'pick' && /___/.test(t.q?.en ?? ''));
    expect(puz.length).toBeGreaterThan(0);
    for (const t of puz) if (t.type === 'pick') expect(t.q?.ko).toMatch(/^바꾸는 곳: /);
  });

  it.each([
    [3, 101],
    [4, 101],
    [4, 102],
  ])('Lv.%i #%i · 구역마다 10문제', (lv, no) => {
    const U = findUnit34(lv, no);
    expect(U).toBeTruthy();
    for (let seed = 1; seed < 15; seed++) if (U) [0, 1, 2].forEach((st) => checkGradable(skipTest34(U, st, seeded(st + seed * 5))));
  });

  it('일본어: 교재가 있는 과마다 10문제 · 정답 없는 고르기(편 고르기)는 빠져요', () => {
    let n = 0;
    for (const L of JA_LEVELS) {
      for (const ls of L.lessons) {
        const D = getJaLesson(L.lv, ls.no);
        if (!D) continue;
        n += 1;
        [0, 1, 2].forEach((st) => checkGradable(skipTestJa(D, st, seeded(n + st))));
      }
    }
    expect(n).toBeGreaterThan(5);
  });
});

describe('Lv.3 · 4 레벨 테스트는 학습코너를 따라가요', () => {
  const qs = (u: Unit34, zone: number) => pools34(u, seeded(1))[zone].flatMap((g) => (Array.isArray(g) ? g : g.tasks));

  it('KEYWORDS 코너의 낱말을 바꾸면 테스트 문제도 바뀌어요', () => {
    const U = findUnit34(3, 101);
    if (!U || U.lv !== 3) throw new Error('Lv.3 #101 없음');
    const [k0, ...rest] = U.D.keywords;
    const edited: Unit34 = { ...U, D: { ...U.D, keywords: [['brand-new word', '새 낱말 뜻', k0[2], k0[3]], ...rest] } };
    const pre = qs(edited, 0);
    expect(pre.some((t) => t.type === 'pick' && t.q?.en === 'brand-new word' && t.opts[t.ans] === '새 낱말 뜻')).toBe(true);
    expect(qs(U, 0).some((t) => t.type === 'pick' && t.q?.en === 'brand-new word')).toBe(false);
  });

  it('SAY IT BETTER 코너의 문장을 바꾸면 복습 문제도 바뀌어요', () => {
    const U = findUnit34(4, 101);
    if (!U || U.lv !== 4) throw new Error('Lv.4 #101 없음');
    const [b0, ...rest] = U.D.better;
    const edited: Unit34 = { ...U, D: { ...U.D, better: [[b0[0], 'This sentence came from the corner.', b0[2]], ...rest] } };
    expect(qs(edited, 2).some((t) => t.type === 'build' && t.en === 'This sentence came from the corner.')).toBe(true);
  });

  it('독해 질문 · 지난주 단어도 코너에서 나와요', () => {
    const U = findUnit34(3, 101);
    if (!U || U.lv !== 3) throw new Error('Lv.3 #101 없음');
    const labels = new Set([0, 1, 2].flatMap((z) => qs(U, z)).flatMap((t) => (t.type === 'pick' && t.label ? [t.label] : [])));
    expect([...labels]).toEqual(expect.arrayContaining(['KEYWORDS 익히기', 'TOPIC · 독해 질문', '지난주 단어 · 뜻', '지난주 단어 · 빈칸']));
  });
});

describe('보기 둘뿐인 고르기(A/B · O/X)는 한 테스트에 3개까지', () => {
  const two = (ts: Task[]) => ts.filter((t) => t.type === 'pick' && t.opts.length <= 2).length;

  it.each([
    [3, 101, 3],
    [4, 101, 3],
    // #102 예습 · 본학습은 보기 셋 이상인 문제가 6개뿐이라 본학습까지는 4개까지 (10문제를 채워야 해요)
    [4, 102, 4],
  ])('Lv.%i #%i', (lv, no, preMax) => {
    const U = findUnit34(lv, no);
    if (!U) throw new Error('회차 없음');
    for (let seed = 1; seed < 30; seed++)
      [0, 1, 2].forEach((st) => expect(two(skipTest34(U, st, seeded(seed * 3 + st)))).toBeLessThanOrEqual(st <= 1 ? preMax : TWO_CHOICE_MAX));
  });

  it("KEY EXPRESSIONS '바르게 쓴 문장은?'(말하기 대신 고르기)은 안 나와요", () => {
    for (const no of [101, 102]) {
      const U = findUnit34(4, no);
      if (!U) throw new Error('회차 없음');
      for (let seed = 1; seed < 20; seed++)
        for (const t of [0, 1, 2].flatMap((st) => skipTest34(U, st, seeded(seed + st)))) expect(t.type === 'pick' && /바르게 쓴 문장/.test(t.label ?? '')).toBe(false);
    }
  });

  it('다른 문제가 넉넉하면 3개를 넘지 않아요', () => {
    const p = (n: number, k: number): Task => ({ type: 'pick', q: { en: `q${k}-${n}` }, opts: k === 2 ? ['A', 'B'] : ['a', 'b', 'c'], ans: 0 });
    const ab = Array.from({ length: 10 }, (_, i) => p(i, 2));
    const abc = Array.from({ length: 10 }, (_, i) => p(i, 3));
    for (let seed = 1; seed < 20; seed++) {
      const ts = assemble([[ab, abc]], 0, seeded(seed));
      expect(ts).toHaveLength(SKIP_TEST_SIZE);
      expect(two(ts)).toBe(TWO_CHOICE_MAX);
    }
  });
});

describe('Lv.3 · 4 단계마다 내는 방법 (하나씩 · 통째로 · 안 내기)', () => {
  it.each([3, 4] as const)('Lv.%i 모든 단계가 표에 있어요 (새 단계는 내는 방법을 정해야 해요)', (lv) => {
    const ids = (['pre', 'main', 'post'] as const).flatMap((st) => STEPS34[lv][st].map((s) => s.id));
    expect(ids.filter((id) => !(id in TEST_USE[lv]))).toEqual([]);
  });

  it('답할 질문만 고르는 단계(오늘의 질문 · FREE TALK 준비 · FOLLOW-UP)는 안 내요', () => {
    expect(TEST_USE[3].pick6).toBe('none');
    expect(TEST_USE[4].free).toBe('none');
    expect(TEST_USE[4].fq).toBe('none');
    expect(TEST_USE[3].journal).toBe('none');
    for (const [lv, no] of [[4, 101], [4, 102]] as const) {
      const U = findUnit34(lv, no);
      if (!U || U.lv !== 4) throw new Error('Lv.4 없음');
      const asks = new Set([...U.D.debate.askA, ...U.D.debate.askB]);
      const free = new Set(U.D.free.map((f) => f.en));
      for (let seed = 1; seed < 20; seed++)
        for (const t of [0, 1, 2].flatMap((st) => skipTest34(U, st, seeded(seed)))) {
          const en = t.type === 'pick' ? t.q?.en : undefined;
          expect(en && (asks.has(en) || free.has(en))).toBeFalsy();
        }
    }
  });

  it('통째 묶음은 순서 그대로 다 들어가거나 아예 빠져요', () => {
    const p = (n: number, g: string): Task => ({ type: 'pick', q: { en: `${g}${n}` }, opts: ['a', 'b'], ans: 0 });
    const loose = Array.from({ length: 12 }, (_, i) => p(i, 'x'));
    const story = [1, 2, 3].map((i) => p(i, 'story'));
    for (let seed = 1; seed < 30; seed++) {
      const ts = assemble([[loose, { tasks: story, whole: true }]], 0, seeded(seed)).map((t) => (t.type === 'pick' ? t.q?.en : ''));
      const at = ts.indexOf('story1');
      expect(at).toBeGreaterThanOrEqual(0);
      expect(ts.slice(at, at + 3)).toEqual(['story1', 'story2', 'story3']);
    }
    // 자리(예습만 10)보다 길면 아예 빠지고 낱개로도 채우지 않아요
    const long = Array.from({ length: 11 }, (_, i) => p(i, 'long'));
    const ts = assemble([[loose, { tasks: long, whole: true }]], 0, seeded(3));
    expect(ts.some((t) => t.type === 'pick' && t.q?.en?.startsWith('long'))).toBe(false);
  });
});

describe('레벨 테스트 고르기 — 정답이 둘 되는 오답을 쓰지 않아요 (점검 2026-12-11)', () => {
  const lessons = [getLesson(1, 1), getLesson(2, 1)].filter((d): d is NonNullable<typeof d> => d != null);
  it('다음 대사: 같은 사람의 다음 대사는 오답에 없어요', () => {
    for (const D of lessons) {
      const L = D.dialogue.lines;
      for (let seed = 1; seed < 40; seed++)
        for (const t of [0, 1, 2].flatMap((st) => skipTestTasks(D, st, seeded(seed + st)))) {
          if (t.type !== 'pick' || !t.label?.endsWith('다음 대사')) continue;
          const i = L.findIndex((l) => t.q?.en === `${l[0]}: ${l[1]}`);
          const later = L[i + 3]?.[1];
          if (later && later !== t.opts[t.ans]) expect(t.opts).not.toContain(later);
        }
    }
  });
  it('알맞은 대답: 오답은 상황 대화의 다른 대답(사과 · 도와드릴게요)이 아니에요', () => {
    for (const D of lessons) {
      const scene = new Set(D.scene?.talks.flatMap((x) => x.lines.map((l) => l[2])) ?? []);
      for (let seed = 1; seed < 40; seed++)
        for (const t of [0, 1, 2].flatMap((st) => skipTestTasks(D, st, seeded(seed + st)))) {
          if (t.type !== 'pick' || t.label !== '알맞은 대답') continue;
          t.opts.forEach((o, k) => k !== t.ans && expect(scene.has(o)).toBe(false));
        }
    }
  });
});
