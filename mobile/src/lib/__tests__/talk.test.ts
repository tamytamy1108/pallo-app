/**
 * AI 프리토킹 끝 화면 교정 (lib/talk diffWords) — 내 대답 · 고친 문장을 낱말 단위로 비교해 고친 조각으로.
 */
import { capFirstWhenFixed, fitsFlow, fixedText, fixFlow, fixSentence, pairsOf } from '@/lib/words';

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
describe('문장 흐름 — 낱말 하나가 아니라 앞뒤 낱말을 보고 고쳐요 (2026-12-09 사용자)', () => {
  it('pairsOf · fitsFlow: 이 화면 문장에서 나란한 두 낱말', () => {
    const pairs = pairsOf(['Can I have a window seat?']);
    expect(pairs.has('window seat')).toBe(true);
    expect(fitsFlow(pairs, 'window', 'seat', '')).toBe(true);
    expect(fitsFlow(pairs, 'window', 'set', '')).toBe(false);
    expect(fitsFlow(pairs, '', 'window', 'seat')).toBe(true);
  });
  it('want · need 뒤 빠진 to (I want check → I want to check)', () => {
    expect(fixedText(fixSentence('I want check this bag', []))).toBe('I want to check this bag');
    expect(fixedText(fixSentence('I need go now', []))).toBe('I need to go now');
    expect(fixedText(fixSentence('I want to check this bag', []))).toBe('I want to check this bag');
  });
  it('숫자 뒤 단수 낱말은 복수로 (two bag → two bags · 3 night → 3 nights)', () => {
    expect(fixedText(fixSentence('I have two bag', []))).toBe('I have two bags');
    const W = [{ t: '3' }, { t: 'night' }];
    fixFlow(W);
    expect(W[1]).toEqual({ t: 'night', fix: 'nights' });
  });
  it('거리가 같은 오타 후보는 앞뒤 낱말과 이어지는 것 먼저 — 거리만 보면 she, 앞이 bed 라 sheet', () => {
    expect(fixedText(fixSentence('a bed shet', []))).toBe('A bed she');
    expect(fixedText(fixSentence('a bed shet', ['I need a bed sheet']))).toBe('A bed sheet');
  });
  it('자판 실수 같지 않아도 앞뒤가 맞으면 후보 (window 다음 seet → seat · sweet 아님)', () => {
    expect(fixedText(fixSentence('a windo seet', ['a window seat']))).toBe('A window seat');
  });
  it('앞뒤 낱말이 맞아도 더 먼 후보는 고르지 않아요 (거리가 먼저)', () => {
    // wnat: want 는 자리 바꿈(0.5) · what 은 한 글자(1) — 'I what' 이 화면 문장에 있어도 want
    expect(fixedText(fixSentence('I wnat it', ['I what is this']))).toBe('I want it');
  });
});

describe('fixFlow · 확실할 때만 (2026-12-09 리뷰)', () => {
  const fx = (t: string) => fixedText(fixSentence(t, []));
  it.each([
    ['a two day trip', 'a two day trip'],
    ['a five minute walk', 'a five minute walk'],
    ['Take the 2 bus', 'Take the 2 bus'],
    ['room 5 key please', 'room 5 key please'],
    ['I need change for the bus', 'I need change for the bus'],
    ['my needs change', 'my needs change'],
    // book 은 여기서 이름 — 'want to book' 으로 바꾸지 않고 빠진 a 만 채워요 (2026-12-10)
    ['She wants book', 'She wants a book'],
    ['I want, go', 'I want, go'],
  ])('%s → 그대로', (t, out) => expect(fx(t)).toBe(out));
  it('숫자 낱말은 아는 낱말 (five → give 로 고치지 않아요)', () => {
    expect(fx('five minutes')).toBe('five minutes');
  });
  it.each([
    ['I have two bag please', 'I have two bags please'],
    ['two bag.', 'Two bags.'],
    ['I need go now', 'I need to go now'],
    ['I want to check this bag', 'I want to check this bag'],
  ])('%s → %s', (t, out) => expect(fx(t)).toBe(out));
});

describe('규칙 교정은 맞는 낱말을 바꾸지 않아요 (2026-12-09 사용자 · 예시 10개)', () => {
  const fx = (t: string, known: string[] = []) => fixedText(fixSentence(t, known));
  it('near · station 은 그대로 (hear · situation 으로 바꾸던 일)', () => {
    expect(fx('I am staying at a hotel near Shinjuku station.', ['Where are you staying?'])).toBe('I am staying at a hotel near Shinjuku station.');
  });
  it('바뀐 꼴도 그대로 (stations · checked · nearly · tickets)', () => {
    expect(fx('we checked the stations and our tickets nearly twice')).toBe('we checked the stations and our tickets nearly twice');
  });
  it('오타는 여전히 고쳐요 — 모음 하나만 바뀐 seet 는 seat (sweet 아님)', () => {
    expect(fx('i want sit window seet near the front.', ['Do you have a seat preference?'])).toBe('I want to sit window seat near the front.');
    expect(fx('I go to the beach with my freind')).toBe('I go to the beach with my friend');
  });
});
