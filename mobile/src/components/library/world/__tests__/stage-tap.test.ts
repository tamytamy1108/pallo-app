/**
 * 3D 지도 누르기 (stage pickHit · 리뷰 2026-12-09): 겹친 면(같은 거리)에서는 누르면 하는 일이 있는 쪽(정류장 > 배경)을 먼저 골라요.
 * 겹친 면은 그림에선 한쪽만 보이는데 광선은 꼭짓점 값의 마지막 자리 차이로 아무 쪽이나 먼저 맞아서, 합치기 전후로 달리 눌렸어요.
 */
import * as THREE from 'three';

import { pickHit } from '../stage';

const hit = (object: THREE.Object3D, distance: number) => ({ object, distance, point: new THREE.Vector3() }) as THREE.Intersection;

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

it('더 가까운 면은 그대로 · 맞은 게 없으면 없음', () => {
  expect(pickHit([hit(strip, 10), hit(bank, 10.01)])?.object).toBe(strip);
  expect(pickHit([hit(strip, 10)])?.object).toBe(strip);
  expect(pickHit([])).toBeUndefined();
});
