/**
 * 상황 장면 상태 (scene-store): 언어마다 난이도 · 장면 레벨별 최고 기록 · 난이도마다 퀴즈 멈춘 곳.
 * 화면 없이 순수 함수 · 저장소 동작만 봐요.
 */
import type { Me } from '@/state/me';

import { clearQuizPos, getQuizLevel, getQuizPos, myTierLv, quizLevelOf, quizPosKey, saveQuizPos, setQuizLevel, type QuizPos } from '../scene-store';

const me = (lang: Me['lang'], lvs: number[]): Pick<Me, 'lang' | 'lvs'> => ({ lang, lvs });
const pos = (lv: QuizPos['lv'], i = 3): QuizPos => ({ i, right: 2, order: [0, 1, 2, 3], res: [true, true, false], lv });

describe('myTierLv (아직 안 고른 언어의 처음 난이도)', () => {
  it('공부하는 언어면 내 레벨로: Lv.0 · 1 초급 · Lv.2 중급 · Lv.3 · 4 고급', () => {
    expect(myTierLv(me('en', [0]), 0)).toBe(1);
    expect(myTierLv(me('en', [1]), 0)).toBe(1);
    expect(myTierLv(me('en', [2]), 0)).toBe(2);
    expect(myTierLv(me('en', [3]), 0)).toBe(3);
    expect(myTierLv(me('en', [4]), 0)).toBe(3);
  });

  it('두 레벨이면 낮은 쪽', () => {
    expect(myTierLv(me('en', [1, 2]), 0)).toBe(1);
    expect(myTierLv(me('en', [3, 4]), 0)).toBe(3);
  });

  it('일본어 교재 레벨 코드(10 ~ 14)도 같은 칸으로', () => {
    expect(myTierLv(me('ja', [10]), 1)).toBe(1);
    expect(myTierLv(me('ja', [12]), 1)).toBe(2);
    expect(myTierLv(me('ja', [13, 14]), 1)).toBe(3);
  });

  it('공부하지 않는 언어 · 레벨이 없으면 초급', () => {
    expect(myTierLv(me('en', [4]), 1)).toBe(1);
    expect(myTierLv(me('ja', [14]), 0)).toBe(1);
    expect(myTierLv(me('en', []), 0)).toBe(1);
  });
});

describe('quizLevelOf (늘 하 · 중 · 상 중 하나)', () => {
  const s = (qLv: Partial<Record<number, 0 | 1 | 2 | 3 | 4>>) => ({ qLv, best: {}, quizPos: {} });
  it('고른 난이도가 있으면 그것 · 없으면 fallback', () => {
    expect(quizLevelOf(s({ 0: 2 }), 0, 1)).toBe(2);
    expect(quizLevelOf(s({ 0: 2 }), 1, 3)).toBe(3);
  });
  it('예전에 고른 0 · 4 는 가까운 칸 (초급 · 고급)', () => {
    expect(quizLevelOf(s({ 0: 0 }), 0, 2)).toBe(1);
    expect(quizLevelOf(s({ 0: 4 }), 0, 2)).toBe(3);
    expect(quizLevelOf(s({}), 0, 4)).toBe(3);
  });
});

describe('언어마다 따로 기억하는 난이도', () => {
  it('영어를 바꿔도 일본어는 그대로', () => {
    setQuizLevel(0, 3);
    setQuizLevel(1, 2);
    expect(getQuizLevel(0)).toBe(3);
    expect(getQuizLevel(1)).toBe(2);
    setQuizLevel(0, 1);
    expect(getQuizLevel(0)).toBe(1);
    expect(getQuizLevel(1)).toBe(2);
  });
});

describe('퀴즈 멈춘 곳 (난이도마다 따로)', () => {
  it('키는 장면 id@난이도 칸 — 0 · 4 는 가까운 칸 키', () => {
    expect(quizPosKey('travel-1', 1)).toBe('travel-1@1');
    expect(quizPosKey('travel-1', 0)).toBe('travel-1@1');
    expect(quizPosKey('ja-cafe-2', 4)).toBe('ja-cafe-2@3');
  });

  it('중급에서 멈춘 퀴즈는 초급 · 고급에서 이어지지 않아요', () => {
    saveQuizPos('cafe-9', pos(2));
    expect(getQuizPos('cafe-9', 2)?.i).toBe(3);
    expect(getQuizPos('cafe-9', 1)).toBeUndefined();
    expect(getQuizPos('cafe-9', 3)).toBeUndefined();
  });

  it('지우면 그 난이도만 지워요', () => {
    saveQuizPos('cafe-10', pos(1, 5));
    saveQuizPos('cafe-10', pos(3, 7));
    clearQuizPos('cafe-10', 1);
    expect(getQuizPos('cafe-10', 1)).toBeUndefined();
    expect(getQuizPos('cafe-10', 3)?.i).toBe(7);
  });

  it('없는 걸 지워도 괜찮아요', () => {
    expect(() => clearQuizPos('nope-1', 2)).not.toThrow();
    expect(getQuizPos('nope-1', 2)).toBeUndefined();
  });
});

describe('saveBest (장면 · 레벨별 최고 맞힌 수)', () => {
  it('더 낮은 기록으로 덮지 않고, 레벨마다 따로 · 장면 id 로 (같은 제목 다른 언어 장면이 안 겹쳐요)', () => {
    // 저장소 안 값은 기기에 적는 글로 봐요 (writeLater 를 가로채요)
    const written: Record<string, string | null> = {};
    jest.isolateModules(() => {
      jest.doMock('@/lib/device-storage', () => ({
        ...jest.requireActual('@/lib/device-storage'),
        readRaw: () => null,
        writeLater: (key: string, make: () => string | null) => {
          written[key] = make();
        },
      }));
      const s = jest.requireActual<typeof import('../scene-store')>('../scene-store');
      s.saveBest('biz-9', 2, 10);
      s.saveBest('biz-9', 2, 7);
      s.saveBest('biz-9', 3, 4);
      s.saveBest('ja-biz-9', 2, 1);
    });
    jest.dontMock('@/lib/device-storage');
    const best = JSON.parse(written.scene ?? '{}').d.best;
    expect(best['biz-9']).toEqual({ 2: 10, 3: 4 });
    expect(best['ja-biz-9']).toEqual({ 2: 1 });
  });
});
