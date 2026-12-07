/**
 * 꾸미기 카탈로그 — 서버 에셋 카탈로그(GET /asset-catalog, app-hub '에셋 관리'에서 올린 것)의 팔로로(몸) · 캐릭터 아이템 · 배경 · 배경 효과.
 * 단일 출처는 서버(전산에 등록한 것)예요. 앱에는 아이템 · 배경 목록도, 그림 번들도 없어요 —
 * 목록(판매 중 → 내가 가진 것 중 판매를 내린 것 · 화면 순서 · 가격 · 등급 · 잠김 · 가졌는지 — 서버가 정한 그대로)과 그림(레이어 주소 · 자리 · z · 칠할 색)을 모두 서버가 줘요.
 * 아직 못 받았거나 서버가 비어 있으면(가짜 서버 포함) 빈 목록이고, 그림이 없는 것은 그리지 않아요.
 * 저장한 모습 · 가진 것은 코드로 기억해요.
 * 맞는 API: GET /asset-catalog (api/onboarding.ts fetchAssetCatalog). 동기화는 api/use-avatar-catalog.ts.
 */
import type { AssetCatalog, CatalogRarity, CatalogStageItem, CatalogWearable } from '@/api/onboarding';
import type { Avatar, AvBg, AvCat, AvItem, AvRare } from '@/data/my';
import { createStore } from '@/lib/store';

/** 서버가 canvas · bodyBox 를 안 보낼 때 (설계 문서 4장과 같은 값) */
const CANVAS0 = { width: 680, height: 580 };
const BODY_BOX0 = { x: 35, y: 214, width: 520, height: 332 };

/** 서버 팔로로 그림: 캔버스 한 장 주소 + 조명 색 */
export type PalloloArt = { imageUrl: string; tint: string };
/** 캔버스 그림을 몸 상자 기준으로 놓을 자리 (몸 상자 폭 · 높이에 대한 비율: 왼쪽 · 위 · 폭 · 높이) */
export type CanvasRect = readonly [number, number, number, number];

/** 서버 그림 한 장: 주소 · 몸 상자(520 × 332) 기준 비율 자리 · 겹침 순서 · 칠할 색 · 헤어 앞뒤 */
export type AvArtLayer = {
  url: string;
  rect: readonly [number, number, number, number];
  z: number;
  tint: 'hair' | 'body' | null;
  part: 'back' | 'front' | null;
};

type CatalogState = {
  /** 캐릭터 아이템 + 배경 효과(fx 칸) — 서버 목록 순서 */
  items: AvItem[];
  bgs: AvBg[];
  /** 아이템 코드 → 서버 그림 레이어 */
  art: Record<string, AvArtLayer[]>;
  /** 무대 그림(무대 전체에 늘여 그려요) — 배경은 'bg:' + id, 효과는 id */
  stage: Record<string, string>;
  /** 팔로로 code → 서버 그림 (그림 주소가 있는 것만) */
  pallolos: Record<string, PalloloArt>;
  /** 서버가 기본으로 정한 팔로로 (없으면 첫 번째) — 모르는 몸 code 는 이 그림으로 그려요 */
  defaultPallolo: string | null;
  /** 캔버스 그림을 몸 상자 위에 놓을 자리 */
  canvasRect: CanvasRect;
  /** 내가 가진 것 키 (서버 항목별 owned) — 아이템 · 효과 code, 몸 code, 'bg:' + 배경 code */
  owned: string[];
};

const rectOf = (canvas: { width: number; height: number }, box: { x: number; y: number; width: number; height: number }): CanvasRect => [
  -box.x / box.width,
  -box.y / box.height,
  canvas.width / box.width,
  canvas.height / box.height,
];
const EMPTY: CatalogState = { items: [], bgs: [], art: {}, stage: {}, pallolos: {}, defaultPallolo: null, canvasRect: rectOf(CANVAS0, BODY_BOX0), owned: [] };
const store = createStore<CatalogState>(EMPTY);

const RARE: Record<CatalogRarity, AvRare> = { BASIC: '기본', COMMON: '일반', RARE: '레어', EPIC: '에픽', SEASON: '시즌', PRO: '프로' };
const SLOTS: readonly AvCat[] = ['hair', 'eye', 'hat', 'face', 'wear', 'mitt', 'shoe', 'hand', 'acc'];
/** 배경을 모를 때 프로필 동그라미 바탕색 */
export const FACE0 = '#FBF6EA';

/** 보상으로만 받는 것은 잠김 이유(보상 조건)를 달아요 */
const lockOf = (x: { acquisition: 'SHOP' | 'REWARD'; rewardLabel: string | null }) =>
  x.acquisition === 'REWARD' ? (x.rewardLabel ?? '보상으로 받아요') : undefined;

function toItem(w: CatalogWearable, bodyBoxY: number): AvItem | null {
  const cat = SLOTS.find((s) => s === w.slot);
  if (!cat) return null; // 모르는 칸(새 앱 기능)은 건너뛰어요
  return {
    id: w.code,
    cat,
    name: w.name,
    price: w.price,
    rare: RARE[w.rarity] ?? '일반',
    lock: lockOf(w),
    hat: cat === 'hat' || undefined,
    hair: cat === 'hair' || undefined,
    cover: w.hat?.cover || undefined,
    // 서버 아랫선은 캔버스 px — 캐릭터(몸 상자) 좌표로 옮겨요
    clipY: w.hat?.cover && w.hat.clipY != null ? w.hat.clipY - bodyBoxY : undefined,
  };
}

const toFx = (e: CatalogStageItem): AvItem => ({ id: e.code, cat: 'fx', name: e.name, price: e.price, rare: RARE[e.rarity] ?? '일반', lock: lockOf(e) });
const toBg = (b: CatalogStageItem): AvBg => ({ id: b.code, name: b.name, price: b.price, rare: RARE[b.rarity] ?? '일반', lock: lockOf(b), face: b.faceColor ?? FACE0 });

/**
 * 서버 카탈로그를 넣어요. 목록이 없는 칸(가짜 서버 · 옛 서버)은 빈 목록이에요.
 * 배경 효과는 아이템 목록(fx 칸)에 같이 들어가요. 팔로로는 그림 주소가 있는 것만 넣어요.
 * 서버가 보낸 순서 그대로예요 — 합치거나 거르지 않아요(내가 가진 것을 남기는 판단은 서버).
 */
export function applyAvatarCatalog(c: AssetCatalog) {
  const bodyBox = c.bodyBox ?? BODY_BOX0;
  const pallolos: Record<string, PalloloArt> = {};
  for (const p of c.pallolos ?? []) if (p.imageUrl) pallolos[p.code] = { imageUrl: p.imageUrl, tint: p.tint };
  const drawn = (c.pallolos ?? []).filter((p) => pallolos[p.code]);
  const defaultPallolo = (drawn.find((p) => p.isDefault) ?? drawn[0])?.code ?? null;
  const art: Record<string, AvArtLayer[]> = {};
  const stage: Record<string, string> = {};
  const items: AvItem[] = [];
  for (const w of c.items ?? []) {
    const it = toItem(w, bodyBox.y);
    if (!it) continue;
    items.push(it);
    art[w.code] = w.layers.map((l) => ({ url: l.url, rect: [l.rect[0], l.rect[1], l.rect[2], l.rect[3]], z: l.z, tint: l.tint, part: l.part }));
  }
  for (const e of c.effects ?? []) {
    items.push(toFx(e));
    stage[e.code] = e.imageUrl;
  }
  const bgs = (c.backgrounds ?? []).map(toBg);
  for (const b of c.backgrounds ?? []) stage['bg:' + b.code] = b.imageUrl;
  const owned = [
    ...(c.pallolos ?? []).filter((p) => p.owned).map((p) => p.code),
    ...(c.items ?? []).filter((w) => w.owned).map((w) => w.code),
    ...(c.effects ?? []).filter((e) => e.owned).map((e) => e.code),
    ...(c.backgrounds ?? []).filter((b) => b.owned).map((b) => 'bg:' + b.code),
  ];
  store.set({ items, bgs, art, stage, pallolos, defaultPallolo, canvasRect: rectOf(c.canvas ?? CANVAS0, bodyBox), owned });
}

/** 꾸미기 아이템 전체 (서버 목록) — 화면 · 훅 안에서는 useAvItems */
export const avItems = (): readonly AvItem[] => store.get().items;
export const avBgs = (): readonly AvBg[] => store.get().bgs;
/** 그림이 있는 팔로로 code (서버 목록 순서) */
export const avPalloloCodes = (): readonly string[] => Object.keys(store.get().pallolos);

const indexCache = new WeakMap<readonly AvItem[], Record<string, AvItem>>();
const indexOf = (list: readonly AvItem[]) => {
  let m = indexCache.get(list);
  if (!m) {
    m = Object.fromEntries(list.map((i) => [i.id, i]));
    indexCache.set(list, m);
  }
  return m;
};

/** 코드로 아이템 찾기 — 서버 목록에 없으면(숨김 · 판매 끝 · 모르는 코드) undefined 라 그리지 않아요 */
export const avItem = (id: string): AvItem | undefined => indexOf(avItems())[id];

export const useAvItems = (): readonly AvItem[] => store.useStore((s) => s.items);
export const useAvBgs = (): readonly AvBg[] => store.useStore((s) => s.bgs);

/** 그리는 쪽(components/character/avatar.tsx)이 쓰는 서버 그림 — 바뀌면 다시 그려요 */
export const useAvArt = () => store.useStore((s) => s.art);
export const getAvArt = () => store.get().art;
export const useStageArt = () => store.useStore((s) => s.stage);
/** 팔로로 code 의 서버 그림 — 모르는 code 면 서버 기본 팔로로 그림 (그것도 없으면 undefined · 몸을 안 그려요) */
export const usePalloloArt = (code: string): PalloloArt | undefined =>
  store.useStore((s) => s.pallolos[code] ?? (s.defaultPallolo ? s.pallolos[s.defaultPallolo] : undefined));
export const useCanvasRect = () => store.useStore((s) => s.canvasRect);

/**
 * 내가 가진 것 — 서버 카탈로그 항목별 owned 가 단일 출처예요(GET /me/avatar 에는 없어요). 꾸미기의 가격 · 잠김 · 새 아이템 합계가 이걸로 판정해요.
 * 산 뒤에는 저장 훅이 카탈로그를 다시 받아 맞춰요(api/use-my-avatar useSaveAvatar).
 */
export const useOwned = (): readonly string[] => store.useStore((s) => s.owned);
export const getOwned = (): readonly string[] => store.get().owned;

/** 이 모습을 그리는 서버 그림 주소 (몸 · 입은 것 레이어 · 배경 · 효과) — 미리 읽기용 */
export function avatarImageUrls(a: Avatar): string[] {
  const s = store.get();
  const body = s.pallolos[a.body] ?? (s.defaultPallolo ? s.pallolos[s.defaultPallolo] : undefined);
  const worn = Object.values(a.eq).filter((x): x is string => !!x);
  return [body?.imageUrl, ...worn.flatMap((id) => (s.art[id] ?? []).map((l) => l.url)), ...worn.map((id) => s.stage[id]), s.stage['bg:' + a.bg]].filter((u): u is string => !!u);
}

/** 카탈로그의 그림 주소 전체 — 캐릭터(몸 · 레이어)와 무대(배경 · 효과)를 나눠서 */
export function catalogImageUrls(): { character: string[]; stage: string[] } {
  const s = store.get();
  return {
    character: [...Object.values(s.pallolos).map((p) => p.imageUrl), ...Object.values(s.art).flatMap((ls) => ls.map((l) => l.url))],
    stage: Object.values(s.stage),
  };
}

/** 테스트 · 로그아웃: 빈 카탈로그로 되돌려요 */
export const resetAvatarCatalog = () => store.set(EMPTY);

/** 서버 팔로로 그림 목록이 바뀔 때마다 (새 카탈로그를 받았거나 초기화) — 끊을 때 쓰는 함수를 돌려줘요 */
export function onPalloloArtChange(fn: () => void) {
  let last = store.get().pallolos;
  return store.subscribe(() => {
    const next = store.get().pallolos;
    if (next === last) return;
    last = next;
    fn();
  });
}
