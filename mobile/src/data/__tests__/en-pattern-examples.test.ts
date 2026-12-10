import { getLesson } from '@/data/lessons';
import { findUnit34 } from '@/data/lessons34';

/** 영어 패턴 예문은 그 패턴을 써요 — 화면과 같이 굽은 따옴표(’)는 ' 로 바꿔서 봐요 (2026-12-10 · 레벨별 예문 점검) */
const plain = (s: string) => s.replace(/[’]/g, "'");

test('Lv.1 · 2 패턴 예문은 모두 그 패턴 글자에 맞아요', () => {
  const bad: string[] = [];
  for (const lv of [1, 2])
    for (let u = 0; u <= 40; u++) {
      const L = getLesson(lv, u);
      if (!L) continue;
      for (const p of L.patterns) for (const e of p.ex) if (!new RegExp(p.re, 'i').test(plain(e[0]))) bad.push(`Lv${lv} u${u} ${p.p} ← ${e[0]}`);
    }
  expect(bad).toEqual([]);
});

test('Lv.4 SAY IT BETTER 업그레이드 문장은 핵심 구를 써요', () => {
  const bad: string[] = [];
  for (const no of [101, 102]) {
    const U = findUnit34(4, no);
    if (!U || U.lv !== 4) continue;
    for (const [, up, , re] of U.D.better) if (re && !new RegExp(re, 'i').test(plain(up))) bad.push(`Lv4 ${no} ${up}`);
  }
  expect(bad).toEqual([]);
});
