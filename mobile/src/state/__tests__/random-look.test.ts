/**
 * 꾸미기 [랜덤] (state/avatar randomLook) — 지금 스파크로 바로 살 수 있는 조합만 고르는지. 실행: npm test
 */
import { avFresh, type AvBg, type AvCat, type AvItem } from '@/data/my';

import { randomLook } from '../avatar';

const item = (id: string, cat: AvCat, price: number, over: Partial<AvItem> = {}): AvItem =>
  ({ id, cat, name: id, price, rare: '일반', layer: 'front', ...(cat === 'hair' ? { hair: true } : {}), ...over }) as AvItem;
const bg = (id: string, price: number, over: Partial<AvBg> = {}): AvBg => ({ id, name: id, price, rare: '일반', face: '#FFFFFF', ...over });

const CATS: AvCat[] = ['hair', 'eye', 'hat', 'face', 'wear', 'mitt', 'shoe', 'hand', 'acc', 'fx'];
// 칸마다 가진 것 1 · 싼 것 · 비싼 것 · 잠긴 것
const items = CATS.flatMap((c) => [item(`${c}-own`, c, 300), item(`${c}-100`, c, 100), item(`${c}-900`, c, 900), item(`${c}-lock`, c, 0, { lock: '시즌 보상' })]);
const bgs = [bg('cream', 0), bg('bg-200', 200), bg('bg-800', 800), bg('bg-lock', 0, { lock: '시즌 보상' })];
const own = [...CATS.map((c) => `${c}-own`), 'bg:cream'];

const price = (key: string) => (key.startsWith('bg:') ? bgs.find((b) => 'bg:' + b.id === key)!.price : items.find((i) => i.id === key)!.price);
const keys = (a: ReturnType<typeof avFresh>) => ['bg:' + a.bg, ...Object.values(a.eq).filter((x): x is string => !!x)];
const spend = (a: ReturnType<typeof avFresh>) => keys(a).filter((k) => !own.includes(k)).reduce((n, k) => n + price(k), 0);

/** 정해진 순서로 돌아가는 가짜 난수 (시드) */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

describe('꾸미기 랜덤 — 잔액 안에서만', () => {
  it.each([0, 100, 250, 1000, 5000])('예산 %i: 새로 살 합계가 예산을 넘지 않아요 (200번)', (budget) => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = randomLook(avFresh(), { items, bgs, own, budget, rand: seeded(seed) });
      expect(spend(r)).toBeLessThanOrEqual(budget);
    }
  });

  it('잠긴 것은 가지지 않았으면 고르지 않아요 (머리 포함)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = randomLook(avFresh(), { items, bgs, own, budget: 99999, rand: seeded(seed) });
      keys(r).forEach((k) => expect(k.endsWith('-lock')).toBe(false));
    }
  });

  it('잠긴 것이라도 이미 가졌으면 후보예요', () => {
    const owned = [...own, 'hair-lock'];
    const seen = new Set<string | null>();
    for (let seed = 1; seed <= 300; seed++) seen.add(randomLook(avFresh(), { items, bgs, own: owned, budget: 0, rand: seeded(seed) }).eq.hair);
    expect(seen.has('hair-lock')).toBe(true);
  });

  it('잔액을 모르면(undefined) 가진 것 · 무료만 골라요', () => {
    for (let seed = 1; seed <= 100; seed++) expect(spend(randomLook(avFresh(), { items, bgs, own, budget: undefined, rand: seeded(seed) }))).toBe(0);
  });

  it('잔액이 음수여도 가진 것만 골라요', () => {
    for (let seed = 1; seed <= 100; seed++) expect(spend(randomLook(avFresh(), { items, bgs, own, budget: -500, rand: seeded(seed) }))).toBe(0);
  });

  it('예산이 넉넉하면 안 가진 아이템도 나와요', () => {
    const bought = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) keys(randomLook(avFresh(), { items, bgs, own, budget: 99999, rand: seeded(seed) })).filter((k) => !own.includes(k)).forEach((k) => bought.add(k));
    expect(bought.size).toBeGreaterThan(5);
  });

  it('지금 고른 배경이 비싼 것이어도 예산 밖이면 다른 배경으로 바꿔요', () => {
    for (let seed = 1; seed <= 50; seed++) expect(randomLook({ ...avFresh(), bg: 'bg-800' }, { items, bgs, own, budget: 0, rand: seeded(seed) }).bg).not.toBe('bg-800');
  });

  it('몸 · 머리 색 · 말풍선은 그대로예요', () => {
    const cur = { ...avFresh(), hc: '#123456', say: '안녕' };
    const r = randomLook(cur, { items, bgs, own, budget: 1000, rand: seeded(3) });
    expect([r.body, r.hc, r.say]).toEqual([cur.body, '#123456', '안녕']);
  });
});
