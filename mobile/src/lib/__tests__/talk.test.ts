/**
 * AI 프리토킹 끝 화면 교정 (lib/talk diffWords) — 내 대답 · 고친 문장을 낱말 단위로 비교해 고친 조각으로.
 */
import { fixedText } from '@/lib/words';

import { diffWords } from '../talk';

describe('diffWords', () => {
  it('같으면 고친 곳 없이 한 조각이에요', () => {
    expect(diffWords('I like an ocean view.', 'I like an ocean view.')).toEqual([{ t: 'I like an ocean view.' }]);
  });

  it('바꾼 낱말만 고친 조각이 되고, 이어 붙이면 고친 문장이에요', () => {
    const parts = diffWords('I want big bed.', 'I want a big bed.');
    expect(parts.filter((p) => p.fix)).toEqual([{ t: '', fix: 'a' }]);
    expect(fixedText(parts)).toBe('I want a big bed.');
  });

  it('붙어 있는 여러 낱말을 바꾸면 한 조각으로 묶어요', () => {
    const parts = diffWords('Yesterday I go to store.', 'Yesterday I went to the store.');
    expect(parts.filter((p) => p.fix)).toEqual([
      { t: 'go', fix: 'went' },
      { t: '', fix: 'the' },
    ]);
    expect(fixedText(parts)).toBe('Yesterday I went to the store.');
  });

  it('지우기만 한 곳은 뒤 낱말까지 묶어 고친 말이 보여요', () => {
    const parts = diffWords('I very like it.', 'I like it.');
    expect(parts.filter((p) => p.fix)).toEqual([{ t: 'very like', fix: 'like' }]);
    expect(fixedText(parts)).toBe('I like it.');
  });

  it('문장부호만 달라도 그 낱말을 고쳐요', () => {
    const parts = diffWords('I sent it back', 'I sent it back.');
    expect(parts.filter((p) => p.fix)).toEqual([{ t: 'back', fix: 'back.' }]);
  });
});
