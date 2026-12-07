/** scenes.js (프로토타입 3D 코드를 옮긴 JS) 의 타입 */
import type { Host, Stage } from './stage';

/** 스터디 맵: [이름, 진도, 상태] · 상황 맵: [장면 이름, 아이콘, 상태] (+ sel = 고른 섬) */
export type WorldRow = [string, string, string];
export type WorldSC = WorldRow[] & { sel?: number };

/** firstDraw = false 면 만들기만 하고 첫 그림은 부르는 쪽이 (stage.prepSteps → draw) */
export function mountWorld(host: Host, id: string, SC: WorldSC, onOpen: (no: number) => void, firstDraw?: boolean): Stage;
export const BUILD: Record<string, unknown>;
/** 장면 아이콘 SVG 경로 (24×24) — 2D 지도도 같이 써요 */
export const ICO: Record<string, string>;
/** 구름 바다 안개 판 그림 (캔버스 대신 픽셀 · 아이폰 사파리 무지개 노이즈 방지) */
export function fogDiscTex(): import('three').DataTexture;
