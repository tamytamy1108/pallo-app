/**
 * 맵 모양 프리셋 — 앱과 함께 나가는 3D 섬 모양 (scenes.js 의 BUILD).
 * 관리자 웹은 이 키 중 하나를 고르기만 해요. 새 모양 = 여기 한 줄 + scenes.js 에 BUILD 하나 + 앱 업데이트.
 * three.js 를 불러오지 않는 가벼운 파일이라 데이터 쪽(@/data/maps)에서도 읽어요.
 */

export type MapPreset = {
  /** scenes.js 의 BUILD 이름 */
  build: string;
  /** 정류장(장면) 자리 수 — 이보다 많은 장면은 지도에 못 올려요 */
  stops: number;
};

export const MAP_PRESETS = {
  'island-travel': { build: 'travel', stops: 8 },
  'island-biz': { build: 'biz', stops: 8 },
  'island-cafe': { build: 'cafe', stops: 8 },
  'island-campus': { build: 'campus', stops: 8 },
  /** 일본어 상황 맵: 같은 섬 · 같은 정류장에 일본 분위기 (벚꽃 · 도리이 · 등롱 · 일본어 간판) */
  'island-travel-ja': { build: 'travel-ja', stops: 8 },
  'island-biz-ja': { build: 'biz-ja', stops: 8 },
  'island-cafe-ja': { build: 'cafe-ja', stops: 8 },
  'island-campus-ja': { build: 'campus-ja', stops: 8 },
  /** 스터디 맵 (교재 책장 섬) — 상황 맵에는 쓰지 않아요 */
  'island-study': { build: 'study2', stops: 5 },
  /** 일본어 스터디 맵 (일본 도시 섬 · 오키나와 → 홋카이도, Lv.0(0 · 0.5) · 1 · 2 · 3 · 4) — 상황 맵에는 쓰지 않아요 */
  'island-study-ja': { build: 'japan', stops: 5 },
} as const satisfies Record<string, MapPreset>;

export type MapPresetKey = keyof typeof MAP_PRESETS;

/** 스터디 맵(교재 섬)인 BUILD — 이름표 · 아래 카드가 '교재 보기'예요 */
export const STUDY_BUILDS: readonly string[] = [MAP_PRESETS['island-study'].build, MAP_PRESETS['island-study-ja'].build];

/** 섬 이름 'Lv.0.5 …' → 'Lv.0.5' (일본어는 0.5 레벨이 있어서 섬 순서 번호와 달라요) */
export const lvOf = (name: string, i: number) => /^Lv\.[\d.]+/.exec(name)?.[0] ?? `Lv.${i}`;

/** 섬 카드 윗줄: 이름에 이미 'Lv.2' 가 있으면 진도만 ('Lv.2 REAL' 위에 'Lv.2 · 0/20과' 처럼 두 번 안 나오게) */
export const lvKicker = (name: string, i: number, sub: string) => (/^Lv\.[\d.]+/.test(name) ? sub : `${lvOf(name, i)} · ${sub}`);

export const isMapPreset = (key: string): key is MapPresetKey => Object.hasOwn(MAP_PRESETS, key);
