import { matchSpeech } from '@/lib/words';
import { isJaText } from '@/lib/study-lang';

import { getMaps, toSituationMaps } from '../maps';
import { SCENE_CONTENT } from '../situation-content';

const { maps } = toSituationMaps(getMaps(), new Date(2026, 10, 23));
const jaScenes = maps.filter((m) => m.lang === 1).flatMap((m) => m.scenes.map((s) => ({ id: s.contentId ?? '', c: s.contentId ? SCENE_CONTENT[s.contentId] : undefined })));

describe('일본어 상황 맵 장면', () => {
  test('일본어 맵 장면 22개 모두 콘텐츠가 있어요', () => {
    expect(jaScenes).toHaveLength(22);
    for (const s of jaScenes) expect([s.id, !!s.c]).toEqual([s.id, true]);
  });

  test('미션 문장은 일본어 · 미션 표현(re)이 띄어쓰기 없이 맞아요', () => {
    for (const { id, c } of jaScenes) {
      if (!c) continue;
      for (const m of c.flow.mis) {
        expect([id, isJaText(m.lv[1])]).toEqual([id, true]);
        for (const x of m.lv.slice(1)) expect([id, x, new RegExp(m.re, 'i').test(x.replace(/\s+/g, ''))]).toEqual([id, x, true]);
      }
    }
  });

  test('따라 말하기: 문장을 띄어쓰기 없이 그대로 말하면 카드가 다 이어져요', () => {
    for (const { id, c } of jaScenes) {
      if (!c) continue;
      const lines = [c.flow.arrive, ...c.flow.mis, c.flow.twist].flatMap((m) => m.lv);
      for (const x of lines) {
        const cards = x.split(/\s+/);
        expect([id, x, matchSpeech(x.replace(/\s+/g, ''), cards).count]).toEqual([id, x, cards.length]);
      }
    }
  });
});
