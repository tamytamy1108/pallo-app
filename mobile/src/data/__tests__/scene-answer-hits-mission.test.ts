/**
 * 상황 맵 미션의 레벨별 모범 답(Lv.0~4)은 그 미션의 핵심 말(re)을 꼭 써요.
 * Lv.0 짧은 답('はい、 お願いします。' · 'Mr. Carter.')이 핵심 말 없이 들어 있어서, 모범 답 그대로 말해도 AI 미션 대화에서 미션을 안 한 걸로 봤어요 (점검 2026-12-10).
 */
import { SCENE_CONTENT } from '@/data/situation-content';

test('미션 모범 답은 모든 레벨에서 미션 핵심 말에 걸려요', () => {
  const bad: string[] = [];
  for (const [id, c] of Object.entries(SCENE_CONTENT)) {
    const mis = c.flow?.mis ?? [];
    mis.forEach((m, k) => {
      if (!m.re) return;
      const re = new RegExp(m.re, 'i');
      m.lv.forEach((line, lv) => {
        const said = line.replace(/’/g, "'");
        if (!re.test(said) && !re.test(said.replace(/\s/g, ''))) bad.push(`${id} 미션${k + 1} Lv.${lv} "${line}"`);
      });
    });
  }
  expect(bad).toEqual([]);
});
