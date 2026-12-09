/**
 * 3D 지도 그리기 수 줄이기 (2026-12-09): 움직이지 않는 메시를 '같이 움직이는 덩어리 · 같은 재질'끼리 메시 하나로 합쳐요.
 * 지도 한 장이 한 프레임에 2천 번 가까이 그려서(그림자 포함) 폰이 버벅였어요 → 같은 그림을 훨씬 적은 번수로.
 * - 그림은 그대로: 꼭짓점을 원래 자리(덩어리 기준 좌표)로 옮겨 담을 뿐 — 모양 · 색 · 그림자 · 외곽선 · 재질 · 움직임이 같아요.
 * - 움직이는 것 찾기: 장면의 ticks 를 여러 시각으로 돌려 보고 위치 · 회전 · 크기 · 보이기 · 부모 · 재질 값 · 꼭짓점이 바뀐 것을 찾아요.
 *   움직이는 물체(둥실 뜨는 섬 · 흘러가는 구름 …)는 그대로 두고, 그 안에서 같이 움직이는 메시들만 합쳐 그 물체의 자식으로 달아요.
 * - 안 합치는 것: 움직이는 메시 · 반투명 · 깊이를 안 쓰거나 안 보는 재질 · 섞기 · 인스턴스 · 스킨 · 모프 · onBeforeRender ·
 *   재질이 바뀌는 메시(그 재질을 같이 쓰는 메시도) · 꼭짓점이 바뀌는 메시. 스프라이트 · 선 · 점은 메시가 아니라 그대로예요.
 *   면마다 재질이 다른 메시(재질 배열)는 three 처럼 면 묶음(geometry.groups)마다 나눠 같은 재질끼리 합쳐요.
 * - 누르기(광선): 합친 메시는 원래 조각마다 따로 쏴요 — 같은 정류장 · 섬(userData.info) · 배경(userData.bg) · 같은 자리 · 같은 속도.
 *   외곽선(inkMat)은 누르기에서 빼는 재질이라 누르는 대상과 상관없이 합쳐요.
 * - 장면은 마지막 단계에서 한 번에 바꿔요. 어느 단계든 문제가 생기면 장면을 그대로 둬요 (그리기 수만 그대로).
 * 장면을 다 짠 뒤 · 첫 그림 전에 (scenes.js mountWorld): world-view 는 mergeSteps 를 첫 그림 준비(prepSteps) 앞에 붙여 프레임 사이사이 나눠서 해요.
 */
import * as THREE from 'three';

import { inkMat } from './stage';

type Tick = (t: number) => void;

/** 합칠 무대 — stage() 가 돌려주는 것 중 장면 · 매 프레임 움직임 · 팔로로 자리만 */
export type MergeStage = { sc: THREE.Scene; ticks: Tick[]; rider?: { s: THREE.Object3D | null } | null };

/** 합친 결과 (개발 로그 · 테스트) */
export type MergeReport = {
  /** 장면의 메시 수: 합치기 전 → 뒤 */
  before: number;
  after: number;
  /** 새로 만든 합친 메시 수 · 그 안에 들어간 원래 메시 수 */
  groups: number;
  merged: number;
  /** 움직여서 그대로 둔 물체 수 */
  moving: number;
  /** 모든 단계에 걸린 시간 · 가장 긴 단계 (ms) */
  ms: number;
  longest: number;
};

/**
 * 움직임을 찾으려고 ticks 를 돌려 보는 시각(초). 0.3초 남짓 주기부터 30초 넘는 주기까지 걸리도록 서로 어긋난 값이에요
 * (깜빡이는 불빛 · 출렁이는 배 · 한 바퀴 26초 도는 고래상어 · 16초마다 오는 불꽃 피날레 …) · 정수 · 반 초 근처도 (1 · 2 · 4.35)
 * 시각에 안 걸리는 짧은 깜빡임도 놓치지 않게 visible 에 값을 넣는 물체는 따로 찾아요 (probeVisibleWrites)
 */
const PROBE_T = [0, 0.29, 0.83, 1, 1.71, 2, 2.6, 3.97, 4.35, 5.53, 7.9, 10.7, 14.3, 19.1, 25.6, 33.7];

/**
 * 한 덩어리 안에서 같은 재질 · 같은 꼭짓점 묶음을 이만큼 넘게 쓰고 꼭짓점이 이만큼 넘는 것(구름 공)은 꼭짓점을 옮겨 담지 않고
 * InstancedMesh 로 (buildInstanced) — 옮겨 담으면 스터디 맵 꼭짓점이 4.8 → 12.8MB 로 늘었어요 (리뷰 2026-12-09).
 * 대신 꼭짓점 묶음마다 그리기가 하나씩이라(옮겨 담으면 재질마다 하나) 작은 묶음은 그냥 옮겨 담아요
 */
const INSTANCE_MIN = 12;
const INSTANCE_VERTS = 120;

/** 합친 메시 만들기를 이만큼 단계로 나눠요 (꼭짓점 수가 비슷하게) */
const BAKE_STEPS = 12;

/** 합쳐도 그림이 같은 재질 (three 기본 메시 재질 — 셰이더를 바꾼 재질은 빼요) */
const KINDS = new Set(['MeshBasicMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshToonMaterial', 'MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshMatcapMaterial']);

/** 물체 · 재질 · 텍스처 · 함수를 번호로 (묶음 열쇠) */
const refIds = new WeakMap<object, number>();
let nextRef = 1;
const refOf = (o: object) => {
  let id = refIds.get(o);
  if (id === undefined) {
    id = nextRef++;
    refIds.set(o, id);
  }
  return id;
};

// ---------- 재질 값 ----------

/** 재질 값 비교에서 빼는 것 (그림과 상관없는 이름표 · 번호) */
const SKIP_KEYS = new Set(['uuid', 'name', 'version', 'userData', '_listeners']);
const EULER_ORDERS = ['XYZ', 'YZX', 'ZXY', 'XZY', 'YXZ', 'ZYX'];

const isPlain = (v: unknown) => v !== null && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype);
const isNumbers = (v: unknown) => v instanceof THREE.Color || v instanceof THREE.Vector2 || v instanceof THREE.Vector3 || v instanceof THREE.Euler || v instanceof THREE.Matrix3 || v instanceof THREE.Matrix4;

/** 색 · 벡터 · 오일러 · 행렬 안의 숫자 */
function readNumbers(out: number[], v: unknown) {
  if (v instanceof THREE.Color) out.push(v.r, v.g, v.b);
  else if (v instanceof THREE.Vector2) out.push(v.x, v.y);
  else if (v instanceof THREE.Vector3) out.push(v.x, v.y, v.z);
  else if (v instanceof THREE.Euler) out.push(v.x, v.y, v.z, EULER_ORDERS.indexOf(v.order));
  else if (v instanceof THREE.Matrix3 || v instanceof THREE.Matrix4) out.push(...v.elements);
}

/** v 안의 숫자가 b[j…] 와 같으면 다음 자리, 다르면 -1 */
function matchNumbers(v: unknown, b: number[], j: number): number {
  if (v instanceof THREE.Color) return v.r === b[j] && v.g === b[j + 1] && v.b === b[j + 2] ? j + 3 : -1;
  if (v instanceof THREE.Vector2) return v.x === b[j] && v.y === b[j + 1] ? j + 2 : -1;
  if (v instanceof THREE.Vector3) return v.x === b[j] && v.y === b[j + 1] && v.z === b[j + 2] ? j + 3 : -1;
  if (v instanceof THREE.Euler) return v.x === b[j] && v.y === b[j + 1] && v.z === b[j + 2] && EULER_ORDERS.indexOf(v.order) === b[j + 3] ? j + 4 : -1;
  if (v instanceof THREE.Matrix3 || v instanceof THREE.Matrix4) {
    const e = v.elements;
    for (let k = 0; k < e.length; k++) if (e[k] !== b[j + k]) return -1;
    return j + e.length;
  }
  return -1;
}

/**
 * 재질의 그림에 닿는 값 전부 — 처음에 한 번 읽어 두고(Object.values 한 번), 바뀌었는지는 같은 차례로 다시 읽어 비교해요
 * (ticks 를 여러 번 돌려 보는 동안 재질 수천 개를 봐서 빨라야 해요).
 * 값을 바꿔 넣으면(새 색 객체 포함) 같은 차례의 값이 달라지고, 색 · 벡터 안 숫자만 바꾸면 numBase 와 달라져요
 */
type Watch = { m: THREE.Material; keys: string[]; vals: unknown[]; skip: Uint8Array; numAt: number[]; numBase: number[]; jsonAt: number[]; jsonBase: string[] };

function watchOf(m: THREE.Material): Watch {
  const keys = Object.keys(m);
  const vals = Object.values(m);
  const w: Watch = { m, keys, vals, skip: new Uint8Array(keys.length), numAt: [], numBase: [], jsonAt: [], jsonBase: [] };
  keys.forEach((k, i) => {
    const v = vals[i];
    if (SKIP_KEYS.has(k)) w.skip[i] = 1;
    else if (isNumbers(v)) {
      w.numAt.push(i);
      readNumbers(w.numBase, v);
    } else if (isPlain(v)) {
      w.jsonAt.push(i);
      w.jsonBase.push(JSON.stringify(v));
    }
  });
  return w;
}

/** 처음 읽은 값 그대로인지 */
function unchanged(w: Watch): boolean {
  const now = Object.values(w.m);
  const { vals, skip } = w;
  if (now.length !== vals.length) return false;
  for (let i = 0; i < now.length; i++) {
    const a = now[i];
    const b = vals[i];
    // NaN 은 NaN 과 같다고 봐요
    if (a !== b && !skip[i] && (a === a || b === b)) return false;
  }
  let j = 0;
  for (const i of w.numAt) {
    j = matchNumbers(now[i], w.numBase, j);
    if (j < 0) return false;
  }
  for (let k = 0; k < w.jsonAt.length; k++) if (JSON.stringify(now[w.jsonAt[k]]) !== w.jsonBase[k]) return false;
  return true;
}

/** 묶음 열쇠: 재질 값이 다 같으면 같은 열쇠 (텍스처 · 함수 같은 참조는 같은 것이어야 같아요) */
function keyOfWatch(w: Watch): string {
  const out: unknown[] = [];
  w.keys.forEach((k, i) => {
    if (w.skip[i]) return;
    const v = w.vals[i];
    out.push(k);
    if (isNumbers(v)) {
      const nums: number[] = [];
      readNumbers(nums, v);
      out.push([v instanceof THREE.Color ? 'c' : v instanceof THREE.Vector2 ? 'v2' : v instanceof THREE.Vector3 ? 'v3' : v instanceof THREE.Euler ? 'e' : 'm', nums]);
    } else if (isPlain(v)) out.push(JSON.stringify(v));
    else if (v !== null && (typeof v === 'object' || typeof v === 'function')) out.push(`#${refOf(v)}`);
    else out.push(v);
  });
  return JSON.stringify(out);
}

// ---------- 메시 · 물체 자리 ----------

/** 메시가 그리는 데 쓰는 것 (재질 · 꼭짓점이 바뀌었는지) — 처음 값 */
const versionOf = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => ('version' in a ? a.version : a.data.version);
function meshState(m: THREE.Mesh): unknown[] {
  const g = m.geometry;
  const out: unknown[] = [m.material, g, m.renderOrder, m.castShadow, m.receiveShadow, m.layers.mask, m.frustumCulled, g.drawRange.start, g.drawRange.count, g.index, g.index?.version];
  for (const k in g.attributes) out.push(k, g.attributes[k], versionOf(g.attributes[k]));
  if (Array.isArray(m.material)) out.push(...m.material);
  return out;
}
function meshUnchanged(m: THREE.Mesh, b: unknown[]): boolean {
  const g = m.geometry;
  if (m.material !== b[0] || g !== b[1] || m.renderOrder !== b[2] || m.castShadow !== b[3] || m.receiveShadow !== b[4] || m.layers.mask !== b[5] || m.frustumCulled !== b[6]) return false;
  if (g.drawRange.start !== b[7] || g.drawRange.count !== b[8] || g.index !== b[9] || g.index?.version !== b[10]) return false;
  let j = 11;
  for (const k in g.attributes) {
    const a = g.attributes[k];
    if (b[j] !== k || b[j + 1] !== a || b[j + 2] !== versionOf(a)) return false;
    j += 3;
  }
  // 재질 배열은 안에 든 재질도 그대로인지
  if (Array.isArray(m.material)) for (const x of m.material) if (b[j++] !== x) return false;
  return j === b.length;
}

/**
 * 물체 자리 (위치 · 쿼터니언 · 크기 · 오일러 · 보이기 · 부모 · 손으로 정한 행렬) — 한 배열에 숫자로 담아 둬요 (물체가 수천 개).
 * 되돌릴 때 회전은 오일러 값 그대로 (같은 방향의 다른 값으로 바뀌면 뒤에 rotation.z 만 바꾸는 움직임이 틀어져요)
 */
const POSE = 13;
type Poses = { buf: Float64Array; order: string[]; visible: Uint8Array; parent: (THREE.Object3D | null)[]; matrix: (THREE.Matrix4 | null)[] };

function posesOf(objs: THREE.Object3D[]): Poses {
  const p: Poses = { buf: new Float64Array(objs.length * POSE), order: [], visible: new Uint8Array(objs.length), parent: [], matrix: [] };
  objs.forEach((o, i) => {
    const b = i * POSE;
    p.buf[b] = o.position.x;
    p.buf[b + 1] = o.position.y;
    p.buf[b + 2] = o.position.z;
    p.buf[b + 3] = o.quaternion.x;
    p.buf[b + 4] = o.quaternion.y;
    p.buf[b + 5] = o.quaternion.z;
    p.buf[b + 6] = o.quaternion.w;
    p.buf[b + 7] = o.scale.x;
    p.buf[b + 8] = o.scale.y;
    p.buf[b + 9] = o.scale.z;
    p.buf[b + 10] = o.rotation.x;
    p.buf[b + 11] = o.rotation.y;
    p.buf[b + 12] = o.rotation.z;
    p.order.push(o.rotation.order);
    p.visible[i] = o.visible ? 1 : 0;
    p.parent.push(o.parent);
    p.matrix.push(o.matrixAutoUpdate ? null : o.matrix.clone());
  });
  return p;
}

function samePose(o: THREE.Object3D, p: Poses, i: number): boolean {
  const b = p.buf;
  const k = i * POSE;
  const m = p.matrix[i];
  return (
    o.parent === p.parent[i] &&
    o.position.x === b[k] &&
    o.position.y === b[k + 1] &&
    o.position.z === b[k + 2] &&
    o.quaternion.x === b[k + 3] &&
    o.quaternion.y === b[k + 4] &&
    o.quaternion.z === b[k + 5] &&
    o.quaternion.w === b[k + 6] &&
    o.scale.x === b[k + 7] &&
    o.scale.y === b[k + 8] &&
    o.scale.z === b[k + 9] &&
    (o.visible ? 1 : 0) === p.visible[i] &&
    (m === null ? o.matrixAutoUpdate : !o.matrixAutoUpdate && o.matrix.equals(m))
  );
}

function restorePose(o: THREE.Object3D, p: Poses, i: number) {
  const b = p.buf;
  const k = i * POSE;
  const sameEuler = o.rotation.x === b[k + 10] && o.rotation.y === b[k + 11] && o.rotation.z === b[k + 12] && o.rotation.order === p.order[i];
  if (samePose(o, p, i) && sameEuler) return;
  o.position.set(b[k], b[k + 1], b[k + 2]);
  o.scale.set(b[k + 7], b[k + 8], b[k + 9]);
  o.visible = p.visible[i] === 1;
  // 쿼터니언 다음에 오일러 (오일러가 마지막이어야 x · y · z 값이 처음과 같아요)
  o.quaternion.set(b[k + 3], b[k + 4], b[k + 5], b[k + 6]);
  o.rotation.set(b[k + 10], b[k + 11], b[k + 12], p.order[i] as THREE.EulerOrder);
  const m = p.matrix[i];
  if (m) o.matrix.copy(m);
}

// ---------- 합쳐도 되는지 ----------

/** 합쳐도 그림이 같은 재질인지 */
function plainMaterial(m: THREE.Material): boolean {
  const any = m as THREE.Material & { displacementMap?: unknown; normalMap?: unknown; normalMapType?: number; transmission?: number; wireframe?: boolean };
  return (
    KINDS.has(m.type) &&
    m.visible &&
    !m.transparent &&
    m.depthTest &&
    m.depthWrite &&
    m.colorWrite &&
    !m.stencilWrite &&
    m.blending === THREE.NormalBlending &&
    !m.polygonOffset &&
    !m.alphaHash &&
    !m.clippingPlanes &&
    !Object.hasOwn(m, 'onBeforeCompile') &&
    !Object.hasOwn(m, 'customProgramCacheKey') &&
    !any.wireframe &&
    !any.displacementMap &&
    !(any.normalMap && any.normalMapType === THREE.ObjectSpaceNormalMap) &&
    !(any.transmission && any.transmission > 0)
  );
}

/** 꼭짓점 모양 (속성 이름 · 크기 · 형식) — 같아야 한 덩어리로 합쳐요. 못 합치는 모양이면 null */
function layoutOf(g: THREE.BufferGeometry): string | null {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const float3 = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => a instanceof THREE.BufferAttribute && a.itemSize === 3 && a.array instanceof Float32Array && !a.normalized;
  if (!pos || !float3(pos) || (nor && !float3(nor)) || g.attributes.tangent || Object.keys(g.morphAttributes).length) return null;
  if (g.index && !(g.index instanceof THREE.BufferAttribute)) return null;
  const parts: string[] = [g.index ? 'i' : 'n'];
  for (const name of Object.keys(g.attributes).sort()) {
    const a = g.attributes[name];
    if (!(a instanceof THREE.BufferAttribute)) return null;
    parts.push(`${name}:${a.itemSize}:${a.normalized ? 1 : 0}:${a.array.constructor.name}:${a.gpuType}`);
  }
  const count = g.index ? g.index.count : pos.count;
  if (g.drawRange.start !== 0 || g.drawRange.count < count) return null;
  return parts.join(',');
}

/** 합쳐도 되는 메시인지 (메시 자체만 — 재질은 조각마다 piecesOf 가 봐요) */
function plainMesh(m: THREE.Mesh): boolean {
  return (
    !(m instanceof THREE.InstancedMesh) &&
    !(m instanceof THREE.SkinnedMesh) &&
    !('isBatchedMesh' in m) &&
    m.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
    m.onAfterRender === THREE.Object3D.prototype.onAfterRender &&
    !m.customDepthMaterial &&
    !m.customDistanceMaterial &&
    !m.morphTargetInfluences?.length
  );
}

type Tap = { info?: unknown; bg?: unknown };

/** 누르면 어디로 가는지 (stage.tap: 위로 올라가며 처음 만나는 userData.info · bg) */
function tapOf(o: THREE.Object3D): Tap | null {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    const u = p.userData;
    if (u.info || u.bg) return { info: u.info, bg: u.bg };
  }
  return null;
}

/** three 의 그리는 순서 묶음 (가장 가까운 Group 의 renderOrder) */
function groupOrderOf(o: THREE.Object3D | null): number {
  for (let p = o; p; p = p.parent) if (p instanceof THREE.Group) return p.renderOrder;
  return 0;
}

/** 같이 움직이는 덩어리: 위로 올라가며 처음 만나는 움직이는 물체 (없으면 장면). 가는 길에 숨은 물체가 있으면 null (안 그려져요) */
function anchorOf(m: THREE.Mesh, sc: THREE.Scene, moving: Set<THREE.Object3D>): THREE.Object3D | null {
  if (!m.visible) return null;
  for (let p = m.parent; p; p = p.parent) {
    if (p === sc || moving.has(p)) return p;
    if (!p.visible) return null;
  }
  return null;
}

/** 덩어리 기준 자리 = 덩어리 아래로 내려가며 각자 자리를 곱한 것 (three 의 matrixWorld 와 같은 순서) */
function relMatrix(m: THREE.Object3D, anchor: THREE.Object3D): THREE.Matrix4 {
  const path: THREE.Object3D[] = [];
  for (let p: THREE.Object3D | null = m; p && p !== anchor; p = p.parent) path.push(p);
  const rel = new THREE.Matrix4();
  for (let i = path.length - 1; i >= 0; i--) rel.multiply(path[i].matrix);
  return rel;
}

type Range = { start: number; count: number };
/** 그리는 조각: 재질 하나면 통째로(range 없음), 면마다 재질이 다르면(재질 배열) geometry.groups 하나가 한 조각 — three 도 조각마다 따로 그려요 */
type Piece = { material: THREE.Material; range: Range | null };

type Moving = { objs: Set<THREE.Object3D>; mats: Set<THREE.Material>; meshes: Set<THREE.Mesh> };

/** 메시가 그리는 조각들. 하나라도 못 합치는 재질이면 null (그 메시는 통째로 그대로 둬요) */
function piecesOf(m: THREE.Mesh, moving: Moving): Piece[] | null {
  const ok = (mat: THREE.Material) => !moving.mats.has(mat) && plainMaterial(mat);
  if (!Array.isArray(m.material)) return ok(m.material) ? [{ material: m.material, range: null }] : null;
  const g = m.geometry;
  const total = g.index ? g.index.count : g.attributes.position.count;
  const pieces: Piece[] = [];
  for (const gr of g.groups) {
    const mat = m.material[gr.materialIndex ?? 0];
    // three 도 안 그리는 조각 (재질이 없거나 숨김)
    if (!mat || !mat.visible) continue;
    if (!ok(mat)) return null;
    const start = Math.max(0, gr.start);
    const end = Math.min(total, gr.start + gr.count);
    if (end > start) pieces.push({ material: mat, range: { start, count: end - start } });
  }
  return pieces.length ? pieces : null;
}

// ---------- 합친 메시 만들기 ----------

type Member = { mesh: THREE.Mesh; material: THREE.Material; rel: THREE.Matrix4; range: Range | null };
type Group = { anchor: THREE.Object3D; tap: Tap | null; members: Member[]; /** 모두 같은 꼭짓점 묶음 → InstancedMesh */ instanced: boolean };

/**
 * 이 재질의 셰이더가 읽는 꼭짓점 속성인지 (three r160 기본 재질): 안 읽는 속성은 합친 메시에 안 담아요 — 그림은 같고 메모리 · 시간만 줄어요.
 * 법선: MeshBasic 은 envMap 없으면 안 읽어요 (외곽선 inkMat). uv: uv 로 붙이는 텍스처가 없으면 안 읽어요 (gradientMap · envMap 은 uv 를 안 써요).
 * color: vertexColors 일 때만
 */
function readsAttribute(m: THREE.Material, name: string): boolean {
  if (name === 'normal') return !(m instanceof THREE.MeshBasicMaterial) || !!m.envMap;
  if (name === 'uv') return Object.entries(m).some(([k, v]) => v instanceof THREE.Texture && k !== 'gradientMap' && k !== 'envMap');
  if (name === 'color') return !!m.vertexColors;
  return true;
}

const sameKind = (arr: THREE.TypedArray, length: number): THREE.TypedArray => {
  const Kind = arr.constructor as new (n: number) => THREE.TypedArray;
  return new Kind(length);
};

/** 조각이 쓰는 꼭짓점 (verts: 원래 번호를 쓰는 차례대로 · null 이면 first 부터 count 개) · 그 조각의 삼각형 (새 번호) */
type Source = { verts: number[] | null; first: number; count: number; index: ArrayLike<number> | null };

function sourceOf(g: THREE.BufferGeometry, range: Range | null): Source {
  const n = g.attributes.position.count;
  if (!g.index) return { verts: null, first: range ? range.start : 0, count: range ? range.count : n, index: null };
  const idx = g.index.array;
  if (!range) return { verts: null, first: 0, count: n, index: idx };
  // 재질 배열 조각: 이 조각이 쓰는 꼭짓점만 새 번호로
  const map = new Int32Array(n).fill(-1);
  const verts: number[] = [];
  const out = new Uint32Array(range.count);
  for (let i = 0; i < range.count; i++) {
    const v = idx[range.start + i];
    if (map[v] < 0) {
      map[v] = verts.length;
      verts.push(v);
    }
    out[i] = map[v];
  }
  return { verts, first: 0, count: verts.length, index: out };
}

type Part = { start: number; count: number; sphere: THREE.Sphere };

/**
 * 합친 메시 누르기: 원래 조각마다 (조각의 둘레 공 → 그 조각의 삼각형만) three 의 광선 검사를 그대로 써요.
 * 합친 메시 전체를 훑으면 한 번 누를 때 수십만 삼각형을 봐서 폰에서 늦어요
 */
function partRaycast(parts: Part[]) {
  return function raycast(this: THREE.Mesh, raycaster: THREE.Raycaster, hits: THREE.Intersection[]) {
    const g = this.geometry;
    const sphere = g.boundingSphere;
    const box = g.boundingBox;
    const { start, count } = g.drawRange;
    g.boundingBox = null;
    try {
      for (const p of parts) {
        g.boundingSphere = p.sphere;
        g.setDrawRange(p.start, p.count);
        THREE.Mesh.prototype.raycast.call(this, raycaster, hits);
      }
    } finally {
      g.boundingSphere = sphere;
      g.boundingBox = box;
      g.setDrawRange(start, count);
    }
  };
}

/**
 * 한 묶음을 메시 하나로 (장면은 아직 안 건드려요): 원래 꼭짓점을 덩어리 기준 자리로 옮겨 한 배열에 바로 담아요.
 * 계산은 three 의 applyMatrix4 · applyNormalMatrix 와 같은 식 · 같은 순서예요.
 * 뒤집힌 자리(행렬식 < 0)는 삼각형 순서도 뒤집어 앞면 · 뒷면이 그대로예요 (three 는 그런 메시를 앞면 방향을 바꿔 그려요)
 */
function buildMerged(group: Group): THREE.Mesh {
  const { members } = group;
  const proto = members[0].mesh.geometry;
  const names = Object.keys(proto.attributes).filter((name) => readsAttribute(members[0].material, name));
  const indexed = proto.index !== null;
  const srcs = members.map(({ mesh, range }) => sourceOf(mesh.geometry, range));
  let nv = 0;
  let ni = 0;
  srcs.forEach((src) => {
    nv += src.count;
    ni += src.index ? src.index.length : 0;
  });
  const out = names.map((name) => sameKind((proto.attributes[name] as THREE.BufferAttribute).array, nv * proto.attributes[name].itemSize));
  const index = indexed ? (nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)) : null;
  const parts: Part[] = [];
  const nm = new THREE.Matrix3();
  let vAt = 0;
  let iAt = 0;
  members.forEach(({ mesh, rel }, k) => {
    const src = srcs[k];
    const g = mesh.geometry;
    const flip = rel.determinant() < 0;
    const e = rel.elements;
    const n = nm.getNormalMatrix(rel).elements;
    const inOrder = !flip && !src.verts;
    // 담는 차례: j 번째로 담을 꼭짓점의 원래 번호. 뒤집을 때(인덱스 없는 메시)는 삼각형마다 2 · 3번째를 바꿔 담아요
    const order = new Uint32Array(src.count);
    for (let j = 0; j < src.count; j++) {
      const r = j % 3;
      const at = flip && !indexed && j - r + 2 < src.count && r ? (r === 1 ? j + 1 : j - 1) : j;
      order[j] = src.verts ? src.verts[at] : src.first + at;
    }
    names.forEach((name, a) => {
      const attr = g.attributes[name] as THREE.BufferAttribute;
      const from = attr.array;
      const size = attr.itemSize;
      const to = out[a];
      const o0 = vAt * size;
      if (name === 'position') {
        for (let j = 0; j < src.count; j++) {
          const v = order[j] * 3;
          const o = o0 + j * 3;
          const x = from[v];
          const y = from[v + 1];
          const z = from[v + 2];
          const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
          to[o] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
          to[o + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
          to[o + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
        }
      } else if (name === 'normal') {
        for (let j = 0; j < src.count; j++) {
          const v = order[j] * 3;
          const o = o0 + j * 3;
          const x = from[v];
          const y = from[v + 1];
          const z = from[v + 2];
          const nx = n[0] * x + n[3] * y + n[6] * z;
          const ny = n[1] * x + n[4] * y + n[7] * z;
          const nz = n[2] * x + n[5] * y + n[8] * z;
          const inv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          to[o] = nx * inv;
          to[o + 1] = ny * inv;
          to[o + 2] = nz * inv;
        }
      } else if (inOrder) to.set(from.subarray(src.first * size, (src.first + src.count) * size), o0);
      else for (let j = 0; j < src.count; j++) for (let c = 0; c < size; c++) to[o0 + j * size + c] = from[order[j] * size + c];
    });
    if (index && src.index) {
      const si = src.index;
      for (let j = 0; j < si.length; j++) {
        const r = j % 3;
        const at = flip && j - r + 2 < si.length && r ? (r === 1 ? j + 1 : j - 1) : j;
        index[iAt + j] = vAt + si[at];
      }
    }
    const sphere = g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere) ?? new THREE.Sphere();
    const count = src.index ? src.index.length : src.count;
    parts.push({ start: indexed ? iAt : vAt, count, sphere: sphere.clone().applyMatrix4(rel) });
    vAt += src.count;
    iAt += src.index ? src.index.length : 0;
  });
  const geo = new THREE.BufferGeometry();
  names.forEach((name, a) => {
    const attr = proto.attributes[name] as THREE.BufferAttribute;
    const c = new THREE.BufferAttribute(out[a], attr.itemSize, attr.normalized);
    c.gpuType = attr.gpuType;
    geo.setAttribute(name, c);
  });
  if (index) geo.setIndex(new THREE.BufferAttribute(index, 1));
  const first = members[0].mesh;
  const mesh = new THREE.Mesh(geo, members[0].material);
  mesh.name = 'merged-static';
  mesh.castShadow = first.castShadow;
  mesh.receiveShadow = first.receiveShadow;
  mesh.renderOrder = first.renderOrder;
  mesh.frustumCulled = first.frustumCulled;
  mesh.layers.mask = first.layers.mask;
  mesh.matrixAutoUpdate = false;
  if (group.tap?.info) mesh.userData.info = group.tap.info;
  if (group.tap?.bg) mesh.userData.bg = group.tap.bg;
  mesh.raycast = partRaycast(parts);
  return mesh;
}

/**
 * 자리 행렬의 세 축이 서로 직각인지 (돌리기 · 늘이기만): three 의 InstancedMesh 는 자리마다 법선 행렬 대신 축 길이로 나눠 계산해서
 * 기울인 자리면 빛이 원래와 달라져요 (three r160 defaultnormal_vertex: shear transforms in the instance matrix are not supported)
 */
function noShear(m: THREE.Matrix4) {
  const e = m.elements;
  const dot = (a: number, b: number) => e[a] * e[b] + e[a + 1] * e[b + 1] + e[a + 2] * e[b + 2];
  const square = [dot(0, 0), dot(4, 4), dot(8, 8)];
  const right = (a: number, b: number) => dot(a, b) ** 2 <= 1e-10 * square[a / 4] * square[b / 4];
  return right(0, 4) && right(0, 8) && right(4, 8);
}

/**
 * 같은 꼭짓점 묶음을 쓰는 묶음(구름 공)은 꼭짓점을 옮겨 담지 않고 InstancedMesh 하나로: 메시마다의 자리(덩어리 기준)를 instanceMatrix 로 —
 * 그리기 수는 합친 메시와 같고 꼭짓점은 원래 하나를 같이 써요. 누르기는 three 가 자리마다 원래 꼭짓점으로 광선을 쏴요
 */
function buildInstanced(group: Group): THREE.InstancedMesh {
  const { members } = group;
  const first = members[0].mesh;
  const mesh = new THREE.InstancedMesh(first.geometry, members[0].material, members.length);
  members.forEach(({ rel }, i) => mesh.setMatrixAt(i, rel));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.name = 'merged-instanced';
  mesh.castShadow = first.castShadow;
  mesh.receiveShadow = first.receiveShadow;
  mesh.renderOrder = first.renderOrder;
  mesh.frustumCulled = first.frustumCulled;
  mesh.layers.mask = first.layers.mask;
  mesh.matrixAutoUpdate = false;
  if (group.tap?.info) mesh.userData.info = group.tap.info;
  if (group.tap?.bg) mesh.userData.bg = group.tap.bg;
  mesh.computeBoundingSphere();
  return mesh;
}

/** 합친 메시를 장면에서 빼요. 안 합친 자손(움직이는 것 · 반투명 …)이 있으면 같은 자리의 빈 물체에 달아 둬요 */
function detach(m: THREE.Mesh, merged: Set<THREE.Object3D>) {
  const parent = m.parent;
  if (!parent) return;
  let keeps = false;
  m.traverse((d) => {
    if (d !== m && !merged.has(d)) keeps = true;
  });
  if (!keeps) {
    parent.remove(m);
    return;
  }
  const ph = new THREE.Object3D();
  ph.name = m.name;
  ph.position.copy(m.position);
  ph.rotation.copy(m.rotation);
  ph.quaternion.copy(m.quaternion);
  ph.scale.copy(m.scale);
  ph.matrixAutoUpdate = m.matrixAutoUpdate;
  ph.matrix.copy(m.matrix);
  ph.layers.mask = m.layers.mask;
  if (m.userData.info) ph.userData.info = m.userData.info;
  if (m.userData.bg) ph.userData.bg = m.userData.bg;
  parent.children[parent.children.indexOf(m)] = ph;
  ph.parent = parent;
  m.parent = null;
  [...m.children].forEach((c) => ph.add(c));
}

// ---------- 단계 ----------

type Job = {
  S: MergeStage;
  objs: THREE.Object3D[];
  poses: Poses;
  /** 움직이는지 볼 물체 (합칠 수 있는 메시와 그 조상) 의 objs 번호 */
  watched: number[];
  /** 합칠 수 있는 메시 (움직이는지는 아직 몰라요) · 그 꼭짓점 모양 */
  meshes: THREE.Mesh[];
  layouts: Map<THREE.BufferGeometry, string | null>;
  states: unknown[][];
  watches: Watch[];
  rider: THREE.Object3D | null;
  riderPose: Poses | null;
  moving: Moving;
  /** ticks 를 돌려 보는 중 (물체 자리가 처음과 달라요) */
  probing: boolean;
  failed: boolean;
  groups: Group[];
  bins: number[][];
  meshesOut: (THREE.Mesh | null)[];
  report: MergeReport | null;
  before: number;
  ms: number;
  longest: number;
};

const countMeshes = (sc: THREE.Scene) => {
  let n = 0;
  sc.traverse((o) => {
    if (o instanceof THREE.Mesh) n++;
  });
  return n;
};

const materialsOf = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]);

function startJob(S: MergeStage): Job {
  const objs: THREE.Object3D[] = [];
  S.sc.traverse((o) => objs.push(o));
  // 꼭짓점 모양은 꼭짓점 묶음마다 한 번 (외곽선은 몸과 같은 꼭짓점을 써요)
  const layouts = new Map<THREE.BufferGeometry, string | null>();
  const layout = (g: THREE.BufferGeometry) => {
    let l = layouts.get(g);
    if (l === undefined) {
      l = layoutOf(g);
      layouts.set(g, l);
    }
    return l;
  };
  // 움직이지만 않으면 합칠 수 있는 메시 (메시 종류 · 꼭짓점 모양 · 재질만 봐요)
  const meshes = objs.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && plainMesh(o) && layout(o.geometry) !== null && materialsOf(o).every((x) => !x.visible || plainMaterial(x)));
  // 움직이는지 볼 물체: 합칠 수 있는 메시와 그 조상 (나머지는 움직여도 합치기와 상관없어요 · 되돌리기는 모두)
  const at = new Map(objs.map((o, i) => [o, i]));
  const seen = new Set<THREE.Object3D>();
  meshes.forEach((m) => {
    for (let p: THREE.Object3D | null = m; p && !seen.has(p); p = p.parent) seen.add(p);
  });
  const mats = new Set<THREE.Material>();
  meshes.forEach((m) => materialsOf(m).forEach((x) => mats.add(x)));
  const rider = S.rider?.s ?? null;
  return {
    S,
    objs,
    poses: posesOf(objs),
    watched: [...seen].map((o) => at.get(o)).filter((i): i is number => i !== undefined),
    meshes,
    layouts,
    states: meshes.map(meshState),
    watches: [...mats].map(watchOf),
    rider,
    riderPose: rider ? posesOf([rider]) : null,
    moving: { objs: new Set(), mats: new Set(), meshes: new Set() },
    probing: true,
    failed: false,
    groups: [],
    bins: [],
    meshesOut: [],
    report: null,
    before: countMeshes(S.sc),
    ms: 0,
    longest: 0,
  };
}

/** t 초의 모습으로 ticks 를 돌려 보고, 처음과 달라진 물체 · 메시 · 재질을 모아요 */
function probeAt(job: Job, t: number) {
  const { objs, poses, meshes, states, moving } = job;
  job.S.ticks.forEach((f) => f(t));
  for (const i of job.watched) {
    const o = objs[i];
    if (!moving.objs.has(o) && !samePose(o, poses, i)) moving.objs.add(o);
  }
  meshes.forEach((m, i) => {
    if (!moving.meshes.has(m) && !meshUnchanged(m, states[i])) moving.meshes.add(m);
  });
  job.watches.forEach((w) => {
    if (!moving.mats.has(w.m) && !unchanged(w)) moving.mats.add(w.m);
  });
}

/**
 * ticks 가 visible 에 값을 넣는 물체(같은 값이어도)는 움직이는 걸로 봐요: visible 을 거꾸로 해 두고 ticks(t) 를 한 번 더 돌리면
 * 값을 넣는 물체만 거꾸로 해 둔 값이 바뀌어요. 시각마다 값만 견주면 2.5초 중 0.5초만 숨는 간판(일본어 스터디 맵 네온)이
 * 돌려 보는 시각에 안 걸릴 수 있었어요 (리뷰 2026-12-09). 값만 잠깐 바꿔요 — visible 을 접근자로 바꾸면 엔진이 그 물체를
 * 느린 모드(사전 모드)로 바꿔서, 장면에 남는 물체를 프레임마다 읽는 three 가 느려져요
 */
function probeVisibleWrites(job: Job, t: number) {
  const { objs, watched, moving } = job;
  const was = watched.map((i) => objs[i].visible);
  watched.forEach((i, k) => {
    objs[i].visible = !was[k];
  });
  job.S.ticks.forEach((f) => f(t));
  watched.forEach((i, k) => {
    const o = objs[i];
    if (o.visible === was[k]) moving.objs.add(o);
    o.visible = was[k];
  });
}

/**
 * 한 시각 돌려 보기 = 한 단계: 돌려 보고 바로 처음 자리로 되돌려요. 단계 사이(다음 프레임 · 새 GL 판에 붙여 바로 그리기)엔
 * 늘 처음 자리예요 — 전엔 끝에 한 번 되돌려서, 사이에 그리면 돌려 본 자리로 한 장이 그려졌어요 (리뷰 2026-12-09).
 * 모두 한 단계로 하면 일본어 여행 맵에서 한 번에 38ms(PC) 라 폰에서 멈칫해요
 */
function probeStep(job: Job, t: number, first: boolean) {
  try {
    probeAt(job, t);
    if (first) probeVisibleWrites(job, t);
  } finally {
    restorePoses(job);
  }
}

function restorePoses(job: Job) {
  job.objs.forEach((o, i) => restorePose(o, job.poses, i));
  if (job.rider && job.riderPose) restorePose(job.rider, job.riderPose, 0);
}

/** 물체 자리를 ticks 돌려 보기 전으로 (첫 그림은 원래대로 draw 가 ticks(0) 으로 맞춰요) */
function endProbe(job: Job) {
  if (!job.probing) return;
  job.probing = false;
  restorePoses(job);
}

/** 묶기: 같은 덩어리 · 같은 재질 값 · 같은 그림자 · 그리는 순서 · 꼭짓점 모양 · 누르는 대상. 합칠 묶음을 단계마다 비슷한 꼭짓점 수로 나눠요 */
function planGroups(job: Job) {
  const { sc } = job.S;
  const { moving } = job;
  sc.updateMatrixWorld(true);
  const watchOfMat = new Map(job.watches.map((w) => [w.m, w]));
  const keyIds = new Map<string, number>();
  const matKeys = new Map<THREE.Material, number>();
  const keyOfMaterial = (m: THREE.Material) => {
    let id = matKeys.get(m);
    if (id === undefined) {
      const k = keyOfWatch(watchOfMat.get(m) ?? watchOf(m));
      id = keyIds.get(k);
      if (id === undefined) {
        id = keyIds.size;
        keyIds.set(k, id);
      }
      matKeys.set(m, id);
    }
    return id;
  };
  const layouts = new Map<string, number>();
  const groups = new Map<string, Group>();
  const items: { member: Member; anchor: THREE.Object3D; tap: Tap | null; base: string; share: string | null }[] = [];
  for (const o of job.meshes) {
    if (moving.objs.has(o) || moving.meshes.has(o) || !plainMesh(o)) continue;
    const pieces = piecesOf(o, moving);
    const layout = job.layouts.get(o.geometry);
    if (!pieces || !layout) continue;
    const anchor = anchorOf(o, sc, moving.objs);
    // three 는 가장 가까운 Group 의 renderOrder 로 순서를 묶어요 — 합친 메시(덩어리 아래)와 같아야 해요
    const order = groupOrderOf(o.parent);
    if (!anchor || order !== groupOrderOf(anchor)) continue;
    if (!layouts.has(layout)) layouts.set(layout, layouts.size);
    const rel = relMatrix(o, anchor);
    // 뒤집힌 자리는 three 가 메시마다 앞면 방향을 바꿔 그리고, 기울인(shear) 자리는 InstancedMesh 의 법선 계산이 달라서 못 묶어요 (꼭짓점 옮겨 담기로)
    const share = o.geometry.attributes.position.count >= INSTANCE_VERTS && rel.determinant() > 0 && noShear(rel);
    for (const { material, range } of pieces) {
      const ink = material === inkMat;
      const tap = ink ? null : tapOf(o);
      const base = [
        refOf(anchor),
        keyOfMaterial(material),
        o.castShadow ? 1 : 0,
        o.receiveShadow ? 1 : 0,
        o.renderOrder,
        o.frustumCulled ? 1 : 0,
        o.layers.mask,
        order,
        layouts.get(layout),
        ink ? 'ink' : tap ? `${tap.info ? refOf(tap.info as object) : 0}|${String(tap.bg)}` : '-',
      ].join('|');
      items.push({ member: { mesh: o, material, rel, range }, anchor, tap, base, share: share && !range ? `${base}|inst:${refOf(o.geometry)}` : null });
    }
  }
  // 같은 꼭짓점 묶음이 한 묶음 안에 INSTANCE_MIN 넘게 있을 때만 InstancedMesh — 나머지 묶기 · 순서는 전과 같아요
  const shared = new Map<string, number>();
  for (const { share } of items) if (share) shared.set(share, (shared.get(share) ?? 0) + 1);
  for (const { member, anchor, tap, base, share } of items) {
    const instanced = !!share && (shared.get(share) ?? 0) >= INSTANCE_MIN;
    const key = instanced && share ? share : base;
    let g = groups.get(key);
    if (!g) {
      g = { anchor, tap, members: [], instanced };
      groups.set(key, g);
    }
    g.members.push(member);
  }
  // 재질 하나짜리 메시는 둘 이상일 때만 · 재질 배열 메시의 조각은 혼자여도 옮겨요 (원래 메시를 통째로 빼니까)
  job.groups = [...groups.values()].filter((g) => g.members.length > 1 || g.members.some((m) => m.range));
  const size = (g: Group) => (g.instanced ? g.members.length : g.members.reduce((n, m) => n + (m.range ? m.range.count : m.mesh.geometry.attributes.position.count), 0));
  const load = new Array<number>(BAKE_STEPS).fill(0);
  job.bins = Array.from({ length: BAKE_STEPS }, () => []);
  job.groups
    .map((g, i) => [i, size(g)])
    .sort((a, b) => b[1] - a[1])
    .forEach(([i, n]) => {
      const k = load.indexOf(Math.min(...load));
      job.bins[k].push(i);
      load[k] += n;
    });
  job.meshesOut = job.groups.map(() => null);
}

function bakeBin(job: Job, k: number) {
  for (const i of job.bins[k] ?? []) job.meshesOut[i] = job.groups[i].instanced ? buildInstanced(job.groups[i]) : buildMerged(job.groups[i]);
}

/** 장면 바꾸기: 덩어리에 합친 메시를 달고 원래 메시는 빼요 (위에서부터 — 부모가 빈 물체로 바뀌어도 자식이 따라가요) */
function applyJob(job: Job): MergeReport {
  const { sc } = job.S;
  const merged = new Set<THREE.Object3D>();
  job.groups.forEach((g, i) => {
    if (!job.meshesOut[i]) throw new Error('merge-static: 합친 메시가 비었어요');
    g.members.forEach(({ mesh }) => merged.add(mesh));
  });
  job.groups.forEach((g, i) => g.anchor.add(job.meshesOut[i] as THREE.Mesh));
  const depth = (o: THREE.Object3D) => {
    let d = 0;
    for (let p = o.parent; p; p = p.parent) d++;
    return d;
  };
  [...merged]
    .sort((a, b) => depth(a) - depth(b))
    .forEach((m) => {
      if (m instanceof THREE.Mesh) detach(m, merged);
    });
  sc.updateMatrixWorld(true);
  return { before: job.before, after: countMeshes(sc), groups: job.groups.length, merged: merged.size, moving: job.moving.objs.size, ms: 0, longest: 0 };
}

/**
 * 합치기를 단계로 나눠 돌려줘요 (world-view 가 첫 그림 준비처럼 프레임 사이사이 하나씩 불러요): 처음 값 읽기 → 움직이는 것 찾기
 * (시각마다 한 단계 · 돌려 보고 바로 되돌리기) → 묶기 → 합친 메시 만들기(나눠서) → 장면 바꾸기. 장면은 마지막 단계에서만 바뀌어요.
 * 어느 단계든 오류가 나면 물체 자리를 되돌리고 남은 단계는 건너뛰어요 (장면은 그대로). done: 끝나면 결과 · 못 합치면 null
 */
export function mergeSteps(S: MergeStage, done?: (report: MergeReport | null) => void): (() => void)[] {
  let job: Job | null = null;
  const finish = (report: MergeReport | null) => {
    if (job) job.failed = true;
    done?.(report);
  };
  const step = (run: (j: Job) => void) => () => {
    if (!job || job.failed) return;
    const t0 = Date.now();
    try {
      run(job);
    } catch (e) {
      if (__DEV__) console.warn('[gl] 합치기: 오류가 나서 장면을 그대로 그려요', e);
      try {
        endProbe(job);
      } catch {
        // 되돌리기마저 안 되면 ticks 가 첫 그림에서 다시 맞춰요
      }
      finish(null);
      return;
    }
    const dt = Date.now() - t0;
    job.ms += dt;
    job.longest = Math.max(job.longest, dt);
    if (job.report) finish({ ...job.report, ms: job.ms, longest: job.longest });
  };
  return [
    () => {
      const t0 = Date.now();
      try {
        job = startJob(S);
        job.ms = job.longest = Date.now() - t0;
      } catch (e) {
        if (__DEV__) console.warn('[gl] 합치기: 장면을 읽다 오류가 나서 그대로 그려요', e);
        finish(null);
      }
    },
    ...PROBE_T.map((t, k) => step((j) => probeStep(j, t, k === 0))),
    step(endProbe),
    step(planGroups),
    ...Array.from({ length: BAKE_STEPS }, (_, k) => step((j) => bakeBin(j, k))),
    step((j) => {
      j.report = applyJob(j);
    }),
  ];
}

/** 한 번에 합치기 (첫 그림을 바로 그릴 때 · 테스트) */
export function mergeStatic(S: MergeStage): MergeReport | null {
  let report: MergeReport | null = null;
  mergeSteps(S, (r) => {
    report = r;
  }).forEach((f) => f());
  return report;
}
