import { CARD_DESIGNS, DEFAULT_DESIGN, knownDesign, LEGACY_DESIGN, newCard, resolveDesign } from '../poster-colors';

const PICKED = CARD_DESIGNS.map((d) => d.key);
const REMOVED = ['circle', 'char', 'stage', 'check'];

describe('카드 디자인 목록', () => {
  it('사용자가 고른 20가지를 순서대로 가져요', () => {
    expect(PICKED).toEqual(['stripe', 'wave', 'diag', 'bubble', 'big', 'half', 'polaroid', 'note', 'film', 'rainbow', 'hill', 'flag', 'ticket', 'game', 'neon', 'cassette', 'comic', 'counter', 'jersey', 'stamp']);
    for (const old of REMOVED) expect(PICKED).not.toContain(old);
  });

  it('새 카드의 처음 디자인은 고른 디자인이에요', () => {
    expect(PICKED).toContain(DEFAULT_DESIGN);
    expect(PICKED).toContain(newCard().design);
  });

  it('뺀 디자인은 모두 비슷한 새 디자인으로 바뀌어요', () => {
    expect(Object.keys(LEGACY_DESIGN).sort()).toEqual([...REMOVED].sort());
    expect(resolveDesign('circle')).toBe('rainbow');
    expect(resolveDesign('char')).toBe('hill');
    expect(resolveDesign('check')).toBe('diag');
    expect(resolveDesign('stage')).toBe('neon');
    for (const to of Object.values(LEGACY_DESIGN)) expect(PICKED).toContain(to);
  });

  it('어떤 값이 와도 그리는 디자인은 고른 20가지 중 하나예요', () => {
    for (const v of [...PICKED, ...REMOVED, undefined, null, '', 'unknown']) {
      const d = resolveDesign(v);
      expect(PICKED).toContain(d);
      expect(REMOVED).not.toContain(d);
    }
    expect(resolveDesign(undefined)).toBe('rainbow');
  });

  it('서버 값 읽기: 예전 key 는 새 디자인, 모르는 key · 빈 값은 없음', () => {
    expect(knownDesign('stage')).toBe('neon');
    expect(knownDesign('ticket')).toBe('ticket');
    expect(knownDesign('unknown')).toBeUndefined();
    expect(knownDesign(null)).toBeUndefined();
  });
});
