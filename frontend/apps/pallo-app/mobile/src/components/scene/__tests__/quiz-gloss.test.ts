import { SCENE_CONTENT } from '@/data/situation-content';

import { GLOSS, OPT_GLOSS } from '../quiz-gloss';
import { quizItems } from '../quiz-items';

// 보기 섞기는 그대로 (parts 는 화면 부품이라 테스트에서 안 불러요)
jest.mock('../parts', () => ({ shuffle: <T,>(a: T[]) => a }));

const ALL = Object.values(SCENE_CONTENT);

describe('상황 퀴즈 빈칸 낱말 뜻', () => {
  it('빈칸 문제(초급 · 중급)마다 정답 낱말 뜻이 있어요', () => {
    const missing: string[] = [];
    for (const c of ALL)
      for (const lv of [1, 2] as const)
        for (const it of quizItems(c, lv)) if (it.q?.k === 'blank' && !it.gloss) missing.push(`${it.mk[0]} · ${it.ans}`);
    expect(missing).toEqual([]);
  });

  it('빈칸 문제를 끝내면 보이는 보기(정답 + 오답)마다 뜻이 있어요', () => {
    const missing: string[] = [];
    for (const c of ALL)
      for (const lv of [1, 2] as const)
        for (const it of quizItems(c, lv)) if (it.q?.k === 'blank') for (const o of [it.ans, ...it.opts.slice(0, 3)]) if (!it.optKo?.[o]) missing.push(`${it.mk[0]} · ${o}`);
    expect(missing).toEqual([]);
  });

  it('오답 뜻 표는 같은 낱말이 두 번 없어요', () => {
    const words = OPT_GLOSS.map(([w]) => w);
    expect(words.filter((w, i) => words.indexOf(w) !== i)).toEqual([]);
  });

  it('뜻 표의 줄은 모두 실제 퀴즈 문장 · 빈칸 낱말이에요 (오타로 안 쓰이는 줄 없게)', () => {
    const rows = new Set(ALL.flatMap((c) => c.quiz.map(([, , a, , b]) => `${a}|${b}`)));
    expect(GLOSS.filter(([s, w]) => !rows.has(`${s}|${w}`)).map(([s, w]) => `${s} · ${w}`)).toEqual([]);
  });
});
