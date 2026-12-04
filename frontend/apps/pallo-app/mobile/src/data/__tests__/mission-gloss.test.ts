// 자료 파일 목록만 봐요 — 내려받기 쪽(토스트 · 소리)은 빼고
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));

import { jaGloss } from '@/data/ja/mission-gloss';
import { JA_LEVELS } from '@/data/ja/levels';
import { SCENE_CONTENT } from '@/data/situation-content';
import { hasPdf, pdfPages } from '@/components/library/pdf-files';
import { isJaText } from '@/lib/study-lang';
import { jaTiles } from '@/lib/words';

describe('일본어 미션 카드 뜻', () => {
  test('미션 익히기 카드(초급 · 중급 · 고급)마다 뜻이 있어요', () => {
    const missing: string[] = [];
    for (const [id, c] of Object.entries(SCENE_CONTENT)) {
      if (!id.startsWith('ja-')) continue;
      for (const m of c.flow.mis)
        for (const lv of [1, 2, 3]) {
          const s = m.lv[lv];
          if (!s || !isJaText(s)) continue;
          for (const card of jaTiles(s)) if (!jaGloss(card)) missing.push(`${id}: ${card}`);
        }
    }
    expect(missing).toEqual([]);
  });
  test('뜻은 짧게 (카드 아래 한 줄)', () => {
    expect(jaGloss('観光')).toBe('관광');
    expect(jaGloss('です。')).toBe(jaGloss('です'));
  });
});

describe('회차 자료 PDF', () => {
  test('데이터에 적힌 자료는 앱에 파일 · 쪽 그림이 있어요', () => {
    const pdfs = JA_LEVELS.flatMap((L) => L.lessons.flatMap((ls) => (ls.data?.kind === 'ja' && ls.data.pdf ? [ls.data.pdf] : [])));
    expect(pdfs.length).toBeGreaterThanOrEqual(2);
    for (const p of pdfs) {
      expect(hasPdf(p.path)).toBe(true);
      expect(pdfPages(p.path).length).toBeGreaterThan(0);
    }
  });
});
