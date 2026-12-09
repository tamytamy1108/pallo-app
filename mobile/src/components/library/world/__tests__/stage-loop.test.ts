/**
 * 3D 지도 그리기 고리 (stage loop · 2026-12-09 속도): 멈춘 지도는 다음 프레임을 부탁하지 않고, 다시 보이면 wake 로 이어서 돌아요.
 * 첫 그림(draw · rebind) 전에는 wake 해도 돌지 않아요 — 나눠 하는 첫 그림 준비를 한 프레임에 몰아 하지 않게 (리뷰 2026-12-09).
 */
import * as THREE from 'three';

import { stage, type Host } from '../stage';

jest.mock('three', () => {
  const T = jest.requireActual<typeof import('three')>('three');
  /** GL 없이: 그리기는 아무것도 안 해요 */
  class FakeRenderer {
    shadowMap = { enabled: false, type: 0 };
    outputColorSpace = '';
    setPixelRatio() {}
    setSize() {}
    render() {}
    dispose() {}
    compile() {}
    initTexture() {}
    getContext() {
      return { getExtension: () => null };
    }
  }
  return { ...T, WebGLRenderer: FakeRenderer };
});

/** 부탁한 프레임들 (취소하면 null) */
let frames: (FrameRequestCallback | null)[] = [];
const pending = () => frames.filter(Boolean).length;
/** 한 프레임 돌리기 — 그동안 새로 부탁한 프레임은 다음 번에 */
const tick = () => {
  const now = frames.splice(0);
  now.forEach((f) => f?.(0));
};

const fakeGl = () =>
  ({ drawingBufferWidth: 390, drawingBufferHeight: 844, UNPACK_FLIP_Y_WEBGL: 1, UNPACK_ALIGNMENT: 2, pixelStorei: jest.fn(), endFrameEXP: jest.fn() }) as unknown as Host['gl'];

function makeStage(paused: boolean) {
  const host: Host = { gl: fakeGl(), width: 390, height: 844, reduced: true, paused };
  const s = stage(host, { half: 10, pos: new THREE.Vector3(0, 10, 10), target: new THREE.Vector3(), bg: new THREE.Color(0xffffff) });
  return { s, host };
}

beforeEach(() => {
  frames = [];
  global.requestAnimationFrame = (cb: FrameRequestCallback) => frames.push(cb);
  global.cancelAnimationFrame = (id: number | null | undefined) => {
    if (id) frames[id - 1] = null;
  };
});

it('첫 그림 전엔 wake 해도 돌지 않고, 첫 그림부터 돌아요', () => {
  const { s } = makeStage(false);
  s.wake();
  expect(pending()).toBe(0);
  s.draw();
  expect(pending()).toBe(1);
  tick();
  expect(pending()).toBe(1);
});

it('멈춘 동안엔 다음 프레임을 부탁하지 않고, wake 로 다시 돌아요', () => {
  const { s, host } = makeStage(false);
  s.draw();
  tick();
  host.paused = true;
  tick();
  expect(pending()).toBe(0);
  tick();
  expect(pending()).toBe(0);

  host.paused = false;
  s.wake();
  expect(pending()).toBe(1);
  s.wake();
  expect(pending()).toBe(1);
  tick();
  expect(pending()).toBe(1);
});

it('멈춘 채로 첫 그림을 그리면 한 번 보고 쉬어요', () => {
  const { s } = makeStage(true);
  s.draw();
  tick();
  expect(pending()).toBe(0);
});

/** 정류장 하나 (2번 · 카메라 앞) — 열면 host.onFocus(info) · 팔로로 달리기는 s.onFocus(info) */
function withStop() {
  const made = makeStage(false);
  const stop = new THREE.Object3D();
  const info = { n: '카페', st: 'cur', no: 2, at: new THREE.Vector3(1, 0, 1) };
  stop.userData.info = info;
  made.s.sc.add(stop);
  const shown = jest.fn();
  const ran = jest.fn();
  made.host.onFocus = shown;
  made.s.onFocus = ran;
  return { ...made, info, shown, ran };
}

it('첫 그림 전엔 누르기 · 점프 · 다가가기 · 끌기를 받지 않아요 (준비 중 합치기가 ticks 를 돌려 봐요 · 도는 표시 위에서 끈 만큼 지도가 돌았어요)', () => {
  const { s, shown, ran } = withStop();
  s.tap(195, 422);
  expect(s.hop(1, 2)).toBe(0);
  s.dive(2);
  s.drag(120);
  s.release();
  s.draw();
  const at = s.cam.position.clone();
  for (let k = 0; k < 30; k++) tick();
  expect(shown).not.toHaveBeenCalled();
  expect(ran).not.toHaveBeenCalled();
  expect(s.cam.zoom).toBe(1);
  expect(s.cam.position.distanceTo(at)).toBeLessThan(1e-9);
});

it('첫 그림 전에 누른 이름 알약은 첫 그림을 그린 뒤 한 번 열어요', () => {
  const { s, info, shown, ran } = withStop();
  s.focusNo(2);
  expect(shown).not.toHaveBeenCalled();
  s.draw();
  expect(shown).toHaveBeenCalledWith(info);
  expect(ran).toHaveBeenCalledTimes(1);
  expect(ran).toHaveBeenCalledWith(info);
  for (let k = 0; k < 5; k++) tick();
  expect(ran).toHaveBeenCalledTimes(1);
});

it('준비 중에 새 판에 붙여 그려도(rebind) 기다리던 열기를 하고, 나중에 다시 붙일 땐(resume) 또 열지 않아요', () => {
  const { s, info, shown, ran } = withStop();
  s.focusNo(2);
  s.rebind(fakeGl());
  expect(shown).toHaveBeenCalledWith(info);
  expect(ran).toHaveBeenCalledTimes(1);
  s.park();
  s.resume(fakeGl());
  // 다시 붙일 땐 카드를 닫고(null) 처음 자리로 — 정류장은 또 열지 않아요
  expect(shown).toHaveBeenLastCalledWith(null);
  expect(shown.mock.calls.filter(([x]) => x === info)).toHaveLength(1);
  expect(ran).toHaveBeenCalledTimes(1);
});

it('내려놓으면 그만 · 새 판에 다시 붙이면 이어서 돌아요', () => {
  const { s } = makeStage(false);
  s.draw();
  s.park();
  expect(pending()).toBe(0);
  s.wake();
  expect(pending()).toBe(0);
  s.resume(fakeGl());
  expect(pending()).toBe(1);
});
