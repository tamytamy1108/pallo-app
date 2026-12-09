/**
 * AI 프리토킹 끝 화면 교정 (lib/talk diffWords) — 내 대답 · 고친 문장을 낱말 단위로 비교해 고친 조각으로.
 */
import { capFirstWhenFixed, fixedText, fixSentence } from '@/lib/words';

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

// Lv.0~2 · 상황 맵 대화 교정(fixSentence): 진짜 낱말은 오타로 고치지 않아요 (oat → out 버그 · 2026-12-02)
describe('fixSentence · 진짜 낱말은 그대로', () => {
  const fixed = (v: string) => fixedText(fixSentence(v, []));
  it('oat milk 는 그대로예요', () => {
    expect(fixed('do you have oat milk?')).toContain('oat milk');
  });
  it('quiet 는 그대로예요', () => {
    expect(fixed('the room is quiet')).toContain('quiet');
  });
});
describe('fixSentence · 아는 낱말의 활용형은 그대로', () => {
  it('makes 는 make 로 바꾸지 않아요', () => {
    expect(fixedText(fixSentence('it makes me happy', []))).toContain('makes');
  });
});
describe('fixSentence · 고칠 곳이 있으면 첫 글자도 대문자 (2026-12-09)', () => {
  it('can i … → Can I …', () => {
    expect(fixedText(fixSentence('can i have a windw seat?', ['window seat']))).toBe('Can I have a window seat?');
  });
  it('고칠 곳이 없으면 소문자 시작도 그대로 (대문자만으로 바른 문장을 띄우지 않아요)', () => {
    expect(fixSentence('yes please', []).some((p) => p.fix)).toBe(false);
  });
});
describe('capFirstWhenFixed · 낱말 첫 글자만 (2026-12-09 리뷰)', () => {
  it('숫자로 시작하는 낱말은 그대로 (3Pm · 2Nd 가 되지 않아요)', () => {
    expect(fixedText(fixSentence('3pm is godo', ['good']))).toBe('3pm is good');
    expect(fixedText(fixSentence('2nd windw seat', ['window seat']))).toBe('2nd window seat');
  });
  it('문장부호만 있는 앞 조각은 건너뛰어요', () => {
    expect(fixedText(fixSentence('... windw seat', ['window seat']))).toBe('... Window seat');
  });
  it('로마자 악센트 글자도 첫 글자만', () => {
    const W = [{ t: 'éclair' }, { t: 'windw', fix: 'window' }];
    capFirstWhenFixed(W);
    expect(W[0].fix).toBe('Éclair');
  });
});
