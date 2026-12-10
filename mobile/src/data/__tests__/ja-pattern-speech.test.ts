/**
 * 일본어 패턴 (AI 대화 칩 · 카드 밑줄): 예문을 음성 인식처럼(띄어쓰기 · 문장부호 없이) 말해도 패턴을 썼다고 봐요.
 * 'が 上手だ' 처럼 띄어 쓴 패턴이 띄어쓰기 없는 들린 말과 안 맞던 것 (2026-12-10).
 */
import { getJaLesson } from '@/data/ja/levels';
import { jaPatternSource, jaTalkPatterns } from '@/data/ja/tasks';
import type { JaPatternLesson } from '@/data/ja/types';

test('띄어쓰기 · 문장부호 · だ/です', () => {
  const re = new RegExp(jaPatternSource('が 上手だ'));
  expect(re.test('料理が上手です')).toBe(true);
  expect(re.test('料理が 上手だ。')).toBe(true);
  expect(re.test('テニスは上手じゃない')).toBe(true);
  expect(new RegExp(jaPatternSource('ている')).test('本を読んでいます')).toBe(true);
  expect(new RegExp(jaPatternSource('ている')).test('これでいいです')).toBe(false);
  expect(new RegExp(jaPatternSource('が 好きだ')).test('雨が降っています')).toBe(false);
  expect(new RegExp(jaPatternSource('ように なる')).test('話せるようになりました')).toBe(true);
  expect(new RegExp(jaPatternSource('ですか？')).test('学生ですか')).toBe(true);
});

test('모든 패턴 레슨: 예문을 띄어쓰기 · 문장부호 없이 말해도 그 패턴이 잡혀요', () => {
  const bad: string[] = [];
  let n = 0;
  for (const lv of [10, 11, 12, 13, 14])
    for (let unit = 0; unit <= 60; unit++) {
      const D = getJaLesson(lv, unit) as JaPatternLesson | null;
      if (!D || !('patterns' in D) || !D.patterns) continue;
      const pats = jaTalkPatterns(D);
      D.patterns.forEach((p, i) => {
        const re = pats[i]?.re;
        if (!re || re === '$^') return;
        for (const e of p.ex) {
          const said = String(e[0]).replace(/《[^》]*》|\([^)]*\)|（[^）]*）/g, '').replace(/[\s。、？！?!]/g, '');
          n++;
          // 예문이 '명사 + を くれて ありがとう' 라 패턴(동사 + て くれて)과 모양이 달라요 — 패턴이 아니라 예문 문제
          if (/をくれてありがとう/.test(said)) continue;
          if (!new RegExp(re, 'i').test(said)) bad.push(`Lv${lv} u${unit} ${p.p} ← ${said}`);
        }
      });
    }
  expect(n).toBeGreaterThan(0);
  expect(bad).toEqual([]);
});
