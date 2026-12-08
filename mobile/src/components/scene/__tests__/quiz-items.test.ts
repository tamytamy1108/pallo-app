/**
 * 상황 퀴즈 문제 만들기 (quiz-items) — 모든 장면 · 하 · 중 · 상에서 화면이 기대하는 모양을 지켜요.
 * 보기 섞기(parts.shuffle)는 그대로 두고 봐요 (parts 는 화면 부품이라 테스트에서 안 불러요).
 */
import type { QuizLevel } from '@/data/situation';
import { SCENE_CONTENT, type SceneContent } from '@/data/situation-content';
import { isJaText } from '@/lib/study-lang';

import { optionsOf, quizItems, type QuizItem } from '../quiz-items';

jest.mock('../parts', () => ({ shuffle: <T,>(a: readonly T[]) => [...a] }));

const TIERS: QuizLevel[] = [1, 2, 3];
const SCENES = Object.entries(SCENE_CONTENT);

const each = (fn: (id: string, c: SceneContent, lv: QuizLevel, it: QuizItem, i: number) => void) => {
  for (const [id, c] of SCENES) for (const lv of TIERS) quizItems(c, lv).forEach((it, i) => fn(id, c, lv, it, i));
};

describe('quizItems — 모든 장면 · 하 · 중 · 상', () => {
  it('난이도마다 문제 15개', () => {
    const bad: string[] = [];
    for (const [id, c] of SCENES) for (const lv of TIERS) if (quizItems(c, lv).length !== c.quiz.length) bad.push(`${id} L${lv}`);
    expect(bad).toEqual([]);
  });

  it('보기에 정답이 꼭 있고 같은 보기가 두 번 나오지 않아요 (3개 이상)', () => {
    const bad: string[] = [];
    each((id, _c, lv, it, i) => {
      const o = optionsOf(it);
      if (!o.includes(it.ans)) bad.push(`${id} L${lv} #${i} 정답 없음`);
      if (new Set(o).size !== o.length) bad.push(`${id} L${lv} #${i} 겹침`);
      if (o.length < 3 || o.length > 4) bad.push(`${id} L${lv} #${i} 보기 ${o.length}개`);
    });
    expect(bad).toEqual([]);
  });

  it('빈칸 문제: 앞 + 정답 + 뒤 = 정답 문장 (빈칸이 영어 낱말 한가운데가 아니에요)', () => {
    const bad: string[] = [];
    each((id, _c, lv, it, i) => {
      if (it.q?.k !== 'blank') return;
      if (it.q.before + it.ans + it.q.after !== it.mk[0]) bad.push(`${id} L${lv} #${i} 자리`);
      if (/[A-Za-z]$/.test(it.q.before) || /^[A-Za-z]/.test(it.q.after)) bad.push(`${id} L${lv} #${i} "${it.ans}" 낱말 안`);
    });
    expect(bad).toEqual([]);
  });

  it('빈칸은 초급 · 중급에서 세 문제마다 하나 · 고급엔 없어요', () => {
    for (const [, c] of SCENES) {
      for (const lv of TIERS) {
        quizItems(c, lv).forEach((it, i) => {
          const blankable = !!c.quiz[i][4] && i % 3 === 2 && lv <= 2;
          expect(it.q?.k === 'blank').toBe(blankable);
        });
      }
    }
  });

  it('초급은 한국어 뜻 · 고급은 상대 말이 있으면 말풍선으로 읽어 줘요 (글자는 보여요)', () => {
    for (const [, c] of SCENES) {
      quizItems(c, 1).forEach((it) => expect(it.top.k).toBe('prompt'));
      quizItems(c, 3).forEach((it, i) => {
        const line = c.quiz[i][1];
        if (line) {
          expect(it.top).toMatchObject({ k: 'bubble', line, voice: c.flow.who });
          expect(it.auto).toBe(line);
        } else expect(it.top.k).toBe('ctx');
      });
    }
  });

  it('영어 고르기 문제는 정답 보기에 한국어 뜻 · 일본어는 조각 뜻이라 문장 뜻 없음', () => {
    const bad: string[] = [];
    each((id, _c, lv, it, i) => {
      if (it.q?.k === 'blank') return;
      const ja = isJaText(it.ans);
      if (!ja && !it.optKo?.[it.ans]) bad.push(`${id} L${lv} #${i} 뜻 없음`);
      if (ja && it.optKo) bad.push(`${id} L${lv} #${i} 일본어에 뜻 문장`);
    });
    expect(bad).toEqual([]);
  });

  it('빈칸 문제는 빈칸 낱말 뜻(gloss)과 보기마다 뜻(optKo)이 정답에 있어요', () => {
    const bad: string[] = [];
    each((id, _c, lv, it, i) => {
      if (it.q?.k !== 'blank') return;
      if (!it.gloss) bad.push(`${id} L${lv} #${i} gloss`);
      if (!it.optKo?.[it.ans]) bad.push(`${id} L${lv} #${i} optKo`);
    });
    expect(bad).toEqual([]);
  });
});

describe('optionsOf', () => {
  const item = (ans: string, opts: string[]): QuizItem => ({ kick: '', top: { k: 'ctx', text: '' }, ans, opts, mk: [ans, ''] });

  it('정답 + 오답 앞에서 3개 · 빈 보기는 빼요', () => {
    expect(optionsOf(item('a', ['b', '', 'c', 'd', 'e']))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('정답과 같은 오답 · 같은 오답은 한 번만', () => {
    expect(optionsOf(item('a', ['a', 'b', 'b', 'c']))).toEqual(['a', 'b', 'c']);
  });

  it('보이는 모양(초급 히라가나)이 같은 보기는 하나만 — 初めて · 始めて', () => {
    const look = (s: string) => s.replace(/初|始/g, 'はじ');
    expect(optionsOf(item('初めて', ['始めて', '後で', 'まだ']), look)).toEqual(['初めて', '後で', 'まだ']);
  });
});

describe('quizItems — 단계에 없는 Lv.0 · Lv.4', () => {
  const shape = (q: QuizItem) => [q.kick, q.top.k, q.q?.k ?? '-', q.ans];
  it('4 가 들어와도 고급(3)과 같은 문제 (글자 없이 듣기만 하는 문제는 뺐어요 · 2026-12-09)', () => {
    for (const [, c] of SCENES) expect(quizItems(c, 4).map(shape)).toEqual(quizItems(c, 3).map(shape));
  });
  it('0 인데 왕기초 문제(q0)가 없으면 초급(1)과 같은 문제 — 고급으로 넘어가지 않아요', () => {
    for (const [, c] of SCENES) expect(quizItems({ ...c, q0: [] }, 0).map(shape)).toEqual(quizItems(c, 1).map(shape));
  });
});
