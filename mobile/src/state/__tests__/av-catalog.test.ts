/**
 * 꾸미기 카탈로그 (state/av-catalog — 서버 GET /asset-catalog 의 팔로로 · 아이템 · 배경 · 효과, 단일 출처) 테스트. 실행: npm test
 */
import type { AssetCatalog, CatalogStageItem, CatalogWearable, Pallolo } from '@/api/onboarding';
import { avFresh, memberAvatar, BUNDLED_BODY_CODES } from '@/data/my';

import { applyAvatarCatalog, avatarImageUrls, avBgs, avItem, avItems, avPalloloCodes, getAvArt, getOwned, resetAvatarCatalog } from '../av-catalog';

const base: AssetCatalog = {
  formatVersion: 1,
  canvas: { width: 680, height: 580 },
  bodyBox: { x: 35, y: 214, width: 520, height: 332 },
  pallolos: [],
};
const FULL = [-35 / 520, -214 / 332, 680 / 520, 580 / 332];

const wearable = (over: Partial<CatalogWearable>): CatalogWearable => ({
  code: 'w-new',
  slot: 'wear',
  name: '새 옷',
  rarity: 'RARE',
  acquisition: 'SHOP',
  price: 300,
  rewardLabel: null,
  version: 1,
  layers: [{ url: 'https://cdn/w-new.png', rect: FULL, z: 300, tint: null, part: null }],
  hat: null,
  flipUrl: null,
  ...over,
});
const stage = (over: Partial<CatalogStageItem>): CatalogStageItem => ({
  code: 'cream',
  name: '크림 룸',
  rarity: 'BASIC',
  acquisition: 'SHOP',
  price: 0,
  rewardLabel: null,
  version: 1,
  z: 0,
  faceColor: '#FBF6EA',
  imageUrl: 'https://cdn/bg-cream.png',
  ...over,
});

const pallolo = (over: Partial<Pallolo>): Pallolo => ({ code: 'yellow', name: '노랑', tint: '#E0D121', isDefault: false, version: 1, imageUrl: 'https://cdn/yellow.png', ...over });

afterEach(resetAvatarCatalog);

describe('서버 목록이 없으면 빈 목록 (앱 번들 목록 없음)', () => {
  it('처음(아직 못 받음)에는 아이템 · 배경 · 팔로로가 없어요', () => {
    expect(avItems()).toEqual([]);
    expect(avBgs()).toEqual([]);
    expect(avPalloloCodes()).toEqual([]);
    expect(avItem('h-beanie')).toBeUndefined();
  });
  it('가짜 서버처럼 꾸미기 목록이 없는 응답도 빈 목록이에요', () => {
    applyAvatarCatalog({ ...base, pallolos: [pallolo({ imageUrl: '' })] });
    expect(avItems()).toEqual([]);
    expect(avBgs()).toEqual([]);
    // 그림 주소가 없는 팔로로는 그릴 수 없어서 빼요
    expect(avPalloloCodes()).toEqual([]);
  });
  it('이름으로 짓는 남의 모습: 아이템 · 배경은 비고, 몸은 앱 몸 그림 색 중 하나 (캐릭터는 무조건 보여요 · 2026-12-07)', () => {
    const av = memberAvatar('지우');
    expect(av).toMatchObject({ bg: '', eq: { hat: null, hair: null, wear: null } });
    expect(BUNDLED_BODY_CODES).toContain(av.body);
  });
});

describe('서버 목록을 받으면', () => {
  it('판매 중 아이템만 · 서버 순서 그대로, 등급은 한글 · 보상은 잠김 이유로', () => {
    applyAvatarCatalog({
      ...base,
      items: [
        wearable({ code: 'hr-bowl', slot: 'hair', rarity: 'BASIC', price: 0 }),
        wearable({ code: 'h-santa', slot: 'hat', rarity: 'SEASON', acquisition: 'REWARD', price: 0, rewardLabel: '12월 출석 7일 보상', hat: { cover: false, clipY: null } }),
        wearable({ code: 'w-new' }),
      ],
      backgrounds: [],
      effects: [],
    });
    expect(avItems().map((i) => i.id)).toEqual(['hr-bowl', 'h-santa', 'w-new']);
    expect(avItem('hr-bowl')).toMatchObject({ cat: 'hair', hair: true, rare: '기본', price: 0, lock: undefined });
    expect(avItem('h-santa')).toMatchObject({ cat: 'hat', hat: true, rare: '시즌', lock: '12월 출석 7일 보상', cover: undefined });
    expect(avItem('w-new')).toMatchObject({ cat: 'wear', name: '새 옷', rare: '레어', price: 300 });
  });

  it('머리를 덮는 모자의 아랫선은 캔버스 px → 캐릭터 좌표(몸 상자 위 214 를 빼요)', () => {
    applyAvatarCatalog({ ...base, items: [wearable({ code: 'h-cap', slot: 'hat', hat: { cover: true, clipY: 244 } })] });
    expect(avItem('h-cap')).toMatchObject({ cover: true, clipY: 30 });
  });

  it('모르는 칸(새 앱 기능)은 건너뛰어요', () => {
    applyAvatarCatalog({ ...base, items: [wearable({ code: 'x-wing', slot: 'wing' }), wearable({ code: 'w-new' })] });
    expect(avItems().map((i) => i.id)).toEqual(['w-new']);
  });

  it('배경 효과는 fx 칸 아이템으로, 배경은 프로필 바탕색과 함께', () => {
    applyAvatarCatalog({
      ...base,
      items: [],
      effects: [stage({ code: 'fx-snow', name: '눈송이', z: 50, faceColor: null, imageUrl: 'https://cdn/fx-snow.png' })],
      backgrounds: [stage({ code: 'night', name: '서울 야경', rarity: 'EPIC', price: 400, faceColor: '#2A2148' })],
    });
    expect(avItem('fx-snow')).toMatchObject({ cat: 'fx', name: '눈송이' });
    expect(avBgs()).toEqual([{ id: 'night', name: '서울 야경', price: 400, rare: '에픽', lock: undefined, face: '#2A2148' }]);
  });

  it('서버가 판매 목록 뒤에 붙인 내 것(판매를 내린 것)도 받은 순서 그대로 목록 · 그림에 들어가요 — 합치거나 거르지 않아요', () => {
    applyAvatarCatalog({
      ...base,
      pallolos: [pallolo({ code: 'yellow', owned: true }), pallolo({ code: 'mint', imageUrl: 'https://cdn/mint.png', owned: true })],
      items: [
        wearable({ code: 'w-new', owned: false }),
        wearable({ code: 'h-old', slot: 'hat', owned: true, layers: [{ url: 'https://cdn/h-old.png', rect: FULL, z: 700, tint: null, part: null }] }),
      ],
      backgrounds: [stage({ code: 'night', owned: true, imageUrl: 'https://cdn/bg-night.png', faceColor: '#223344' })],
      effects: [stage({ code: 'fx-old', z: 50, faceColor: null, owned: true, imageUrl: 'https://cdn/fx-old.png' })],
    });
    expect(avItems().map((i) => i.id)).toEqual(['w-new', 'h-old', 'fx-old']);
    expect(avBgs().map((b) => b.id)).toEqual(['night']);
    expect(avPalloloCodes()).toEqual(['yellow', 'mint']);
    // 가진 것 = 항목별 owned (배경은 'bg:' + code) — 꾸미기 판정의 단일 출처
    expect(getOwned()).toEqual(['yellow', 'mint', 'h-old', 'fx-old', 'bg:night']);
    expect(avatarImageUrls({ ...avFresh(), body: 'mint', bg: 'night', eq: { ...avFresh().eq, hat: 'h-old', fx: 'fx-old' } })).toEqual(
      expect.arrayContaining(['https://cdn/mint.png', 'https://cdn/h-old.png', 'https://cdn/fx-old.png', 'https://cdn/bg-night.png']),
    );
  });

  it('서버 목록에 없는 코드는 찾지 않아요 — 앱이 따로 아는 아이템은 없어요', () => {
    applyAvatarCatalog({ ...base, items: [wearable({ code: 'w-new' })] });
    expect(avItem('h-beanie')).toBeUndefined();
    expect(getAvArt()['h-beanie']).toBeUndefined();
  });

  it('남의 모습은 서버 목록에서만 골라요', () => {
    applyAvatarCatalog({
      ...base,
      pallolos: [pallolo({ code: 'pink', imageUrl: 'https://cdn/pink.png' })],
      items: [wearable({ code: 'h-cap', slot: 'hat' }), wearable({ code: 'w-new' })],
      backgrounds: [stage({ code: 'night', price: 400 })],
    });
    const names = ['하나', 'Jay', '민서', '라파', '서준', '예린', 'Kenji', '다온'];
    for (const n of names) {
      const a = memberAvatar(n);
      expect(a.body).toBe('pink');
      expect(a.bg).toBe('night');
      expect([null, 'h-cap']).toContain(a.eq.hat);
      expect([null, 'w-new']).toContain(a.eq.wear);
    }
  });
});

describe('팔로로 · 미리 읽을 그림', () => {
  it('그림 있는 팔로로만 · 서버 순서, 기본은 isDefault (없으면 첫 번째)', () => {
    applyAvatarCatalog({ ...base, pallolos: [pallolo({ code: 'a' }), pallolo({ code: 'b', isDefault: true }), pallolo({ code: 'c', imageUrl: '' })] });
    expect(avPalloloCodes()).toEqual(['a', 'b']);
  });

  it('모습 하나를 그리는 서버 주소 — 몸(모르는 code 면 기본 팔로로) · 입은 레이어 · 효과 · 배경', () => {
    applyAvatarCatalog({
      ...base,
      pallolos: [pallolo({ code: 'yellow', isDefault: true, imageUrl: 'https://cdn/yellow.png' })],
      items: [wearable({ code: 'h-beanie', slot: 'hat', layers: [{ url: 'https://cdn/beanie.png', rect: FULL, z: 100, tint: null, part: null }] })],
      effects: [stage({ code: 'fx-snow', z: 50, imageUrl: 'https://cdn/fx-snow.png' })],
      backgrounds: [stage({ code: 'cream', imageUrl: 'https://cdn/bg-cream.png' })],
    });
    const a = { ...avFresh(), body: 'g-sunset', eq: { ...avFresh().eq, fx: 'fx-snow' } };
    expect(avatarImageUrls(a).sort()).toEqual(['https://cdn/beanie.png', 'https://cdn/bg-cream.png', 'https://cdn/fx-snow.png', 'https://cdn/yellow.png']);
  });
});
