import { QUIZ_LINE_KO } from '@/data/scenes/quiz-line-ko';
import { SCENE_CONTENT } from '@/data/situation-content';
import { isJaText } from '@/lib/study-lang';

import { glossOf as sceneGloss } from '@/data/scenes/ja-gloss';
import { quizItems } from '../quiz-items';

jest.mock('../parts', () => ({ shuffle: <T,>(a: T[]) => a }));

const ENTRIES = Object.entries(SCENE_CONTENT);
const lines = (ja: boolean) => ENTRIES.filter(([id]) => id.startsWith('ja-') === ja).flatMap(([id, c]) => c.quiz.filter((q) => q[1]).map((q) => [id, q[1] as string] as const));

describe('상황 퀴즈 직원 말 뜻 (대답한 뒤 · 2026-12-06)', () => {
  it('영어 직원 말마다 한국어 뜻이 있어요', () => {
    expect(lines(false).filter(([, l]) => !QUIZ_LINE_KO[l]).map(([id, l]) => `${id} · ${l}`)).toEqual([]);
  });

  it('일본어 직원 말마다 뜻 조각이 있어요', () => {
    expect(lines(true).filter(([, l]) => !sceneGloss(l)).map(([id, l]) => `${id} · ${l}`)).toEqual([]);
  });

  it('뜻 표에 쓰지 않는 말이 남아 있지 않아요', () => {
    const used = new Set(lines(false).map(([, l]) => l));
    expect(Object.keys(QUIZ_LINE_KO).filter((k) => !used.has(k) || isJaText(k))).toEqual([]);
  });

  it('영어 중급 문제의 말풍선에 뜻이 실려요', () => {
    const c = SCENE_CONTENT['travel-1'];
    const bub = quizItems(c, 2).map((it) => it.q ?? it.top).find((p) => p?.k === 'bubble');
    expect(bub && bub.k === 'bubble' ? bub.ko : undefined).toBe(QUIZ_LINE_KO[bub && bub.k === 'bubble' ? bub.line : '']);
    expect(bub && bub.k === 'bubble' ? bub.ko : '').toBeTruthy();
  });
});
