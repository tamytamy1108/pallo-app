import { levelWords, SCENE_CONTENT } from '@/data/situation-content';

/** Word Bank 짝 맞추기: 한 판(장면 × 난이도) 안에서 낱말도 뜻도 겹치면 어느 짝인지 알 수 없어요 (마지막 점검 2026-12-07 — ja-biz-4 고급 前倒し · 繰り上げ 가 둘 다 '앞당기다') */
describe('상황 맵 Word Bank 한 판', () => {
  it('낱말 10개 · 낱말과 뜻이 서로 겹치지 않아요', () => {
    const bad: string[] = [];
    for (const [id, c] of Object.entries(SCENE_CONTENT)) {
      for (const lv of [1, 2, 3]) {
        const bank = levelWords(c, lv).bank;
        if (bank.length !== 10) bad.push(`${id} L${lv} · ${bank.length}개`);
        const words = bank.map((b) => b[1]);
        const means = bank.map((b) => b[4] ?? b[3]);
        if (new Set(words).size !== words.length) bad.push(`${id} L${lv} · 같은 낱말`);
        const dup = means.filter((m, k) => means.indexOf(m) !== k);
        if (dup.length) bad.push(`${id} L${lv} · 같은 뜻 ${dup.join(', ')}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
