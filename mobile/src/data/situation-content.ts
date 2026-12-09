/**
 * 상황 맵 장면 콘텐츠 전체 표 — 테스트 · 스크립트(scripts/en-opt-ko-missing · gen-ja-gloss)가 64장면을 한 번에 읽을 때 써요.
 * 앱 화면은 이 파일을 불러오지 않아요: 장면 하나는 data/scene-content 의 sceneContent(id) (그 맵 파일만 실행),
 * 타입 · levelWords 는 data/scene-levels (데이터 없음). 여기를 부르면 영어 · 일본어 장면(약 1.4MB)이 다 실행돼요 (2026-12-09).
 * 키 = 맵 데이터의 contentId ('travel-1' = 맵 id-장면 번호). 장면 파일: data/scenes (처음 5장면은 scenes/base-*) · 난이도별 표현 · 단어: data/scenes-lv.
 * 새 장면 = data/scenes 파일에 한 덩어리 + data/maps/situation-maps.json 의 장면 줄 하나 (새 파일이면 data/scene-content 에도 한 줄).
 */
import { allSceneContent } from './scene-content';
import type { SceneContent } from './scene-levels';

export * from './scene-levels';

export const SCENE_CONTENT: Record<string, SceneContent> = allSceneContent();
