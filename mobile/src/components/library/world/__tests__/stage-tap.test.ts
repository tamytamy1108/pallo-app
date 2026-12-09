/**
 * 3D 지도 누르기 (stage tap · pickHit · 리뷰 2026-12-09): 겹친 면(같은 거리)에서는 누르면 하는 일이 있는 쪽(정류장 > 배경)을 먼저 골라요.
 * 겹친 면은 그림에선 한쪽만 보이는데 광선은 꼭짓점 값의 마지막 자리 차이로 아무 쪽이나 먼저 맞아서, 합치기 전후로 달리 눌렸어요.
 */
import * as THREE from 'three';

import { inkMat, pickHit, stage, type Host } from '../stage';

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

const hit = (object: THREE.Object3D, distance: number) => ({ object, distance, point: new THREE.Vector3() }) as THREE.Intersection;

describe('pickHit', () => {
  const strip = new THREE.Mesh();
  const bank = new THREE.Mesh();
  bank.userData.bg = 1;
  const island = new THREE.Group();
  island.userData.info = { no: 1 };
  const stop = new THREE.Mesh();
  island.add(stop);

  it('겹친 면이면 배경 > 아무것도 아닌 것 · 정류장 > 배경 (맞은 순서와 상관없이)', () => {
    expect(pickHit([hit(strip, 10), hit(bank, 10 + 1e-6)])?.object).toBe(bank);
    expect(pickHit([hit(bank, 10), hit(strip, 10)])?.object).toBe(bank);
    expect(pickHit([hit(bank, 10), hit(stop, 10)])?.object).toBe(stop);
    expect(pickHit([hit(stop, 10), hit(bank, 10)])?.object).toBe(stop);
  });

  it('한 물체에 정류장 · 배경이 다 있으면 배경으로 봐요 (tap 이 배경을 먼저 봐요)', () => {
    const both = new THREE.Mesh();
    both.userData.info = { no: 3 };
    both.userData.bg = 1;
    expect(pickHit([hit(both, 1), hit(stop, 1)])?.object).toBe(stop);
  });

  it('더 가까운 면은 그대로 · 맞은 게 없으면 없음', () => {
    expect(pickHit([hit(strip, 10), hit(bank, 10.01)])?.object).toBe(strip);
    expect(pickHit([hit(strip, 10)])?.object).toBe(strip);
    expect(pickHit([])).toBeUndefined();
  });
});

describe('stage.tap', () => {
  let frames: (FrameRequestCallback | null)[] = [];
  const tick = () => frames.splice(0).forEach((f) => f?.(0));
  beforeEach(() => {
    frames = [];
    global.requestAnimationFrame = (cb: FrameRequestCallback) => frames.push(cb);
    global.cancelAnimationFrame = (id: number | null | undefined) => {
      if (id) frames[id - 1] = null;
    };
  });

  const gl = () =>
    ({ drawingBufferWidth: 390, drawingBufferHeight: 844, UNPACK_FLIP_Y_WEBGL: 1, UNPACK_ALIGNMENT: 2, pixelStorei: jest.fn(), endFrameEXP: jest.fn() }) as unknown as Host['gl'];
  const toon = () => new THREE.MeshToonMaterial({ color: 0xffffff });
  /** 다 그린 지도에 물체를 올리고 그 자리를 눌러요 */
  function scene(add: (sc: THREE.Scene) => void) {
    const host: Host = { gl: gl(), width: 390, height: 844, reduced: true, paused: false, onFocus: jest.fn() };
    const s = stage(host, { half: 10, pos: new THREE.Vector3(0, 10, 10), target: new THREE.Vector3(), bg: new THREE.Color(0xffffff) });
    add(s.sc);
    s.draw();
    const tapAt = (p: THREE.Vector3) => {
      s.cam.updateMatrixWorld(true);
      s.sc.updateMatrixWorld(true);
      const [x, y] = s.proj(p);
      s.tap(x, y);
      for (let k = 0; k < 40; k++) tick();
    };
    return { s, host, tapAt };
  }

  it('강둑 띠(누를 뜻 없음)와 강 건너 둑(배경)이 겹친 자리는 늘 배경 — 처음 자리로 돌아가요 (다가가지 않아요)', () => {
    const plane = (bg: boolean) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), toon());
      m.rotation.x = -Math.PI / 2;
      if (bg) m.userData.bg = 1;
      return m;
    };
    // 띠를 먼저 넣어 같은 거리에서 띠가 먼저 맞게
    const { s, host, tapAt } = scene((sc) => sc.add(plane(false), plane(true)));
    tapAt(new THREE.Vector3(0, 0, 0));
    expect(host.onFocus).toHaveBeenLastCalledWith(null);
    expect(s.cam.zoom).toBeCloseTo(1, 5);
  });

  it('InstancedMesh 로 합친 정류장도 누르면 열려요 · 외곽선(inkMat)은 광선에서 빼요', () => {
    const info = { n: '구름 섬', st: 'cur', no: 5, at: new THREE.Vector3(3, 0, 0) };
    const box = new THREE.BoxGeometry(1, 1, 1);
    const at = [new THREE.Vector3(3, 0.5, 0), new THREE.Vector3(-3, 0.5, 0)];
    const { host, tapAt } = scene((sc) => {
      const body = new THREE.InstancedMesh(box, toon(), 2);
      const ink = new THREE.InstancedMesh(box, inkMat, 2);
      at.forEach((p, i) => {
        body.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
        ink.setMatrixAt(i, new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(1.1, 1.1, 1.1)));
      });
      body.userData.info = info;
      body.computeBoundingSphere();
      ink.computeBoundingSphere();
      sc.add(body, ink);
    });
    tapAt(new THREE.Vector3(3, 1, 0));
    expect(host.onFocus).toHaveBeenCalledWith(info);
  });
});
