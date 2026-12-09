/** 흔한 영어 낱말 (lib/en-words) — 규칙 교정이 맞는 낱말을 오타로 바꾸지 않게 (near → hear · station → situation · 2026-12-09) */
import { EN_WORDS, isKnownWord } from '../en-words';

describe('isKnownWord', () => {
  it.each(['near', 'station', 'check', 'seat', 'front', 'boarding', 'passport', 'luggage'])('기본꼴 %s', (w) => expect(isKnownWord(w)).toBe(true));
  it.each(['stations', 'checked', 'checking', 'nearly', 'cities', 'driving', 'stopped', 'running', 'bigger', 'nicer', 'tickets'])('바뀐 꼴 %s', (w) =>
    expect(isKnownWord(w)).toBe(true),
  );
  it.each(['seet', 'chek', 'freind', 'windo', 'bording', 'asdf', 'teh'])('오타 %s 는 모르는 낱말', (w) => expect(isKnownWord(w)).toBe(false));
  it('더 볼 낱말(more)도 같이', () => {
    expect(isKnownWord('shinjuku')).toBe(false);
    expect(isKnownWord('shinjuku', new Set(['shinjuku']))).toBe(true);
  });
  it('목록은 소문자 · 겹침 없이', () => {
    for (const w of EN_WORDS) expect(w).toBe(w.toLowerCase());
  });
});
