/**
 * 3D 섬 무대 (프로토타입 stage()) — expo-gl 의 GL 위에 three 렌더러 · 정사영 카메라 · 하늘빛 + 해 조명 · 부드러운 그림자.
 * - 이름표 · 팔로 캐릭터 · 아래 확대 카드는 HTML 대신 RN 화면이 그려요: 여기서는 3D 점을 화면 좌표로 바꿔 알려 줘요 (onFrame).
 * - 손가락: 짧게 누르면 그 자리로 확대(섬 · 정류장이면 아래 카드), 옆으로 끌면 정해진 범위 안에서 빙 돌아요 (OrbitControls 대신).
 * - 폰 성능: 그림자 지도 1024 · 화면이 안 보이면(paused) 그리지 않기 · 닫을 때 GPU 자원 정리.
 */
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { PixelRatio, Platform } from 'react-native';
import * as THREE from 'three';

export const INK = 0x1e1a2b;
/** 외곽선 재질 (눌렀을 때 맞은 물체에서 빼요) */
export const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

/** 섬 · 정류장 정보 (눌러서 확대했을 때 아래 카드) */
export type FocusInfo = { n: string; st: string; no: number; at: THREE.Vector3; k?: string; goT?: string; soonT?: string };

/** 이름표 (프로토타입 .m3-lv · .m3-tag · .m3-here) */
export type LabelSpec =
  | { kind: 'lv'; title: string; sub: string; st: string }
  /** no = 정류장(퀘스트) 번호 — 이름표를 눌러도 그 정류장이 열려요 */
  | { kind: 'tag'; text: string; no?: number }
  | { kind: 'min'; num: number; text: string; soon: boolean }
  | { kind: 'here'; text: string };

/** 팔로(내 캐릭터) 자리: s 의 위치 · 크기를 매 프레임 화면 좌표로 바꿔 RN 이 그려요 */
export type Rider = { s: THREE.Object3D | null; w: number; h: number; follow?: () => THREE.Vector3; base?: number };

/** 화면 쪽(React)과 주고받는 것 */
export type Host = {
  gl: ExpoWebGLRenderingContext;
  /** 화면 크기 (CSS px) */
  width: number;
  height: number;
  reduced: boolean;
  paused: boolean;
  /** 가벼운 그림 (메모리가 적거나 오래된 폰): 그림자 · 안티에일리어싱을 꺼요 */
  lite?: boolean;
  /** 그리다가 오류가 나면 (GL 을 잃음 · 셰이더 실패 등): 그리기를 멈추고 알려요 → 화면은 2D 지도로 바꿔요 */
  onError?: (e: unknown) => void;
  onLabels?: (labels: { spec: LabelSpec }[]) => void;
  /** 이름표 좌표 [x0, y0, x1, y1, …] · 캐릭터 [x, y(발), 높이 px, 좌우(1|-1), 가로 배율, 세로 배율] · 확대 중인지 */
  onFrame?: (labelXY: number[], rider: number[] | null, zoomed: boolean) => void;
  onFocus?: (info: FocusInfo | null) => void;
  /** 개발용 사진 찍기: 메시를 합치지 않아요 (scripts/capture-map-photos) */
  noMerge?: boolean;
};

export type StageOpts = { half: number; pos: THREE.Vector3; target: THREE.Vector3; bg: THREE.Texture | THREE.Color; az?: [number, number]; fog?: THREE.Fog };

export type Stage = ReturnType<typeof stage>;

/** expo-gl(폰)에는 없는 pixelStorei 옵션을 three 가 부르면 콘솔에 경고가 쌓여요 → 되는 것만 넘겨요 */
function quietPixelStore(gl: ExpoWebGLRenderingContext) {
  if (Platform.OS === 'web') return;
  const raw = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (p: number, v: number | boolean) => {
    if (p === gl.UNPACK_FLIP_Y_WEBGL || p === gl.UNPACK_ALIGNMENT) raw(p, v as number);
  };
}

/**
 * 들어올 때 도는 인트로 시간 (프로토타입은 프레임마다 0.022 → 약 0.75초였는데 앱에서는 느리게 느껴져서 빠르게).
 * 프레임 수가 아니라 움직임 시계(clock)로 세요 — 프레임 사이가 벌어져도 한 프레임에 STEP_MAX_MS 까지만 나아가요
 */
export const INTRO_MS = 380;
/**
 * 움직임 시계: 프레임 사이에 이만큼(ms)까지만 흘러요. JS 가 잠깐 멈췄다(다른 지도 만들기 등) 돌아와도
 * 분수 · 배가 훌쩍 건너뛰지 않고 멈춘 자리에서 이어져요. 멈춰 있던(paused) 동안은 흐르지 않아요
 */
const STEP_MAX_MS = 50;
/** 정류장 이름표 누르는 자리 (world-labels 의 tag · min 크기 + 손가락 여유) */
const LABEL_H = 20;
const LABEL_PAD = 8;
const LABEL_HALF_W = 44;
const LABEL_MIN_HALF_W = 16;
/** 누른 광선이 이만큼(월드 단위) 안에서 여러 면에 맞으면 같은 자리(겹친 면)로 봐요 */
const HIT_TIE = 1e-4;

/**
 * 누르면 무엇을 할지 정하는 물체: 위로 올라가며 처음 만나는 userData.info(정류장) · bg(배경) — 없으면 null.
 * tap · pickHit · 합치기(merge-static tapOf)가 이 하나를 같이 써요 (합친 메시가 원래 메시와 같게 눌리려면 셋이 같아야 해요)
 */
export function tapOwner(o: THREE.Object3D | null): THREE.Object3D | null {
  for (let p = o; p; p = p.parent) if (p.userData.info || p.userData.bg) return p;
  return null;
}

/** 누르면 하는 일: 정류장 열기(2) > 배경이라 돌아가기(1) > 그 자리로 다가가기(0) — 한 물체에 둘 다 있으면 배경 (tap 이 bg 를 먼저 봐요) */
const tapRank = (o: THREE.Object3D) => {
  const t = tapOwner(o);
  return !t ? 0 : t.userData.bg ? 1 : 2;
};

/**
 * 누른 자리의 물체: 가장 가까운 것 — 같은 거리(겹친 면)면 누르면 하는 일이 있는 것(정류장 > 배경)을 먼저.
 * 겹친 면은 그림에선 한쪽만 보이는데 광선은 꼭짓점 값의 마지막 자리 차이로 아무 쪽이나 먼저 맞아서, 같은 자리가 합치기 전후로
 * 달리 눌렸어요 (카페 강둑 띠 · 강 건너 둑 · 리뷰 2026-12-09)
 */
export function pickHit(hits: THREE.Intersection[]): THREE.Intersection | undefined {
  const first = hits[0];
  if (!first) return undefined;
  let best = first;
  let rank = tapRank(first.object);
  for (let i = 1; i < hits.length && hits[i].distance - first.distance <= HIT_TIE; i++) {
    const r = tapRank(hits[i].object);
    if (r > rank) {
      best = hits[i];
      rank = r;
    }
  }
  return best;
}

export function stage(host: Host, { half, pos, target, bg, az, fog }: StageOpts) {
  const { width: w, height: h } = host;
  let gl = host.gl;
  const web = Platform.OS === 'web';
  /** GL 하나에 three 렌더러 하나. 폰에서 GL 판이 새로 만들어지면(탭을 떠났다 오면) rebind 로 렌더러만 바꿔요 */
  const makeRenderer = (g: ExpoWebGLRenderingContext) => {
    quietPixelStore(g);
    // 웹은 GL 을 만들 때 아직 canvas 크기가 정해지기 전이라 화면 크기 × 화소 비율로 맞춰요 (폰은 GL 버퍼 크기 그대로)
    const bw = web ? Math.round(w * PixelRatio.get()) : g.drawingBufferWidth;
    const bh = web ? Math.round(h * PixelRatio.get()) : g.drawingBufferHeight;
    // three 가 찾는 canvas 모양만 흉내 (폰) · 웹은 진짜 canvas
    const canvas =
      web && (g as unknown as WebGL2RenderingContext).canvas
        ? (g as unknown as WebGL2RenderingContext).canvas
        : ({ width: bw, height: bh, style: {}, clientWidth: w, clientHeight: h, addEventListener: () => {}, removeEventListener: () => {}, getContext: () => g } as unknown as HTMLCanvasElement);
    const nr = new THREE.WebGLRenderer({ canvas, context: g as unknown as WebGL2RenderingContext, antialias: !host.lite });
    nr.setPixelRatio(1);
    nr.setSize(bw, bh, false);
    nr.shadowMap.enabled = !host.lite;
    nr.shadowMap.type = THREE.PCFSoftShadowMap;
    nr.outputColorSpace = THREE.SRGBColorSpace;
    return nr;
  };
  let r = makeRenderer(gl);

  const sc = new THREE.Scene();
  sc.background = bg;
  if (fog) sc.fog = fog;
  const a = h / w;
  const cam = new THREE.OrthographicCamera(-half, half, half * a, -half * a, 0.1, 200);
  cam.position.copy(pos);
  cam.lookAt(target);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xc9b99c, 1.45));
  const d = new THREE.DirectionalLight(0xffffff, 1.9);
  d.position.set(-6, 14, 9);
  d.castShadow = true;
  // 프로토타입 2048 → 폰 성능 때문에 1024 (웹은 그대로)
  const sm = Platform.OS === 'web' ? 2048 : 1024;
  d.shadow.mapSize.set(sm, sm);
  Object.assign(d.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
  d.shadow.bias = -0.0008;
  d.shadow.radius = 3;
  sc.add(d);

  // ---- 카메라 돌리기 (OrbitControls 의 방위각만 · 범위 az) ----
  const tgt = target.clone();
  const sph = new THREE.Spherical().setFromVector3(cam.position.clone().sub(tgt));
  const azMin = az ? az[0] : -Infinity;
  const azMax = az ? az[1] : Infinity;
  sph.phi = Math.min(1.2, Math.max(0.45, sph.phi));
  sph.theta = Math.min(azMax, Math.max(azMin, sph.theta));
  let spin = 0; // 손을 뗀 뒤 남은 회전 (감속)
  const applyOrbit = () => {
    cam.position.setFromSpherical(sph).add(tgt);
    cam.lookAt(tgt);
  };
  applyOrbit();
  const theta0 = sph.theta;

  const labels: { p: THREE.Vector3; spec: LabelSpec; dy: number }[] = [];
  const ticks: ((t: number) => void)[] = [];
  const v = new THREE.Vector3();
  const label = (p: THREE.Vector3, spec: LabelSpec, dy = 0) => {
    labels.push({ p: p.clone(), spec, dy });
  };

  // ---- 누르면 확대 ----
  const home = tgt.clone();
  const ray = new THREE.Raycaster();
  let tw: { a: THREE.Vector3; b: THREE.Vector3; za: number; zb: number; t: number; speed: number } | null = null;
  // 도는 인트로(프로토타입: 옆으로 0.42 라디안 돌며 0.78 → 1 배)는 replay 로만 시작해요 — 처음 그림은 늘 끝 자세
  let intro: { t: number; a: number; at?: number; base?: THREE.Vector3 } | null = null;
  /** speed: 한 프레임에 나아가는 몫 (0.045 ≈ 0.4초 · 점프 따라갈 땐 천천히) */
  const fly = (to: THREE.Vector3, z: number, speed = 0.045) => {
    tw = { a: tgt.clone(), b: to.clone(), za: cam.zoom, zb: z, t: 0, speed };
  };
  const reset = () => {
    host.onFocus?.(null);
    fly(home, 1);
  };
  const focus = (info: FocusInfo) => {
    fly(info.at, 2.3);
    api.onFocus?.(info);
    host.onFocus?.(info);
  };
  /** 정류장 번호(no)의 정보 (장면 · 섬) */
  const infoOf = (no: number) => {
    let found: FocusInfo | null = null;
    sc.traverse((o) => {
      const it = o.userData.info as FocusInfo | undefined;
      if (!found && it && it.no === no) found = it;
    });
    return found as FocusInfo | null;
  };
  /**
   * 번호로 열기 — 섬 번호를 누른 것과 같아요 (왼쪽 아래 이름 알약 · world-view 가 지도가 그려진 뒤에 불러요).
   * 첫 그림 전엔 열기 · 누르기 · 점프 · 끌기를 받지 않아요: 준비 중엔 합치기가 움직이는 것을 찾느라 ticks 를 여러 시각으로 돌려 봐서,
   * 그때 시작한 팔로로 달리기가 엉뚱한 자리에 남았어요 (리뷰 2026-12-09)
   */
  const focusNo = (no: number) => {
    if (!started) return;
    const it = infoOf(no);
    if (it) focus(it);
  };
  /**
   * 다음 장면으로 점프 (장면 연습을 다 끝내고 '다음 장면하러 가볼까요?'): 팔로로를 끝낸 장면(from) 옆에 놓고 다음 장면(to)으로 포물선 점프 · 카메라가 따라가요.
   * 아래 카드는 띄우지 않아요 (곧 그 장면이 열려요). 점프가 다 끝나기까지 걸리는 시간(ms)을 돌려줘요 · 그 장면이 지도에 없으면 0
   * 점프는 천천히 · 카메라도 천천히 따라가요 (다 빠르면 무슨 일이 일어났는지 안 보여요 · 2026-12-03)
   */
  const hop = (from: number, to: number) => {
    if (!started) return 0;
    const a = infoOf(from);
    const b = infoOf(to);
    if (!b) return 0;
    if (a) api.place?.(a);
    fly(b.at, 2.3, 0.038); // 줌인은 빠르게 (약 0.45초 · 사용자 요청 2026-12-03)
    api.hopMs = 0;
    api.onFocus?.(b, true);
    return api.hopMs || 1500;
  };
  /** 다음 퀘스트로 들어갈 때: 그 정류장으로 카메라가 천천히 더 다가가요 */
  const dive = (no: number) => {
    if (!started) return;
    const b = infoOf(no);
    if (b) fly(b.at, 3.6, 0.06); // 약 0.3초
  };
  /**
   * 정류장 이름표 · 번호 동그라미를 눌렀는지 (이름표는 3D 위에 그린 글자라 광선에 안 걸려요).
   * 이름표는 점 아래로 그려져요 — 가로는 가운데 기준, 세로는 점 조금 위부터 이름표 높이만큼. 여럿이면 가장 가까운 것
   */
  const labelAt = (x: number, y: number): FocusInfo | null => {
    const zoomed = cam.zoom > 1.5;
    let best: { d: number; no: number } | null = null;
    for (const l of labels) {
      const no = l.spec.kind === 'min' ? l.spec.num : l.spec.kind === 'tag' ? l.spec.no : undefined;
      if (no == null) continue;
      const [lx, ly0] = proj(l.p);
      const ly = ly0 + l.dy;
      const half = l.spec.kind === 'tag' || zoomed ? LABEL_HALF_W : LABEL_MIN_HALF_W;
      const dx = Math.abs(x - lx);
      if (dx > half || y < ly - LABEL_PAD || y > ly + LABEL_H + LABEL_PAD) continue;
      const d = dx + Math.abs(y - (ly + LABEL_H / 2));
      if (!best || d < best.d) best = { d, no };
    }
    return best ? infoOf(best.no) : null;
  };
  /** 화면 좌표(CSS px)를 눌렀을 때 */
  const tap = (x: number, y: number) => {
    if (!started) return;
    const near = labelAt(x, y);
    if (near) return focus(near);
    ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, -(y / h) * 2 + 1), cam);
    const hit = pickHit(ray.intersectObjects(sc.children, true).filter((q) => (q.object as THREE.Mesh).isMesh && (q.object as THREE.Mesh).material !== inkMat));
    const o = hit ? tapOwner(hit.object) : null;
    if (!hit || (o && o.userData.bg)) return reset();
    if (o && o.userData.info) return focus(o.userData.info as FocusInfo);
    if (cam.zoom > 1.3) return reset();
    host.onFocus?.(null);
    fly(hit.point, 1.8);
  };
  /** 옆으로 끌기: dx(px) 만큼 돌려요 */
  const drag = (dx: number) => {
    // 첫 그림 전 끌기는 받지 않아요 — 도는 표시 위에서 끈 만큼 지도가 두 번째 프레임에 훌쩍 돌았어요 (리뷰 2026-12-09)
    if (!started) return;
    sph.theta = Math.min(azMax, Math.max(azMin, sph.theta - (dx / w) * Math.PI));
    spin = -(dx / w) * Math.PI;
  };
  const release = () => {
    spin *= 0.9;
  };

  // ---- 그리기 ----
  let raf = 0;
  let alive = true;
  /** 다음 프레임을 부탁해 둔 상태 — 멈춘 동안엔 부탁하지 않고, 다시 보이면 wake 가 이어서 돌려요 */
  let looping = false;
  /**
   * 첫 그림을 그렸어요 (draw · rebind). 그 전엔 wake 해도 돌지 않아요 — 첫 그림 준비(텍스처 · 셰이더)를 프레임 사이사이
   * 나눠 하는 중에 고리가 먼저 돌면 남은 준비를 한 프레임에 몰아 해서 멈칫하고, 이름표보다 지도가 먼저 떠요
   */
  let started = false;
  /** 움직임 시계 (ms) · 지난 프레임 시각 (0 = 멈췄다 다시 시작) */
  let clock = 0;
  let lastAt = 0;
  let lastKey = '';
  let lastZoomed = false;
  const proj = (p: THREE.Vector3): [number, number] => {
    v.copy(p).project(cam);
    return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
  };
  /** 화면 1 단위가 몇 px (캐릭터 크기) */
  const ppu = () => (h * cam.zoom) / (cam.top - cam.bottom);
  const report = () => {
    if (!host.onFrame) return;
    // 카메라가 움직였을 때만 이름표 좌표를 새로 보내요
    const key = `${cam.position.x.toFixed(3)},${cam.position.y.toFixed(3)},${cam.position.z.toFixed(3)},${cam.zoom.toFixed(3)}`;
    let xy: number[] = [];
    if (key !== lastKey) {
      lastKey = key;
      xy = labels.flatMap(({ p, dy }) => {
        const [x, y] = proj(p);
        return [x, y + dy];
      });
    }
    let rider: number[] | null = null;
    const R = api.rider;
    if (R && R.s) {
      const [x, y] = proj(R.s.position);
      const sx = R.w ? Math.abs(R.s.scale.x) / R.w : 1;
      const sy = R.h ? R.s.scale.y / R.h : 1;
      rider = [x, y, R.h * ppu() * 1.05, R.s.scale.x < 0 ? -1 : 1, sx, sy];
    }
    const zoomed = cam.zoom > 1.5;
    if (zoomed !== lastZoomed) lastZoomed = zoomed;
    host.onFrame(xy, rider, zoomed);
  };
  /**
   * 한 장 그리기. GL 이 끊긴 판(지도를 빠르게 바꿀 때 폰에서 가끔)은 three 안에서 오류가 나요
   * → 앱을 멈추지 않고 이 지도만 그리기를 그만둬요 (바탕색만 남아요 · 다시 들어오면 새로 그려요)
   */
  const render = () => {
    try {
      r.render(sc, cam);
      gl.endFrameEXP();
      return true;
    } catch (e) {
      if (alive) {
        stopLoop();
        if (__DEV__) console.log('[gl] 3D 지도 그리기를 멈췄어요', e);
        host.onError?.(e); // 화면은 2D 지도로 바꿔요
      }
      return false;
    }
  };
  const step = () => {
    if (intro) {
      // 시계는 바꾼 뒤 첫 프레임부터 (바꾸는 순간 화면을 다시 그리느라 밀린 시간은 빼요)
      if (intro.at == null) intro.at = clock;
      intro.t = Math.min(1, (clock - intro.at) / INTRO_MS);
      const k = 1 - Math.pow(1 - intro.t, 4);
      const off = cam.position.clone().sub(tgt);
      const base = intro.base || (intro.base = off.clone());
      off.copy(base).applyAxisAngle(new THREE.Vector3(0, 1, 0), intro.a * (1 - k));
      cam.position.copy(tgt).add(off);
      cam.lookAt(tgt);
      cam.zoom = 0.78 + 0.22 * k;
      cam.updateProjectionMatrix();
      if (intro.t >= 1) intro = null;
    } else {
      if (Math.abs(spin) > 1e-4) {
        sph.theta = Math.min(azMax, Math.max(azMin, sph.theta + spin));
        spin *= 0.9;
      }
      applyOrbit();
    }
    if (tw) {
      tw.t = Math.min(1, tw.t + tw.speed);
      const k = 1 - Math.pow(1 - tw.t, 3);
      tgt.lerpVectors(tw.a, tw.b, k);
      if (!intro) applyOrbit();
      cam.zoom = tw.za + (tw.zb - tw.za) * k;
      cam.updateProjectionMatrix();
      if (tw.t >= 1) tw = null;
    }
  };
  const loop = () => {
    looping = false;
    if (!alive) return;
    // 멈춘 동안(다른 탭 · 화면 밖 · 앱이 내려감)은 다음 프레임을 부탁하지 않아요 — 미리 만들어 둔 숨은 지도 여러 장이
    // 1초에 수백 번씩 빈 프레임을 돌았어요. 다시 보이면 world-view 가 wake 로 이어서 돌려요 (그리는 모습은 그대로)
    if (host.paused) {
      lastAt = 0;
      return;
    }
    raf = requestAnimationFrame(loop);
    looping = true;
    const now = Date.now();
    clock += lastAt ? Math.min(now - lastAt, STEP_MAX_MS) : 16;
    lastAt = now;
    try {
      step();
      const t = clock / 1000;
      ticks.forEach((f) => f(t));
    } catch (e) {
      // 폰에서 프레임 오류가 그대로 올라가면 앱이 꺼져요 → 여기서 멈추고 화면에 알려요 (2D 지도로)
      stopLoop();
      host.onError?.(e);
      return;
    }
    if (render()) report();
  };
  /** 그리기 고리를 다시 돌려요 (멈췄다 다시 보일 때 · 이미 돌고 있으면 그대로 · 첫 그림 전이면 첫 그림이 돌려요) */
  const wake = () => {
    if (!alive || looping || !started) return;
    looping = true;
    raf = requestAnimationFrame(loop);
  };
  /** 그리기 그만 (GL 이 끊김 · 내려놓기 · 닫기) */
  const stopLoop = () => {
    alive = false;
    cancelAnimationFrame(raf);
    looping = false;
  };
  // 첫 장면 바로 그리기 — 다음 프레임까지 빈 화면이 보이지 않게 (셰이더 · 텍스처도 이때 GPU 에 올라가요)
  const draw = () => {
    firstPose();
    if (!render()) return;
    shown();
  };
  /** 첫 장 준비: 움직임을 0초 자리로 · 이름표를 world-view 에 알려요 (draw · 준비 중에 판이 바뀌어 rebind 가 첫 장을 그릴 때) */
  const firstPose = () => {
    ticks.forEach((f) => f(0));
    host.onLabels?.(labels.map(({ spec }) => ({ spec })));
  };
  /** 그렸어요 (첫 그림 · 새 판에 붙인 첫 장): 그리기 고리를 돌려요 · 이제 누르기 · 열기를 받아요 */
  const shown = () => {
    started = true;
    report();
    wake();
  };
  /**
   * 첫 그림 전에 나눠서 할 일 — 텍스처 하나씩(폰: 이때 soft-canvas 가 칠해요) GPU 에 올리고, 마지막에 셰이더 준비.
   * 한 번에 하면 폰에서 JS 가 1~3초 멈춰요 → world-view 가 프레임 사이사이 하나씩 불러요 (그동안 앞 지도 · 도는 표시 · 누르기가 살아 있어요)
   */
  const prepSteps = (): (() => void)[] => {
    const texs = new Set<THREE.Texture>();
    sc.traverse((o) => {
      const m = o as THREE.Mesh;
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mt) => {
        Object.values(mt).forEach((val) => {
          if (val instanceof THREE.Texture) texs.add(val);
        });
      });
    });
    if (sc.background instanceof THREE.Texture) texs.add(sc.background);
    const steps = [...texs].map((t) => () => r.initTexture(t));
    steps.push(() => r.compile(sc, cam));
    return steps;
  };
  /**
   * 새 GL 판에 다시 붙이기 (폰: 탭을 떠나면 그리기 판이 사라져요). 장면 · 텍스처 그림은 그대로 두고
   * 렌더러만 새로 만들어요 → 지도를 다시 만들지 않아요 (텍스처는 새 GL 에 다시 올라가요)
   */
  const rebind = (next: ExpoWebGLRenderingContext) => {
    cancelAnimationFrame(raf);
    looping = false;
    try {
      r.dispose();
    } catch {
      // 옛 GL 은 이미 사라졌을 수 있어요
    }
    gl = next;
    host.gl = next;
    r = makeRenderer(next);
    alive = true;
    // 준비 중에 판이 바뀌면 world-view 가 남은 준비를 그만두고 여기서 첫 그림을 그려요 → draw 처럼 0초 자리 · 이름표도
    // (전엔 이름표 없이 떴어요 · 안드로이드에서 준비 중에 앱을 내렸다 오면 · 리뷰 2026-12-09)
    if (!started) firstPose();
    if (!render()) return;
    shown();
  };
  /**
   * 화면에서 내려놓기 (언어를 바꿔 치운 지도 등): 그리기를 멈추고 GL 판만 놓아요. 장면 · 텍스처 그림은 그대로 —
   * 다시 오면 resume 으로 새 판에 붙이기만 해요 (다시 만들지 않아요 · world-view 의 parked)
   */
  const park = () => {
    stopLoop();
    try {
      r.dispose();
      // 웹: 놓은 판의 WebGL 자리를 바로 돌려줘요 (브라우저는 한 번에 띄울 수 있는 WebGL 판 수가 정해져 있어요)
      if (web) r.getContext().getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // 판이 이미 사라졌어요
    }
  };
  /** 내려놓았던 지도를 새 GL 판에: 처음 자리 · 이름표부터 알리고 붙여요 (돌며 들어오기는 replay 가 따로). 걸린 시간(ms)을 돌려줘요 */
  const resume = (next: ExpoWebGLRenderingContext) => {
    const t0 = Date.now();
    tw = null;
    intro = null;
    spin = 0;
    tgt.copy(home);
    sph.theta = theta0;
    applyOrbit();
    cam.zoom = 1;
    cam.updateProjectionMatrix();
    lastKey = '';
    host.onFocus?.(null);
    host.onLabels?.(labels.map(({ spec }) => ({ spec })));
    rebind(next);
    return Date.now() - t0;
  };
  /**
   * 이 지도로 바꿔 들어올 때 (미리 만들어 둔 지도 · 방금 만든 지도): 처음 자리로 돌려놓고
   * 프로토타입 인트로를 처음부터 — 옆으로 0.42 라디안(dir 방향) 돌아간 채 0.78 배에서 시작해요. 시작 자세를 바로 한 장 그려요.
   */
  const replay = (dir: number) => {
    tw = null;
    spin = 0;
    host.onFocus?.(null);
    tgt.copy(home);
    sph.theta = theta0;
    applyOrbit();
    cam.zoom = 1;
    intro = host.reduced ? null : { t: 0, a: 0.42 * (dir || 1) };
    if (intro) {
      const off = cam.position.clone().sub(tgt);
      intro.base = off.clone();
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), intro.a);
      cam.position.copy(tgt).add(off);
      cam.lookAt(tgt);
      cam.zoom = 0.78;
    }
    cam.updateProjectionMatrix();
    if (render()) report();
  };
  /** 닫을 때: 루프 멈추고 GPU 자원 정리 */
  const dispose = () => {
    stopLoop();
    // GL 이 이미 끊겼으면 정리 중에도 오류가 나요 — 닫는 길이라 그냥 넘어가요
    try {
      freeGpu();
    } catch {
      // 판이 사라지면 GPU 자원도 함께 사라져요
    }
  };
  const freeGpu = () => {
    sc.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mt) => {
        Object.values(mt).forEach((val) => {
          if (val instanceof THREE.Texture) val.dispose();
        });
        mt.dispose();
      });
    });
    if (sc.background instanceof THREE.Texture) sc.background.dispose();
    r.dispose();
  };

  /**
   * 개발용(웹): 지금 그림을 사진으로 + 이름표 · 정류장 화면 좌표 (2D 지도 사진 만들기 · scripts 참고).
   * 실제 앱에서는 부르지 않아요.
   */
  const snapshot = (type = 'image/webp', quality = 0.9) => {
    r.render(sc, cam);
    const el = r.domElement;
    const infos: FocusInfo[] = [];
    sc.traverse((o) => {
      const it = o.userData.info as FocusInfo | undefined;
      if (it && !infos.some((x) => x.no === it.no)) infos.push(it);
    });
    return {
      img: typeof el.toDataURL === 'function' ? el.toDataURL(type, quality) : '',
      w,
      h,
      ppu: ppu(),
      labels: labels.map((l) => ({ spec: l.spec, dy: l.dy, xy: proj(l.p) })),
      stops: infos.sort((a, b) => a.no - b.no).map((it) => ({ no: it.no, at: [it.at.x, it.at.y, it.at.z] as [number, number, number], xy: proj(it.at) })),
      proj: (x: number, y: number, z: number) => proj(new THREE.Vector3(x, y, z)),
    };
  };

  const api = {
    snapshot,
    /** 개발용 사진 찍기 (scripts/capture-map-photos): 렌더러 · 카메라 기준점 */
    renderer: () => r,
    sc,
    label,
    ticks,
    focus,
    focusNo,
    hop,
    dive,
    el: host,
    draw,
    cam,
    proj,
    ppu,
    tap,
    drag,
    release,
    reset,
    replay,
    prepSteps,
    rebind,
    wake,
    park,
    resume,
    dispose,
    /** slow: 다음 퀘스트 점프 (천천히 · 높이) */
    onFocus: null as ((info: FocusInfo, slow?: boolean) => void) | null,
    /** 마지막 점프가 끝나기까지 (ms · palloRun 이 넣어요) */
    hopMs: 0,
    /** 팔로로를 그 정류장 옆에 바로 놓아요 (palloRun 이 넣어요 · hop 이 써요) */
    place: null as ((info: FocusInfo) => void) | null,
    /** 팔로 캐릭터 (palloRun 이 넣어요) */
    rider: null as Rider | null,
  };
  return api;
}
