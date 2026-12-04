/**
 * 상황 장면 진도는 난이도(초급 · 중급 · 고급)마다 따로 (2026-12-04).
 * 초급 = 예전 키 그대로라 예전 기록이 초급으로 보이고, 상황 퀴즈는 레벨별 최고 기록으로 그 난이도에 옮겨요.
 */
import { sceneStepKey, sceneTierSteps } from '@/data/situation';
import { awardPoints, listRewards, resetLedger } from '@/state/ledger';
import { getSavedPos, isDone, markDone, savePos } from '@/state/progress';
import { resetTodayGoal } from '@/state/today-goal';

beforeEach(() => {
  resetTodayGoal();
  resetLedger();
});

describe('scene step keys per tier', () => {
  it('keeps the old key for 초급 and adds @lv for 중급 · 고급', () => {
    expect(sceneStepKey('travel-1', 'mis', 1)).toBe('travel:1:mis');
    expect(sceneStepKey('travel-1', 'mis', 2)).toBe('travel:1:mis@2');
    expect(sceneStepKey('ja-travel-2', 'exq', 3)).toBe('ja-travel:2:exq@3');
    // 예전에 고른 0 · 4 는 가까운 칸 (초급 · 고급)
    expect(sceneStepKey('travel-1', 'bank', 0)).toBe('travel:1:bank');
    expect(sceneStepKey('travel-1', 'bank', 4)).toBe('travel:1:bank@3');
  });

  it('marks a step done only for the tier it was finished at', () => {
    markDone(sceneStepKey('cafe-4', 'flow', 2));
    expect(sceneTierSteps('cafe-4', 2, isDone)).toEqual([false, true, false, false, false]);
    expect(sceneTierSteps('cafe-4', 1, isDone)).toEqual([false, false, false, false, false]);
    expect(sceneTierSteps('cafe-4', 3, isDone)).toEqual([false, false, false, false, false]);
  });

  it('keeps the saved position per tier', () => {
    savePos(sceneStepKey('cafe-5', 'exq', 3), 4, 15);
    expect(getSavedPos(sceneStepKey('cafe-5', 'exq', 3))).toBe(4);
    expect(getSavedPos(sceneStepKey('cafe-5', 'exq', 1))).toBeUndefined();
  });

  it('awards step points once per tier + step', () => {
    const finish = (lv: 1 | 2) => {
      const key = sceneStepKey('cafe-6', 'bank', lv);
      if (markDone(key)) awardPoints(`step:${key}`, 'step', 5);
    };
    finish(1);
    finish(1);
    finish(2);
    finish(2);
    const ids = listRewards().filter((e) => e.type === 'step').map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['step:cafe:6:bank', 'step:cafe:6:bank@2']));
    expect(ids.length).toBe(2);
  });
});

describe('moving old (no tier) progress', () => {
  const saved = (d: unknown) => JSON.stringify({ v: 1, d });

  function loadWith(files: Record<string, unknown>) {
    jest.resetModules();
    jest.doMock('@/lib/device-storage', () => ({
      ...jest.requireActual('@/lib/device-storage'),
      readRaw: (key: string) => (key in files ? saved(files[key]) : null),
    }));
    // scene-store 를 불러오면 한 번 옮겨요
    // 모듈을 새로 읽어요 (requireActual 도 그 안의 import 는 위 가짜 기기 저장소를 써요)
    const store = jest.requireActual<typeof import('@/components/scene/scene-store')>('@/components/scene/scene-store');
    const progress = jest.requireActual<typeof import('@/state/progress')>('@/state/progress');
    return { store, progress };
  }

  afterEach(() => {
    jest.dontMock('@/lib/device-storage');
  });

  it('shows old marks as 초급, and moves a quiz finished only at 중급 to 중급', () => {
    const { store, progress } = loadWith({
      progress: { done: { 'travel:1:mis': 1, 'travel:1:exq': 2, 'travel:2:exq': 3 }, pos: { 'travel:3:exq': 4 }, posOf: { 'travel:3:exq': 15 }, best: {}, last: null },
      scene: {
        qLv: {},
        best: { 'travel-1': { 2: 12 }, 'travel-2': { 1: 9, 3: 10 } },
        quizPos: { 'travel-3': { i: 4, right: 3, order: [], res: [], lv: 3 } },
      },
    });
    const { isDone: done, getSavedPos: posOf } = progress;
    // 난이도를 모르는 단계 → 초급
    expect(done('travel:1:mis')).toBe(true);
    // 중급에서만 푼 퀴즈 → 중급 (초급에서는 빠져요)
    expect(done('travel:1:exq@2')).toBe(true);
    expect(done('travel:1:exq')).toBe(false);
    // 초급 · 고급 둘 다 푼 퀴즈 → 둘 다
    expect(done('travel:2:exq')).toBe(true);
    expect(done('travel:2:exq@3')).toBe(true);
    // 고급에서 멈춘 퀴즈 → 고급 자리
    expect(posOf('travel:3:exq@3')).toBe(4);
    expect(posOf('travel:3:exq')).toBeUndefined();
    expect(store.getQuizPos('travel-3', 3)?.i).toBe(4);
    expect(store.getQuizPos('travel-3', 1)).toBeUndefined();
  });

  it('moves only once', () => {
    const { store, progress } = loadWith({
      progress: { done: { 'cafe:1:exq': 1 }, pos: {}, posOf: {}, best: {}, last: null },
      scene: { qLv: {}, best: { 'cafe-1': { 2: 12 } }, quizPos: {}, tiers: true },
    });
    store.moveToTiers();
    expect(progress.isDone('cafe:1:exq')).toBe(true);
    expect(progress.isDone('cafe:1:exq@2')).toBe(false);
  });
});
