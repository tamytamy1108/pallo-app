import { autoRuby, kanaRuby } from '@/data/ja/furigana';
import { glossOf, JA_GLOSS_SENTENCES, readChunks } from '@/data/scenes/ja-gloss';
import { SCENE_CONTENT } from '@/data/situation-content';

/** 초급(난이도 1) 상황 롤플레이 보기 · 미션 문장 — 일본어 상황 맵 모두 */
const BEGINNER = [
  ...new Set(
    Object.entries(SCENE_CONTENT)
      .filter(([id]) => id.startsWith('ja-'))
      .flatMap(([, c]) => [c.flow.arrive, ...c.flow.mis, c.flow.twist].map((m) => m.lv[1])),
  ),
];
const noSpace = (s: string) => s.replace(/[\s​]/g, '');

describe('일본어 초급 낱말별 뜻 (B-2)', () => {
  it('초급 보기 · 미션 문장마다 뜻이 있어요', () => {
    expect(BEGINNER.filter((s) => !glossOf(s))).toEqual([]);
  });

  it('뜻 표의 문장은 모두 실제 초급 문장이에요', () => {
    expect(JA_GLOSS_SENTENCES.filter((s) => !BEGINNER.includes(s))).toEqual([]);
  });

  it('조각을 이으면 문장과 같고 역할은 셋 중 하나 · 뜻이 있어요', () => {
    for (const s of JA_GLOSS_SENTENCES) {
      const chunks = glossOf(s) ?? [];
      expect(noSpace(chunks.map((c) => c.ja).join(''))).toBe(noSpace(s));
      for (const c of chunks) {
        expect(['n', 'p', 'v']).toContain(c.role);
        expect(c.ko.trim()).not.toBe('');
      }
    }
  });

  it('조각 읽기(가나)를 이으면 문장 전체 초급 읽기와 같아요', () => {
    for (const s of JA_GLOSS_SENTENCES) {
      const reads = readChunks(s, glossOf(s) ?? []);
      const whole = noSpace(kanaRuby(autoRuby(s)).replace(/《[^》]*》/g, ''));
      expect(reads.map((r) => r.kana + r.punct).join('')).toBe(whole);
    }
  });

  it('조각 로마자를 이으면 문장 전체 로마자와 같아요 (は → wa 같은 조사 소리도)', () => {
    for (const s of JA_GLOSS_SENTENCES) {
      const reads = readChunks(s, glossOf(s) ?? []);
      const whole = [...kanaRuby(autoRuby(s)).matchAll(/《([a-z]+)》/g)].map((m) => m[1]).join(' ');
      expect(reads.map((r) => r.roma).filter(Boolean).join(' ')).toBe(whole);
    }
  });
});
