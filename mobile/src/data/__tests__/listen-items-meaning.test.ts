import { LISTEN_ITEMS } from '@/data/library-listen';
import { sceneListenItems } from '@/data/situation';
import { SCENE_CONTENT } from '@/data/situation-content';
import type { Scene } from '@/data/situation';

/** 리스닝 룸: 문장 아래 뜻이 그 문장의 뜻이에요 — 표현 줄에 긴 예문을 읽고 짧은 표현 뜻을 보이던 것 (점검 2026-12-11) */
describe('리스닝 룸 장면 표현 줄', () => {
  it('표현 줄은 표현 그대로 읽어요 (뜻과 같은 문장)', () => {
    for (const [id, c] of Object.entries(SCENE_CONTENT)) {
      const scene = { title: id } as Scene;
      const items = sceneListenItems(scene, c, 0).filter((x) => x.tag.endsWith('표현'));
      const phrases = new Set(c.lvs ? [...c.expr, ...Object.values(c.lvs).flatMap((l) => l?.expr ?? [])].map((e) => e[0]) : c.expr.map((e) => e[0]));
      for (const it of items) expect(phrases.has(it.en)).toBe(true);
    }
  });
});

/** 리스닝 룸: 문장(5낱말 이상 · . ? ! 로 끝)을 읽는 줄은 뜻도 문장이에요 — 표현 뜻(도를 넘다)만 보이던 Lv.4 KEY 줄 (점검 2026-12-11) */
describe('리스닝 룸 문장 줄의 뜻은 문장', () => {
  it('영어 문장 아래에 짧은 표현 뜻만 두지 않아요', () => {
    const bad: string[] = [];
    for (const [k, items] of Object.entries(LISTEN_ITEMS))
      for (const it of items) {
        const words = it.en.trim().split(/\s+/).length;
        if (/[A-Za-z]/.test(it.en) && words >= 5 && /[.?!]["’”]?$/.test(it.en.trim()) && !/[.?!)…]["’”]?$/.test(it.ko.trim())) bad.push(`${k}: ${it.en} → ${it.ko}`);
      }
    expect(bad).toEqual([]);
  });
});
