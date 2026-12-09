/**
 * 움직이지 않는 메시 합치기 (merge-static): 같은 재질은 하나로 · 움직이는 것 · 반투명 · 재질이 바뀌는 것은 따로 ·
 * 움직이는 덩어리 안에서는 그 덩어리 자식으로 · 누르기(광선)는 합치기 전과 같아요.
 */
import * as THREE from 'three';

import { mergeStatic, mergeSteps } from '../merge-static';
import { inkMat, tapOwner } from '../stage';

type Tick = (t: number) => void;

const toon = (color: number) => new THREE.MeshToonMaterial({ color });
const box = (color: number, x: number, y = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), toon(color));
  m.position.set(x, y, 0);
  m.castShadow = m.receiveShadow = true;
  return m;
};
/** scenes.js 의 mesh() 처럼: 외곽선은 같은 꼭짓점 · inkMat · 살짝 크게 */
const outlined = (color: number, x: number) => {
  const m = box(color, x);
  const ink = new THREE.Mesh(m.geometry, inkMat);
  ink.scale.setScalar(1.05);
  m.add(ink);
  return m;
};
const stageOf = (sc: THREE.Scene, ticks: Tick[] = []) => ({ sc, ticks, rider: null });
const meshesIn = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => {
    if (x instanceof THREE.Mesh) out.push(x);
  });
  return out;
};
const boundsOf = (m: THREE.Mesh) => {
  m.geometry.computeBoundingBox();
  return m.geometry.boundingBox as THREE.Box3;
};

describe('mergeStatic', () => {
  test('같은 재질의 움직이지 않는 메시 둘 → 메시 하나 (꼭짓점은 원래 자리)', () => {
    const sc = new THREE.Scene();
    const a = box(0xff0000, -2);
    const b = box(0xff0000, 2);
    sc.add(a, b);
    const report = mergeStatic(stageOf(sc));
    const [m, ...rest] = meshesIn(sc);
    expect(rest).toHaveLength(0);
    expect(m.name).toBe('merged-static');
    expect(m.parent).toBe(sc);
    expect(a.parent).toBeNull();
    expect(b.parent).toBeNull();
    expect(m.material).toBe(a.material);
    expect(m.castShadow && m.receiveShadow).toBe(true);
    expect(m.geometry.attributes.position.count).toBe(48);
    const bb = boundsOf(m);
    expect(bb.min.x).toBeCloseTo(-2.5);
    expect(bb.max.x).toBeCloseTo(2.5);
    expect(report).toMatchObject({ before: 2, after: 1, groups: 1, merged: 2 });
  });

  test('움직이는 메시는 따로 두고, 돌려 본 자리는 처음대로 되돌려요', () => {
    const sc = new THREE.Scene();
    const a = box(0xff0000, -2);
    const b = box(0xff0000, 2);
    const moving = box(0xff0000, 0);
    moving.rotation.y = 2.4; // 되돌릴 때 같은 방향의 다른 오일러 값으로 바뀌면 안 돼요
    sc.add(a, b, moving);
    const ticks: Tick[] = [(t) => (moving.position.y = Math.sin(t))];
    mergeStatic(stageOf(sc, ticks));
    expect(moving.parent).toBe(sc);
    expect(meshesIn(sc)).toHaveLength(2);
    expect(moving.position.y).toBe(0);
    expect(moving.rotation.y).toBe(2.4);
    expect(a.parent).toBeNull();
  });

  test('반투명 메시는 따로', () => {
    const sc = new THREE.Scene();
    const glass = new THREE.MeshToonMaterial({ color: 0xff0000, transparent: true, opacity: 0.5 });
    const g1 = new THREE.Mesh(new THREE.BoxGeometry(), glass);
    const g2 = new THREE.Mesh(new THREE.BoxGeometry(), glass.clone());
    g2.position.x = 3;
    sc.add(box(0xff0000, -2), box(0xff0000, 2), g1, g2);
    mergeStatic(stageOf(sc));
    expect(g1.parent).toBe(sc);
    expect(g2.parent).toBe(sc);
    expect(meshesIn(sc)).toHaveLength(3);
  });

  test('재질 값이 바뀌는 메시(깜빡이는 불빛)는 따로', () => {
    const sc = new THREE.Scene();
    const bulb = box(0xffffff, 0);
    const twin = box(0xffffff, 3);
    sc.add(bulb, twin);
    const mat = bulb.material as THREE.MeshToonMaterial;
    mergeStatic(stageOf(sc, [(t) => mat.emissive.setHex(Math.sin(t * 4) > 0 ? 0xff3020 : 0)]));
    expect(bulb.parent).toBe(sc);
    expect(twin.parent).toBe(sc);
  });

  test('움직이는 덩어리(둥실 뜨는 섬) 안의 메시는 그 덩어리 자식으로 합치고, 외곽선끼리도 합쳐요', () => {
    const sc = new THREE.Scene();
    const island = new THREE.Group();
    island.position.set(1, 2, 3);
    island.add(outlined(0x00ff00, -1), outlined(0x00ff00, 1));
    sc.add(island);
    mergeStatic(stageOf(sc, [(t) => (island.position.y = 2 + Math.sin(t) * 0.1)]));
    const merged = meshesIn(sc);
    expect(merged).toHaveLength(2);
    merged.forEach((m) => expect(m.parent).toBe(island));
    const ink = merged.find((m) => m.material === inkMat);
    expect(ink).toBeDefined();
    // 외곽선(MeshBasic · envMap 없음)은 법선 · uv 를 안 읽어서 위치만 담아요
    expect(Object.keys(ink?.geometry.attributes ?? {})).toEqual(['position']);
    // 덩어리 기준 자리: x 는 -1.5×1.05 … 1.5×1.05 근처 (덩어리 위치 1,2,3 은 빼고)
    const bb = boundsOf(merged.find((m) => m.material !== inkMat) as THREE.Mesh);
    expect(bb.min.x).toBeCloseTo(-1.5);
    expect(bb.max.y).toBeCloseTo(0.5);
  });

  test('누르기: 합친 뒤에도 같은 자리 · 같은 정류장(userData.info) · 외곽선은 안 걸려요', () => {
    const build = () => {
      const sc = new THREE.Scene();
      const stop = new THREE.Group();
      stop.userData.info = { no: 3 };
      stop.add(outlined(0xffe200, 0), outlined(0xffe200, 2));
      sc.add(stop, box(0x8888ff, -3));
      sc.updateMatrixWorld(true);
      return sc;
    };
    const hit = (sc: THREE.Scene, x: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 0.2, 10), new THREE.Vector3(0, 0, -1));
      const h = ray.intersectObjects(sc.children, true).find((q) => (q.object as THREE.Mesh).material !== inkMat);
      let o: THREE.Object3D | null = h ? h.object : null;
      while (o && !o.userData.info && !o.userData.bg) o = o.parent;
      return { point: h?.point.toArray(), no: (o?.userData.info as { no: number } | undefined)?.no };
    };
    const before = build();
    const after = build();
    mergeStatic(stageOf(after));
    expect(meshesIn(after).length).toBeLessThan(meshesIn(before).length);
    for (const x of [0, 2.3, -3, 5]) {
      const a = hit(before, x);
      const b = hit(after, x);
      expect(b.no).toBe(a.no);
      if (a.point && b.point) b.point.forEach((v, k) => expect(v).toBeCloseTo((a.point as number[])[k], 5));
      else expect(b.point).toBe(a.point);
    }
    expect(hit(after, 0).no).toBe(3);
  });

  test('뒤집힌 메시(scale.x = -1)는 삼각형 순서도 뒤집어 앞면이 그대로예요 (앞면만 맞는 광선)', () => {
    const sc = new THREE.Scene();
    const plain = box(0xff0000, -2);
    const mirrored = box(0xff0000, 2);
    mirrored.scale.x = -1;
    sc.add(plain, mirrored);
    mergeStatic(stageOf(sc));
    const [m] = meshesIn(sc);
    const ray = new THREE.Raycaster(new THREE.Vector3(2, 0.1, 10), new THREE.Vector3(0, 0, -1));
    const hits = ray.intersectObject(m);
    // 앞면(z = 0.5)에 맞아요 — 순서를 안 뒤집으면 앞면이 뒷면이 돼서 뒤쪽 안면(z = -0.5)에 맞아요
    expect(hits[0]?.point.z).toBeCloseTo(0.5);
  });

  test('면마다 재질이 다른 메시(재질 배열)는 면 묶음마다 나눠 같은 재질끼리 합쳐요', () => {
    const sc = new THREE.Scene();
    const side = new THREE.MeshStandardMaterial({ color: 0x996644 });
    const front = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const shop = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [side, side, side, side, front, side]);
    sc.add(shop);
    mergeStatic(stageOf(sc));
    const parts = meshesIn(sc);
    expect(shop.parent).toBeNull();
    expect(parts).toHaveLength(2);
    expect(new Set(parts.map((p) => p.material))).toEqual(new Set([side, front]));
    // 원래 그리던 삼각형 수 그대로 (옆면 5 · 앞면 1 = 12)
    expect(parts.reduce((n, p) => n + (p.geometry.index?.count ?? 0), 0)).toBe(36);
  });

  test('안 합치는 자식(움직이는 것)이 있으면 같은 자리의 빈 물체에 달아 둬요', () => {
    const sc = new THREE.Scene();
    const a = box(0xff0000, -2);
    const flag = box(0x0000ff, 0, 1);
    a.add(flag);
    sc.add(a, box(0xff0000, 2));
    mergeStatic(stageOf(sc, [(t) => (flag.rotation.y = t)]));
    expect(a.parent).toBeNull();
    expect(flag.parent?.type).toBe('Object3D');
    flag.updateMatrixWorld(true);
    expect(new THREE.Vector3().setFromMatrixPosition(flag.matrixWorld).toArray()).toEqual([-2, 1, 0]);
  });

  test('정류장 메시를 합쳐 빼도 그 안의 움직이는 자식을 누르면 그 정류장이 열려요 (빈 물체가 정류장 정보를 이어받아요)', () => {
    const sc = new THREE.Scene();
    const info = { no: 7 };
    // 정류장 정보를 메시마다 단 섬 (같은 정류장 · 같은 재질이라 하나로 합쳐요)
    const shop = box(0xff0000, -2);
    shop.userData.info = info;
    const wall = box(0xff0000, 2);
    wall.userData.info = info;
    const flag = box(0x0000ff, 0, 1);
    shop.add(flag);
    sc.add(shop, wall);
    mergeStatic(stageOf(sc, [(t) => (flag.rotation.y = t)]));
    expect(shop.parent).toBeNull();
    expect(flag.parent).not.toBe(shop);
    expect(tapOwner(flag)?.userData.info).toBe(info);
  });

  test('mergeSteps: 마지막 단계 전까지 장면은 그대로 · ticks 가 오류를 내면 합치지 않아요', () => {
    const sc = new THREE.Scene();
    sc.add(box(0xff0000, -2), box(0xff0000, 2));
    const steps = mergeSteps(stageOf(sc));
    steps.slice(0, -1).forEach((f) => f());
    expect(meshesIn(sc).every((m) => m.name !== 'merged-static')).toBe(true);
    steps[steps.length - 1]();
    expect(meshesIn(sc)).toHaveLength(1);

    const sc2 = new THREE.Scene();
    sc2.add(box(0xff0000, -2), box(0xff0000, 2));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(
      mergeStatic(
        stageOf(sc2, [
          () => {
            throw new Error('tick');
          },
        ]),
      ),
    ).toBeNull();
    warn.mockRestore();
    expect(meshesIn(sc2)).toHaveLength(2);
  });

  test('mergeSteps: 움직이는 것 찾기는 한 단계 안에서 끝나요 — 단계 사이에 돌려 본 자리가 남지 않아요 (그 사이 누르기 · 새 판 그리기)', () => {
    const sc = new THREE.Scene();
    const moving = box(0xff0000, 0);
    sc.add(box(0xff0000, -2), box(0xff0000, 2), moving);
    const steps = mergeSteps(stageOf(sc, [(t) => (moving.position.y = Math.sin(t) + 1)]));
    for (const f of steps) {
      f();
      expect(moving.position.y).toBe(0);
    }
    expect(moving.parent).toBe(sc);
  });

  test('돌려 보는 시각에 안 걸리는 짧은 깜빡임도 따로 — ticks 가 visible 에 값을 넣으면 움직이는 걸로 봐요 (물체 속성은 그대로)', () => {
    const sc = new THREE.Scene();
    const sign = box(0xff0000, 0);
    sc.add(box(0xff0000, -2), box(0xff0000, 2), sign);
    const keys = Object.keys(sign);
    // 9.1초마다 4.49 ~ 4.51초에만 숨어요 — 돌려 보는 어느 시각에도 안 걸려서 값만 견주면 늘 보여요
    mergeStatic(stageOf(sc, [(t) => (sign.visible = Math.abs((t % 9.1) - 4.5) > 0.01)]));
    expect(sign.parent).toBe(sc);
    expect(meshesIn(sc)).toHaveLength(2);
    expect(sign.visible).toBe(true);
    // 접근자를 달았다 떼지 않아요 (그러면 엔진이 그 물체를 느린 모드로 바꿔요)
    expect(Object.keys(sign)).toEqual(keys);
    expect(Object.getOwnPropertyDescriptor(sign, 'visible')).toMatchObject({ value: true, writable: true });
  });

  describe('한 덩어리 안에서 같은 꼭짓점 묶음을 12번 이상 쓰는 큰 메시(구름 공)', () => {
    const BALL = new THREE.SphereGeometry(1, 16, 12); // 꼭짓점 221
    const cloud = (n: number, place: (m: THREE.Mesh, i: number) => void = () => {}) => {
      const sc = new THREE.Scene();
      const info = { no: 3 };
      const g = new THREE.Group();
      g.userData.info = info;
      const mat = toon(0xffffff);
      const balls = Array.from({ length: n }, (_, i) => {
        const m = new THREE.Mesh(BALL, mat);
        m.position.set(i * 3, 0, 0);
        m.scale.setScalar(1 + i * 0.1);
        place(m, i);
        g.add(m);
        return m;
      });
      sc.add(g);
      return { sc, balls, info };
    };
    const hitAt = (sc: THREE.Scene, x: number) => {
      sc.updateMatrixWorld(true);
      return new THREE.Raycaster(new THREE.Vector3(x, 0.1, 10), new THREE.Vector3(0, 0, -1)).intersectObjects(sc.children, true)[0];
    };

    test('꼭짓점을 옮겨 담지 않고 InstancedMesh 하나로 (그리기 하나 · 꼭짓점은 원래 하나를 같이) · 누르기도 그대로', () => {
      const { sc, balls, info } = cloud(12);
      const before = hitAt(sc, 18);
      mergeStatic(stageOf(sc));
      const [m, ...rest] = meshesIn(sc);
      expect(rest).toHaveLength(0);
      expect(m).toBeInstanceOf(THREE.InstancedMesh);
      expect(m.geometry).toBe(BALL);
      expect((m as THREE.InstancedMesh).count).toBe(12);
      expect(balls.every((b) => b.parent === null)).toBe(true);
      const after = hitAt(sc, 18);
      expect(after.object).toBe(m);
      expect(after.object.userData.info).toBe(info);
      expect(after.distance).toBeCloseTo(before.distance, 6);
    });

    test('뒤집힌 자리(scale.x = -1)는 그것만 빼고 묶어요', () => {
      const { sc, balls } = cloud(13, (m, i) => i === 12 && (m.scale.x = -1));
      mergeStatic(stageOf(sc));
      const out = meshesIn(sc);
      expect(out).toHaveLength(2);
      expect((out.find((m) => m instanceof THREE.InstancedMesh) as THREE.InstancedMesh).count).toBe(12);
      expect(balls[12].parent).not.toBeNull();
    });

    test('기울인 자리(늘인 부모 안에서 돌린 메시)는 InstancedMesh 대신 꼭짓점 옮겨 담기로', () => {
      const { sc } = cloud(12, (m) => m.rotation.set(0, 0, Math.PI / 4));
      sc.children[0].scale.set(2, 1, 1);
      mergeStatic(stageOf(sc));
      const [m, ...rest] = meshesIn(sc);
      expect(rest).toHaveLength(0);
      expect(m).not.toBeInstanceOf(THREE.InstancedMesh);
      expect(m.name).toBe('merged-static');
    });

    test('작은 묶음(11개)은 그리기가 늘지 않게 그냥 꼭짓점 옮겨 담기로 — 같은 재질의 다른 메시와 한 번에', () => {
      const { sc } = cloud(11);
      const other = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), (sc.children[0].children[0] as THREE.Mesh).material);
      sc.children[0].add(other);
      mergeStatic(stageOf(sc));
      const [m, ...rest] = meshesIn(sc);
      expect(rest).toHaveLength(0);
      expect(m).not.toBeInstanceOf(THREE.InstancedMesh);
      expect(other.parent).toBeNull();
    });

    test('그리기 값(그림자 · 순서 · 잘라내기 · 레이어) · 배경 누르기를 원래 메시대로 옮겨요', () => {
      const { sc } = cloud(12, (m) => {
        m.castShadow = true;
        m.receiveShadow = false;
        m.renderOrder = 3;
        m.frustumCulled = false;
        m.layers.set(2);
      });
      const g = sc.children[0];
      delete g.userData.info;
      g.userData.bg = 1;
      mergeStatic(stageOf(sc));
      const [m] = meshesIn(sc) as THREE.InstancedMesh[];
      expect(m).toBeInstanceOf(THREE.InstancedMesh);
      expect([m.castShadow, m.receiveShadow, m.renderOrder, m.frustumCulled, m.layers.mask]).toEqual([true, false, 3, false, 1 << 2]);
      expect(m.userData.bg).toBe(1);
      expect(m.userData.info).toBeUndefined();
    });

    test('외곽선 있는 구름이 움직이는 섬 안에 있으면 몸 · 외곽선 InstancedMesh 둘을 섬 자식으로 · 둘레 공이 공을 다 덮고 누르는 거리도 그대로', () => {
      const sc = new THREE.Scene();
      const island = new THREE.Group();
      island.position.set(1, 2, 3);
      island.userData.info = { no: 4 };
      const mat = toon(0xffffff);
      const balls = Array.from({ length: 12 }, (_, i) => {
        const m = new THREE.Mesh(BALL, mat);
        m.position.set(i * 3, 0, 0);
        m.rotation.set(0.3 * i, 0.2, 0.1);
        m.scale.set(1.5, 0.55, 1.05); // 돌리고 늘이기만 (기울임 없음)
        const ink = new THREE.Mesh(BALL, inkMat);
        ink.scale.setScalar(1.05);
        m.add(ink);
        island.add(m);
        return m;
      });
      sc.add(island);
      sc.updateMatrixWorld(true);
      const ray = () => new THREE.Raycaster(new THREE.Vector3(1 + 33, 2.1, 20), new THREE.Vector3(0, 0, -1));
      const first = () => ray().intersectObjects(sc.children, true).filter((q) => (q.object as THREE.Mesh).material !== inkMat)[0];
      const before = first();
      mergeStatic(stageOf(sc, [(t) => (island.position.y = 2 + Math.sin(t) * 0.1)]));
      const inst = meshesIn(sc).filter((m): m is THREE.InstancedMesh => m instanceof THREE.InstancedMesh);
      expect(inst).toHaveLength(2);
      expect(inst.every((m) => m.parent === island)).toBe(true);
      expect(inst.filter((m) => m.material === inkMat)).toHaveLength(1);
      sc.updateMatrixWorld(true);
      expect(first().distance).toBeCloseTo(before.distance, 5);
      const bs = inst[0].boundingSphere as THREE.Sphere;
      balls.forEach((b) => expect(bs.containsPoint(b.position)).toBe(true));
    });

    test('꼭짓점이 적은 묶음(상자 24개 < 120)은 여러 번 써도 그냥 옮겨 담기로', () => {
      const sc = new THREE.Scene();
      const geo = new THREE.BoxGeometry();
      const mat = toon(0xffffff);
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.x = i * 2;
        sc.add(m);
      }
      mergeStatic(stageOf(sc));
      const out = meshesIn(sc);
      expect(out).toHaveLength(1);
      expect(out[0]).not.toBeInstanceOf(THREE.InstancedMesh);
    });
  });

  test('visible 을 찾다가 틱이 오류를 내도 모든 visible 을 처음대로 · 숨은 메시는 숨은 채로 (합치지 않아요)', () => {
    const sc = new THREE.Scene();
    const mat = toon(0xff0000);
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(), mat);
    hidden.visible = false;
    const a = new THREE.Mesh(new THREE.BoxGeometry(), mat);
    const b = new THREE.Mesh(new THREE.BoxGeometry(), mat);
    b.position.x = 3;
    sc.add(hidden, a, b);
    let calls = 0;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    // 두 번째 틱 = 첫 시각에 visible 을 거꾸로 해 두고 다시 돌리는 차례
    const report = mergeStatic(
      stageOf(sc, [
        () => {
          calls += 1;
          if (calls === 2) throw new Error('tick');
        },
      ]),
    );
    warn.mockRestore();
    expect(report).toBeNull();
    expect(hidden.visible).toBe(false);
    expect(a.visible && b.visible && sc.visible).toBe(true);
    expect(meshesIn(sc)).toHaveLength(3);
  });

  test('숨은 메시는 합친 뒤에도 숨은 채로 그 자리에 (합치지 않아요)', () => {
    const sc = new THREE.Scene();
    const mat = toon(0xff0000);
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(), mat);
    hidden.visible = false;
    sc.add(hidden, box(0xff0000, -2), box(0xff0000, 2));
    mergeStatic(stageOf(sc));
    expect(hidden.visible).toBe(false);
    expect(hidden.parent).toBe(sc);
  });
});
