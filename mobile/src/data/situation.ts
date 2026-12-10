/**
 * 상황 맵 · 장면 — 맵 목록은 data/maps (JSON 한 줄 = 맵 하나), 장면 단계 · 퀴즈 난이도는 여기.
 * 맞는 API: 16 `/library/maps` (맵 목록 · 장면 줄) · 18 `/lessons/:id` (장면 콘텐츠). 둘 다 api/learn 으로 받아요 (화면은 api/queries).
 * 새 상황 맵 = data/maps/situation-maps.json 에 한 줄 (모양은 앱에 있는 프리셋 중 고르기). 형식은 docs/frontend/map-data.md.
 * 장면 id = '맵 id-장면 번호' (예: 'travel-1') — 라이브러리 지도 · 리스닝 룸과 같은 키예요.
 */
import type { Scene, SituationMap, SoonMap } from './maps';
import { levelWords, type SceneContent } from './scene-levels';

/**
 * 장면 내용(대화문 · 문장 · 퀴즈)은 처음 쓸 때 그 맵 파일만 불러와요 — 이 파일은 홈 · 라이브러리가 앱을 켤 때 거쳐 가서,
 * 위에서 불러오면 첫 화면 전에 상황 맵 대화문 전체가 실행됐어요 (2026-12-08 · 맵별 2026-12-09)
 */
const content = () => require('./scene-content') as typeof import('./scene-content');

export type { Scene, SituationMap, SoonMap };

/** 콘텐츠까지 받은 장면 (장면 화면 · 단계 화면) */
export type SceneWithContent = Scene & { content: SceneContent };

export const sceneIdOf = (mapId: string, no: number) => `${mapId}-${no}`;
/** 장면 id('travel-2') → 퀘스트 번호 (2) · 못 읽으면 1 */
export const sceneNoOf = (id: string | undefined) => Number(id?.slice(id.lastIndexOf('-') + 1)) || 1;

/** 장면 id('travel-1') → 맵 · 장면. maps = 16 `/library/maps` 로 받은 열린 맵. 없는 id 면 null */
export function findScene(maps: SituationMap[], id: string | undefined): { map: SituationMap; scene: Scene } | null {
  if (!id) return null;
  const cut = id.lastIndexOf('-');
  const map = maps.find((m) => m.id === id.slice(0, cut));
  const scene = map?.scenes.find((s) => s.no === Number(id.slice(cut + 1)));
  return map && scene ? { map, scene } : null;
}

/* ---- 장면 단계 (프로토타입 STUDY_STEPS.situation.main · v480) ---- */
export type SceneStepId = 'mis' | 'flow' | 'bank' | 'exq' | 'talk';
export type SceneStep = { id: SceneStepId; t: string; d: string; min: number; xp: number };

export const SCENE_STEPS: SceneStep[] = [
  { id: 'mis', t: '미션 익히기', d: '미션 문장 3개 듣고 따라 말하기', min: 5, xp: 10 },
  { id: 'flow', t: '상황 롤플레이', d: '상대 말에 알맞은 대답 고르기', min: 5, xp: 15 },
  { id: 'bank', t: 'Word Bank', d: '단어 10개 · 30초 타임어택', min: 3, xp: 5 },
  { id: 'exq', t: '상황 퀴즈', d: '실제 상황 15문제', min: 6, xp: 10 },
  { id: 'talk', t: 'AI 미션 대화', d: 'AI와 대화하며 미션 3개 해내기', min: 6, xp: 15 },
];

export const isSceneStep = (x: string | undefined): x is SceneStepId => SCENE_STEPS.some((s) => s.id === x);

/** 단계 카드 · 팝업 제목 (프로토타입 stepTitle: bank 는 'Word Bank 퀴즈') */
export const stepTitle = (s: SceneStep) => (s.id === 'bank' ? 'Word Bank 퀴즈' : s.t);

/**
 * 진도 키 (끝낸 단계 · 멈춘 곳 · 포인트 'step:키'): 난이도마다 따로예요 (사용자 요청 2026-12-04).
 * 초급 = 예전 키 그대로 ('travel:1:mis' — stepKey(맵 id, 장면 번호, 단계 id) 와 같은 모양) · 중급 · 고급 = 뒤에 '@레벨' ('travel:1:mis@2').
 * 예전(난이도 없이) 남은 기록은 초급 것으로 읽혀서 옮기지 않아도 보여요. 장면 도장 = sceneKey(장면 id) 는 난이도와 상관없이 하나 (state/progress)
 */
export const sceneStepKey = (sceneId: string, step: SceneStepId, lv: QuizLevel) => {
  const cut = sceneId.lastIndexOf('-');
  const t = tierOf(lv).lv;
  return `${sceneId.slice(0, cut)}:${sceneId.slice(cut + 1)}:${step}${t === DEFAULT_TIER_LV ? '' : `@${t}`}`;
};
/** 그 난이도에서 끝낸 단계 (SCENE_STEPS 순서 · isDone 은 state/progress 것을 넘겨요 — data 는 state 를 모르게) */
export const sceneTierSteps = (sceneId: string, lv: QuizLevel, isDone: (key: string) => boolean) => SCENE_STEPS.map((s) => isDone(sceneStepKey(sceneId, s.id, lv)));

/* ---- 난이도: 하 · 중 · 상 ---- */
/** 문장 · 퀴즈 레벨 (콘텐츠는 0~4 다섯 칸이 있어요 — 화면에서는 하 · 중 · 상 세 칸만 써요) */
export type QuizLevel = 0 | 1 | 2 | 3 | 4;
/** t = 하 · 중 · 상 (화면에는 막대 1~3칸 + name 쉬움 · 보통 · 어려움) */
export type SceneTier = { t: '하' | '중' | '상'; name: '초급' | '중급' | '고급'; lv: QuizLevel; d: string };

/**
 * 장면 난이도 세 칸. 라이브러리 장면 카드 · 장면 화면 미션 칸에서 골라요 (레벨 고르기 화면은 없어요).
 * lv = 미션 문장 · 롤플레이 대답 · 상황 퀴즈 방식에 쓰는 콘텐츠 레벨.
 */
export const SCENE_TIERS: SceneTier[] = [
  { t: '하', name: '초급', lv: 1, d: '한국어 뜻을 보고 알맞은 표현을 골라요' },
  { t: '중', name: '중급', lv: 2, d: '상황을 읽고 할 말을 골라요 · 빈칸 채우기' },
  { t: '상', name: '고급', lv: 3, d: '뜻 없이 상대의 말에 대답해요' },
];
export const DEFAULT_TIER_LV: QuizLevel = 1;

/** 레벨 → 난이도 칸 (예전에 고른 0 · 4 는 가까운 칸으로) */
export const tierOf = (lv: QuizLevel): SceneTier => SCENE_TIERS.find((x) => x.lv === lv) ?? (lv < SCENE_TIERS[0].lv ? SCENE_TIERS[0] : SCENE_TIERS[SCENE_TIERS.length - 1]);

/**
 * 리스닝 룸 문장 (프로토타입 lrItemsOf: 표현 예문 + 롤플레이 대사).
 * lv 를 주면 맨 앞에 그 난이도의 미션 문장 3개 — 퀘스트 화면 '이 퀘스트 미션'에서 고른 난이도 문장을 미리 들어요
 */
export function sceneListenItems(scene: Scene, c: SceneContent | null | undefined, lv?: QuizLevel) {
  if (!c) return [];
  const mis = lv == null ? [] : c.flow.mis.flatMap((m) => (m.lv[lv] ? [{ en: m.lv[lv], ko: m.kos[lv] ?? m.ko, tag: `${scene.title} 미션` }] : []));
  // KEY 표현도 고른 난이도의 것 (초급 쉬운 표현 · 고급 원어민 표현)
  const expr = lv == null ? c.expr : levelWords(c, lv).expr;
  // 표현 뜻(ko)은 짧은 표현의 뜻이라 긴 예문(ex)과 안 맞아요 — 리스닝 룸은 표현 그대로 읽고 그 뜻을 보여요 (점검 2026-12-11)
  return [...mis, ...expr.map(([en, ko]) => ({ en, ko, tag: `${scene.title} 표현` })), ...c.rp.lines.map(([en, ko]) => ({ en, ko, tag: `${scene.title} 대화`, who: c.flow.who }))];
}

/**
 * 리스닝 룸이 쓰는 장면 문장 — 24 `/lessons/:id/listen-items` 를 옮기기 전까지 앱에 든 콘텐츠를 바로 읽어요.
 * 장면 화면 · 단계 화면은 이걸 쓰지 않고 18 `/lessons/:id` 로 받아요.
 */
export const localSceneListenItems = (scene: Scene, lv?: QuizLevel) => sceneListenItems(scene, scene.contentId ? content().sceneContent(scene.contentId) : null, lv);
