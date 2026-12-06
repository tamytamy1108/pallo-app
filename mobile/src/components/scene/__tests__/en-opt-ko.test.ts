import { EN_OPT_KO } from '@/data/scenes/en-opt-ko';
import { SCENE_CONTENT } from '@/data/situation-content';
import { isJaText } from '@/lib/study-lang';

import { enOptKo, enQuizOptions } from '../en-opt-ko';
import { quizItems } from '../quiz-items';

// 보기 섞기는 그대로 (parts 는 화면 부품이라 테스트에서 안 불러요)
jest.mock('../parts', () => ({ shuffle: <T,>(a: T[]) => a }));

const ENTRIES = Object.entries(SCENE_CONTENT);
const EN = ENTRIES.filter(([, c]) => !isJaText(c.quiz[0]?.[2]));
const LEVELS = [0, 1, 2, 3, 4] as const;

describe('영어 상황 퀴즈 보기 뜻 (답한 뒤 모든 보기 아래 한 문장)', () => {
  it('영어 퀴즈에 나올 수 있는 보기마다 한국어 뜻이 있어요 (빠지면 node scripts/en-opt-ko-missing.mjs)', () => {
    const missing = EN.flatMap(([id, c]) => enQuizOptions(c).filter((o) => !enOptKo(c, o)).map((o) => `${id} · ${o}`));
    expect(missing).toEqual([]);
  });

  it('레벨마다 문제의 보이는 보기(정답 + 오답 3개)에 뜻이 붙어요 (왕기초 문법 빈칸만 빼고)', () => {
    const missing: string[] = [];
    for (const [id, c] of EN)
      for (const lv of LEVELS)
        for (const it of quizItems(c, lv)) {
          if (lv === 0 && it.q?.k === 'blank') continue;
          for (const o of [it.ans, ...it.opts.slice(0, 3)]) if (!it.optKo?.[o]?.trim()) missing.push(`${id} Lv.${lv} · ${o}`);
        }
    expect(missing).toEqual([]);
  });

  it('정답 보기 뜻은 그 문제의 뜻 그대로예요', () => {
    for (const [, c] of EN)
      for (const it of quizItems(c, 3)) expect(it.optKo?.[it.ans]).toBe(c.quiz.find((q) => q[2] === it.ans)?.[3]);
  });

  it('일본어 문제는 그대로 (빈칸 말고는 문장 뜻 줄을 안 붙여요 · 조각 뜻으로 보여요)', () => {
    const added = ENTRIES.filter(([, c]) => isJaText(c.quiz[0]?.[2])).flatMap(([id, c]) =>
      LEVELS.flatMap((lv) => quizItems(c, lv).filter((it) => it.q?.k !== 'blank' && it.optKo).map((it) => `${id} Lv.${lv} · ${it.ans}`)),
    );
    expect(added).toEqual([]);
  });

  it('뜻 표의 줄은 모두 실제 영어 보기예요 (안 쓰이는 줄 없게) · 한 줄 한 문장', () => {
    const used = new Set(EN.flatMap(([, c]) => enQuizOptions(c)));
    expect(Object.keys(EN_OPT_KO).filter((k) => !used.has(k))).toEqual([]);
    expect(Object.entries(EN_OPT_KO).filter(([, ko]) => !ko.trim() || ko.includes('\n')).map(([k]) => k)).toEqual([]);
  });

  it('롤플레이 보기도 모두 뜻이 있어요 (같은 대화의 다른 줄 뜻)', () => {
    const missing: string[] = [];
    for (const [id, c] of EN) {
      const M = [c.flow.arrive, ...c.flow.mis, c.flow.twist];
      for (let L = 0; L <= 4; L++) for (const m of M) if (m.lv[L] && !(m.kos[L] ?? m.ko)?.trim()) missing.push(`${id} Lv.${L} · ${m.lv[L]}`);
    }
    expect(missing).toEqual([]);
  });
});
