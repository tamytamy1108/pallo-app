import type { CatalogWearable } from '@/api/onboarding';
import { avFresh } from '@/data/my';
import { applyAvatarCatalog, resetAvatarCatalog } from '@/state/av-catalog';
import { getMyAvatar } from '@/state/avatar';
import { getMe, updateMe } from '@/state/me';

import { fromLook, INSUFFICIENT_SPARKS, PRICE_CHANGED, saveAvatar, toLook } from '../avatar';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));


/** 서버 카탈로그의 모자 (이름 · 가격의 단일 출처는 서버 — 앱엔 목록이 없어요) */
const hat = (code: string, name: string, price: number): CatalogWearable => ({
  code,
  slot: 'hat',
  name,
  rarity: 'RARE',
  acquisition: 'SHOP',
  price,
  rewardLabel: null,
  version: 1,
  layers: [{ url: `https://cdn/${code}.png`, rect: [0, 0, 1, 1], z: 700, tint: null, part: null }],
  hat: { cover: false, clipY: null },
  flipUrl: null,
});

beforeEach(() =>
  applyAvatarCatalog({
    formatVersion: 1,
    canvas: { width: 680, height: 580 },
    bodyBox: { x: 35, y: 214, width: 520, height: 332 },
    pallolos: [],
    items: [hat('h-witch', '마녀 모자', 500), hat('h-grad', '학사모', 400)],
  }),
);
afterEach(resetAvatarCatalog);

describe('꾸미기 API (가짜 서버)', () => {
  it('서버 모양으로 바꿨다가 되돌려도 같아요', () => {
    const a = avFresh();
    expect(fromLook(toLook(a))).toEqual(a);
  });

  it('스파크가 모자라면 insufficient_sparks 로 거절하고 아무것도 빼지 않아요', async () => {
    updateMe({ sparks: 100 });
    const d = { ...avFresh(), eq: { ...avFresh().eq, hat: 'h-witch' } };
    await expect(saveAvatar(d, 500)).rejects.toMatchObject({ code: INSUFFICIENT_SPARKS, message: '스파크가 400개 모자라요' });
    expect(getMe().sparks).toBe(100);
  });

  it('사면 스파크를 빼고 산 것 이름을 돌려주고 저장해요', async () => {
    updateMe({ sparks: 1250 });
    const d = { ...avFresh(), eq: { ...avFresh().eq, hat: 'h-witch' } };
    await expect(saveAvatar(d, 500)).resolves.toEqual({ spent: 500, bought: ['마녀 모자'], sparks: 750 });
    expect(getMe().sparks).toBe(750);
    expect(getMyAvatar().eq.hat).toBe('h-witch');
  });

  it('보여 준 합계보다 비싸면 price_changed 로 거절하고 아무것도 빼지 않아요', async () => {
    updateMe({ sparks: 1250 });
    const d = { ...avFresh(), eq: { ...avFresh().eq, hat: 'h-grad' } };
    await expect(saveAvatar(d, 399)).rejects.toMatchObject({ code: PRICE_CHANGED });
    expect(getMe().sparks).toBe(1250);
  });

  it('살 게 없으면 빼지 않고 저장해요', async () => {
    updateMe({ sparks: 1250 });
    await expect(saveAvatar({ ...avFresh(), say: '안녕' }, 0)).resolves.toEqual({ spent: 0, bought: [], sparks: 1250 });
    expect(getMyAvatar().say).toBe('안녕');
  });
});
