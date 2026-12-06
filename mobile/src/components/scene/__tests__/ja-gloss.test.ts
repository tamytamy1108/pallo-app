import { autoRuby, kanaRuby } from '@/data/ja/furigana';
import { glossOf, JA_GLOSS_SENTENCES, readChunks, SCENE_GLOSS_SENTENCES, sceneGlossRoles } from '@/data/scenes/ja-gloss';
import { jaGlossNeeds } from '@/data/scenes/ja-gloss-needs';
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

/** 모든 난이도 · 퀴즈 보기 · 빈칸 낱말 (우리 통일 · 2026-12-04) — 새 콘텐츠가 뜻 없이 들어오면 여기서 실패해요 */
describe('일본어 모든 난이도 낱말별 뜻 (B-2 통일)', () => {
  const needs = jaGlossNeeds(SCENE_CONTENT);
  const ALL = [...needs.sentences, ...needs.words];
  const KANJI = /[㐀-鿿々〆ヶ]/;

  it('뜻이 필요한 글마다 조각이 있어요 (없으면: node scripts/gen-ja-gloss.mjs --draft 로 초안 → 뜻 채워 --merge)', () => {
    expect(ALL.filter((s) => !glossOf(s))).toEqual([]);
  });

  it('json 표의 글은 모두 지금 콘텐츠에 있어요 (지운 글은 표에서도 빼요)', () => {
    expect(SCENE_GLOSS_SENTENCES.filter((s) => !ALL.includes(s))).toEqual([]);
  });

  it('조각을 이으면 글과 같고 역할은 셋 중 하나 · 뜻이 있어요', () => {
    const bad: string[] = [];
    for (const s of ALL) {
      const chunks = glossOf(s) ?? [];
      if (noSpace(chunks.map((c) => c.ja).join('')) !== noSpace(s)) bad.push(`${s} 이음`);
      if (chunks.some((c) => !c.ko.trim())) bad.push(`${s} 뜻`);
      if ((sceneGlossRoles(s) ?? []).some((r) => !['n', 'p', 'v'].includes(r ?? ''))) bad.push(`${s} 역할`);
    }
    expect(bad).toEqual([]);
  });

  it('초급 읽기: 조각 가나를 이으면 문장 전체 초급 읽기와 같아요', () => {
    const bad = ALL.filter((s) => {
      const reads = readChunks(s, glossOf(s) ?? []);
      return reads.map((r) => r.kana + r.punct).join('') !== noSpace(kanaRuby(autoRuby(s)).replace(/《[^》]*》/g, ''));
    });
    expect(bad).toEqual([]);
  });

  it('중급 · 고급 읽기: 글자를 빠짐없이 그리고 한자 덩어리마다 요미가나가 있어요 (조각 경계가 한 낱말 읽기를 가르지 않아요)', () => {
    const bad: string[] = [];
    for (const s of ALL) {
      const reads = readChunks(s, glossOf(s) ?? [], 'kanji');
      if (reads.map((r) => r.units.map((u) => u[0]).join('') + r.punct).join('') !== noSpace(s)) bad.push(`${s} 글자`);
      for (const r of reads) for (const [t, y] of r.units) if (KANJI.test(t) && !y) bad.push(`${s} · ${t} 읽기 없음`);
    }
    expect(bad).toEqual([]);
  });
});
