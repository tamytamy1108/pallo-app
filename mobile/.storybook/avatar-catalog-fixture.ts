/**
 * 스토리북 예시 꾸미기 카탈로그 — 서버 GET /asset-catalog 응답과 같은 모양이에요.
 * 앱에는 꾸미기 목록 · 그림이 없어서(단일 출처 = app-hub '에셋 관리'에 등록한 서버 카탈로그), 스토리는 이 값을 서버 응답처럼 넣어 그려요.
 * 기본은 '등록된 카탈로그'(이 값), `parameters.avatarCatalog: 'empty'` 면 '아무것도 등록 안 됨'(가짜 서버와 같아요) — preview.tsx.
 *
 * 그림 · 자리 · 이름 · 가격은 꾸미기 원본 도구(scripts/av-art: geo.json · assets/characters/av)의 예시 값이고,
 * 배경 · 배경 효과는 콘솔 업로드용 900 × 660 파일(docs/frontend/stage-art)이에요. 둘 다 앱 번들에는 안 들어가요.
 * 예시 카탈로그는 캔버스 = 몸 상자(520 × 332)라 레이어 자리가 원본 자리 그대로예요.
 */
import type { AssetCatalog, CatalogRarity, CatalogStageItem, CatalogWearable, Pallolo } from '@/api/onboarding';

import geo from '../scripts/av-art/geo.json';

type Rect = [number, number, number, number];
type GeoItem = { k: 'box' | 'stage' | 'none'; r?: Rect; hair?: boolean; back?: Rect; front?: Rect };
type MetaItem = { id: string; cat: string; name: string; price: number; rare: string; lock?: string; layer: string; cover?: boolean; clipY?: number };
type MetaBg = { id: string; name: string; price: number; rare: string; lock?: string; face: string };

const ITEMS = geo.items as Record<string, GeoItem>;
const META = geo.meta as MetaItem[];
const BG_META = geo.bgMeta as MetaBg[];

// vite 가 이 모양의 주소를 파일 주소로 바꿔 줘요 (스토리북 전용)
const avPng = (name: string) => new URL(`../assets/characters/av/${name}.png`, import.meta.url).href;
const bgPng = (code: string) => new URL(`../../docs/frontend/stage-art/backgrounds/${code}.png`, import.meta.url).href;
const fxPng = (code: string) => new URL(`../../docs/frontend/stage-art/effects/${code}.png`, import.meta.url).href;

const RARITY: Record<string, CatalogRarity> = { 기본: 'BASIC', 일반: 'COMMON', 레어: 'RARE', 에픽: 'EPIC', 시즌: 'SEASON', 프로: 'PRO' };
/** 원본 도구의 겹침 자리 → 서버 z (CharacterLayer: 뒤 100 · 칠한 옷 300 · 눈 400 · 앞머리 600 · 앞 700) */
const Z: Record<string, number> = { back: 100, paint: 300, eye: 400, front: 700 };

const sale = (m: { id: string; name: string; price: number; rare: string; lock?: string }) => ({
  code: m.id,
  name: m.name,
  rarity: RARITY[m.rare] ?? 'COMMON',
  acquisition: m.lock ? ('REWARD' as const) : ('SHOP' as const),
  price: m.lock ? 0 : m.price,
  rewardLabel: m.lock ?? null,
  version: 1,
});

function wearable(m: MetaItem): CatalogWearable | null {
  const g = ITEMS[m.id];
  if (!g || g.k !== 'box') return null; // 그림 없는 것(눈꺼풀만 있는 눈) · 무대 효과는 빼요
  const layers: CatalogWearable['layers'] =
    g.hair && g.back
      ? [
          { url: avPng(m.id), rect: g.back, z: 100, tint: null, part: 'back' },
          { url: avPng(`${m.id}-fill`), rect: g.back, z: 100, tint: 'hair', part: 'back' },
          ...(g.front
            ? [
                { url: avPng(`${m.id}-front`), rect: g.front, z: 600, tint: null, part: 'front' as const },
                { url: avPng(`${m.id}-front-fill`), rect: g.front, z: 600, tint: 'hair' as const, part: 'front' as const },
              ]
            : []),
        ]
      : g.r
        ? [{ url: avPng(m.id), rect: g.r, z: Z[m.layer] ?? 700, tint: null, part: null }]
        : [];
  if (!layers.length) return null;
  return { ...sale(m), slot: m.cat, layers, hat: m.cat === 'hat' ? { cover: !!m.cover, clipY: m.cover ? (m.clipY ?? null) : null } : null, flipUrl: null };
}

const effect = (m: MetaItem): CatalogStageItem => ({ ...sale(m), z: 50, faceColor: null, imageUrl: fxPng(m.id) });
const background = (b: MetaBg): CatalogStageItem => ({ ...sale(b), z: 0, faceColor: b.face, imageUrl: bgPng(b.id) });

/** 예시 팔로로 — 조명 색은 깜빡임 눈꺼풀 빛깔로 써요 */
const PALLOLOS: Pallolo[] = [
  ['yellow', '노랑', '#FFE200'],
  ['purple', '보라', '#493087'],
  ['purple-lash', '보라 속눈썹', '#493087'],
  ['pink', '핑크', '#F28CB1'],
  ['sky', '하늘', '#7FA7E8'],
  ['green', '초록', '#5CBF8A'],
  ['coral', '코랄', '#FF7A59'],
].map(([code, name, tint]) => ({ code, name, tint, isDefault: code === 'yellow', version: 1, imageUrl: avPng(`body-${code}`) }));

/** 등록된 카탈로그 (예시) */
export const STORY_AVATAR_CATALOG: AssetCatalog = {
  formatVersion: 1,
  canvas: { width: 520, height: 332 },
  bodyBox: { x: 0, y: 0, width: 520, height: 332 },
  pallolos: PALLOLOS,
  stage: { width: 900, height: 660 },
  backgrounds: BG_META.map(background),
  effects: META.filter((m) => m.cat === 'fx').map(effect),
  items: META.filter((m) => m.cat !== 'fx')
    .map(wearable)
    .filter((w): w is CatalogWearable => !!w),
};

/** 아무것도 등록 안 된 카탈로그 (가짜 서버 응답과 같은 모양 · 그림 있는 팔로로도 없음) */
export const EMPTY_AVATAR_CATALOG: AssetCatalog = {
  formatVersion: 1,
  canvas: { width: 680, height: 580 },
  bodyBox: { x: 35, y: 214, width: 520, height: 332 },
  pallolos: [],
};
