import { LV1_01 } from '@/data/lesson-lv1';
import { getLesson, type Task } from '@/data/lessons';
import { SKIP_TEST_PASS, SKIP_TEST_SIZE, skipTestPassed, skipTestTasks } from '@/data/skip-test';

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
});
