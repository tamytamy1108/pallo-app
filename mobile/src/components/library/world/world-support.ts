/**
 * 3D 지도(WebGL)를 이 기기에서 그려도 되는지.
 * - 웹: 브라우저에 WebGL 이 없으면(꺼 둠 · 오래된 기기) 처음부터 2D 지도로 보여 줘요.
 * - 폰: 미리 알 길이 없어서 일단 그려 보고, 오류로 못 그리면 2D 지도로 바꿔요 (늦게 뜨는 건 기다려요).
 * - 가벼운 그림: 메모리가 적거나 오래된 폰은 그림자 · 안티에일리어싱을 꺼서 버벅임 · 발열 · 꺼짐을 줄여요.
 * 개발용(웹): 주소 뒤 ?map=flat 이면 2D 지도로, ?map=lite 면 가벼운 그림으로 봐요.
 *   ?map=phone 이면 폰처럼(텍스처를 soft-canvas 로 칠하고 · 다른 탭에서 미리 만들지 않아요) — 느린 CPU 로 폰 시간을 재요.
 *   ?map=capture 면 3D 를 '모두 열림'으로 그리고 window.__world[id].snapshot() 으로 2D 지도 사진을 찍어요.
 *   ?map=3d 면 사진 지도 대신 3D 지도로 봐요 (사진 지도는 폰 · 웹 기본).
 */
import * as Device from 'expo-device';
import { Platform } from 'react-native';


const GB = 1024 ** 3;
// 처음 읽은 값을 기억해요 (앱 안에서 화면을 옮기면 주소 뒤 ?map= 이 사라져요)
let devMapAt: string | null | undefined;
const devMap = () => {
  if (devMapAt === undefined) devMapAt = Platform.OS === 'web' && __DEV__ && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('map') : null;
  return devMapAt;
};

let webGL: boolean | null = null;
/** 이 기기에서 3D 지도를 그려 볼지 */
export function canTryWorld3D(): boolean {
  if (devMap() === 'flat') return false;
  if (Platform.OS !== 'web') return true;
  if (webGL == null) {
    try {
      const c = document.createElement('canvas');
      webGL = !!(c.getContext('webgl2') ?? c.getContext('webgl'));
    } catch {
      webGL = false;
    }
  }
  return webGL;
}

/** 가벼운 그림으로 그릴지 (메모리 4GB 미만 · 2018년 이전 급 폰) */
export function liteWorld(): boolean {
  if (devMap() === 'lite') return true;
  if (Platform.OS === 'web') return false;
  const mem = Device.totalMemory;
  const year = Device.deviceYearClass;
  return (mem != null && mem < 3.5 * GB) || (year != null && year < 2018);
}

/** 개발용(웹): 2D 지도 사진 찍기 모드 */
export const devCapture = () => devMap() === 'capture';
/** 개발용 지도 사진 찍기(?map=capture&st=cur): 정류장 상태를 모두 이걸로 (사진 지도 정류장 기둥 그림 · scripts/capture-map-photos) */
// 처음 읽은 값을 기억해요 (칩을 누르면 주소 뒤 ?st= 가 사라져요 — 그 뒤에 만드는 맵도 같은 상태로)
let devStAt: string | null | undefined;
export const devCaptureStatus = () => {
  if (devStAt === undefined) devStAt = devCapture() && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('st') : null;
  return devStAt;
};

/**
 * 라이브러리 탭을 뒤에서(다른 탭에 있을 때) 미리 열어 지도를 만들어 둘지.
 * 시뮬레이터 · 에뮬레이터는 GL 을 소프트웨어로 그려서 지도 한 장에 10초~3분 JS 가 멈춰요 → 미리 열지 않아요 (그동안 앱이 안 눌려요).
 */
export function canPreloadWorld(): boolean {
  return Platform.OS === 'web' || Device.isDevice;
}

/**
 * 다른 탭에 있을 때 지도를 몇 장까지 미리 만들지: 웹은 한 장에 0.1초 안이라 다 만들고,
 * 폰은 한 장에 JS 가 0.3~1.3초 멈춰서 보이는 지도(첫 장)만 — 나머지는 라이브러리에 들어온 뒤 조용할 때 만들어요.
 */
export const warmAllInBackground = () => Platform.OS === 'web' && !devPhone();

/** 개발용(웹): 폰처럼 재기 (?map=phone) */
export const devPhone = () => devMap() === 'phone';

/**
 * 사진 지도(world-photo)로 보여 줄지: 폰 · 웹 모두 (찍어 둔 사진이 있는 맵만 · 사용자 결정 2026-12-10 — 폰에서 3D 를 만들면 맵 · 언어 바꾸기가 몇 초~몇 분 멈췄어요 · 웹도 같은 모습으로 "웹에서도 이미지로").
 * 3D 는 사진을 찍을 때(?map=capture)와 개발용으로 볼 때(?map=3d)만.
 */
export const photoWorld = () => devMap() !== 'capture' && devMap() !== '3d';

/**
 * 들어올 때 도는 인트로 시간 (프로토타입은 프레임마다 0.022 → 약 0.75초였는데 앱에서는 느리게 느껴져서 빠르게).
 * 프레임 수가 아니라 움직임 시계(clock)로 세요 — 프레임 사이가 벌어져도 한 프레임에 STEP_MAX_MS 까지만 나아가요
 * (three.js 없는 여기에 둬요 — 라이브러리 화면이 이 숫자 하나 때문에 3D 를 불러오지 않게)
 */
export const INTRO_MS = 380;
