/**
 * 상황 맵 장면 콘텐츠를 맵 하나씩 불러와요 — sceneContent('travel-1') 은 travel 맵 파일만 실행해요.
 * 예전엔 장면 하나를 열어도 영어 · 일본어 64장면(약 1.4MB)이 다 실행됐어요 (2026-12-09).
 * 새 장면 파일 = 아래 FILES 에 한 줄 + 그 맵 MAPS 줄에 넣기 (빠뜨리면 data/__tests__/scene-content-lazy 가 잡아요).
 * 전체 표(SCENE_CONTENT)는 테스트 · 스크립트용으로 situation-content 에 그대로 있어요.
 */
import type { SceneContent, SceneLevels } from './scene-levels';

type Scenes = Record<string, SceneContent>;
type Levels = Record<string, SceneLevels>;

/** 장면 파일 — 이 순서가 예전 SCENE_CONTENT 순서예요 (처음 5장면 → 맵별 파일 · 테스트 이름 · 스크립트 출력이 그대로) */
const FILES = {
  baseTravel: () => (require('./scenes/base-travel') as typeof import('./scenes/base-travel')).BASE_TRAVEL_SCENES,
  baseBiz: () => (require('./scenes/base-biz') as typeof import('./scenes/base-biz')).BASE_BIZ_SCENES,
  baseCafe: () => (require('./scenes/base-cafe') as typeof import('./scenes/base-cafe')).BASE_CAFE_SCENES,
  travelA: () => (require('./scenes/travel-a') as typeof import('./scenes/travel-a')).TRAVEL_A_SCENES,
  travelB: () => (require('./scenes/travel-b') as typeof import('./scenes/travel-b')).TRAVEL_B_SCENES,
  biz: () => (require('./scenes/biz') as typeof import('./scenes/biz')).BIZ_SCENES,
  bizB: () => (require('./scenes/biz-b') as typeof import('./scenes/biz-b')).BIZ_B_SCENES,
  cafe: () => (require('./scenes/cafe') as typeof import('./scenes/cafe')).CAFE_SCENES,
  cafeB: () => (require('./scenes/cafe-b') as typeof import('./scenes/cafe-b')).CAFE_B_SCENES,
  campusA: () => (require('./scenes/campus-a') as typeof import('./scenes/campus-a')).CAMPUS_A_SCENES,
  campusB: () => (require('./scenes/campus-b') as typeof import('./scenes/campus-b')).CAMPUS_B_SCENES,
  campusC: () => (require('./scenes/campus-c') as typeof import('./scenes/campus-c')).CAMPUS_C_SCENES,
  jaTravelA: () => (require('./scenes/ja-travel-a') as typeof import('./scenes/ja-travel-a')).JA_TRAVEL_A_SCENES,
  jaTravelB: () => (require('./scenes/ja-travel-b') as typeof import('./scenes/ja-travel-b')).JA_TRAVEL_B_SCENES,
  jaBiz: () => (require('./scenes/ja-biz') as typeof import('./scenes/ja-biz')).JA_BIZ_SCENES,
  jaBizB: () => (require('./scenes/ja-biz-b') as typeof import('./scenes/ja-biz-b')).JA_BIZ_B_SCENES,
  jaCafe: () => (require('./scenes/ja-cafe') as typeof import('./scenes/ja-cafe')).JA_CAFE_SCENES,
  jaCafeB: () => (require('./scenes/ja-cafe-b') as typeof import('./scenes/ja-cafe-b')).JA_CAFE_B_SCENES,
  jaCampus: () => (require('./scenes/ja-campus') as typeof import('./scenes/ja-campus')).JA_CAMPUS_SCENES,
  jaCampusB: () => (require('./scenes/ja-campus-b') as typeof import('./scenes/ja-campus-b')).JA_CAMPUS_B_SCENES,
} satisfies Record<string, () => Scenes>;

/** 맵 id → 그 맵 장면 파일들 + 난이도별 표현 · 단어 (data/scenes-lv) */
const MAPS: Record<string, { files: (keyof typeof FILES)[]; lv: () => Levels }> = {
  travel: { files: ['baseTravel', 'travelA', 'travelB'], lv: () => (require('./scenes-lv/travel') as typeof import('./scenes-lv/travel')).TRAVEL_LV },
  biz: { files: ['baseBiz', 'biz', 'bizB'], lv: () => (require('./scenes-lv/biz') as typeof import('./scenes-lv/biz')).BIZ_LV },
  cafe: { files: ['baseCafe', 'cafe', 'cafeB'], lv: () => (require('./scenes-lv/cafe') as typeof import('./scenes-lv/cafe')).CAFE_LV },
  campus: { files: ['campusA', 'campusB', 'campusC'], lv: () => (require('./scenes-lv/campus') as typeof import('./scenes-lv/campus')).CAMPUS_LV },
  'ja-travel': { files: ['jaTravelA', 'jaTravelB'], lv: () => (require('./scenes-lv/ja-travel') as typeof import('./scenes-lv/ja-travel')).JA_TRAVEL_LV },
  'ja-biz': { files: ['jaBiz', 'jaBizB'], lv: () => (require('./scenes-lv/ja-biz') as typeof import('./scenes-lv/ja-biz')).JA_BIZ_LV },
  'ja-cafe': { files: ['jaCafe', 'jaCafeB'], lv: () => (require('./scenes-lv/ja-cafe') as typeof import('./scenes-lv/ja-cafe')).JA_CAFE_LV },
  'ja-campus': { files: ['jaCampus', 'jaCampusB'], lv: () => (require('./scenes-lv/ja-campus') as typeof import('./scenes-lv/ja-campus')).JA_CAMPUS_LV },
};

/** 장면 id = '맵 id-장면 번호' (travel-1 · ja-cafe-3) */
const mapIdOf = (sceneId: string) => sceneId.replace(/-\d+$/, '');

const loaded: Record<string, Scenes> = {};

function loadMap(mapId: string): Scenes | undefined {
  const cached = loaded[mapId];
  if (cached) return cached;
  const m = MAPS[mapId];
  if (!m) return undefined;
  const lvs = m.lv();
  const scenes: Scenes = {};
  for (const f of m.files) for (const [id, c] of Object.entries(FILES[f]())) scenes[id] = lvs[id] ? { ...c, lvs: lvs[id] } : c;
  return (loaded[mapId] = scenes);
}

/** 장면 콘텐츠 하나 (처음 부르면 그 맵 파일만 실행). 없는 id 면 undefined */
export const sceneContent = (sceneId: string): SceneContent | undefined => loadMap(mapIdOf(sceneId))?.[sceneId];

/** 이미 불러온 맵의 장면만 (안 불러왔으면 undefined · 새로 실행하지 않아요) */
export const loadedSceneContent = (sceneId: string): SceneContent | undefined => loaded[mapIdOf(sceneId)]?.[sceneId];

/** 장면 전부 (맵을 다 실행해요 — 테스트 · 스크립트 · situation-content 의 SCENE_CONTENT 용) */
export const allSceneContent = (): Scenes =>
  Object.fromEntries((Object.keys(FILES) as (keyof typeof FILES)[]).flatMap((f) => Object.keys(FILES[f]())).map((id) => [id, sceneContent(id) as SceneContent]));
