import { getJaLesson, jaDefsFor, JA_LV } from '@/data/ja/levels';
import { jaTasks } from '@/data/ja/tasks';

// 초급(Lv.0 · 1) 레슨은 한자 없이 히라가나 + 로마자로 보여서, 한자를 보고 읽기를 고르는 문제는 정답이 보여요 → 없어야 해요
const KANJI = /[㐀-鿿々]/;

describe('일본어 초급 레슨: 한자 읽기 문제 없음', () => {
  it('Lv.0 · 1 모든 과 · 단계', () => {
    const bad: string[] = [];
    for (const lv of [JA_LV['0'], JA_LV['1']]) {
      for (let unit = 1; unit <= 60; unit++) {
        const D = getJaLesson(lv, unit);
        if (!D || D.kind === 'kana') continue;
        for (const s of jaDefsFor(D)) {
          for (const t of jaTasks(D, s.id, `t:${lv}:${unit}`)) {
            if (t.type === 'pick' && t.noSay && KANJI.test(t.q?.en ?? '')) bad.push(`${lv}-${unit} ${s.id} ${t.q?.en}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
