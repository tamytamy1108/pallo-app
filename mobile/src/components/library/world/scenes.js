/* eslint-disable */
/**
 * 3D 섬 지도 (프로토타입 <script type="module"> 상황 맵 3D 섬 · 스터디 맵 그대로 옮긴 것).
 * - 스터디 맵 = study2 (영어 · 하늘 계단 섬 · 놀이공원 섬 ?isle=9) · japan (일본어 · 일본 도시 섬), 상황 맵 = travel · biz · cafe · campus. 시안 주소 값(?flinders · ?library · ?sandl …)은 기본값만 남겼어요.
 * - 프로토타입 코드를 거의 그대로 두어 비교 · 갱신이 쉽게 했어요 (그래서 이 파일만 JS · 린트 끔).
 *   바뀐 곳: 무대는 stage.ts (expo-gl), <canvas> 는 canvas2d.ts (폰은 소프트 그림판), 이름표 · 팔로는 RN 이 그려요.
 * - 어떤 맵이 어떤 BUILD 를 쓰는지는 presets.ts (프리셋 키 → BUILD 이름). 모르는 이름이 오면 개발 경고 + 여행 모양.
 */
import * as THREE from 'three';

import { canvasTexture, makeCanvas, makePath2D, whenFont } from './canvas2d';
import { mergeStatic, mergeSteps } from './merge-static';
import { INK, inkMat, stage } from './stage';
import { devCapture } from './world-support';

const TAU = Math.PI * 2;
/** 텍스처 그림판의 그리는 크기 (폰 그림판은 텍스처 픽셀 크기와 달라요) */
const gg0 = (c) => c.getContext('2d').canvas;
const ICO = { plane: 'M2 13l8-2 4-8h2l-2 8 6 1 2-2h1l-1 4 1 4h-1l-2-2-6 1 2 8h-2l-4-8-8-2z', seat: 'M7 3v11h9l2 7M7 14l-2 7M7 9h7', pass: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3', taxi: 'M4 16V11l2-5h12l2 5v5zM4 16v3M20 16v3M7 13h1M16 13h1M9 6V4h6v2', hotel: 'M3 21V7l9-4 9 4v14M9 21v-6h6v6M8 10h2M14 10h2', food: 'M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5M16 3c-2 2-2 7 0 9v9', bag: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  brief: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18', chat: 'M4 5h16v11H9l-5 4z', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', deal: 'M2 12l5-5 5 3 5-3 5 5-6 6-4-3-4 3z', mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  coffee: 'M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 11h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3',
  book: 'M3 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H3zM21 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z', group: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5M12 20c0-3 2-5 4-5 3 0 6 2 6 5',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', dorm: 'M3 11l9-7 9 7v9H3zM9 20v-5h6v5', lib: 'M4 20V8l8-4 8 4v12M8 20v-8M12 20v-8M16 20v-8M3 20h18' };

// ---------- 공통: 툰 재질 · 외곽선 · 텍스처 ----------
const grad = (() => { const t = new THREE.DataTexture(new Uint8Array([110, 180, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const mat = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, ...o });
function mesh(geo, color, { line = .05, cast = true } = {}) {
  const o = new THREE.Mesh(geo, mat(color)); o.castShadow = cast; o.receiveShadow = true;
  if (line) { geo.computeBoundingSphere(); const e = new THREE.Mesh(geo, inkMat); e.scale.setScalar(1 + line / geo.boundingSphere.radius); o.add(e); }
  return o;
}
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const flat = (geo, color, o = .9) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: o < 1, opacity: o })); m.rotation.x = -Math.PI / 2; return m; };
function iconTex(name, { bg = '#fff', fg = '#1E1A2B' } = {}) {
  const c = makeCanvas(); c.width = c.height = 256; const g = c.getContext('2d'), s = 256;
  if (bg) { g.fillStyle = bg; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, 7); g.fill(); }
  const k = s / 24 * .55; g.save(); g.translate(s / 2 - 12 * k, s / 2 - 12 * k); g.scale(k, k); g.strokeStyle = fg; g.lineWidth = 2.3; g.lineCap = g.lineJoin = 'round'; g.stroke(makePath2D(ICO[name])); g.restore();
  const t = canvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function textTex(txt, bg, fg, w = 512, h = 160, font = 'Lexend', size = 92) {
  const c = makeCanvas(); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, h / 2); g.fill(); g.lineWidth = 8; g.strokeStyle = '#1E1A2B'; g.stroke();
  g.fillStyle = fg; g.font = `800 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 4);
  const t = canvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 배경: 세로 그라데이션 + 맵마다 그림
// w · h: 배경 그림 크기 (기본 340 × 520 의 2배). 지도 칸 비율에 맞추면 그림이 옆으로 늘어나지 않아요
// 사진 지도 찍기(?map=capture)에서는 하늘 그림을 3배로 그려요 — 다가간 사진은 하늘을 2.3배 키워 깔아서, 보통 크기면 후지산 · 달 · 별이 흐려져요 (모양은 같고 촘촘하기만)
const SKY_K = devCapture() ? 3 : 1;
function bgTex(top, bot, draw, w = 680, h = 1040) {
  const c = makeCanvas(); c.width = w * SKY_K; c.height = h * SKY_K; const g = c.getContext('2d'); if (SKY_K !== 1) g.scale(SKY_K, SKY_K);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  if (draw) draw(g, w, h);
  const t = canvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 지도를 만들 때마다 같은 씨앗에서 (mountWorld 가 되돌려요) → 같은 지도는 늘 같은 모습 · 텍스처 그림 기억(texture-cache)이 맞아요
const RND_SEED = 7;
let rndS = RND_SEED;
const rnd = () => (rndS = (rndS * 9301 + 49297) % 233280) / 233280;
const puff = (g, x, y, r, col = 'rgba(255,255,255,.85)') => { g.fillStyle = col; [[0, 0, 1], [r * .9, r * .2, .75], [-r * .9, r * .25, .7], [r * .3, -r * .45, .7]].forEach(([a, b, k]) => { g.beginPath(); g.arc(x + a, y + b, r * k, 0, 7); g.fill(); }); };

function drawSun(g, x, y, r) {
  const gl = g.createRadialGradient(x, y, r * .5, x, y, r * 2.8); gl.addColorStop(0, 'rgba(255,236,150,.8)'); gl.addColorStop(1, 'rgba(255,236,150,0)'); g.fillStyle = gl; g.beginPath(); g.arc(x, y, r * 2.8, 0, 7); g.fill();
  g.save(); g.translate(x, y); g.lineCap = 'round';
  for (let i = 0; i < 12; i++) { const L = i % 2 ? r * .38 : r * .6; g.rotate(TAU / 12); g.beginPath(); g.moveTo(r * 1.25, 0); g.lineTo(r * 1.25 + L, 0); g.strokeStyle = '#1E1A2B'; g.lineWidth = 14; g.stroke(); g.strokeStyle = '#FFC93C'; g.lineWidth = 7; g.stroke(); }
  const fg = g.createLinearGradient(0, -r, 0, r); fg.addColorStop(0, '#FFEE7A'); fg.addColorStop(1, '#FFB52E'); g.fillStyle = fg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#1E1A2B'; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, r * .66, Math.PI * 1.08, Math.PI * 1.42); g.stroke(); g.restore();
}
function sparkle(g, x, y, s, c = '#FFF3C4') { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s); g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill(); }
function drawMoon(g, x, y, r) {
  const gl = g.createRadialGradient(x, y, r * .6, x, y, r * 3); gl.addColorStop(0, 'rgba(255,240,180,.45)'); gl.addColorStop(1, 'rgba(255,240,180,0)'); g.fillStyle = gl; g.beginPath(); g.arc(x, y, r * 3, 0, 7); g.fill();
  const S = r * 3, mk = () => { const c = makeCanvas(); c.width = c.height = S * 2; return c; };
  const bx = S + r * .48, by = S - r * .34, br = r * .84;
  const ink = mk(), ig = ink.getContext('2d'); ig.fillStyle = '#1E1A2B'; ig.beginPath(); ig.arc(S, S, r + 3, 0, 7); ig.fill(); ig.globalCompositeOperation = 'destination-out'; ig.beginPath(); ig.arc(bx, by, br - 3, 0, 7); ig.fill();
  const col = mk(), cg = col.getContext('2d'); const mg = cg.createLinearGradient(S - r, S - r, S + r, S + r); mg.addColorStop(0, '#FFF7CF'); mg.addColorStop(1, '#FFD86B'); cg.fillStyle = mg; cg.beginPath(); cg.arc(S, S, r, 0, 7); cg.fill();
  cg.fillStyle = 'rgba(230,180,70,.45)'; [[-.5, .2, .16], [-.2, .62, .12], [-.66, -.28, .09]].forEach(([a, b, k]) => { cg.beginPath(); cg.arc(S + a * r, S + b * r, k * r, 0, 7); cg.fill(); });
  cg.globalCompositeOperation = 'destination-out'; cg.beginPath(); cg.arc(bx, by, br, 0, 7); cg.fill();
  ig.globalCompositeOperation = 'source-over'; ig.drawImage(col, 0, 0); g.drawImage(ink, x - S, y - S);
  [[-1.5, -.6, 12], [1.6, 1.3, 9], [-.9, 1.6, 7], [2.2, -.5, 6]].forEach(([a, b, k]) => sparkle(g, x + a * r, y + b * r, k));
}
// 섬 모양: 반지름 함수 R(a)로 2D 모양 → 두께 있게 (가장자리 둥글게)
function islandGeo(R, rad, depth, { sx = 1, sz = 1, bevel = .22 } = {}) {
  const sh = new THREE.Shape(), N = 120;
  for (let i = 0; i <= N; i++) { const a = i / N * TAU, r = rad * R(a), x = Math.cos(a) * r * sx, y = Math.sin(a) * r * sz; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel * .7, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.center(); g.computeVertexNormals(); return g;
}
const layer = (sc, R, rad, depth, y0, color, o) => { const m = mesh(islandGeo(R, rad, depth, o), color, { line: .06 }); m.position.y = y0 + depth / 2; sc.add(m); return m; };
// 섬 위 한 점의 높이를 맞추려고 쓰는 모양 함수들
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const SHAPES = {
  bean: (a) => 1 + .07 * Math.sin(3 * a + 1) + .045 * Math.sin(5 * a + .4) - .14 * Math.exp(-(wrapA(a - 2.5) ** 2) / .1),
  squircle: (a) => 1 / Math.pow(Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4, .25) * .92,
  scallop: (a) => 1 + .035 * Math.cos(14 * a),
  peanut: (a) => 1 + .1 * Math.cos(2 * a) + .05 * Math.sin(3 * a + .5)
};

// ---------- 무대 ----------
// 팔로 자리: 프로토타입은 PNG 스프라이트, 앱은 이 점(s)의 위치 · 크기를 따라 RN 이 내 캐릭터를 그려요
function pallo(sc, x, y, z, hgt = 1.45) { const s = new THREE.Object3D(); s.position.set(x, y, z); s.scale.set(hgt, hgt, 1); return { s, w: hgt, h: hgt }; }
// 장면을 누르면 팔로가 그 정류장 옆으로 콩콩 뛰어가요 (거리만큼 여러 번 · 착지할 때 살짝 눌림 · 가는 방향으로 좌우 반전)
function palloRun(S, H, TOP, opt = {}) { let run = null; if (opt.home) H.follow = opt.home;
  S.rider = H; const RIGHT = new THREE.Vector3(13, 0, -11).normalize(), RM = S.el.reduced;
  // 다음 장면 점프(stage.hop) 전에: 끝낸 장면 옆에 바로 놓아요
  S.place = (info) => { if (!H.s || !opt.land) return; const get = opt.land(info); if (!get) return; run = null; H.follow = get; H.s.position.copy(get()); };
  S.onFocus = (info, slow = false) => { if (!H.s) return;
    if (opt.land) { const get = opt.land(info); if (!get) return; const p0 = H.s.position.clone(); if (H.follow) p0.y = H.follow().y; const p1 = get(), d = p0.distanceTo(p1);
      if (RM) { H.follow = get; H.s.position.copy(p1); return; }
      const dx = p1.clone().sub(p0).dot(RIGHT); if (Math.abs(dx) > .05) H.s.scale.x = dx < 0 ? -H.w : H.w;
      // slow: 다음 퀘스트 점프 — 웅크림 · 공중 · 착지가 다 보이게 천천히, 조금 더 높이
      // slow 이지만 리듬은 빠르게 (사용자 요청 2026-12-03): 웅크림 0.12 · 공중 0.65~0.85 · 착지 0.22초
      const dur = slow ? Math.min(.85, .62 + d * .03) : d < .1 ? .5 : Math.min(1.25, .6 + d * .06);
      run = { jump: true, p0, get, t0: null, dur, arc: slow ? Math.min(1.7, 1.0 + d * .1) : d < .1 ? .45 : Math.min(1.5, .7 + d * .1), pre: slow ? .12 : .14, post: slow ? .22 : .18 };
      S.hopMs = Math.round((run.pre + dur + run.post) * 1000); return; }
    const p0 = H.s.position.clone(); if (H.base != null) p0.y = H.base; const p1 = new THREE.Vector3(info.at.x + (info.st === 'cur' ? 1.65 : 1.0), TOP + .02, info.at.z + (info.st === 'cur' ? -.8 : -.55)), d = p0.distanceTo(p1);
    if (RM) { H.s.position.copy(p1); return; }
    const dx = p1.clone().sub(p0).dot(RIGHT); if (Math.abs(dx) > .05) H.s.scale.x = dx < 0 ? -H.w : H.w;
    run = { p0, p1, t0: null, dur: d < .05 ? .45 : Math.max(.5, d * .17), hops: d < .05 ? 1 : Math.max(2, Math.round(d / 1.0)) }; };
  // 가만히 있을 때: 2.6초마다 제자리에서 콩 (착지 때 살짝 눌림)
  S.ticks.push((t) => { if (run || !H.s || RM) return; const base = H.follow ? H.follow().y : H.base == null ? (H.base = H.s.position.y) : H.base, c = (t + .8) % 2.6;
    if (c < .5) { const k = c / .5, air = Math.sin(k * Math.PI); H.s.position.y = base + air * .38; const sq = k < .12 || k > .88 ? .9 : 1 + air * .05; H.s.scale.y = H.h * sq; H.s.scale.x = Math.sign(H.s.scale.x || 1) * H.w * (2 - sq); }
    else if (H.s.position.y !== base) { H.s.position.y = base; H.s.scale.y = H.h; H.s.scale.x = Math.sign(H.s.scale.x || 1) * H.w; } });
  S.ticks.push((t) => { if (!run || !H.s || !run.jump) return; if (run.t0 == null) run.t0 = t; const T = (t - run.t0), pre = run.pre, post = run.post, fl = run.dur, p1 = run.get(), sgn = Math.sign(H.s.scale.x || 1);
    if (T < pre) { const q = T / pre, sq = 1 - Math.sin(q * Math.PI) * .22; H.s.position.copy(run.p0); H.s.scale.set(sgn * H.w * (2 - sq), H.h * sq, 1); return; }
    if (T < pre + fl) { const k = (T - pre) / fl, e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; H.s.position.lerpVectors(run.p0, p1, e); H.s.position.y = run.p0.y + (p1.y - run.p0.y) * e + 4 * k * (1 - k) * run.arc; const st = 1 + Math.sin(k * Math.PI) * .1; H.s.scale.set(sgn * H.w / st, H.h * st, 1); return; }
    if (T < pre + fl + post) { const q = (T - pre - fl) / post, sq = 1 - Math.sin(q * Math.PI) * .25; H.s.position.copy(p1); H.s.scale.set(sgn * H.w * (2 - sq), H.h * sq, 1); return; }
    H.s.position.copy(p1); H.s.scale.set(sgn * H.w, H.h, 1); H.follow = run.get; run = null; });
  S.ticks.push((t) => { if (!run || !H.s || run.jump) return; if (run.t0 == null) run.t0 = t; const k = Math.min(1, (t - run.t0) / run.dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, ph = (k * run.hops) % 1, air = Math.sin(ph * Math.PI);
    H.s.position.lerpVectors(run.p0, run.p1, e); H.s.position.y = run.p0.y + Math.abs(Math.sin(k * run.hops * Math.PI)) * .6;
    const sq = air < .25 ? 1 - (.25 - air) * .7 : 1 + air * .06; H.s.scale.y = H.h * sq; H.s.scale.x = Math.sign(H.s.scale.x || 1) * H.w * (2 - sq);
    if (k >= 1) { H.s.position.copy(run.p1); H.base = run.p1.y; H.s.scale.y = H.h; H.s.scale.x = Math.sign(H.s.scale.x) * H.w; run = null; } }); }
const tree = (x, z, y = 0, s = 1, c = 0x6DBE6A) => { const g = new THREE.Group(); g.add(at(mesh(new THREE.CylinderGeometry(.1 * s, .14 * s, .6 * s, 8), 0xB9824F, { line: .03 }), 0, .3 * s, 0)); g.add(at(mesh(new THREE.IcosahedronGeometry(.48 * s, 1), c), 0, .85 * s, 0)); return at(g, x, y, z); };
const cloud = (x, y, z, s = 1) => { const g = new THREE.Group(); [[0, 0, .6], [.6, -.1, .45], [-.6, -.12, .45], [.25, .25, .45]].forEach(([a, b, r]) => g.add(at(mesh(new THREE.IcosahedronGeometry(r * s, 2), 0xffffff, { line: .03, cast: false }), a * s, b * s, 0))); return at(g, x, y, z); };
const flag = (x, y, z, c) => { const g = new THREE.Group(); g.add(at(mesh(new THREE.CylinderGeometry(.05, .05, 1.8, 8), 0xffffff, { line: .03 }), 0, .9, 0)); g.add(at(mesh(new THREE.BoxGeometry(.8, .45, .05), c, { line: .03 }), .42, 1.55, 0)); return at(g, x, y, z); };
const boatMesh = (S, c) => { const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  // 선체: 옆모습(뱃머리가 들린 곡선)을 두께 있게 · 둥근 모서리
  const hs = new THREE.Shape(); hs.moveTo(-.78, .34); hs.lineTo(.62, .34); hs.quadraticCurveTo(1.02, .38, 1.06, .46); hs.quadraticCurveTo(.86, .02, .42, -.04); hs.lineTo(-.62, -.04); hs.quadraticCurveTo(-.82, .02, -.78, .34);
  const hg = new THREE.ExtrudeGeometry(hs, { depth: .52, bevelEnabled: true, bevelThickness: .08, bevelSize: .06, bevelSegments: 4, curveSegments: 16 }); hg.translate(0, 0, -.26);
  body.add(mesh(hg, c, { line: .03 }));
  const band = new THREE.ExtrudeGeometry(hs, { depth: .54, bevelEnabled: true, bevelThickness: .085, bevelSize: .065, bevelSegments: 4, curveSegments: 16 }); band.translate(0, 0, -.27); band.scale(1.001, .22, 1); const bm = mesh(band, 0xFFFFFF, { line: 0 }); bm.position.y = .2; body.add(bm);
  body.add(at(mesh(new THREE.BoxGeometry(1.42, .05, .56), 0xE9D3AE, { line: .02 }), .1, .37, 0));   // 갑판
  for (let k = -3; k <= 3; k++) body.add(at(mesh(new THREE.BoxGeometry(.02, .051, .5), 0xC9AE86, { line: 0 }), .1 + k * .18, .372, 0));
  // 선실 · 창 · 지붕
  body.add(at(mesh(new THREE.BoxGeometry(.46, .24, .4), 0xFFFFFF, { line: .025 }), -.32, .51, 0)); body.add(at(mesh(new THREE.BoxGeometry(.52, .05, .46), c, { line: .02 }), -.32, .65, 0));
  [-.44, -.32, -.2].forEach((wx) => { const w = new THREE.Mesh(new THREE.CircleGeometry(.04, 12), new THREE.MeshBasicMaterial({ color: 0x5FA8D3 })); w.position.set(wx, .52, .205); body.add(w); });
  // 돛대 · 붐 · 큰돛 · 앞돛
  body.add(at(mesh(new THREE.CylinderGeometry(.025, .03, 1.7, 8), 0xF4EDE0, { line: .015 }), .12, 1.22, 0));
  const boom = mesh(new THREE.CylinderGeometry(.02, .02, .7, 8), 0xF4EDE0, { line: .012 }); boom.rotation.z = Math.PI / 2; body.add(at(boom, -.2, .62, 0));
  const sailTex = canvasTex(128, 256, (gg, W, H) => { gg.fillStyle = '#FFFFFF'; gg.fillRect(0, 0, W, H); gg.fillStyle = '#' + new THREE.Color(c).getHexString(); [.62, .74].forEach((y) => gg.fillRect(0, H * y, W, H * .05)); gg.strokeStyle = 'rgba(30,26,43,.12)'; gg.lineWidth = 2; for (let y = 30; y < H; y += 34) { gg.beginPath(); gg.moveTo(0, y); gg.lineTo(W, y + 10); gg.stroke(); } });
  const ms = new THREE.Shape(); ms.moveTo(0, 0); ms.lineTo(-.62, 0); ms.quadraticCurveTo(-.36, .7, 0, 1.45); ms.lineTo(0, 0);
  const sg = new THREE.ShapeGeometry(ms, 12); const sp = sg.attributes.position, uv = sg.attributes.uv; for (let k = 0; k < sp.count; k++) { const sx = sp.getX(k), sy = sp.getY(k); sp.setZ(k, Math.sin((sy / 1.45) * Math.PI) * (-sx) * .18); uv.setXY(k, (sx + .62) / .62, sy / 1.45); }
  sg.computeVertexNormals(); const sail = new THREE.Mesh(sg, new THREE.MeshToonMaterial({ map: sailTex, gradientMap: grad, side: THREE.DoubleSide })); sail.position.set(.1, .66, 0); body.add(sail);
  const js = new THREE.Shape(); js.moveTo(0, 0); js.lineTo(.62, 0); js.lineTo(0, 1.2); js.lineTo(0, 0); const jib = new THREE.Mesh(new THREE.ShapeGeometry(js), new THREE.MeshToonMaterial({ color: 0xFFF6E6, gradientMap: grad, side: THREE.DoubleSide })); jib.position.set(.16, .5, 0); body.add(jib);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(.26, .14, 4, 1), new THREE.MeshToonMaterial({ color: 0xFFE200, gradientMap: grad, side: THREE.DoubleSide })); fl.geometry.translate(-.13, 0, 0); fl.position.set(.12, 2.02, 0); body.add(fl);
  // 물결 자국 (배 뒤로 퍼지는 흰 물결)
  const wakes = []; for (let k = 0; k < 4; k++) { const w = new THREE.Mesh(new THREE.RingGeometry(.18, .26, 24, 1, Math.PI * .6, Math.PI * .8), new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, side: THREE.DoubleSide })); w.rotation.x = -Math.PI / 2; g.add(w); wakes.push(w); }
  S.ticks.push((t) => { body.rotation.z = Math.sin(t * 1.6) * .05; body.rotation.x = Math.sin(t * 1.1 + 1) * .035; body.position.y = .04 + Math.sin(t * 1.6) * .05; sail.rotation.y = Math.sin(t * .8) * .06; fl.rotation.y = Math.sin(t * 5) * .4;
    wakes.forEach((w, k) => { const q = (t * .35 + k / 4) % 1; w.position.set(-.8 - q * 1.2, .03, 0); w.scale.setScalar(1 + q * 2.2); w.material.opacity = (1 - q) * .8; }); });
  return g; };
const boat = (S, x, z, c) => { const g = boatMesh(S, c); g.rotation.y = .5; g.scale.setScalar(.95); S.sc.add(at(g, x, 0, z)); };
function building(x, y, z, w, h, d, c, roof, lit = 0xFFF3C4, rows = .55) {
  const g = new THREE.Group(); g.add(at(mesh(new THREE.BoxGeometry(w, h, d), c), 0, h / 2, 0)); g.add(at(mesh(new THREE.BoxGeometry(w + .12, .18, d + .12), roof), 0, h + .09, 0));
  const wm = new THREE.MeshBasicMaterial({ color: lit });
  for (let yy = .45; yy < h - .3; yy += rows) for (const k of [-.3, 0, .3]) { if (w > .9 || k) { g.add(at(new THREE.Mesh(new THREE.BoxGeometry(.16, .22, .02), wm), k * w, yy, d / 2 + .01)); g.add(at(new THREE.Mesh(new THREE.BoxGeometry(.02, .22, .16), wm), w / 2 + .01, yy, k * d)); } }
  return at(g, x, y, z);
}
// 정류장 · 길 · 라벨 · 팔로
function stops(S, P, TOP, SC, roadCol = 0xF3EBDD, tail = null) {
  const spot = (it) => () => new THREE.Vector3(it.at.x + (it.st === 'cur' ? 1.65 : 1.0), TOP + .02, it.at.z + (it.st === 'cur' ? -.8 : -.55));   // 장면 옆 자리 (지금 정류장은 조금 더 멀리)
  const sc = S.sc, pts = P.map(([x, z]) => new THREE.Vector3(x, TOP, z)); if (tail) pts.push(new THREE.Vector3(tail[0], TOP, tail[1]));
  const road = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, .34, 8), roadCol, { line: .04, cast: false }); road.scale.y = .22; road.position.y = TOP * .79; sc.add(road);
  const info = [];
  SC.forEach(([n, ic, st], i) => {
    const [x, z] = P[i], cur = st === 'cur', soon = st === 'soon', r = cur ? .78 : .58, h = cur ? .7 : .36;
    const col = st === 'done' || cur ? 0xFFE200 : soon ? 0xE4DFD5 : 0xffffff;
    const it = { n, st, no: i + 1, at: new THREE.Vector3(x, TOP + h, z) }; info.push(it);
    const pil = at(mesh(new THREE.CylinderGeometry(r, r * 1.05, h, 32), col, { line: .05 }), x, TOP + h / 2, z); pil.userData.info = it; pil.userData.stop = 1; sc.add(pil);
    const top = new THREE.Mesh(new THREE.CircleGeometry(r * .82, 32), new THREE.MeshBasicMaterial({ map: iconTex(ic, { bg: soon ? '#EFEAE0' : '#fff', fg: soon ? '#9A93A6' : '#1E1A2B' }), transparent: true }));
    top.rotation.x = -Math.PI / 2; top.position.set(x, TOP + h + .01, z); top.userData.info = it; top.userData.stop = 1; sc.add(top);
    if (cur) S.label(new THREE.Vector3(x, TOP, z + r + .2), { kind: 'tag', text: n, no: i + 1 }, 2);
    else S.label(new THREE.Vector3(x, TOP, z + r + .05), { kind: 'min', num: i + 1, text: n, soon }, 0);
    if (cur) {
      palloRun(S, pallo(sc, x + 1.65, TOP + .02, z - .8), TOP, { land: (info) => spot(info), home: spot(it) });   /* 스터디 맵처럼 포물선 점프로 넘어가요 */ }   /* '지금' 이름표는 없어요 — 노란 기둥 · 노란 이름표 · 팔로로로 충분 (사용자 결정 2026-12-03) */
  });
  // 퀘스트를 다 끝낸 맵(지금 할 퀘스트가 없음)에도 팔로로는 있어요 — 마지막으로 끝낸 정류장 옆 (전엔 사라졌어요 · 2026-12-03)
  if (!info.some((it) => it.st === 'cur') && info.some((it) => it.st === 'done')) {
    const last = [...info].reverse().find((it) => it.st === 'done');
    const p = spot(last)();
    palloRun(S, pallo(sc, p.x, p.y, p.z), TOP, { land: (it) => spot(it), home: spot(last) });
  }
  return info;
}
const CAM = new THREE.Vector3(11, 12, 13);
const BUILD = {}; let OPEN = null;

// ================= 일본어 상황 맵 (2026-11-29): 같은 섬 · 같은 정류장에 일본 분위기 =================
// BUILD['travel-ja'] 처럼 '-ja' 이름으로 불러요 (presets.ts 의 island-*-ja). 만드는 동안만 JA = true 라서, 나중에 다시 그리는 함수는 JA 대신 그때 값을 따로 들고 있어요.
// 글자: 일본어 간판은 'Lexend' 굵기 글꼴로만 써요 — 폰 그림판(soft-canvas)은 glyph-data 의 sans 글꼴에 넣은 일본어 글자(Noto Sans JP)로 그려요.
let JA = false;
const jaOf = (name) => (EL, SC) => { JA = true; try { return BUILD[name](EL, SC); } finally { JA = false; } };
const TORII_RED = 0xD8452F, SUMI = 0x2B2B2E, SAKURA_C = [0xF6B7CC, 0xF9D2DF, 0xEFA0BC];
/** 도리이 (붉은 문). toon = 섬 위 만화 질감 · false = 배경 질감 */
function torii(toon = true) { const g = new THREE.Group(), red = (geo) => (toon ? mesh(geo, TORII_RED, { line: .03 }) : std(geo, { color: TORII_RED, roughness: .6 })), blk = (geo) => (toon ? mesh(geo, SUMI, { line: .02 }) : std(geo, { color: SUMI, roughness: .6 }));
  [-.9, .9].forEach((x) => { g.add(at(red(new THREE.CylinderGeometry(.1, .12, 2.2, 10)), x, 1.1, 0)); g.add(at(blk(new THREE.CylinderGeometry(.15, .15, .22, 10)), x, .11, 0)); });
  g.add(at(red(new THREE.BoxGeometry(2.3, .14, .18)), 0, 1.7, 0)); g.add(at(red(new THREE.BoxGeometry(.12, .45, .12)), 0, 1.97, 0));
  g.add(at(red(new THREE.BoxGeometry(2.9, .18, .26)), 0, 2.25, 0)); g.add(at(blk(new THREE.BoxGeometry(3.0, .1, .3)), 0, 2.39, 0));
  [-1, 1].forEach((k) => { const e = blk(new THREE.BoxGeometry(.45, .1, .3)); e.position.set(k * 1.62, 2.45, 0); e.rotation.z = k * .28; g.add(e); }); return g; }
/** 불빛 번짐: 카메라를 보는 둥근 빛 (더하기 섞기 · 깊이 안 씀) — 등롱 · 석등 · 전구 둘레 */
const haloTex = (() => { let t; return () => t || (t = canvasTex(128, 128, (g, W, H) => { const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); })); })();
const halo = (c, size = 1.4, k = .6) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: c, transparent: true, opacity: k, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.set(size, size, 1); sp.userData.bg = 1; return sp; };
/** 건물 발치 그늘 (부드러운 네모 · 땅 위에 깔아요) */
const contactTex = (() => { let t; return () => t || (t = canvasTex(128, 128, (g, W, H) => { g.clearRect(0, 0, W, H); for (let k = 0; k < 16; k++) { const m = k * 3.2; g.fillStyle = 'rgba(20,14,8,.06)'; g.beginPath(); g.roundRect(m, m, W - m * 2, H - m * 2, 18); g.fill(); } })); })();
const contactShadow = (w, d, k = .75) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: contactTex(), transparent: true, opacity: k, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m; };
/** 벽 낡은 자국: 아래쪽 흙때 · 빗물 줄 */
const weather = (g, W, H) => { const gr = g.createLinearGradient(0, H * .84, 0, H); gr.addColorStop(0, 'rgba(50,36,24,0)'); gr.addColorStop(1, 'rgba(50,36,24,.3)'); g.fillStyle = gr; g.fillRect(0, H * .84, W, H * .16);
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(60,48,36,${.03 + rnd() * .05})`; g.fillRect(rnd() * W, rnd() * H * .25, 2 + rnd() * 3, H * (.12 + rnd() * .3)); } };
/** 빨간 등롱 (초칭) */
/** 등롱 종이: 가운데가 불빛으로 밝은 주홍 → 위아래 짙은 빨강 · 대나무 살 줄 */
const chochinTex = (() => { let t; return () => t || (t = canvasTex(64, 128, (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#7A1410'); gr.addColorStop(.22, '#C8281E'); gr.addColorStop(.5, '#FF9A48'); gr.addColorStop(.78, '#C8281E'); gr.addColorStop(1, '#7A1410'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let y = 6; y < H; y += 9) { g.fillStyle = 'rgba(60,8,4,.35)'; g.fillRect(0, y, W, 2); } g.fillStyle = 'rgba(255,220,160,.18)'; g.fillRect(0, H * .44, W, H * .12); })); })();
function chochin(toon = true, lit = false) { const g = new THREE.Group(), body = toon ? mesh(new THREE.SphereGeometry(.22, 16, 12), TORII_RED, { line: .02 }) : std(new THREE.SphereGeometry(.22, 16, 12), { map: chochinTex(), emissive: 0xffffff, emissiveMap: chochinTex(), emissiveIntensity: lit ? 1.05 : .15, roughness: .7 });
  body.scale.y = 1.35; g.add(body); if (!toon && lit) g.add(halo(0xFF9A48, 1.6, .62)); [-.29, .29].forEach((y) => g.add(at(toon ? mesh(new THREE.CylinderGeometry(.12, .12, .07, 12), SUMI, { line: .01 }) : std(new THREE.CylinderGeometry(.12, .12, .07, 12), { color: SUMI }), 0, y, 0))); return g; }
/** 벚나무 — 섬 위 (만화 질감) */
const sakura = (x, z, y = 0, s = 1) => { const g = new THREE.Group(); g.add(at(mesh(new THREE.CylinderGeometry(.1 * s, .15 * s, .7 * s, 8), 0x8A5A44, { line: .03 }), 0, .35 * s, 0));
  [[0, .95, 0, .48], [.32, .84, .16, .34], [-.3, .87, -.1, .34], [.05, 1.2, -.05, .32]].forEach(([a, b, c, r], i) => g.add(at(mesh(new THREE.IcosahedronGeometry(r * s, 1), SAKURA_C[i % 3], { line: .03 }), a * s, b * s, c * s))); return at(g, x, y, z); };
/** 벚나무 꽃덩어리 묶음 — 단풍나무(mapleT)와 같은 둥근 덩어리 · 민무늬 */
function bloomCrown(g, s, clumps) { clumps.forEach(([a, b, c, r], i) => g.add(at(std(new THREE.IcosahedronGeometry(r * s, 1), { color: SAKURA_C[i % 3], roughness: .85 }), a * s, b * s, c * s))); }
/** 벚나무 — 배경 */
const sakuraT = (x, z, y = 0, s = 1) => { const g = new THREE.Group(), tr = std(new THREE.CylinderGeometry(.13 * s, .22 * s, 2.2 * s, 8), { color: 0x7A5440 }); tr.position.y = 1.1 * s; g.add(tr);
  bloomCrown(g, s, [[0, 2.6, 0, 1], [.8, 2.3, .3, .8], [-.8, 2.3, -.2, .8], [.2, 2.4, -.8, .75], [-.3, 3.2, .3, .8]]); return at(g, x, y, z); };
/** 곰솔 — 배경 */
const pineT = (x, z, y = 0, s = 1) => { const g = new THREE.Group(), tr = std(new THREE.CylinderGeometry(.12 * s, .22 * s, 2.6 * s, 8), { color: 0x6E5040 }); tr.position.set(.25 * s, 1.25 * s, 0); tr.rotation.z = -.22; g.add(tr);
  [[.55, 2.6, 0, 1.0], [-.35, 2.0, .3, .8], [.8, 1.8, -.35, .7], [.2, 3.1, -.1, .7]].forEach(([a, b, c, r], i) => { const m = std(new THREE.IcosahedronGeometry(r * s, 1), { color: [0x2F6B45, 0x3B7D52, 0x2A5E3E][i % 3], roughness: .9 }); m.scale.y = .45; m.position.set(a * s, b * s, c * s); g.add(m); }); return at(g, x, y, z); };
/** 섬 위 일본 집 (만화 질감): 벽 + 2층 처마 + 우진각 기와지붕 + 불 켜진 격자창 */
function jaHouseToon(x, y, z, w, h, d, wall, roof = 0x4C525C, lit = 0xFFE3A0) { const g = new THREE.Group(); g.add(at(mesh(new THREE.BoxGeometry(w, h, d), wall), 0, h / 2, 0));
  g.add(at(mesh(new THREE.BoxGeometry(w + .05, .1, d + .05), 0x5A3A28, { line: .02 }), 0, h * .52, 0));
  const hs = mesh(new THREE.BoxGeometry(w + .3, .06, .35), roof, { line: .02 }); hs.position.set(0, h * .55, d / 2 + .12); hs.rotation.x = .35; g.add(hs);
  const rf = mesh(new THREE.ConeGeometry(Math.max(w, d) * .82, h * .42, 4), roof, { line: .03 }); rf.rotation.y = Math.PI / 4; rf.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d)); rf.position.y = h + h * .2; g.add(rf);
  const wm = new THREE.MeshBasicMaterial({ color: lit }); [h * .3, h * .78].forEach((yy) => [-.25, .25].forEach((k) => { g.add(at(new THREE.Mesh(new THREE.BoxGeometry(w * .3, h * .16, .02), wm), k * w, yy, d / 2 + .01)); }));
  for (let k = -2; k <= 2; k++) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(.02, h * .16, .03), new THREE.MeshBasicMaterial({ color: 0x5A3A28 })), k * w * .09 + .25 * w, h * .78, d / 2 + .02));
  return at(g, x, y, z); }
/** 섬 위 삼층탑 (만화 질감) */
function pagodaToon(x, y, z, s = 1) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const w = (1.0 - i * .2) * s, yy = i * .78 * s; g.add(at(mesh(new THREE.BoxGeometry(w * .72, .5 * s, w * .72), i % 2 ? 0xB8402E : 0xC94A33), 0, yy + .25 * s, 0));
    const rf = mesh(new THREE.ConeGeometry(w * .95, .34 * s, 4), 0x3E434C, { line: .025 }); rf.rotation.y = Math.PI / 4; rf.position.y = yy + .62 * s; g.add(rf); }
  g.add(at(mesh(new THREE.CylinderGeometry(.03 * s, .04 * s, .9 * s, 8), 0xD9B45A, { line: .015 }), 0, 2.75 * s, 0)); for (let k = 0; k < 4; k++) g.add(at(mesh(new THREE.TorusGeometry(.08 * s, .02 * s, 6, 12), 0xD9B45A, { line: 0 }), 0, 2.5 * s + k * .13 * s, 0)); return at(g, x, y, z); }
/** 단풍나무 (배경) — 둥근 잎 뭉치에 빨강 · 주황 · 노랑 */
const MOMIJI = [0xC8402E, 0xE0662A, 0xE89A2E, 0xD9B43A, 0xB8322E];
const mapleT = (x, z, y = 0, s = 1, k0 = 0) => { const g = new THREE.Group(), tr = std(new THREE.CylinderGeometry(.11 * s, .2 * s, 2.0 * s, 8), { color: 0x5E4030 }); tr.position.y = 1.0 * s; g.add(tr);
  [[0, 2.4, 0, .95], [.75, 2.1, .25, .7], [-.7, 2.15, -.2, .72], [.15, 2.25, -.7, .66], [-.25, 2.95, .25, .7]].forEach(([a, b, c, r], i) => g.add(at(std(new THREE.IcosahedronGeometry(r * s, 1), { color: MOMIJI[(i + k0) % MOMIJI.length], roughness: .85 }), a * s, b * s, c * s))); return at(g, x, y, z); };
/** 섬 위 단풍나무 (만화 질감 · 벚나무 sakura 와 같은 크기) — 가을 배경 맵 섬에 (사용자 요청 2026-12-03 '벚꽃 대신 단풍') */
const momiji = (x, z, y = 0, s = 1) => { const g = new THREE.Group(); g.add(at(mesh(new THREE.CylinderGeometry(.1 * s, .15 * s, .7 * s, 8), 0x6E4632, { line: .03 }), 0, .35 * s, 0));
  [[0, .95, 0, .48], [.32, .84, .16, .34], [-.3, .87, -.1, .34], [.05, 1.2, -.05, .32]].forEach(([a, b, c, r], i) => g.add(at(mesh(new THREE.IcosahedronGeometry(r * s, 1), MOMIJI[i % 4], { line: .03 }), a * s, b * s, c * s))); return at(g, x, y, z); };
/** 가을 산: 잘게 나눈 면에 부드러운 단풍 얼룩 (진홍 · 주황 · 금색 + 소나무 초록) + 비탈에 둥근 나무 뭉치 */
const AUTUMN = [0x3F6E4A, 0x6E7A3A, 0xC9962E, 0xE0702A, 0xC8402E, 0xA8322E];
function autumnHill(r, sy, seed, sc = null, at0 = null) { const geo = new THREE.IcosahedronGeometry(r, 7).toNonIndexed(), pos = geo.attributes.position, n = pos.count, col = new Float32Array(n * 3), c = new THREE.Color(), c2 = new THREE.Color();
  for (let i = 0; i < n; i += 3) { const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const v = (Math.sin(x * .45 + seed) * Math.cos(z * .38 - seed * .7) + Math.sin(y * .6 + seed * 1.3) * .6 + 1.6) / 3.2, k = Math.max(0, Math.min(AUTUMN.length - 1.001, v * AUTUMN.length)), j = Math.floor(k);
    c.setHex(AUTUMN[j]).lerp(c2.setHex(AUTUMN[Math.min(j + 1, AUTUMN.length - 1)]), k - j); const jit = 1 + (Math.sin(i * 12.9898 + seed) * 43758.5453 % 1) * .07; c.multiplyScalar(jit); for (let q = 0; q < 3; q++) c.toArray(col, (i + q) * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false })); m.scale.y = sy;
  // 비탈 나무 뭉치 (카메라 쪽 앞면에만)
  if (sc && at0) { const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true, fog: false }), 120), o = new THREE.Object3D(), cc = new THREE.Color(); let k = 0;
    for (let i = 0; i < 120; i++) { const th = ROW - .95 + rnd() * 1.9, ph = .12 + rnd() * 1.15, d = new THREE.Vector3(Math.cos(th) * Math.sin(ph), Math.cos(ph), Math.sin(th) * Math.sin(ph));
      o.position.set(at0.x + d.x * r * .97, at0.y + d.y * r * sy * .97, at0.z + d.z * r * .97); o.scale.setScalar(.55 + rnd() * .55); o.updateMatrix(); im.setMatrixAt(k, o.matrix); im.setColorAt(k, cc.setHex(MOMIJI[Math.floor(rnd() * MOMIJI.length)]).lerp(cc.clone().setHex(0x3F6E4A), rnd() < .2 ? .8 : 0)); k++; }
    im.count = k; im.instanceColor.needsUpdate = true; sc.add(bgs(im)); }
  return m; }
/** 석등 (토로) — 배경 질감 */
function toro(s = 1) { const g = new THREE.Group(), st = { color: 0xB9B2A6, roughness: .9 }, dk = { color: 0x8E877C, roughness: .9 };
  g.add(at(std(new THREE.CylinderGeometry(.34 * s, .4 * s, .16 * s, 6), dk), 0, .08 * s, 0)); g.add(at(std(new THREE.CylinderGeometry(.11 * s, .14 * s, .8 * s, 8), st), 0, .56 * s, 0));
  g.add(at(std(new THREE.CylinderGeometry(.3 * s, .24 * s, .14 * s, 6), dk), 0, 1.0 * s, 0)); g.add(at(std(new THREE.BoxGeometry(.36 * s, .34 * s, .36 * s), { color: 0xFFE6B0, emissive: 0xFFB050, emissiveIntensity: .5, roughness: .6 }), 0, 1.24 * s, 0)); g.add(at(halo(0xFFC27A, 1.6 * s, .5), 0, 1.24 * s, 0));
  const rf = std(new THREE.ConeGeometry(.46 * s, .3 * s, 6), dk); rf.position.y = 1.56 * s; g.add(rf); g.add(at(std(new THREE.SphereGeometry(.07 * s, 8, 6), st), 0, 1.76 * s, 0)); return g; }
/** 은행나무 — 섬 위 (만화 질감 · 노랑) / 배경 */
const ginkgo = (x, z, y = 0, s = 1) => { const g = new THREE.Group(); g.add(at(mesh(new THREE.CylinderGeometry(.08 * s, .13 * s, .8 * s, 8), 0x7A5A44, { line: .03 }), 0, .4 * s, 0));
  [[0, 1.0, 0, .46, 0xF2C230], [.26, .9, .14, .32, 0xF7D54E], [-.24, .92, -.1, .32, 0xE8B828], [.02, 1.34, 0, .34, 0xF7D54E]].forEach(([a, b, c, r, col]) => { const m = mesh(new THREE.IcosahedronGeometry(r * s, 1), col, { line: .03 }); m.scale.y = 1.15; m.position.set(a * s, b * s, c * s); g.add(m); }); return at(g, x, y, z); };
const ginkgoT = (x, z, y = 0, s = 1) => { const g = new THREE.Group(), tr = std(new THREE.CylinderGeometry(.13 * s, .22 * s, 2.0 * s, 8), { color: 0x6E5040 }); tr.position.y = 1.0 * s; g.add(tr);
  [[0, 2.5, 0, 1.0, 0xF2C230], [.7, 2.2, .25, .7, 0xF7D54E], [-.65, 2.25, -.2, .72, 0xE8B828], [.1, 3.15, .1, .75, 0xF7D54E]].forEach(([a, b, c, r, col]) => { const m = std(new THREE.IcosahedronGeometry(r * s, 1), { color: col, roughness: .85 }); m.scale.y = 1.15; m.position.set(a * s, b * s, c * s); g.add(m); }); return at(g, x, y, z); };
/** 아카몬 (빨간 대학 정문) — 만화 질감: 기둥 넷 · 기와 맞배지붕 · 현판 */
function akamon(plaqueMap) { const g = new THREE.Group(), R = 0xC8402E, roof = 0x3E434C;
  [-1.05, -.55, .55, 1.05].forEach((x) => { g.add(at(mesh(new THREE.CylinderGeometry(.09, .1, 1.7, 10), R, { line: .025 }), x, .85, .12)); g.add(at(mesh(new THREE.CylinderGeometry(.09, .1, 1.7, 10), R, { line: .025 }), x, .85, -.12)); });
  g.add(at(mesh(new THREE.BoxGeometry(2.4, .14, .4), R, { line: .02 }), 0, 1.62, 0)); g.add(at(mesh(new THREE.BoxGeometry(1.0, .55, .32), 0xF6F1E8, { line: .02 }), 0, 1.3, 0));
  [-1, 1].forEach((k) => { const r = mesh(new THREE.BoxGeometry(2.9, .1, .62), roof, { line: .025 }); r.position.set(0, 1.86, k * .27); r.rotation.x = k * .55; g.add(r); });
  g.add(at(mesh(new THREE.BoxGeometry(2.95, .1, .1), roof, { line: .015 }), 0, 2.03, 0)); [-1, 1].forEach((k) => g.add(at(mesh(new THREE.BoxGeometry(.16, .2, .14), roof, { line: .01 }), k * 1.45, 2.08, 0)));
  if (plaqueMap) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(.9, .2), new THREE.MeshBasicMaterial({ map: plaqueMap })); pl.position.set(0, 1.62, .21); g.add(pl); } return g; }
/** 자판기 (빨강 · 파랑 · 흰색) — 불 켜진 음료 칸 */
const vendTex = (c) => canvasTex(128, 256, (g, W, H) => { g.fillStyle = c; g.fillRect(0, 0, W, H); g.fillStyle = '#EAF4FA'; g.fillRect(10, 14, W - 20, H * .52); for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) { g.fillStyle = ['#E8452F', '#2F7A4A', '#F2C230', '#3F6FC4', '#F7F2EA'][(r + k) % 5]; g.fillRect(16 + k * 20, 22 + r * 32, 12, 22); }
  g.fillStyle = '#1E1A2B'; g.fillRect(18, H * .62, W - 36, 26); g.fillStyle = '#C9C6C0'; g.fillRect(W - 36, H * .74, 16, 34); g.fillStyle = '#2B2B2E'; g.fillRect(14, H * .88, W - 28, 18); });
function vending(c) { const g = new THREE.Group(), t = vendTex(c); g.add(at(faceBox(.9, 1.8, .7, { map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35 }, { color: new THREE.Color(c), roughness: .5 }), 0, .9, 0)); return g; }
/** 일본 상점가 앞면 (2층 목조): 위층 무시코마도 격자 · 처마 아래 나무 간판(이름) · 1층 노렌 · 진열 */
const drawShopJa = (g, W, H, [name, sub, wall, acc, kind]) => { g.clearRect(0, 0, W, H); const plaster = ['gelato', 'boutique', 'books', 'linen', 'bar'].includes(kind);
  g.fillStyle = plaster ? '#F1E9D8' : '#8A6246'; g.fillRect(0, 0, W, H); if (!plaster) { for (let x = 0; x < W; x += 12) { g.fillStyle = 'rgba(30,18,10,.25)'; g.fillRect(x, 0, 2, H * .5); } }
  g.fillStyle = '#6B4630'; g.fillRect(0, 0, 10, H); g.fillRect(W - 10, 0, 10, H);
  // 위층 무시코마도 (세로 살 · 안쪽 불빛)
  const wy = 46, wh = 110; g.fillStyle = '#6B4630'; g.fillRect(22, wy - 6, W - 44, wh + 12); const li = g.createLinearGradient(0, wy, 0, wy + wh); li.addColorStop(0, '#FFE6B0'); li.addColorStop(1, '#E8A860'); g.fillStyle = li; g.fillRect(28, wy, W - 56, wh);
  g.fillStyle = plaster ? '#5A3A28' : '#EFE7D6'; for (let x = 32; x < W - 30; x += 11) g.fillRect(x, wy, 5, wh);
  // 처마 아래 나무 간판 (가게 이름)
  g.fillStyle = '#2A1C12'; g.fillRect(16, 196, W - 32, 74); g.fillStyle = '#5E4030'; g.fillRect(22, 202, W - 44, 62); g.strokeStyle = '#D9B45A'; g.lineWidth = 3; g.strokeRect(26, 206, W - 52, 54);
  g.fillStyle = '#F4E6C4'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 44; g.font = `900 ${fs}px Lexend, sans-serif`; while (g.measureText(name).width > W * .78) { fs -= 2; g.font = `900 ${fs}px Lexend, sans-serif`; } g.fillText(name, W / 2, 234);
  // 1층: 따뜻한 가게 안 · 진열 · 나무 격자 옆창
  const ly = 300; const inn = g.createLinearGradient(0, ly, 0, H); inn.addColorStop(0, '#FFDDA0'); inn.addColorStop(1, '#D9985A'); g.fillStyle = inn; g.fillRect(70, ly, W - 140, H - ly - 8);
  const P = { cafe: ['#F7F2EA', '#B8865A', '#6B8F7A'], gelato: ['#F4B6C8', '#C9E8D8', '#F7E3A0'], boutique: ['#9FC4C4', '#E9C8B8', '#F7F2EA'], flower: ['#E9A0A8', '#F4E3A0', '#C9A8D8'], books: ['#4E5A7A', '#B8655A', '#6B8F7A'], bakery: ['#D9A45A', '#C98A3E', '#E8C88A'], records: ['#1E1A2B', '#B8655A', '#F2C230'], linen: ['#2B3F7A', '#F7F2EA', '#B8AE9C'], bar: ['#7A2E3A', '#C9A24A', '#F3D9A8'] }[kind];
  g.fillStyle = '#6E4A32'; g.fillRect(70, 450, W - 140, 10); for (let i = 0; i < 4; i++) { g.fillStyle = P[i % 3]; if (kind === 'books' || kind === 'linen') g.fillRect(84 + i * 24, 412, 16, 38); else { g.beginPath(); g.arc(92 + i * 24, 438, 11, 0, 7); g.fill(); } }
  [[14, 60], [W - 74, 60]].forEach(([x, w]) => { g.fillStyle = '#7A5238'; g.fillRect(x, ly, w, H - ly - 8); g.fillStyle = '#F2D9A8'; g.fillRect(x + 6, ly + 10, w - 12, 110); g.fillStyle = '#7A5238'; for (let k = x + 10; k < x + w - 6; k += 8) g.fillRect(k, ly + 10, 3, 110); });
  // 노렌 (가게 색 · 흰 글자 하나)
  const ny = ly - 4, nh = 82, nw = (W - 140) / 3; for (let k = 0; k < 3; k++) { g.fillStyle = acc; g.fillRect(70 + k * nw + 2, ny, nw - 4, nh); } g.fillStyle = '#FFF8E8'; g.font = '900 40px Lexend, sans-serif'; g.fillText([...name.replace(/\s/g, '')][0], W / 2, ny + nh / 2 + 2);
  g.fillStyle = '#3A2618'; g.fillRect(0, H - 8, W, 8); };

const tateTex = (txt, bg, fg) => canvasTex(128, 512, (g, W, H) => { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 12); g.fill(); g.lineWidth = 5; g.strokeStyle = fg; g.beginPath(); g.roundRect(12, 12, W - 24, H - 24, 8); g.stroke();
  const ch = [...txt], step = Math.min(110, (H - 60) / ch.length); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(step * .78)}px Lexend, sans-serif`; ch.forEach((c, i) => g.fillText(c, W / 2, (H - step * ch.length) / 2 + step * (i + .5))); });
/** 해변 상점가 (일본어): [이름, 부제, 벽, 간판, 종류, 일본어] */
const SHOPS_JA = [['喫茶 しお', 'kissa · coffee', '#EFE3CF', '#6B8F7A', 'cafe', 1], ['かき氷', 'shaved ice', '#F3D3CF', '#B8655A', 'gelato', 1], ['雑貨 うみ', 'zakka', '#D6E4E0', '#3F6E74', 'boutique', 1],
  ['花屋', 'flowers', '#F1E1D8', '#A85F6E', 'flower', 1], ['本屋', 'books', '#E7DCC8', '#4E5A7A', 'books', 1], ['パン屋', 'bakery', '#EADCC4', '#8C6239', 'bakery', 1],
  ['レコード', 'records', '#DCD6E6', '#5E4E7A', 'records', 1], ['手ぬぐい', 'tenugui', '#EEE8DE', '#7A7466', 'linen', 1], ['居酒屋', 'izakaya', '#EAD7B8', '#9C6B2E', 'bar', 1]];
const BOARD_JA = { cafe: 'コーヒー|あります', gelato: 'いちご|みぞれ', boutique: '新入荷', flower: '季節の|花', books: 'ゆっくり|どうぞ', bakery: '焼きたて', records: '中古盤', linen: 'ようこそ', bar: '生ビール|あります' };
/** 비즈니스 세로 간판 */
const TATE = [['銀行', '#C8322E', '#FFFFFF'], ['書店', '#1F4E9C', '#FFFFFF'], ['カフェ', '#F2C230', '#1E1A2B'], ['ホテル', '#2F6B4A', '#FFFFFF'], ['薬局', '#E8505B', '#FFFFFF']];

// ================= 1. 여행 · 하늘색 바다 · 콩 모양 섬 =================
BUILD.travel = (EL, SC) => {
  // 뒤 배경: 해변 리조트 (travelBeach)
  const S = stage(EL, { half: 9.4, pos: CAM, target: new THREE.Vector3(-1.0, 5.36, -.8), bg: bgTex('#5EC1EA', '#E8F7FB', (g, W, H) => drawSun(g, W * .82, H * .1, 34)), az: [.2, 1.2], fog: new THREE.Fog(0xE8F2F8, 40, 90) }), sc = S.sc;
  const E = travelBeach(S) || {}; if (JA) jaLight(S);
  if (!E.noSea) {
  // 바다 디오라마 판: 옆면 진한 파랑 · 윗면 바다 · 섬 둘레 얕은 물
  const sea = at(mesh(new THREE.CylinderGeometry(7.7, 7.7, 1.2, 72), 0x4FA8CF, { line: .07 }), 0, -.6, 0); sea.userData.bg = 1; sc.add(sea);
  const top = at(flat(new THREE.CircleGeometry(7.6, 72), 0x8FD3E8, 1), 0, .01, 0); top.userData.bg = 1; sc.add(top);
  const sh = at(flat(new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU, r = 7.1 * SHAPES.bean(a); const x = Math.cos(a) * r, y = Math.sin(a) * r * 1.12; i ? s.lineTo(x, y) : s.moveTo(x, y); } return s; })()), 0xB8E8F1, 1), 0, .02, 0); sh.userData.bg = 1; sc.add(sh);
  for (let i = 0; i < 16; i++) { const a = i * 2.3, rr = 6.8 + (i % 3) * .25; const f = new THREE.Mesh(new THREE.BoxGeometry(.6, .02, .07), new THREE.MeshBasicMaterial({ color: 0xffffff })); f.position.set(Math.cos(a) * rr, .04, Math.sin(a) * rr); f.rotation.y = a; sc.add(f); }
  }
  layer(sc, SHAPES.bean, 6.5, .7, 0, 0xEAD7AE, { sz: 1.12 }); layer(sc, SHAPES.bean, 5.8, .55, .7, 0xA7D8A0, { sz: 1.12 });
  const TOP = 1.42;
  const info = stops(S, [[-3.4, 4.4], [-.4, 5.0], [2.6, 4.0], [3.4, 1.2], [.8, .4], [-2.6, -.6], [-2.0, -3.6], [1.4, -4.4]], TOP, SC);
  const tw = new THREE.Group(); tw.add(at(mesh(new THREE.CylinderGeometry(.26, .34, 2, 16), 0xffffff), 0, 1, 0)); tw.add(at(mesh(new THREE.CylinderGeometry(.62, .5, .55, 16), 0x9ED8E6), 0, 2.25, 0)); tw.add(at(mesh(new THREE.CylinderGeometry(.68, .68, .12, 16), 0xD0798E), 0, 2.58, 0));
  sc.add(at(tw, -4.6, TOP, 2.0));
  // 일본어: 섬 왼쪽 땅 위 도리이 (START 이름표에 가리지 않는 자리)
  if (JA) { const tg = torii(true); tg.scale.setScalar(.74); tg.rotation.y = .72; sc.add(at(tg, -4.3, TOP, .7)); }
  // 일본어: 삼층탑 · 일본 집 두 채 (같은 자리)
  if (JA) { sc.add(pagodaToon(4.0, TOP, -1.8, 1.25)); sc.add(jaHouseToon(4.5, TOP, -.2, 1.0, 1.25, .9, 0xF1E6D2)); sc.add(jaHouseToon(2.8, TOP, -3.2, 1.0, 1.4, .9, 0x7A5A44, 0x3E434C)); }
  else { sc.add(building(4.0, TOP, -1.8, 1.2, 2.6, 1.1, 0xF7C9D2, 0xD0798E)); sc.add(building(4.5, TOP, -.2, .9, 1.6, .9, 0xFFE7A8, 0xE8A93C)); sc.add(building(2.8, TOP, -3.2, .9, 1.9, .9, 0xCFE7F5, 0x3F5BA9)); }
  const palm = (x, z) => { const g = new THREE.Group(); const tr = mesh(new THREE.CylinderGeometry(.09, .14, 1.8, 8), 0xB9824F, { line: .03 }); tr.position.y = .9; tr.rotation.z = .18; g.add(tr);
    for (let i = 0; i < 5; i++) { const l = mesh(new THREE.ConeGeometry(.22, 1.2, 6), 0x5DB26A, { line: .03 }); l.geometry.translate(0, .55, 0); l.position.set(-.16, 1.8, 0); l.rotation.set(0, i * 1.26, Math.PI / 2 - .5); g.add(l); } return at(g, x, TOP, z); };
  sc.add(palm(5.0, 3.0)); sc.add(palm(-5.0, -1.4));
  [[-1, 2.5], [1.2, 2.3], [-4.2, -3.2], [3.4, 3.2], [-.4, -2.0], [-4.6, 4.4]].forEach(([x, z], i) => sc.add(tree(x, z, TOP, .9 + (i % 3) * .12, i % 2 ? 0x6DBE6A : 0x8FCB7E)));
  sc.add(flag(2.4, TOP, -5.0, 0xD0798E));
  const plane = new THREE.Group();
  const fus = mesh(new THREE.CapsuleGeometry(.34, 1.9, 8, 16), 0xffffff); fus.rotation.z = Math.PI / 2; plane.add(fus);
  const stripe = mesh(new THREE.CapsuleGeometry(.345, 1.7, 8, 16), 0xD0798E, { line: 0 }); stripe.rotation.z = Math.PI / 2; stripe.scale.set(1, 1, .32); stripe.position.y = -.08; plane.add(stripe);
  const nose = mesh(new THREE.SphereGeometry(.2, 16, 12), 0x3F5BA9, { line: .02 }); nose.position.set(1.18, .08, 0); nose.scale.set(.6, .7, 1.4); plane.add(nose);
  for (let i = 0; i < 6; i++) for (const zz of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(.07, 16), new THREE.MeshBasicMaterial({ color: 0x2B2F5E })); w.position.set(.7 - i * .26, .1, zz * .335); if (zz < 0) w.rotation.y = Math.PI; plane.add(w); }
  const wingS = new THREE.Shape(); wingS.moveTo(.4, 0); wingS.lineTo(-.3, 0); wingS.lineTo(-.85, 1.55); wingS.lineTo(-.5, 1.55); wingS.lineTo(.4, 0);
  const wingG = new THREE.ExtrudeGeometry(wingS, { depth: .07, bevelEnabled: false }); wingG.rotateX(Math.PI / 2); wingG.translate(0, .035, 0);
  for (const k of [1, -1]) { const wg = mesh(wingG, 0xffffff, { line: .025 }); wg.scale.z = k; wg.position.y = -.12; plane.add(wg);
    const tip = mesh(new THREE.BoxGeometry(.38, .08, .1), 0xD0798E, { line: .02 }); tip.position.set(-.67, -.12, k * 1.52); plane.add(tip);
    const eng = mesh(new THREE.CylinderGeometry(.13, .15, .5, 14), 0xC9C2D8, { line: .02 }); eng.rotation.z = Math.PI / 2; eng.position.set(.05, -.28, k * .72); plane.add(eng); }
  const finS = new THREE.Shape(); finS.moveTo(-1.0, 0); finS.lineTo(-1.45, 0); finS.lineTo(-1.62, .85); finS.lineTo(-1.3, .85); finS.lineTo(-1.0, 0);
  const finG = new THREE.ExtrudeGeometry(finS, { depth: .07, bevelEnabled: false }); finG.translate(0, .15, -.035); plane.add(mesh(finG, 0xD0798E, { line: .025 }));
  const stab = new THREE.Shape(); stab.moveTo(-1.1, 0); stab.lineTo(-1.45, 0); stab.lineTo(-1.6, .6); stab.lineTo(-1.42, .6); stab.lineTo(-1.1, 0);
  const stG = new THREE.ExtrudeGeometry(stab, { depth: .05, bevelEnabled: false }); stG.rotateX(Math.PI / 2); stG.translate(0, .12, 0);
  for (const k of [1, -1]) { const st2 = mesh(stG, 0xffffff, { line: .02 }); st2.scale.z = k; plane.add(st2); }
  const trail = []; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.16 + i * .02, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85 - i * .09 })); m.position.set(-1.9 - i * .42, 0, 0); plane.add(m); trail.push(m); }
  plane.scale.setScalar(.95); sc.add(plane);
  S.ticks.push((t) => { const a = t * .18 + 2.2, R = 7.2; plane.position.set(Math.cos(a) * R, 6.6 + Math.sin(t * 1.3) * .2, -Math.sin(a) * R); plane.rotation.set(0, a + Math.PI / 2, 0); plane.rotateX(-.22); trail.forEach((m, i) => { m.scale.setScalar(1 + Math.sin(t * 3 + i) * .08); }); });
  if (!E.noSea) boat(S, 5.6, 4.6, 0xD0798E);
  return S;
};

// ================= 2. 비즈니스 · 노을 저녁 · 네모난 2층 섬 =================
BUILD.biz = (EL, SC) => {
  // 뒤 배경: 낮 도심 (bizDowntown)
  const S = stage(EL, { half: 9.0, pos: CAM, target: new THREE.Vector3(-.6, 5.46, -.9), bg: bgTex('#86C1EA', '#EEF5FA'), az: [.2, 1.2] }), sc = S.sc;
  const E = bizDowntown(S) || {};
  if (!E.noSea) {
  const sea = at(mesh(new THREE.BoxGeometry(13.6, 1.2, 13.6), 0x3E3378, { line: .07 }), 0, -.6, 0); sea.userData.bg = 1; sc.add(sea);
  const top = at(flat(new THREE.PlaneGeometry(13.5, 13.5), 0x5E50A0, 1), 0, .01, 0); top.userData.bg = 1; sc.add(top);
  for (let i = 0; i < 14; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.9 + rnd(), .02, .08), new THREE.MeshBasicMaterial({ color: i % 3 ? 0xFFE27A : 0xF6B9A0 })); f.position.set(-6 + rnd() * 12, .03, (i % 2 ? 6.0 : -6.2) + rnd() * .4); sc.add(f); }
  }
  layer(sc, SHAPES.squircle, 6.2, .7, 0, 0xB7AECD); layer(sc, SHAPES.squircle, 5.6, .5, .7, 0xE3DEEE);
  { // 바닥 타일 모자이크: 보라 타일 바탕에 노랑 타일로 PALLO (5×7 픽셀 글자)
    const F = { P: ['1110', '1001', '1001', '1110', '1000', '1000', '1000'], A: ['0110', '1001', '1001', '1111', '1001', '1001', '1001'], L: ['1000', '1000', '1000', '1000', '1000', '1000', '1111'], O: ['0110', '1001', '1001', '1001', '1001', '1001', '0110'] };
    const word = 'PALLO', cols = word.length * 5 + 3, rows = 11, ts = 24;
    const mos = canvasTex(cols * ts, rows * ts, (g) => { g.clearRect(0, 0, cols * ts, rows * ts);
      [...word].forEach((ch, k) => F[ch].forEach((row, r) => [...row].forEach((b, c) => { if (b !== '1') return; const x = (2 + k * 5 + c) * ts, y = (2 + r) * ts; g.fillStyle = (r + c) % 3 ? '#D2CAE4' : '#CBC2DF'; g.fillRect(x, y, ts, ts); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 3, y + 3, ts - 10, 4); })));
      [...word].forEach((ch, k) => F[ch].forEach((row, r) => [...row].forEach((b, c) => { if (b !== '1') return; g.strokeStyle = 'rgba(120,106,160,.35)'; g.lineWidth = 2; g.strokeRect((2 + k * 5 + c) * ts + 1, (2 + r) * ts + 1, ts - 2, ts - 2); }))); });
    const mw = 9, mh = mw * rows / cols, pm = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), new THREE.MeshBasicMaterial({ map: mos, transparent: true })); pm.rotation.set(-Math.PI / 2, 0, ROW);
    const [x, z] = along(7.9, 7.9, -.6); pm.position.set(x, .02, z); sc.add(bgs(pm)); }
  // 뒤쪽 높은 층 (빌딩 숲)
  const back = mesh(islandGeo(SHAPES.squircle, 2.5, .8), 0xCFC8E2, { line: .05 }); back.position.set(-2.6, 1.2 + .4, -2.6); sc.add(back);
  const TOP = 1.32;
  // 바둑판 길 무늬
  for (const k of [-1.6, 1.8]) { sc.add(at(flat(new THREE.PlaneGeometry(10, .5), 0xD2CBE3, 1), 0, TOP - .08, k)); }
  const info = stops(S, [[-2.43, 3.92], [.33, 4.85], [-.88, 1.28], [2.71, 3.47], [1.82, .28], [4.63, 1.57], [3.8, -1.41], [2.72, -3.9]], TOP, SC, 0xFFF6E6);   // 퀘스트 8개: 왼쪽 → 오른쪽 지그재그 (정류장마다 화면 가로 자리를 달리해요)
  const T2 = 2.0;
  [[-3.6, -1.6, 1.2, 4.6, 0x493087, 0xFFE200], [-2.0, -3.4, 1.0, 3.4, 0x7C6CC0, 0xFFE200], [-3.8, -3.6, .9, 2.6, 0x9C8BDB], [-1.6, -1.6, .8, 2.0, 0xC9BEDF]].forEach(([x, z, w, h, c, l], i) => { if (JA) return; sc.add(building(x, T2, z, w, h, w, c, 0xE3DBF7, l || 0xFFF3C4, .45)); });
  // 일본어: 뒤쪽 높은 층 가운데에 도쿄 타워 (제일 높은 보라 빌딩 자리)
  if (JA) tokyoTowerToon(S, -3.4, T2, -1.8);
  if (JA) jaBizBlocks(S, T2, TOP); else { sc.add(building(4.8, TOP, -3.4, .9, 2.4, .9, 0x7C6CC0, 0xE3DBF7, 0xFFE200, .45)); sc.add(building(-4.6, TOP, 1.6, .9, 1.6, .9, 0x9C8BDB, 0xE3DBF7)); }
  if (!JA) sc.add(at(mesh(new THREE.CylinderGeometry(.04, .04, 1.2, 8), 0xffffff, { line: .02 }), -3.6, T2 + 4.6 + .6, -1.6)); const bl = at(mesh(new THREE.SphereGeometry(.16, 16, 12), 0xE9789B, { line: .02 }), -3.6, T2 + 5.9, -1.6); if (!JA) sc.add(bl);
  S.ticks.push((t) => { bl.material.emissive = new THREE.Color(Math.sin(t * 4) > 0 ? 0xE9789B : 0x000000); });
  const fz = new THREE.Group(); fz.add(at(mesh(new THREE.CylinderGeometry(1.2, 1.2, .1, 32), 0xA7D8A0, { line: .03 }), 0, .05, 0)); fz.add(at(mesh(new THREE.CylinderGeometry(.75, .8, .3, 32), 0xffffff, { line: .03 }), 0, .2, 0)); fz.add(at(mesh(new THREE.CylinderGeometry(.62, .62, .05, 32), 0x9ED8E6, { line: 0 }), 0, .34, 0)); fz.add(at(mesh(new THREE.CylinderGeometry(.1, .14, .7, 12), 0xffffff, { line: .02 }), 0, .55, 0));
  const jet = at(mesh(new THREE.SphereGeometry(.2, 16, 12), 0xBFE4EC, { line: .02 }), 0, 1, 0); fz.add(jet); sc.add(at(fz, .4, TOP, 1.0)); S.ticks.push((t) => { jet.position.y = .95 + Math.abs(Math.sin(t * 3)) * .25; });
  [[-3.6, 3.0], [-4.4, -.6], [2.0, 1.6]].forEach(([x, z], i) => sc.add(JA && i % 2 === 0 ? sakura(x, z, TOP, .8) : tree(x, z, TOP, .8, i % 2 ? 0x6DBE6A : 0x8FCB7E)));
  [[-2.8, 2.2], [.2, -2.8], [2.6, -2.4]].forEach(([x, z]) => { const g = new THREE.Group(); g.add(at(mesh(new THREE.CylinderGeometry(.05, .05, 1.6, 8), 0x2B2F5E, { line: .02 }), 0, .8, 0)); g.add(at(mesh(new THREE.IcosahedronGeometry(.17, 1), 0xFFE200, { line: .02 }), 0, 1.68, 0)); sc.add(at(g, x, TOP, z)); });
  sc.add(flag(-.4, TOP, -4.8, 0x493087)); if (!E.noSea) boat(S, 5.4, 5.6, 0x493087);
  applyMood(S, MOOD[3]);
  return S;
};

/**
 * 구름 바다 안개 판 그림 (가운데 진하고 가장자리로 사라지는 흰 원) — 캔버스 대신 픽셀로 바로 만들어요 (영어 · 일본어 스터디 맵).
 * 아이폰 사파리(웹 GL)가 이 투명 그라데이션 캔버스를 텍스처로 올리면 픽셀이 깨져서 무지개 노이즈가 났어요 —
 * 11-28 에 축소 단계(mipmap)를 꺼서 고쳤다고 봤지만 원인이 아니었어요 (2026-12-07 시뮬레이터 사파리로 확인: 캔버스 → 노이즈, 같은 그림 픽셀 → 깨끗).
 * 값은 예전 캔버스 그라데이션과 같아요: 반지름 20/256 안쪽 .95 → 70% 지점 .75 → 끝 0
 */
function fogDiscTex() {
  const N = 256, px = new Uint8Array(N * N * 4), r0 = 20 / 256;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + .5 - N / 2, y + .5 - N / 2) / (N / 2), k = (d - r0) / (1 - r0);
    const a = k <= 0 ? .95 : k < .7 ? .95 - .2 * k / .7 : k < 1 ? .75 * (1 - (k - .7) / .3) : 0, i = (y * N + x) * 4;
    px[i] = px[i + 1] = px[i + 2] = 255; px[i + 3] = Math.round(a * 255);
  }
  // 바닥에 비스듬히 누운 큰 판 — 축소 단계 없이 부드럽게, 가장자리는 늘이지 않고 고정
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}

// ---------- 배경 공간 (카페 · 캠퍼스): 그림 한 장 대신 3D 오브젝트로 ----------
function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = makeCanvas(); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = canvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
}
const std = (geo, o = {}, { cast = true, recv = true } = {}) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0, ...o })); m.castShadow = cast; m.receiveShadow = recv; return m; };
const woodTex = (rx, ry, base = 28) => canvasTex(512, 512, (g, W, H) => {
  const ph = 64;
  for (let y = 0; y < H; y += ph) {
    const l = base + rnd() * 8; g.fillStyle = `hsl(28, 45%, ${l}%)`; g.fillRect(0, y, W, ph);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `hsla(25, 50%, ${l - 10 + rnd() * 6}%, ${.25 + rnd() * .3})`; g.lineWidth = 1 + rnd() * 2; const yy = y + rnd() * ph; g.beginPath(); g.moveTo(0, yy); for (let x = 0; x <= W; x += 32) g.lineTo(x, yy + Math.sin(x * .02 + i) * 3); g.stroke(); }
    g.fillStyle = 'rgba(40,20,10,.45)'; g.fillRect(0, y, W, 3); const cx = rnd() * W; g.fillRect(cx, y, 3, ph);
  }
}, rx, ry);

// ---------- 카페 (멜버른) · 캠퍼스 (잔디 위 PALLO UNIVERSITY) 배경 ----------
const ROW = Math.PI / 4;                                   // 화면과 나란한 방향 (뒤쪽 배경 줄)
const along = (cx, cz, t) => [cx + t * .7071, cz - t * .7071];
const bgs = (m) => { m.userData.bg = 1; return m; };
const glow = (sc, x, y, z, c = 0xFFC478, I = 16, d = 11) => { const L = new THREE.PointLight(c, I, d, 1.6); L.position.set(x, y, z); sc.add(L); return L; };
const faceBox = (w, h, d, front, side) => { const sm = new THREE.MeshStandardMaterial(side), fm = new THREE.MeshStandardMaterial({ roughness: .85, ...front }); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sm, sm, sm, sm, fm, sm]); m.castShadow = m.receiveShadow = true; return m; };
const cobbleTex = (rx, ry) => canvasTex(512, 512, (g, W, H) => { g.fillStyle = '#2C3038'; g.fillRect(0, 0, W, H);
  for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) { const k = rnd(), x = c * 128 + (r % 2) * 64 + 3, y = r * 64 + 3; g.fillStyle = `hsl(220, 8%, ${30 + k * 12}%)`; g.beginPath(); g.roundRect(x, y, 122, 58, 8); g.fill(); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 6, y + 4, 80, 5); } }, rx, ry);
const signTex = (txt, bg = '#1F4E9C', fg = '#FFFFFF') => canvasTex(512, 128, (g, W, H) => { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 14); g.fill(); g.lineWidth = 6; g.strokeStyle = fg; g.beginPath(); g.roundRect(14, 14, W - 28, H - 28, 8); g.stroke();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 64; g.font = `800 ${fs}px Lexend, sans-serif`; while (g.measureText(txt).width > W * .82) { fs -= 2; g.font = `800 ${fs}px Lexend, sans-serif`; } g.fillText(txt, W / 2, H / 2 + 3); });
// 멜버른 트램 (초록 · 크림 · 금색 띠)
function tram(num = '35') { const g = new THREE.Group(), grn = { color: 0x2F6B4A, roughness: .45 }, crm = { color: 0xF1E2B8, roughness: .5 };
  g.add(at(std(new THREE.BoxGeometry(6.4, 1.0, 1.5), grn), 0, .85, 0)); g.add(at(std(new THREE.BoxGeometry(6.4, .9, 1.5), crm), 0, 1.8, 0)); g.add(at(std(new THREE.BoxGeometry(6.42, .1, 1.52), { color: 0xC9A24A, metalness: .6, roughness: .3 }), 0, 1.36, 0));
  g.add(at(std(new THREE.BoxGeometry(6.6, .2, 1.6), { color: 0x7A2E28 }), 0, 2.35, 0)); g.add(at(std(new THREE.BoxGeometry(4.6, .25, 1.2), { color: 0x7A2E28 }), 0, 2.55, 0));
  const win = new THREE.MeshStandardMaterial({ color: 0xBFD9E6, roughness: .1, metalness: .2 }); for (let i = -2.6; i <= 2.6; i += .65) for (const k of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.5, .55, .04), win); w.position.set(i, 1.85, k * .77); g.add(w); }
  [-2, 2].forEach((x) => { g.add(at(std(new THREE.BoxGeometry(1.4, .35, 1.2), { color: 0x2B2B2E }), x, .2, 0)); });
  const pole = std(new THREE.CylinderGeometry(.03, .03, 2.6, 6), { color: 0x2B2B2E }); pole.position.set(-.6, 3.6, 0); pole.rotation.z = -.9; g.add(pole);
  const nt = new THREE.Mesh(new THREE.PlaneGeometry(.7, .32), new THREE.MeshBasicMaterial({ map: signTex(num, '#1E1A2B', '#FFE27A') })); nt.position.set(3.22, 2.05, 0); nt.rotation.y = Math.PI / 2; g.add(nt); return g; }
function tramLine(S, cx, cz, y, len = 34, speed = 2.2, num = '35') { const sc = S.sc;
  for (const k of [-.36, .36]) { const r = std(new THREE.BoxGeometry(len, .06, .1), { color: 0x9EA3AA, metalness: .8, roughness: .3 }, { cast: false }); r.rotation.y = ROW; const [x, z] = [cx + k * .7071, cz + k * .7071]; r.position.set(x, y + .03, z); sc.add(r); }
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, len, 4), new THREE.MeshBasicMaterial({ color: 0x1E1A2B })); wire.rotation.z = Math.PI / 2; const wg = new THREE.Group(); wg.add(wire); wg.rotation.y = ROW; wg.position.set(cx, y + 4.6, cz); sc.add(wg);
  const t = tram(num); t.rotation.y = ROW; sc.add(t); S.ticks.push((tt) => { const p = ((tt * speed) % (len + 8)) - (len + 8) / 2; const [x, z] = along(cx, cz, p); t.position.set(x, y, z); }); }
// ---------- Flinders Street 역 · 리얼 시안 (?flinders=1 정석 · 2 불 켜진 저녁 · 3 툰 디오라마 · 4 벽돌 아케이드 + 양끝 파빌리온) ----------
const fsFacade = (P, lit, bays = 18) => { const W = 2048, H = 512, mk = (emi) => canvasTex(W, H, (g) => {
  const bw = W / bays;
  if (!emi) { g.fillStyle = P.wall; g.fillRect(0, 0, W, H); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,250,230' : '90,50,10'},${rnd() * .07})`; g.fillRect(rnd() * W, rnd() * H, 3 + rnd() * 14, 2 + rnd() * 5); }
    g.fillStyle = P.band; for (let y = 34; y < 262; y += 38) g.fillRect(0, y, W, 9);           // 크림 가로 띠 (위층)
    g.fillRect(0, 0, W, 24); g.fillRect(0, 252, W, 22);                                       // 처마 · 층 사이 띠
    if (P.brick) { g.fillStyle = '#A9553C'; g.fillRect(0, 274, W, 238); g.strokeStyle = 'rgba(70,30,20,.35)'; g.lineWidth = 2; for (let y = 274; y < H; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = (y / 12 % 2) * 14; x < W; x += 28) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 12); g.stroke(); } } }
    else { g.fillStyle = P.band; for (let y = 300; y < 480; y += 44) g.fillRect(0, y, W, 8); }
    g.fillStyle = P.base; g.fillRect(0, H - 26, W, 26); } else { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
  for (let i = 0; i < bays; i++) { const x = i * bw;
    // 위층 아치 창 (크림 테두리 + 키스톤)
    const wx = x + bw * .26, ww = bw * .48, wy = 70, wh = 150, on = lit && rnd() > .3;
    if (!emi) { g.fillStyle = P.band; g.beginPath(); g.moveTo(wx - 7, wy + wh + 6); g.lineTo(wx - 7, wy + ww / 2); g.arc(wx + ww / 2, wy + ww / 2, ww / 2 + 7, Math.PI, 0); g.lineTo(wx + ww + 7, wy + wh + 6); g.fill(); g.fillRect(wx + ww / 2 - 6, wy - 10, 12, 16); }
    g.fillStyle = emi ? (on ? '#FFC870' : '#000') : on ? '#FFD58A' : '#3D5266'; g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx, wy + ww / 2); g.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0); g.lineTo(wx + ww, wy + wh); g.fill();
    if (!emi) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(wx + 4, wy + ww / 2, ww * .2, wh - ww / 2 - 4); g.fillStyle = P.band; g.fillRect(wx + ww / 2 - 2, wy + 6, 4, wh - 6); g.fillRect(wx, wy + wh * .55, ww, 4); }
    // 1층 아케이드 (큰 아치 · 가게 불빛)
    const ax = x + bw * .14, aw = bw * .72, ay = 300, ah = 186, shop = rnd() > (lit ? .25 : .55);
    if (!emi) { g.fillStyle = P.band; g.beginPath(); g.moveTo(ax - 8, ay + ah); g.lineTo(ax - 8, ay + aw / 2); g.arc(ax + aw / 2, ay + aw / 2, aw / 2 + 8, Math.PI, 0); g.lineTo(ax + aw + 8, ay + ah); g.fill(); }
    g.fillStyle = emi ? (shop ? '#FFB860' : '#000') : shop ? '#F7C77E' : '#2E2A30'; g.beginPath(); g.moveTo(ax, ay + ah); g.lineTo(ax, ay + aw / 2); g.arc(ax + aw / 2, ay + aw / 2, aw / 2, Math.PI, 0); g.lineTo(ax + aw, ay + ah); g.fill();
    if (!emi && shop) { g.fillStyle = 'rgba(60,40,30,.55)'; g.fillRect(ax + 6, ay + ah - 60, aw - 12, 4); g.fillRect(ax + aw / 2 - 2, ay + aw / 2, 4, ah - aw / 2); } }
}); const t = mk(false); if (lit) t.userData.emi = mk(true); return t; };
const fsDrumTex = (P, lit) => canvasTex(512, 128, (g, W, H) => { g.fillStyle = P.wall; g.fillRect(0, 0, W, H); g.fillStyle = P.band; g.fillRect(0, 0, W, 12); g.fillRect(0, H - 14, W, 14);
  for (let i = 0; i < 8; i++) { const x = i * 64 + 16, w = 32; g.fillStyle = P.band; g.beginPath(); g.moveTo(x - 5, 110); g.lineTo(x - 5, 40); g.arc(x + w / 2, 40, w / 2 + 5, Math.PI, 0); g.lineTo(x + w + 5, 110); g.fill(); g.fillStyle = lit ? '#FFD58A' : '#3D5266'; g.beginPath(); g.moveTo(x, 106); g.lineTo(x, 40); g.arc(x + w / 2, 40, w / 2, Math.PI, 0); g.lineTo(x + w, 106); g.fill(); g.fillStyle = P.band; g.fillRect(x + w + 10, 14, 6, H - 28); } });
const fsDomeTex = (P) => canvasTex(512, 256, (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, P.domeHi); gr.addColorStop(1, P.dome); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(30,60,45,.45)'; g.fillRect(i * W / 16, 0, 5, H); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(i * W / 16 + 6, 0, 3, H); }
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '160,220,190' : '40,80,60'},${rnd() * .18})`; g.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 10, 2 + rnd() * 6); } });
const fsClockLive = (lit) => { const t = canvasTex(256, 256, () => {}); let last = -1;
  const draw = () => { const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); if (m === last) return; last = m; const g = t.image.getContext('2d'); g.clearRect(0, 0, 256, 256);
    g.fillStyle = '#C9A24A'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); const fg = g.createRadialGradient(128, 128, 10, 128, 128, 112); fg.addColorStop(0, lit ? '#FFFBEA' : '#FBF6EA'); fg.addColorStop(1, lit ? '#FFE9B0' : '#F1E8D2'); g.fillStyle = fg; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill();
    g.strokeStyle = '#1E1A2B'; g.lineCap = 'round'; for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, big = i % 5 === 0; g.lineWidth = big ? (i % 15 ? 5 : 8) : 2; g.beginPath(); g.moveTo(128 + Math.cos(a) * (big ? 90 : 100), 128 + Math.sin(a) * (big ? 90 : 100)); g.lineTo(128 + Math.cos(a) * 107, 128 + Math.sin(a) * 107); g.stroke(); }
    const hh = d.getHours() % 12, mm = d.getMinutes(), ah = (hh + mm / 60) / 12 * TAU - Math.PI / 2, am = mm / 60 * TAU - Math.PI / 2;
    g.fillStyle = 'rgba(30,26,43,.75)'; g.font = '800 26px Lexend, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${d.getHours()}:${String(mm).padStart(2, '0')}`, 128, 176);
    g.lineWidth = 10; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(ah) * 52, 128 + Math.sin(ah) * 52); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(am) * 82, 128 + Math.sin(am) * 82); g.stroke();
    g.fillStyle = '#C8402E'; g.beginPath(); g.arc(128, 128, 9, 0, 7); g.fill(); t.needsUpdate = true; };
  draw(); t.userData.tick = draw; return t; };
const fsEntryTex = (P, lit) => canvasTex(512, 640, (g, W, H) => { g.fillStyle = P.wall; g.fillRect(0, 0, W, H); g.fillStyle = P.band; for (let y = 20; y < 300; y += 40) g.fillRect(0, y, W, 10);
  g.fillStyle = P.band; g.beginPath(); g.moveTo(60, H); g.lineTo(60, 300); g.arc(256, 300, 196, Math.PI, 0); g.lineTo(452, H); g.fill();
  g.fillStyle = lit ? '#F7C77E' : '#3B3A44'; g.beginPath(); g.moveTo(84, H); g.lineTo(84, 300); g.arc(256, 300, 172, Math.PI, 0); g.lineTo(428, H); g.fill();
  g.fillStyle = 'rgba(30,26,43,.55)'; for (let x = 120; x < 400; x += 46) g.fillRect(x, 250, 4, H - 250); g.fillRect(84, 420, 344, 6);
  for (let i = 0; i < 7; i++) { const x = 100 + i * 52; g.fillStyle = '#FBF6EA'; g.beginPath(); g.arc(x, 360, 20, 0, 7); g.fill(); g.strokeStyle = '#1E1A2B'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.moveTo(x, 360); g.lineTo(x, 346); g.moveTo(x, 360); g.lineTo(x + 9, 364); g.stroke(); }
  g.fillStyle = P.band; g.fillRect(232, 90, 48, 40); });
const fsBelfryTex = (P) => canvasTex(256, 128, (g, W, H) => { g.fillStyle = P.wall; g.fillRect(0, 0, W, H); g.fillStyle = P.band; g.fillRect(0, 0, W, 14); g.fillRect(0, H - 12, W, 12);
  for (let i = 0; i < 3; i++) { const x = 22 + i * 76, w = 56; g.fillStyle = P.band; g.beginPath(); g.moveTo(x - 6, H - 12); g.lineTo(x - 6, 50); g.arc(x + w / 2, 50, w / 2 + 6, Math.PI, 0); g.lineTo(x + w + 6, H - 12); g.fill(); g.fillStyle = '#2C2A33'; g.beginPath(); g.moveTo(x, H - 12); g.lineTo(x, 50); g.arc(x + w / 2, 50, w / 2, Math.PI, 0); g.lineTo(x + w, H - 12); g.fill(); } });
function station2(sc, x, y, z, ry = ROW, s = 1, v = 1) {
  const P = v === 4 ? { wall: '#D2953A', band: '#F7EDD8', base: '#8E7A68', dome: '#4F8E72', domeHi: '#8CC7A9', brick: true } : { wall: '#DDA34E', band: '#F4E5C6', base: '#9C8A74', dome: '#5E9A7E', domeHi: '#9ED0B6' };
  const lit = v === 2, toon = v === 3, g = new THREE.Group(), cream = { color: 0xF4E5C6, roughness: .7 }, wallC = new THREE.Color(P.wall).getHex();
  const M = (geo, o, c) => { if (toon) { const m = mesh(geo, c != null ? c : (o.color != null ? o.color : 0xffffff), { line: .04 }); if (o.map) { m.material.map = o.map; m.material.color.setHex(0xffffff); } return m; } return std(geo, o); };
  const k = toon ? 1.18 : 1, L = (v === 4 ? 13.6 : 12) * s, Hh = 3.6 * s, D = 3 * s, dx = -2.9 * s, tx = (v === 4 ? 4.6 : 4.2) * s;
  // 본체 (정면 텍스처: 띠 · 아치 창 · 1층 아케이드)
  const ft = fsFacade(P, lit, v === 4 ? 20 : 18); const fm = { map: ft, roughness: .85 }; if (lit) Object.assign(fm, { emissive: 0xffffff, emissiveMap: ft.userData.emi, emissiveIntensity: .9 });
  if (toon) { const b = mesh(new THREE.BoxGeometry(L, Hh, D), wallC, { line: .05 }); b.material = [b.material, b.material, b.material, b.material, new THREE.MeshToonMaterial({ map: ft, gradientMap: grad }), b.material]; g.add(at(b, 0, Hh / 2, 0)); }
  else g.add(at(faceBox(L, Hh, D, fm, { color: wallC, roughness: .85 }), 0, Hh / 2, 0));
  // 기둥 · 층 사이 띠 · 처마 · 난간
  if (!toon) for (let i = 0; i <= 9; i++) g.add(at(std(new THREE.BoxGeometry(.16 * s, Hh * .9, .1 * s), cream), -L / 2 + .2 * s + i * (L - .4 * s) / 9, Hh * .47, D / 2 + .05 * s));
  g.add(at(M(new THREE.BoxGeometry(L + .1 * s, .14 * s, D + .1 * s), cream, 0xF4E5C6), 0, Hh * .53, 0));
  g.add(at(M(new THREE.BoxGeometry(L + .3 * s, .26 * s * k, D + .3 * s), cream, 0xF4E5C6), 0, Hh + .13 * s, 0));
  if (!toon) { const bg = new THREE.CylinderGeometry(.045 * s, .06 * s, .34 * s, 6), bm = new THREE.MeshStandardMaterial(cream), n = Math.round(L / (.24 * s)), im = new THREE.InstancedMesh(bg, bm, n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { o.position.set(-L / 2 + .12 * s + i * .24 * s, Hh + .43 * s, D / 2 + .05 * s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } g.add(im); g.add(at(std(new THREE.BoxGeometry(L + .2 * s, .1 * s, .22 * s), cream), 0, Hh + .64 * s, D / 2 + .05 * s)); }
  // 입구 블록 (큰 아치 · 시계 줄) + 드럼 + 녹청 돔 + 랜턴
  const eH = Hh + 1.0 * s, eW = 3.4 * s * k;
  g.add(at(toon ? (() => { const m = mesh(new THREE.BoxGeometry(eW, eH, D + .5 * s), wallC, { line: .05 }); m.material = [m.material, m.material, m.material, m.material, new THREE.MeshToonMaterial({ map: fsEntryTex(P, lit), gradientMap: grad }), m.material]; return m; })() : faceBox(eW, eH, D + .5 * s, { map: fsEntryTex(P, lit), roughness: .85, ...(lit ? { emissive: 0x553311, emissiveIntensity: .5 } : {}) }, { color: wallC }), dx, eH / 2, .25 * s));
  g.add(at(M(new THREE.BoxGeometry(eW + .2 * s, .24 * s, D + .7 * s), cream, 0xF4E5C6), dx, eH + .12 * s, .25 * s));
  const dr = 1.45 * s * k, dY = eH + .24 * s;
  const drum = M(new THREE.CylinderGeometry(dr, dr * 1.04, 1.4 * s * k, 32), { map: fsDrumTex(P, lit), roughness: .85, ...(lit ? { emissive: 0x332211, emissiveIntensity: .6 } : {}) }); g.add(at(drum, dx, dY + .7 * s * k, .25 * s));
  g.add(at(M(new THREE.CylinderGeometry(dr + .14 * s, dr + .14 * s, .18 * s, 32), cream, 0xF4E5C6), dx, dY + 1.4 * s * k + .09 * s, .25 * s));
  const dome = M(new THREE.SphereGeometry(dr * 1.02, 40, 20, 0, TAU, 0, Math.PI / 2), { map: fsDomeTex(P), roughness: .45, metalness: .35 }); dome.scale.y = 1.25; g.add(at(dome, dx, dY + 1.4 * s * k + .18 * s, .25 * s));
  const lY = dY + 1.4 * s * k + .18 * s + dr * 1.27; g.add(at(M(new THREE.CylinderGeometry(.34 * s, .38 * s, .55 * s, 12), cream, 0xF4E5C6), dx, lY + .2 * s, .25 * s));
  const ld = M(new THREE.SphereGeometry(.4 * s, 20, 10, 0, TAU, 0, Math.PI / 2), { map: fsDomeTex(P), roughness: .45, metalness: .35 }); ld.scale.y = 1.2; g.add(at(ld, dx, lY + .48 * s, .25 * s));
  g.add(at(std(new THREE.CylinderGeometry(.04 * s, .06 * s, .7 * s, 8), { color: 0xC9A24A, metalness: .8, roughness: .3 }), dx, lY + 1.2 * s, .25 * s)); g.add(at(std(new THREE.SphereGeometry(.09 * s, 10, 8), { color: 0xE2B84E, metalness: .85, roughness: .25 }), dx, lY + 1.58 * s, .25 * s));
  // 시계탑 (띠 · 시계 · 종루 아치 · 작은 돔)
  const tw = 1.8 * s * (toon ? 1.12 : 1), tH = (toon ? 7.4 : 6.6) * s;
  const tt = canvasTex(256, 1024, (gg, W, H) => { gg.fillStyle = P.wall; gg.fillRect(0, 0, W, H); gg.fillStyle = P.band; for (let yy = 40; yy < H; yy += 46) gg.fillRect(0, yy, W, 10); gg.fillStyle = lit ? '#FFD58A' : '#3D5266'; [[80, 600], [80, 760]].forEach(([wx, wy]) => { gg.beginPath(); gg.moveTo(wx, wy + 110); gg.lineTo(wx, wy + 48); gg.arc(wx + 48, wy + 48, 48, Math.PI, 0); gg.lineTo(wx + 96, wy + 110); gg.fill(); }); });
  g.add(at(toon ? (() => { const m = mesh(new THREE.BoxGeometry(tw, tH, tw), wallC, { line: .05 }); m.material = [m.material, m.material, m.material, m.material, new THREE.MeshToonMaterial({ map: tt, gradientMap: grad }), m.material]; return m; })() : faceBox(tw, tH, tw, { map: tt, roughness: .85 }, { color: wallC }), tx, tH / 2, 0));
  const ck = fsClockLive(lit), glowT = canvasTex(128, 128, (gg, W, H) => { const gr = gg.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, 'rgba(255,226,150,.85)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, W, H); });
  [[0, 0, tw / 2 + .02 * s], [Math.PI / 2, tw / 2 + .02 * s, 0]].forEach(([r, ox, oz]) => { const c = new THREE.Mesh(new THREE.CircleGeometry(.62 * s, 40), new THREE.MeshStandardMaterial({ map: ck, roughness: .5, emissive: 0xffffff, emissiveMap: ck, emissiveIntensity: lit ? .95 : .35 })); c.rotation.y = r; c.position.set(tx + ox, tH - 1.3 * s, oz); c.onBeforeRender = () => ck.userData.tick(); g.add(c);
    if (lit) { const h = new THREE.Mesh(new THREE.PlaneGeometry(2.2 * s, 2.2 * s), new THREE.MeshBasicMaterial({ map: glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.rotation.y = r; h.position.set(tx + ox * 1.01, tH - 1.3 * s, oz * 1.01 + (r ? 0 : -.01)); g.add(h); } });
  g.add(at(M(new THREE.BoxGeometry(tw + .24 * s, .22 * s, tw + .24 * s), cream, 0xF4E5C6), tx, tH + .11 * s, 0));
  const bf = M(new THREE.BoxGeometry(tw * .86, 1.1 * s, tw * .86), { map: fsBelfryTex(P) }); g.add(at(bf, tx, tH + .77 * s, 0));
  g.add(at(M(new THREE.BoxGeometry(tw, .18 * s, tw), cream, 0xF4E5C6), tx, tH + 1.41 * s, 0));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(at(M(new THREE.SphereGeometry(.13 * s, 12, 8), cream, 0xF4E5C6), tx + a * tw * .44, tH + 1.62 * s, b * tw * .44)));
  const cu = M(new THREE.SphereGeometry(.62 * s, 28, 14, 0, TAU, 0, Math.PI / 2), { map: fsDomeTex(P), roughness: .45, metalness: .35 }); cu.scale.y = 1.35; g.add(at(cu, tx, tH + 1.5 * s, 0));
  g.add(at(std(new THREE.CylinderGeometry(.03 * s, .05 * s, .8 * s, 8), { color: 0xC9A24A, metalness: .8, roughness: .3 }), tx, tH + 2.65 * s, 0));
  // 양끝 파빌리온 (4안)
  if (v === 4) [-L / 2 + .9 * s, L / 2 - .9 * s].forEach((px) => { g.add(at(faceBox(1.8 * s, Hh + .9 * s, D + .3 * s, { map: fsBelfryTex(P) }, { color: wallC }), px, (Hh + .9 * s) / 2, .15 * s)); const pd = std(new THREE.SphereGeometry(.8 * s, 24, 12, 0, TAU, 0, Math.PI / 2), { map: fsDomeTex(P), roughness: .45, metalness: .35 }); pd.scale.y = 1.2; g.add(at(pd, px, Hh + .9 * s, .15 * s)); g.add(at(std(new THREE.CylinderGeometry(.03 * s, .05 * s, .6 * s, 8), { color: 0xC9A24A, metalness: .8 }), px, Hh + 2.1 * s, .15 * s)); });
  // 이름 간판 (난간 위)
  const nameT = canvasTex(1024, 150, () => {}); const drawName = () => { const c = nameT.image, gg = c.getContext('2d'), W = gg0(c).width, H = gg0(c).height; gg.clearRect(0, 0, W, H); gg.fillStyle = '#1F4636'; gg.beginPath(); gg.roundRect(4, 8, W - 8, H - 16, 18); gg.fill(); gg.lineWidth = 6; gg.strokeStyle = '#D9B45A'; gg.stroke();
    gg.fillStyle = '#F3D98A'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; let fs = 84; gg.font = `400 ${fs}px "DM Serif Display", Georgia, serif`; while (gg.measureText('Flinders Street Station').width > W * .88) { fs -= 2; gg.font = `400 ${fs}px "DM Serif Display", Georgia, serif`; } gg.fillText('Flinders Street Station', W / 2, H / 2 + 4); nameT.needsUpdate = true; };
  drawName(); whenFont('84px "DM Serif Display"', drawName);
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(3.8 * s, .56 * s), new THREE.MeshBasicMaterial({ map: nameT, transparent: true })); nm.position.set(1.0 * s, Hh + .5 * s, D / 2 + .2 * s); g.add(nm);
  // 저녁 전구 줄 (2안): 처마 · 드럼 · 시계탑 모서리
  if (lit) { const pts = []; for (let xx = -L / 2; xx <= L / 2; xx += .3 * s) pts.push([xx, Hh + .28 * s, D / 2 + .18 * s]);
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; pts.push([dx + Math.cos(a) * (dr + .2 * s), dY + 1.4 * s * k + .2 * s, .25 * s + Math.sin(a) * (dr + .2 * s)]); }
    for (let yy = .3 * s; yy < tH; yy += .3 * s) [-1, 1].forEach((a) => pts.push([tx + a * tw / 2, yy, tw / 2 + .02 * s]));
    for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; pts.push([dx + Math.cos(a) * dr * 1.02, dY + 1.4 * s * k + .18 * s + Math.sin(a) * dr * 1.27, .25 * s + dr * .05]); }
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(.055 * s, 6, 4), new THREE.MeshBasicMaterial({ color: 0xFFE3A0 }), pts.length), o = new THREE.Object3D(); pts.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); g.add(im);
    g.add(at(new THREE.PointLight(0xFFC27A, 10, 9, 1.6), dx, eH, D)); g.add(at(new THREE.PointLight(0xFFC27A, 3.5, 6, 1.8), tx, tH - 1, tw)); }
  g.rotation.y = ry; sc.add(bgs(at(g, x, y, z))); return g; }
// 유리 빌딩 창 텍스처
const glassTex = (c1, c2) => { const t = canvasTex(128, 256, (g, W, H) => { g.fillStyle = c1; g.fillRect(0, 0, W, H); g.fillStyle = c2; for (let y = 4; y < H; y += 16) for (let x = 4; x < W; x += 16) { g.globalAlpha = .5 + rnd() * .5; g.fillRect(x, y, 10, 10); } g.globalAlpha = 1; }, 1, 3); t.userData.glass = 1; return t; };
const lamp = (sc, x, z, y = 0, lit = false) => { const g = new THREE.Group(); g.add(at(std(new THREE.CylinderGeometry(.06, .09, 2.6, 8), { color: 0x23262B, metalness: .5 }), 0, 1.3, 0)); const gb = at(new THREE.Mesh(new THREE.SphereGeometry(.22, 16, 12), new THREE.MeshStandardMaterial({ color: 0xFFF4D6, emissive: 0xFFD27A, emissiveIntensity: lit ? 1.4 : .3 })), 0, 2.75, 0); gb.userData.lamp = 1; g.add(gb); sc.add(at(g, x, y, z)); if (lit) glow(sc, x, y + 2.6, z, 0xFFD27A, 6, 6).userData.lampLight = 1; return g; };
const umbrella = (x, z, c, y = 0) => { const g = new THREE.Group(); g.add(at(std(new THREE.CylinderGeometry(.04, .04, 2.2, 8), { color: 0xF7F4EE }), 0, 1.1, 0)); g.add(at(std(new THREE.ConeGeometry(1.3, .5, 8), { color: c }), 0, 2.3, 0)); g.add(at(std(new THREE.CylinderGeometry(.5, .5, .06, 20), { color: 0xF7F4EE }), 0, .8, 0)); [-.8, .8].forEach((k) => g.add(at(std(new THREE.BoxGeometry(.38, .45, .38), { color: 0x2B2B2E }), k, .22, 0))); return at(g, x, y, z); };
const gum = (x, z, y = 0, s = 1) => { const g = new THREE.Group(); const tr = std(new THREE.CylinderGeometry(.12 * s, .2 * s, 2.6 * s, 8), { color: 0xE9E2D4, roughness: .8 }); tr.position.y = 1.3 * s; tr.rotation.z = .08; g.add(tr);
  for (let i = 0; i < 6; i++) g.add(at(std(new THREE.IcosahedronGeometry(.75 * s, 1), { color: i % 2 ? 0x7E9B78 : 0x95AE86, roughness: .9 }), Math.cos(i * 1.7) * .7 * s, (2.8 + (i % 3) * .4) * s, Math.sin(i * 1.7) * .7 * s)); return at(g, x, y, z); };

// ---------- 카페 역 뒤 멜버른 도심 (3D) ----------
// 정면 텍스처: grid = 사암 오피스 / glass = 유리 커튼월 / deco = 아르데코 세로 띠
const towerTex = (kind, wall, floors) => { const t = canvasTex(256, 512, (g, W, H) => {
  const fh = (H - 46) / floors, sh = (c, k) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  if (kind === 'glass') { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, sh(wall, 1.22)); gr.addColorStop(.55, wall); gr.addColorStop(1, sh(wall, .78)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < floors; i++) for (let x = 0; x < W; x += 32) { g.fillStyle = `rgba(255,255,255,${rnd() * .14})`; g.fillRect(x, i * fh, 32, fh); }
    g.fillStyle = 'rgba(255,240,220,.35)'; g.beginPath(); g.moveTo(W * .15, 0); g.lineTo(W * .45, 0); g.lineTo(W * .05, H * .6); g.lineTo(0, H * .6); g.lineTo(0, H * .3); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(W * .7, H * .2); g.lineTo(W * .82, H * .2); g.lineTo(W * .45, H); g.lineTo(W * .33, H); g.fill();
    g.fillStyle = sh(wall, .6); for (let x = 0; x <= W; x += 32) g.fillRect(x - 2, 0, 4, H); for (let i = 0; i <= floors; i++) g.fillRect(0, i * fh - 1.5, W, 3);
  } else {
    g.fillStyle = wall; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '60,30,20'},${rnd() * .06})`; g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 10, 2 + rnd() * 6); }
    const cols = kind === 'deco' ? 5 : 4, cw = W / cols;
    for (let i = 0; i < floors; i++) for (let c = 0; c < cols; c++) { const x = c * cw, y = 10 + i * fh;
      if (kind === 'deco') { g.fillStyle = sh(wall, 1.12); g.fillRect(x + cw * .08, 0, cw * .14, H - 40); g.fillStyle = '#3E4E66'; g.fillRect(x + cw * .34, y + fh * .16, cw * .5, fh * .7); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x + cw * .34, y + fh * .16, cw * .12, fh * .7); }
      else { g.fillStyle = sh(wall, .82); g.fillRect(x + cw * .14, y + fh * .12, cw * .72, fh * .8); g.fillStyle = '#41546E'; g.fillRect(x + cw * .2, y + fh * .18, cw * .6, fh * .64); g.fillStyle = sh(wall, 1.15); g.fillRect(x + cw * .48, y + fh * .18, cw * .04, fh * .64); g.fillRect(x + cw * .12, y + fh * .84, cw * .76, fh * .07);
        if (rnd() > .7) { g.fillStyle = 'rgba(255,226,170,.55)'; g.fillRect(x + cw * .2, y + fh * .18, cw * .6, fh * .64); } else { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + cw * .2, y + fh * .18, cw * .18, fh * .64); } } }
    if (kind === 'grid') { g.fillStyle = sh(wall, 1.12); for (let i = 3; i < floors; i += 4) g.fillRect(0, 10 + i * fh - 3, W, 6); }
  }
  // 1층 상점가: 차양 + 불 켜진 쇼윈도
  g.fillStyle = sh(wall, .55); g.fillRect(0, H - 40, W, 40); const aw = ['#2F6B4A', '#C8553D', '#1F4E9C', '#E0A33A'];
  for (let x = 6; x < W; x += 62) { g.fillStyle = 'rgba(255,214,150,.9)'; g.fillRect(x + 4, H - 30, 46, 28); g.fillStyle = aw[(x / 62 | 0) % 4]; g.fillRect(x, H - 40, 54, 10); g.fillStyle = 'rgba(255,255,255,.7)'; for (let k = 0; k < 54; k += 12) g.fillRect(x + k, H - 40, 6, 10); }
  g.fillStyle = sh(wall, .7); g.fillRect(0, 0, W, 8);
}); if (kind === 'glass') t.userData.glass = 1; return t; };
function cityTower(G, x, y, z, { w, h, d, kind, c, side, top }) { const g = new THREE.Group(), sideM = { color: side, roughness: kind === 'glass' ? .35 : .85, metalness: kind === 'glass' ? .25 : 0 };
  const floors = Math.max(6, Math.round(h * 1.3)); const body = faceBox(w, h, d, { map: towerTex(kind, c, floors), roughness: kind === 'glass' ? .3 : .85, metalness: kind === 'glass' ? .2 : 0 }, sideM); g.add(at(body, 0, h / 2, 0));
  const trim = { color: kind === 'glass' ? 0xD9DEE4 : 0xF4E8D4, roughness: .7 };
  g.add(at(std(new THREE.BoxGeometry(w + .18, .22, d + .18), trim), 0, h + .11, 0));
  let H = h + .22;
  if (top === 'setback') { const h2 = h * .22; g.add(at(faceBox(w * .7, h2, d * .7, { map: towerTex(kind, c, 4) }, sideM), 0, H + h2 / 2, 0)); g.add(at(std(new THREE.BoxGeometry(w * .7 + .14, .18, d * .7 + .14), trim), 0, H + h2 + .09, 0)); H += h2 + .18; g.add(at(std(new THREE.CylinderGeometry(.04, .04, 1.4, 6), { color: 0x2B2B2E }), 0, H + .7, 0)); }
  if (top === 'gold') { const h2 = h * .11; g.add(at(std(new THREE.BoxGeometry(w * .96, h2, d * .96), { color: 0xE2B84E, roughness: .25, metalness: .85 }), 0, H + h2 / 2, 0)); g.add(at(std(new THREE.BoxGeometry(w * .97, .14, d * .97), { color: 0xC8402E }), 0, H - h * .3, 0)); H += h2; g.add(at(std(new THREE.CylinderGeometry(.05, .08, 2.2, 8), { color: 0xE2B84E, metalness: .8, roughness: .3 }), 0, H + 1.1, 0)); }
  if (top === 'pyramid') { const p = std(new THREE.ConeGeometry(w * .62, h * .16, 4), { color: 0x5E9A7A, roughness: .45, metalness: .3 }); p.rotation.y = Math.PI / 4; g.add(at(p, 0, H + h * .08, 0)); g.add(at(std(new THREE.SphereGeometry(.14, 10, 8), { color: 0xE2B84E, metalness: .8, roughness: .3 }), 0, H + h * .16 + .1, 0)); }
  if (top === 'tank') { g.add(at(std(new THREE.CylinderGeometry(.4, .4, .7, 12), { color: 0x9C7A5C }), w * .22, H + .55, -d * .1)); g.add(at(std(new THREE.ConeGeometry(.46, .3, 12), { color: 0x6E5644 }), w * .22, H + 1.05, -d * .1)); [-1, 1].forEach((k) => g.add(at(std(new THREE.CylinderGeometry(.03, .03, .4, 4), { color: 0x2B2B2E }), w * .22 + k * .25, H + .2, -d * .1))); g.add(at(std(new THREE.BoxGeometry(w * .4, .5, d * .4), { color: side }), -w * .2, H + .25, 0)); }
  if (top === 'antenna') { g.add(at(std(new THREE.BoxGeometry(w * .5, .6, d * .5), { color: side }), 0, H + .3, 0)); g.add(at(std(new THREE.CylinderGeometry(.03, .06, 3, 6), { color: 0xE9E6E0, metalness: .5 }), 0, H + 2.1, 0)); const bl = at(new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFF5A4A })), 0, H + 3.6, 0); g.add(bl); }
  g.rotation.y = ROW; G.add(at(g, x, y, z)); return g; }
// 아트센터 첨탑 (격자 원뿔 · 하얀 띠)
function artsSpire(G, x, y, z) { const g = new THREE.Group(), wht = { color: 0xF4F1EA, roughness: .5, metalness: .2 };
  g.add(at(std(new THREE.CylinderGeometry(1.6, 1.9, 2.2, 8), { color: 0x6E6A78, roughness: .8 }), 0, 1.1, 0));
  g.add(at(std(new THREE.CylinderGeometry(1.75, 1.75, .18, 8), wht), 0, 2.25, 0));
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, L = new THREE.Vector3(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4), T = new THREE.Vector3(0, 9.5, 0), m = std(new THREE.CylinderGeometry(.05, .07, L.distanceTo(T), 5), wht); m.position.copy(L.clone().add(T).multiplyScalar(.5)).add(new THREE.Vector3(0, 2.3, 0)); m.lookAt(T.clone().add(new THREE.Vector3(0, 2.3, 0))); m.rotateX(Math.PI / 2); g.add(m); }
  for (let k = 1; k < 7; k++) { const r = 1.4 * (1 - k / 7.4); const ring = std(new THREE.TorusGeometry(r, .035, 4, 16), wht); ring.rotation.x = Math.PI / 2; ring.position.y = 2.3 + k * 9.5 / 7.4; g.add(ring); }
  g.add(at(std(new THREE.CylinderGeometry(.03, .05, 2.6, 6), wht), 0, 2.3 + 9.5 + 1.2, 0));
  G.add(at(g, x, y, z)); return g; }
function melbCity(S, FL) { const sc = S.sc, G = new THREE.Group(), y0 = FL - .4;
  const T = [[-16, { w: 3.4, h: 9.5, d: 3, kind: 'grid', c: '#E8CBA2', side: 0xC9A882, top: 'tank' }], [-12.4, { w: 2.8, h: 14, d: 2.8, kind: 'glass', c: '#8EA7C4', side: 0x6F86A0, top: 'antenna' }],
    [-9, { w: 3.6, h: 11.5, d: 3, kind: 'deco', c: '#DDAE92', side: 0xB98A72, top: 'pyramid' }], [-5.4, { w: 2.5, h: 18.5, d: 2.5, kind: 'glass', c: '#55678A', side: 0x3F4E6C, top: 'gold' }],
    [-1.8, { w: 3.6, h: 12, d: 3, kind: 'grid', c: '#EEDDC3', side: 0xCBB89C, top: 'setback' }], [1.9, { w: 3, h: 15.5, d: 2.8, kind: 'glass', c: '#A7BBCE', side: 0x8498AE, top: 'antenna' }],
    [5.4, { w: 3.6, h: 10.5, d: 3, kind: 'deco', c: '#D39A82', side: 0xAF7A64, top: 'tank' }], [8.8, { w: 2.8, h: 13, d: 2.8, kind: 'grid', c: '#E4C493', side: 0xC2A274, top: 'setback' }],
    [16, { w: 3.4, h: 9, d: 3, kind: 'glass', c: '#9FB1C2', side: 0x7F92A6, top: 'tank' }]];
  T.forEach(([t, o]) => { const [x, z] = along(-25.5, -25.5, t); cityTower(G, x, y0, z, { ...o, h: o.h * .64 }); });
  { const [x, z] = along(-24.5, -24.5, 12.6); artsSpire(G, x, y0, z); }
  G.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.fog = false; }); });   // 앞줄은 안개 없이 선명하게
  // 뒷줄 (조금 더 멀리 · 높이 차이)
  [[-14, 12, '#B9A4B4'], [-7.2, 16, '#A897B0'], [-3.6, 13.5, '#C2AEB6'], [4, 17, '#A99AB6'], [11, 14, '#B7A3B2'], [13.6, 11, '#C4B0B8']].forEach(([t, h, c]) => { const [x, z] = along(-29.5, -29.5, t); cityTower(G, x, y0, z, { w: 3.2, h: h * .78, d: 3, kind: t % 2 ? 'glass' : 'grid', c, side: 0x8E7E94 }); });
  sc.add(bgs(G));
  // 먼 안개 실루엣 (깊이감)
  const sil = canvasTex(2048, 512, (g, W, H) => { g.clearRect(0, 0, W, H); [['rgba(214,170,160,.75)', 120, 300, 120], ['rgba(196,150,150,.85)', 60, 200, 140]].forEach(([col, a, b, st]) => { let x = 0; while (x < W) { const w = st * (.6 + rnd() * .8), h = a + rnd() * (b - a); g.fillStyle = col; g.fillRect(x, H - h, w - 8, h); x += w; } }); });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(90, 22), new THREE.MeshBasicMaterial({ map: sil, transparent: true, depthWrite: false, fog: false })); pl.rotation.y = ROW; const [x, z] = along(-34, -34, 2); pl.position.set(x, FL + 8.6, z); sc.add(bgs(pl)); }
// ===== 카페 · 멜버른 야라 강변 (보드워크 · 아치 다리를 건너는 트램 · 강가 역 · 유람선 · 노을) =====
function cafeRiver(S) { const sc = S.sc, FL = -1.2;
  const deck = std(new THREE.BoxGeometry(70, .9, 40), { map: woodTex(16, 9, 44), roughness: .7 }, { cast: false }); deck.rotation.y = ROW; deck.position.set(4.94, FL - .45, 4.94); sc.add(bgs(deck));
  const bank = std(new THREE.BoxGeometry(90, .9, 22), { map: JA ? canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#5E7F4E'; g.fillRect(0, 0, W, H); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '40,70,40' : '120,150,90'},${.2 + rnd() * .3})`; g.fillRect(rnd() * W, rnd() * H, 3, 3); } }, 18, 4) : cobbleTex(18, 4), roughness: .9 }, { cast: false }); bank.rotation.y = ROW; bank.position.set(-24.0, FL - .45, -24.0); sc.add(bgs(bank));
  const wt = canvasTex(512, 256, (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#E99A7A'); gr.addColorStop(.5, '#5E8FB0'); gr.addColorStop(1, '#3F6F92'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,${220 + rnd() * 35},${170 + rnd() * 60},${.25 + rnd() * .35})`; g.fillRect(rnd() * W, rnd() * H, 10 + rnd() * 26, 2); } }, 6, 1);
  const river = new THREE.Mesh(new THREE.PlaneGeometry(80, 10), new THREE.MeshStandardMaterial({ map: wt, roughness: .08, metalness: .25 })); river.userData.water = 1; river.rotation.x = -Math.PI / 2; river.rotation.z = ROW; river.position.set(-12.9, FL - .5, -12.9); sc.add(bgs(river)); S.ticks.push((t) => { wt.offset.x = t * .015; });
  [[-9.4, -9.4], [-16.4, -16.4]].forEach(([x, z]) => { const e = std(new THREE.BoxGeometry(80, .7, .4), { color: 0x7A746C, roughness: .9 }); e.rotation.y = ROW; e.position.set(x, FL - .35, z); sc.add(e); });
  // 강가 난간 + 가로등 (불 켜짐)
  const rail = std(new THREE.BoxGeometry(80, .06, .06), { color: 0x2B2B2E, metalness: .5 }); rail.rotation.y = ROW; rail.position.set(-8.9, FL + 1, -8.9); sc.add(rail);
  for (let i = -6; i <= 6; i++) { const [x, z] = along(-8.9, -8.9, i * 2.6); sc.add(at(std(new THREE.CylinderGeometry(.03, .03, 1, 6), { color: 0x2B2B2E }), x, FL + .5, z)); if (i % 2 === 0) lamp(sc, x, z, FL, true); }
  // 아치 다리 + 다리를 건너는 트램
  const brg = new THREE.Group(), stn = { color: 0xB9A88E, roughness: .85 }; brg.add(at(std(new THREE.BoxGeometry(2.8, .5, 12), stn), 0, .4, 0));
  [-3, 0, 3].forEach((z) => { const a = std(new THREE.TorusGeometry(1.4, .25, 8, 20, Math.PI), stn); a.rotation.y = Math.PI / 2; a.position.set(0, -1.1, z); brg.add(a); }); [-1.3, 1.3].forEach((x) => { brg.add(at(std(new THREE.BoxGeometry(.12, .5, 12), { color: 0x3A3F45 }), x, .9, 0)); for (let z = -5.5; z <= 5.5; z += 2.75) brg.add(at(std(new THREE.CylinderGeometry(.05, .05, 1.8, 6), { color: 0x3A3F45 }), x, 1.5, z)); });
  brg.rotation.y = ROW + Math.PI / 2; const [bx, bz] = along(-12.9, -12.9, 8.5); brg.position.set(bx, FL, bz); if (!JA) sc.add(bgs(brg));
  // 일본어: 이네 만에는 다리 · 트램이 없어요
  if (!JA) tramLine(S, -17.4, -17.4, FL, 70, 2.0, '1');
  if (!JA) [-3, -.5, 2.5].forEach((k, i) => sc.add(person(bx + k * .7071 + (i % 2 ? .4 : -.4) * .7071, bz + k * .7071 - (i % 2 ? .4 : -.4) * .7071, [0x1F4E9C, 0xE0483F, 0xF2C230][i], 0, FL + .65)));
  // 건너편: 강가 역 (돔 · 시계) + 시티
  if (JA) ineBay(S, FL); else station2(sc, -19.5, FL - .4, -19.5, ROW, 1.05, 2);   // Flinders Street 역 · 불 켜진 저녁 (?flinders=2)
  // 역 뒤: 선명한 멜버른 도심 실루엣
  if (!JA) [-8, 13].forEach((t) => { const [x, z] = along(-21.5, -21.5, t); sc.add(tree(x, z, FL - .4, 1.6, 0x6FAE6A)); });
  // 역 뒤 멜버른 도심: 3D 빌딩 줄 (사암 오피스 · 유리 타워 · 아르데코 · 금빛 꼭대기 타워 · 첨탑) + 먼 안개 실루엣
  if (!JA) melbCity(S, FL);
  // 큰유황앵무 (흰 몸 · 노란 볏): 강 위를 나는 무리 + 난간에 앉은 두 마리
  const cockatoo = () => { const b = new THREE.Group(), wh = { color: 0xF7F6F2, roughness: .6 };
    const body = std(new THREE.SphereGeometry(.22, 14, 10), wh); body.scale.set(1.5, .9, .9); b.add(body); b.add(at(std(new THREE.SphereGeometry(.15, 12, 10), wh), .3, .12, 0));
    b.add(at(std(new THREE.ConeGeometry(.05, .12, 8), { color: 0x2B2B2E }), .45, .08, 0)); b.children[b.children.length - 1].rotation.z = -Math.PI / 2;
    for (let k = 0; k < 4; k++) { const c = std(new THREE.ConeGeometry(.03, .26, 6), { color: 0xFFD23C, roughness: .5 }); c.position.set(.26 - k * .04, .3, (k - 1.5) * .02); c.rotation.z = .5 + k * .18; b.add(c); }
    const tail = std(new THREE.BoxGeometry(.3, .04, .14), wh); tail.position.set(-.38, -.02, 0); b.add(tail);
    // 날개: 어깨에서 끝으로 가늘어지고 뒤쪽 깃털이 갈라진 모양 (몸 옆에서 위아래로 퍼덕여요)
    const ws = new THREE.Shape(); ws.moveTo(.16, 0); ws.quadraticCurveTo(.2, .32, .06, .62); ws.quadraticCurveTo(-.02, .78, -.16, .82); ws.lineTo(-.2, .7); ws.lineTo(-.28, .66); ws.lineTo(-.27, .54); ws.lineTo(-.34, .48); ws.lineTo(-.3, .36); ws.lineTo(-.36, .28); ws.lineTo(-.28, .14); ws.quadraticCurveTo(-.24, 0, -.16, 0); ws.lineTo(.16, 0);
    const wg = new THREE.ShapeGeometry(ws); wg.rotateX(Math.PI / 2); wg.translate(0, .04, .1);
    const wm = new THREE.MeshStandardMaterial({ color: 0xF7F6F2, emissive: 0x2A2410, side: THREE.DoubleSide, roughness: .6 }), w1 = new THREE.Mesh(wg, wm), w2 = new THREE.Mesh(wg, wm); w2.scale.z = -1; b.add(w1, w2); return { b, w1, w2 }; };
  const flock = []; for (let i = 0; i < (JA ? 0 : 9); i++) { const c = cockatoo(); c.b.scale.setScalar(1.6); sc.add(c.b); flock.push([c, rnd() * 6, (rnd() - .5) * 3, (rnd() - .5) * 1.6]); }
  S.ticks.push((t) => flock.forEach(([c, ph, dt, dy], i) => { const p = ((t * 1.1 + ph * 4) % 44) - 22, [x, z] = along(-15, -15, p + dt); c.b.position.set(x + dy, 7.6 + dy * .6 + Math.sin(t * 1.5 + ph) * .35, z + dy); c.b.rotation.set(0, ROW, Math.sin(t * 1.5 + ph) * .1); const f = Math.sin(t * 7 + ph * 3) * .75 + .15; c.w1.rotation.x = -f; c.w2.rotation.x = f; }));
  (JA ? [] : [[-3.6, .3], [5.4, -.2]]).forEach(([tt, yy]) => { const c = cockatoo(), [x, z] = along(-8.9, -8.9, tt); c.b.scale.setScalar(1.4); c.w1.visible = c.w2.visible = false; const fold = std(new THREE.SphereGeometry(.2, 12, 8), { color: 0xEDEBE4, roughness: .6 }); fold.scale.set(1.5, .55, 1.05); fold.position.set(-.06, .03, 0); c.b.add(fold); c.b.position.set(x, FL + 1.3 + yy * 0, z); c.b.rotation.y = ROW + Math.PI * .5 + yy; sc.add(c.b); S.ticks.push((t) => { c.b.rotation.z = Math.sin(t * 2 + tt) * .08; }); });
  // 유람선 · 조정 보트
  const cruise = new THREE.Group(); cruise.add(at(std(new THREE.BoxGeometry(5, .7, 1.4), { color: 0xF7F7F8 }), 0, 0, 0)); cruise.add(at(std(new THREE.BoxGeometry(3.4, .7, 1.2), { color: 0x2B2F44, roughness: .2 }), -.3, .7, 0)); cruise.add(at(std(new THREE.BoxGeometry(3.6, .1, 1.3), { color: 0xF7F7F8 }), -.3, 1.1, 0));
  for (let k = -1.8; k <= 1.2; k += .5) cruise.add(at(new THREE.Mesh(new THREE.BoxGeometry(.3, .25, .02), new THREE.MeshBasicMaterial({ color: 0xFFE7A8 })), k, .7, .61)); cruise.rotation.y = ROW; sc.add(cruise);
  // 직진만: 왼쪽 화면 밖에서 와서 다리 앞에서 스르르 사라져요 (돌지 않아요)
  cruise.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; } });
  S.ticks.push((t) => { const p = -15 + ((t * .55 + 6) % 17.5), [x, z] = along(-13.6, -13.6, p), op = Math.max(0, Math.min(1, (2.2 - p) / 2.4)); cruise.position.set(x, FL - .2, z); cruise.rotation.y = ROW + Math.PI; cruise.traverse((o) => { if (o.material) o.material.opacity = op; }); cruise.visible = op > .01; });
  const boat = new THREE.Group(), hs = new THREE.Shape(); hs.moveTo(-2.6, 0); hs.quadraticCurveTo(0, .24, 2.6, 0); hs.quadraticCurveTo(0, -.24, -2.6, 0);
  const hull = std(new THREE.ExtrudeGeometry(hs, { depth: .16, bevelEnabled: true, bevelThickness: .04, bevelSize: .03, bevelSegments: 2 }), { color: 0x1F4E9C, roughness: .35 }); hull.rotation.x = Math.PI / 2; hull.position.y = .1; boat.add(hull);
  const deckS = new THREE.Shape(); deckS.moveTo(-2.4, 0); deckS.quadraticCurveTo(0, .2, 2.4, 0); deckS.quadraticCurveTo(0, -.2, -2.4, 0); const deckM = std(new THREE.ShapeGeometry(deckS), { color: 0xF7F4EE }); deckM.rotation.x = -Math.PI / 2; deckM.position.y = .13; boat.add(deckM);
  const oars = [];
  [-1.35, -.45, .45, 1.35].forEach((x, i) => { const r = person(0, 0, [0xE0483F, 0xF2C230, 0xE0483F, 0xF2C230][i], 1, 0); r.rotation.y = -Math.PI / 2; r.scale.setScalar(.95); r.position.set(x, .06, 0); boat.add(r);
    const side = i % 2 ? 1 : -1, piv = new THREE.Group(); piv.position.set(x + .18, .38, side * .2);
    const sh = std(new THREE.CylinderGeometry(.026, .026, 1.8, 6), { color: 0x2B2B2E }); sh.rotation.x = Math.PI / 2; sh.position.z = side * .85; piv.add(sh);
    const bl = std(new THREE.BoxGeometry(.14, .03, .34), { color: 0xF2C230 }); bl.position.z = side * 1.72; piv.add(bl); boat.add(piv); oars.push([piv, side]); });
  boat.rotation.y = ROW; sc.add(boat);
  // 직진만: 왼쪽 화면 밖에서 와서 다리 밑을 지나 오른쪽 밖으로 (돌지 않아요)
  S.ticks.push((t) => { const p = -13 + ((t * .8) % 28), [x, z] = along(-12, -12, p); boat.position.set(x, FL - .42, z); boat.rotation.y = ROW; const st = t * 3.2; oars.forEach(([pv, sd]) => { pv.rotation.y = Math.sin(st) * .45 * sd; pv.rotation.x = (Math.cos(st) > 0 ? -.2 : .06) * sd; }); });
  // 강변 카페 테이블 · 사람 · 유칼립투스
  const C = [0x1F4E9C, 0xE0483F, 0xF2C230, 0x2F8F5B, 0xF7F4EE];
  [[-7.2, -2.6], [-2.6, -7.2], [-7.6, 1.6], [1.6, -7.6]].forEach(([x, z], i) => { sc.add(umbrella(x, z, (JA ? [0xC8322E, 0xD8452F] : [0xF7F4EE, 0x2F6B4A])[i % 2], FL)); sc.add(person(x + .7, z + .3, C[i % 5], 1, FL)); sc.add(person(x - .6, z - .4, C[(i + 2) % 5], 1, FL)); });
  if (JA) { sc.add(mapleT(-8.6, 4.6, FL, 1.3, 0)); sc.add(mapleT(4.6, -8.6, FL, 1.2, 2)); } else { sc.add(gum(-8.6, 4.6, FL, 1.2)); sc.add(gum(4.6, -8.6, FL, 1.1)); } }
// ===== 카페 (일본어) · 교토 이네 마을: 바다에 바로 붙은 후나야(舟屋) 줄 · 1층 배 차고 · 박공이 물을 보는 2층 나무집 · 뒤로 숲 언덕 · 매어 둔 고깃배 =====
/** 후나야 2층 앞면: 세로 판자(빛바랜 나무) 또는 흰 회벽 + 나무 틀 · 장지 격자창 · 따뜻한 불빛 */
const funayaUpTex = (kind) => canvasTex(256, 160, (g, W, H) => {
  if (kind === 'plaster') { g.fillStyle = '#EFE8DA'; g.fillRect(0, 0, W, H); g.fillStyle = '#4A3226'; [0, W - 12].forEach((x) => g.fillRect(x, 0, 12, H)); g.fillRect(0, 0, W, 10); g.fillRect(0, H - 12, W, 12); g.fillRect(0, 70, W, 7); }
  else { g.fillStyle = kind === 'gray' ? '#7E6E60' : '#6B5444'; g.fillRect(0, 0, W, H); for (let x = 0; x < W; x += 14) { g.fillStyle = `rgba(30,18,10,${.18 + rnd() * .2})`; g.fillRect(x, 0, 2, H); g.fillStyle = `rgba(255,235,200,${rnd() * .06})`; g.fillRect(x + 3, 0, 9, H); } g.fillStyle = 'rgba(30,18,10,.4)'; g.fillRect(0, H - 10, W, 10); }
  // 장지창 2짝 (흰 종이 · 가는 격자 · 안쪽 불빛)
  [[34, 92], [134, 92]].forEach(([x, w]) => { g.fillStyle = '#3A2A20'; g.fillRect(x - 5, 22, w + 10, 98); const li = g.createLinearGradient(0, 26, 0, 116); li.addColorStop(0, '#FFF6E0'); li.addColorStop(1, '#FFE0A8'); g.fillStyle = li; g.fillRect(x, 27, w, 88);
    g.fillStyle = 'rgba(90,64,44,.75)'; for (let k = 1; k < 4; k++) g.fillRect(x + w * k / 4 - 1, 27, 2, 88); for (let k = 1; k < 5; k++) g.fillRect(x, 27 + 88 * k / 5 - 1, w, 2); g.fillStyle = '#3A2A20'; g.fillRect(x + w / 2 - 2, 27, 4, 88); });
});
/** 후나야 2층 창 불빛 (장지창 자리만 · 따뜻한 빛) — funayaUpTex 와 같은 자리 */
const funayaGlowTex = () => canvasTex(256, 160, (g, W, H) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); [[34, 92], [134, 92]].forEach(([x, w]) => { const li = g.createLinearGradient(0, 27, 0, 115); li.addColorStop(0, '#FFE6B0'); li.addColorStop(1, '#FFB860'); g.fillStyle = li; g.fillRect(x, 27, w, 88);
  g.fillStyle = 'rgba(0,0,0,.55)'; for (let k = 1; k < 4; k++) g.fillRect(x + w * k / 4 - 1, 27, 2, 88); for (let k = 1; k < 5; k++) g.fillRect(x, 27 + 88 * k / 5 - 1, w, 2); g.fillStyle = '#000'; g.fillRect(x + w / 2 - 2, 27, 4, 88); }); });
/** 후나야 1층 배 차고 안쪽 (어둑한 안 · 뒤 판자 · 물 반짝) */
const funayaGarageTex = () => canvasTex(256, 128, (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1C1612'); gr.addColorStop(1, '#2E2620'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(120,90,60,.25)'; for (let x = 0; x < W; x += 18) g.fillRect(x, 0, 2, H * .7); g.fillStyle = '#2F5E72'; g.fillRect(0, H * .78, W, H * .22); g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 14; i++) g.fillRect(rnd() * W, H * .8 + rnd() * H * .18, 10 + rnd() * 18, 2); });
/** 기와 (가로 골) */
const kawaraTex = (rx = 2, ry = 3) => canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#4E545E'; g.fillRect(0, 0, W, H);
  // 둥근 수키와 (세로 줄) · 사이 골 · 단마다 아래 끝 그늘 (이부시 은회색)
  for (let x = 0; x < W; x += 16) { g.fillStyle = '#3E434C'; g.fillRect(x, 0, 6, H); const gr = g.createLinearGradient(x + 5, 0, x + 16, 0); gr.addColorStop(0, '#454B55'); gr.addColorStop(.45, '#8E96A2'); gr.addColorStop(.7, '#6E7682'); gr.addColorStop(1, '#3A3F48'); g.fillStyle = gr; g.fillRect(x + 5, 0, 11, H); }
  for (let y = 0; y < H; y += 32) { const sh = g.createLinearGradient(0, y, 0, y + 8); sh.addColorStop(0, 'rgba(14,16,20,.55)'); sh.addColorStop(1, 'rgba(14,16,20,0)'); g.fillStyle = sh; g.fillRect(0, y, W, 8); g.fillStyle = 'rgba(200,206,214,.35)'; g.fillRect(0, y - 2, W, 2); } }, rx, ry);
const thatchTex = (() => { let t; return () => t || (t = canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#8E7450'; g.fillRect(0, 0, W, H); for (let i = 0; i < 520; i++) { const x = rnd() * W, y = rnd() * H, l = 6 + rnd() * 14; g.strokeStyle = rnd() > .5 ? `rgba(200,170,110,${.3 + rnd() * .3})` : `rgba(70,52,30,${.25 + rnd() * .3})`; g.lineWidth = 1 + rnd(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 2, y + l); g.stroke(); }
  for (let y = 0; y < H; y += 32) { const sh = g.createLinearGradient(0, y, 0, y + 10); sh.addColorStop(0, 'rgba(40,28,14,.4)'); sh.addColorStop(1, 'rgba(40,28,14,0)'); g.fillStyle = sh; g.fillRect(0, y, W, 10); } }, 6, 2)); })();
function ineBay(S, FL) { const sc = S.sc, yw = FL - .5, wood = { map: woodTexV(), color: 0xD8CCC0, roughness: .85 };
  const boatS = (c) => { const b = new THREE.Group(); b.add(at(std(new THREE.BoxGeometry(.7, .22, 1.9), { color: 0xF4F1EA, roughness: .5 }), 0, .11, 0)); b.add(at(std(new THREE.BoxGeometry(.72, .06, 1.92), { color: c }), 0, .2, 0)); b.add(at(std(new THREE.BoxGeometry(.4, .3, .4), { color: 0xE8E4DA }), 0, .38, -.3)); return b; };
  // 후나야 줄: 1층 배 차고(기둥 · 안쪽 배 · 경사로 · 부표) + 차양 + 2층 살림집(판자 / 회벽 · 장지창 · 몇 채는 난간 툇마루) + 기와 박공지붕(용마루 · 흰 박공널) · 물속 말뚝
  const ups = { wood: funayaUpTex('wood'), gray: funayaUpTex('gray'), plaster: funayaUpTex('plaster') }, glowT = funayaGlowTex(), gar = funayaGarageTex(), kw = kawaraTex(), dark = { color: 0x3A2A20, roughness: .9 }, roofM = { map: kw, roughness: .6 }, hafu = { color: 0xEDE6D6, roughness: .7 };
  for (let t = -27, i = 0; t <= 27; t += 3.6, i++) { const [x, z] = along(-16.6, -16.6, t), w = [3.0, 3.3, 2.7, 3.15][i % 4], d = 3.4, h1 = 1.15, h2 = 1.25 + (i % 3) * .18, g = new THREE.Group(), y0 = yw + .12, kind = ['wood', 'plaster', 'wood', 'gray'][i % 4];
    const roofM = { map: kw, roughness: .6, color: [0xFFFFFF, 0xD8C2AE, 0xBCCBE0, 0xE8E0D0][(i * 3) % 4] };   // 집마다 기와 빛깔이 조금씩 달라요
    // 물에 놓인 받침 · 물속 말뚝
    g.add(at(std(new THREE.BoxGeometry(w + .16, .2, d + .1), dark), 0, yw + .02, 0)); [-w / 2 + .1, w / 2 - .1].forEach((px) => g.add(at(std(new THREE.CylinderGeometry(.06, .07, .7, 6), dark), px, yw - .2, d / 2 + .1)));
    // 1층: 뒤 · 옆 벽 + 어둑한 안쪽 + 앞 기둥 3개 + 위 보
    g.add(at(faceBox(w, h1, d, { map: gar }, wood), 0, y0 + h1 / 2, -.12)); [-w / 2 + .06, 0, w / 2 - .06].forEach((px) => g.add(at(std(new THREE.BoxGeometry(.12, h1, .12), dark), px, y0 + h1 / 2, d / 2 - .04)));
    g.add(at(std(new THREE.BoxGeometry(w + .04, .14, .16), dark), 0, y0 + h1 - .07, d / 2 - .02));
    // 경사로 + 반쯤 끌어 올린 배 (짝수 집) · 부표 · 그물
    g.add(at(std(new THREE.BoxGeometry(1.1, .05, 1.2), { color: 0x6E5A48, roughness: .9 }), w * .22, yw + .06, d / 2 - .3));
    if (i % 2 === 0) { const b = boatS([0x1F4E9C, 0xC8322E, 0x2F7A4A, 0xF2C230][i % 4]); b.position.set(-.55, y0 + .02, d / 2 - .5); b.rotation.x = -.06; g.add(b); }
    [[.95, .12, 0xF08A2E], [1.12, .3, 0xF2C230]].forEach(([px, py, c]) => g.add(at(std(new THREE.SphereGeometry(.09, 10, 8), { color: c, roughness: .5 }), px, y0 + py + .25, d / 2 + .06)));
    if (i % 3 === 1) g.add(at(std(new THREE.BoxGeometry(.5, .35, .05), { color: 0x3E5A48, roughness: 1 }), -1.05, y0 + .55, d / 2 + .05));
    // 1층 위 차양 (기와)
    const hs = std(new THREE.BoxGeometry(w + .3, .05, .55), roofM); hs.position.set(0, y0 + h1 + .02, d / 2 + .12); hs.rotation.x = .38; g.add(hs);
    // 2층 살림집
    const y1 = y0 + h1; g.add(at(faceBox(w, h2, d - .2, { map: ups[kind], emissive: 0xffffff, emissiveMap: glowT, emissiveIntensity: .9 }, kind === 'plaster' ? { color: 0xE9E2D4, roughness: .8 } : wood), 0, y1 + h2 / 2, -.1));
    g.add(at(std(new THREE.BoxGeometry(w + .06, .1, d - .14), dark), 0, y1 + .05, -.1));
    if (i % 3 === 0) { g.add(at(std(new THREE.BoxGeometry(w - .2, .06, .42), { color: 0x7A5E46, roughness: .8 }), 0, y1 + .12, d / 2 + .1)); g.add(at(std(new THREE.BoxGeometry(w - .2, .05, .05), dark), 0, y1 + .5, d / 2 + .3));
      for (let k = 0; k <= 8; k++) g.add(at(std(new THREE.BoxGeometry(.035, .38, .035), dark), -w / 2 + .1 + k * (w - .2) / 8, y1 + .32, d / 2 + .3)); }
    // 기와 박공지붕 (처마가 앞으로 · 용마루 · 흰 박공널)
    const yr = y1 + h2, pitch = .6, half = w * .5 + .28, rl = half / Math.cos(pitch);
    [-1, 1].forEach((k) => { const r = std(new THREE.BoxGeometry(rl, .1, d + .55), roofM); r.position.set(k * half / 2, yr + Math.tan(pitch) * half / 2 + .03, .12); r.rotation.z = -k * pitch; g.add(r);
      const bd = std(new THREE.BoxGeometry(rl + .05, .14, .06), hafu); bd.position.set(k * half / 2, yr + Math.tan(pitch) * half / 2 + .02, d / 2 + .42); bd.rotation.z = -k * pitch; g.add(bd); });
    const ridge = std(new THREE.CylinderGeometry(.09, .09, d + .6, 8), { color: 0x3E434C, roughness: .5 }); ridge.rotation.x = Math.PI / 2; ridge.position.set(0, yr + Math.tan(pitch) * half + .06, .12); g.add(ridge);
    const tri = new THREE.Shape(); tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, Math.tan(pitch) * w / 2); tri.lineTo(-w / 2, 0); g.add(at(std(new THREE.ExtrudeGeometry(tri, { depth: .05, bevelEnabled: false }), kind === 'plaster' ? { color: 0xEFE8DA, roughness: .8 } : wood), 0, yr, d / 2 - .26));
    g.add(at(std(new THREE.BoxGeometry(.5, .5, .04), { color: 0x2A2018 }), 0, yr + .38, d / 2 - .2)); for (let k = -1; k <= 1; k++) g.add(at(std(new THREE.BoxGeometry(.03, .46, .05), { color: 0x6E5A48 }), k * .12, yr + .38, d / 2 - .17));
    // 디테일: 용마루 끝 오니가와라 · 처마 끝 기와 줄 · 모서리 물받이 · 물로 내려가는 사다리 · 밧줄 · 나무 상자 · 화분 · 빨래 (툇마루 집)
    [-1, 1].forEach((k) => g.add(at(std(new THREE.BoxGeometry(.22, .26, .2), { color: 0x3E434C, roughness: .5 }), 0, yr + Math.tan(pitch) * half + .12, .12 + k * (d / 2 + .3))));
    [-1, 1].forEach((k) => { const eave = std(new THREE.CylinderGeometry(.055, .055, d + .55, 8), { color: 0x3E434C, roughness: .5 }); eave.rotation.x = Math.PI / 2; eave.position.set(k * (half - .02), yr - .02, .12); g.add(eave); });
    g.add(at(std(new THREE.CylinderGeometry(.03, .03, h1 + h2, 6), { color: 0x6E7680, metalness: .4 }), w / 2 + .03, y0 + (h1 + h2) / 2, d / 2 - .1));
    if (i % 2 === 1) { const ld = new THREE.Group(), lw = { color: 0x6E5A48, roughness: .9 }; [-.18, .18].forEach((lx) => ld.add(at(std(new THREE.BoxGeometry(.05, .9, .05), lw), lx, 0, 0))); for (let k = -3; k <= 3; k++) ld.add(at(std(new THREE.BoxGeometry(.36, .04, .04), lw), 0, k * .12, 0)); ld.rotation.x = -.35; g.add(at(ld, w * .3, yw + .2, d / 2 + .25)); }
    if (i % 3 === 2) { const rc = std(new THREE.TorusGeometry(.14, .04, 6, 14), { color: 0xC9B48A, roughness: 1 }); rc.rotation.x = Math.PI / 2; g.add(at(rc, -1.15, y0 + .06, d / 2 + .1)); g.add(at(std(new THREE.BoxGeometry(.3, .22, .24), { color: 0x9A7A56 }), -.85, y0 + .11, d / 2 + .12)); }
    if (i % 4 === 3) { g.add(at(std(new THREE.CylinderGeometry(.1, .08, .16, 10), { color: 0xB8644A }), .9, y1 + .2, d / 2 + .02)); g.add(at(std(new THREE.SphereGeometry(.13, 8, 6), { color: 0x5E8A4E }), .9, y1 + .36, d / 2 + .02)); }
    if (i % 3 === 0) { { const pole = std(new THREE.CylinderGeometry(.018, .018, w - .4, 6), { color: 0xC9C6C0 }); pole.rotation.z = Math.PI / 2; g.add(at(pole, 0, y1 + .78, d / 2 + .34)); }
      [[-.7, 0xF7F2EA], [-.25, 0x3F6FC4], [.2, 0xF28CB1], [.62, 0xF7F2EA]].forEach(([cx, cc]) => { const cl = std(new THREE.PlaneGeometry(.32, .36), { color: cc, roughness: .9, side: THREE.DoubleSide }); cl.position.set(cx, y1 + .58, d / 2 + .34); g.add(cl); }); }
    g.rotation.y = ROW; sc.add(bgs(at(g, x, 0, z))); }
  // 뒤로 가을 산 두 겹 (면마다 단풍 · 소나무 색) · 물가 단풍나무 · 소나무
  [[-30, 10], [-14, 12], [2, 11], [18, 12], [32, 10]].forEach(([t, r], k) => { const [x, z] = along(-27, -27, t), m = autumnHill(r, .5, k + 1, sc, new THREE.Vector3(x, yw, z)); m.position.set(x, yw, z); sc.add(bgs(m)); });
  [[-22, 13], [-2, 14], [20, 13]].forEach(([t, r], k) => { const [x, z] = along(-37, -37, t), m = autumnHill(r, .55, k + 11, sc, new THREE.Vector3(x, yw, z)); m.position.set(x, yw, z); sc.add(bgs(m)); });
  [[-25, 'p'], [-19, 'm'], [-12.5, 'm'], [-6, 'p'], [-1, 'm'], [5, 'm'], [11, 'p'], [16, 'm'], [22, 'm']].forEach(([t, k], i) => { const [x, z] = along(-21.6, -21.6, t), tr = k === 'p' ? pineT(x, z, yw + .3, 1.1) : mapleT(x, z, yw + .3, 1.15, i); tr.traverse((o) => { if (o.material) o.material.fog = false; }); sc.add(tr); });
  // 떨어지는 단풍잎 (천천히 빙글빙글)
  const leafG = new THREE.PlaneGeometry(.22, .2), leaves = Array.from({ length: 26 }, (_, i) => { const m = new THREE.Mesh(leafG, new THREE.MeshBasicMaterial({ color: MOMIJI[i % MOMIJI.length], side: THREE.DoubleSide, fog: false })), [x, z] = along(-11 + (rnd() - .5) * 8, -11 + (rnd() - .5) * 8, (rnd() - .5) * 30); sc.add(m); return [m, x, z, rnd() * 10, .5 + rnd() * .6]; });
  S.ticks.push((t) => leaves.forEach(([m, x, z, ph, sp]) => { const k = ((t * .08 * sp + ph / 10) % 1); m.position.set(x + Math.sin(t * .9 + ph) * .8, yw + 7 - k * 7.4, z + Math.cos(t * .7 + ph) * .5); m.rotation.set(t * 1.3 + ph, t * .9 + ph, 0); m.visible = k < .97; }));
  // 물에 매어 둔 고깃배 (살랑살랑)
  [[-20, 0x1F4E9C], [-9, 0xC8322E], [4, 0xF2C230], [14, 0x2F7A4A]].forEach(([t, c], k) => { const b = boatS(c), [x, z] = along(-15.2, -15.2, t); b.rotation.y = ROW + .25; b.scale.setScalar(1.2); sc.add(at(b, x, yw - .05, z)); S.ticks.push((tt) => { b.position.y = yw - .05 + Math.sin(tt * 1.3 + k) * .04; b.rotation.z = Math.sin(tt * 1.1 + k) * .04; }); });
  // 윤슬: 물 위 반짝이는 빛 조각들 (네 묶음이 번갈아 반짝)
  const glint = [0, 1, 2, 3].map(() => new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0, depthWrite: false, fog: false })), gg = new THREE.PlaneGeometry(.9, .13);
  for (let i = 0; i < 150; i++) { const m = new THREE.Mesh(gg, glint[i % 4]), [x, z] = along(-12.9 + (rnd() - .5) * 6.4, -12.9 + (rnd() - .5) * 6.4, (rnd() - .5) * 46); m.rotation.set(-Math.PI / 2, 0, ROW + (rnd() - .5) * .4); m.scale.setScalar(.6 + rnd() * .9); sc.add(at(m, x, yw + .02, z)); }
  S.ticks.push((t) => glint.forEach((mt, k) => { mt.opacity = .18 + Math.pow(Math.max(0, Math.sin(t * 2.2 + k * 1.6)), 3) * .82; }));
  // 물가 보드워크를 지나가는 자전거 (화면 밖에서 와서 반대쪽으로 사라져요 · 바퀴가 굴러요)
  const rod = (a, b, r, mat) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = std(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6), mat); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return m; };
  const bike = new THREE.Group(), fr = { color: 0x2F7A8C, roughness: .4, metalness: .3 }, blk = { color: 0x1E1A2B, roughness: .6 }, wheels = [-.5, .5].map((x) => { const wh = new THREE.Group(); wh.add(std(new THREE.TorusGeometry(.3, .035, 6, 20), blk)); [0, 1, 2].forEach((k) => { const sp = std(new THREE.BoxGeometry(.58, .012, .012), { color: 0xC9C9CF }); sp.rotation.z = k * Math.PI / 3; wh.add(sp); }); wh.position.set(x, .32, 0); bike.add(wh); return wh; });
  [[[-.5, .32, 0], [-.05, .34, 0]], [[-.05, .34, 0], [-.2, .78, 0]], [[-.5, .32, 0], [-.2, .78, 0]], [[-.2, .74, 0], [.38, .78, 0]], [[-.05, .34, 0], [.38, .78, 0]], [[.38, .78, 0], [.5, .32, 0]], [[.38, .78, 0], [.42, .96, 0]]].forEach(([a, b]) => bike.add(rod(a, b, .022, fr)));
  bike.add(at(std(new THREE.BoxGeometry(.06, .03, .5), blk), .42, .96, 0)); bike.add(at(std(new THREE.BoxGeometry(.2, .05, .1), blk), -.2, .82, 0)); bike.add(at(std(new THREE.BoxGeometry(.26, .14, .22), { color: 0x8A6A44, roughness: .9 }), .56, .82, 0));
  const rider = person(0, 0, 0xF2C230, 1, 0); rider.rotation.y = Math.PI / 2; rider.position.set(-.22, .52, 0); bike.add(rider); bike.scale.setScalar(1.25); bike.rotation.y = ROW; sc.add(bike);
  S.ticks.push((t) => { const p = ((t * 1.7) % 46) - 23, [x, z] = along(-7.7, -7.7, p); bike.position.set(x, FL + Math.abs(Math.sin(t * 9)) * .01, z); wheels.forEach((wh) => { wh.rotation.z = -p / .3; }); });
  // 고양이: 난간 옆에 앉아 꼬리를 살랑 · 가로등 아래 동그랗게 잠든 고양이
  const cat = (col, sleep) => { const c = new THREE.Group(), fur = { color: col, roughness: .8 }, pink = { color: 0xF2A0A8, roughness: .7 };
    if (sleep) { const b = std(new THREE.SphereGeometry(.2, 14, 10), fur); b.scale.set(1.3, .55, 1); b.position.y = .1; c.add(b); const hd = std(new THREE.SphereGeometry(.1, 12, 10), fur); hd.position.set(.2, .12, .05); c.add(hd); [-1, 1].forEach((k) => { const e = std(new THREE.ConeGeometry(.035, .07, 6), fur); e.position.set(.22, .22, .05 + k * .05); c.add(e); }); const tl = std(new THREE.TorusGeometry(.17, .03, 6, 16, Math.PI), fur); tl.rotation.x = Math.PI / 2; tl.position.set(0, .06, .05); c.add(tl); return { c }; }
    const b = std(new THREE.SphereGeometry(.15, 14, 10), fur); b.scale.set(.9, 1.15, 1); b.position.y = .17; c.add(b); const hd = new THREE.Group(); hd.position.set(0, .4, .05); c.add(hd);
    hd.add(std(new THREE.SphereGeometry(.11, 14, 10), fur)); [-1, 1].forEach((k) => { const e = std(new THREE.ConeGeometry(.04, .09, 6), fur); e.position.set(k * .065, .1, 0); e.rotation.z = -k * .25; hd.add(e); const ei = std(new THREE.ConeGeometry(.022, .05, 6), pink); ei.position.set(k * .065, .095, .018); ei.rotation.z = -k * .25; hd.add(ei);
      const ey = std(new THREE.SphereGeometry(.016, 8, 6), { color: 0x1E1A2B }); ey.position.set(k * .04, .015, .095); hd.add(ey); }); hd.add(at(std(new THREE.SphereGeometry(.012, 6, 4), pink), 0, -.02, .108));
    const tail = new THREE.Group(); tail.position.set(0, .06, -.12); const tl = std(new THREE.CylinderGeometry(.022, .03, .32, 6), fur); tl.position.y = .15; tl.rotation.x = -.35; tail.add(tl); c.add(tail); return { c, hd, tail }; };
  { const k = cat(0xE8A050, false), [x, z] = along(-8.1, -8.1, -6.4); k.c.rotation.y = .72; k.c.scale.setScalar(1.8); sc.add(at(k.c, x, FL, z)); S.ticks.push((t) => { k.tail.rotation.z = Math.sin(t * 2.4) * .45; k.hd.rotation.z = Math.sin(t * .7) * .12; }); }
  { const k = cat(0xF4EFE6, true), [x, z] = along(-8.3, -8.3, 5.6); k.c.rotation.y = .4; k.c.scale.setScalar(1.8); sc.add(at(k.c, x, FL, z)); } }

// ===== 캠퍼스: 잔디 위 (공통) =====
const lawnTex = () => canvasTex(256, 256, (g, W, H) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#8CC97A' : '#83C171'; g.fillRect(0, i * H / 8, W, H / 8); } }, 12, 12);
function lawn(sc, pathCol = 0xE6DCC8) { const l = std(new THREE.PlaneGeometry(110, 110), { map: lawnTex(), roughness: .95 }, { cast: false }); l.rotation.x = -Math.PI / 2; l.position.y = -.25; sc.add(bgs(l));
}
const SKINS = [0xF1C9A5, 0xE3B08A, 0xC68B62, 0x8D5A3B], HAIRS = [0x2B1E16, 0x5A3A22, 0xD9A845, 0x1E1A2B, 0xB5562E, 0x7A6A5E], PANTS = [0x2F3B5C, 0x3A3A3E, 0x6B5A48, 0x24508F, 0xE8E2D6];
const person = (x, z, c, sit = 0, y = -.25) => { const g = new THREE.Group(), h = Math.abs(Math.round(x * 7.3 + z * 13.1)), skin = { color: SKINS[h % 4], roughness: .7 }, hair = { color: HAIRS[(h >> 2) % 6], roughness: .8 }, pant = { color: PANTS[(h >> 3) % 5], roughness: .8 }, top = { color: c, roughness: .7 };
  const cap = (r, l, m) => std(new THREE.CapsuleGeometry(r, l, 4, 10), m);
  const hip = sit ? .26 : .42, legs = [], arms = [];
  [-.075, .075].forEach((k) => { if (sit) { const th = cap(.06, .2, pant); th.rotation.x = Math.PI / 2; th.position.set(k, hip, .14); g.add(th); const sh = cap(.055, .18, pant); sh.position.set(k, hip - .14, .27); g.add(sh); g.add(at(std(new THREE.BoxGeometry(.09, .06, .14), { color: 0x2B2B2E }), k, .03, .31)); }
    else { const lp = new THREE.Group(); lp.position.set(k, hip, 0); const lg = cap(.06, .26, pant); lg.position.y = .2 - hip; lp.add(lg); lp.add(at(std(new THREE.BoxGeometry(.09, .06, .15), { color: 0x2B2B2E }), 0, .03 - hip, .03)); g.add(lp); legs.push(lp); } });
  const tor = cap(.13, .2, top); tor.position.y = hip + .17; tor.scale.z = .8; g.add(tor);
  [-1, 1].forEach((k) => { const sp = new THREE.Group(), sy = hip + .27; sp.position.set(0, sy, 0); const ar = cap(.045, .24, top); ar.position.set(k * .17, hip + .14 - sy, sit ? .06 : 0); ar.rotation.z = k * .18; if (sit) ar.rotation.x = -.5; sp.add(ar); sp.add(at(std(new THREE.SphereGeometry(.045, 8, 6), skin), k * .2, hip - .02 - sy, sit ? .14 : 0)); g.add(sp); arms.push(sp); });
  const hy = hip + .5; g.add(at(std(new THREE.SphereGeometry(.13, 16, 12), skin), 0, hy, 0));
  const hr = std(new THREE.SphereGeometry(.137, 16, 10, 0, TAU, 0, Math.PI * .55), hair); hr.position.set(0, hy + .01, -.015); hr.rotation.x = -.25; g.add(hr);
  if (h % 3 === 0) g.add(at(std(new THREE.SphereGeometry(.07, 10, 8), hair), 0, hy - .02, -.14));
  if (h % 4 === 1 && !sit) g.add(at(std(new THREE.BoxGeometry(.22, .26, .1), { color: [0xE0483F, 0x2F8F5B, 0xF2C230][h % 3], roughness: .7 }), 0, hip + .2, -.14));
  [-1, 1].forEach((k) => g.add(at(new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 4), new THREE.MeshBasicMaterial({ color: 0x1E1A2B })), k * .045, hy + .01, .122)));
  g.userData.legs = legs; g.userData.arms = arms; g.rotation.y = ((h % 12) / 12) * TAU; g.scale.setScalar(1.15); return at(g, x, y, z); };
const crowd = (sc, cx, cz, n, sit) => { const C = [0x1F4E9C, 0xE0483F, 0xF2C230, 0x2F8F5B, 0xF7F4EE, 0x8E6CF0, 0x1E1A2B]; for (let i = 0; i < n; i++) sc.add(person(cx + (rnd() - .5) * 4, cz + (rnd() - .5) * 4, C[i % C.length], sit)); };
const crestTex = () => canvasTex(128, 256, (g, W, H) => { g.fillStyle = '#23305E'; g.fillRect(0, 0, W, H); g.fillStyle = '#F3D98A'; g.beginPath(); g.moveTo(W * .5, H * .2); g.lineTo(W * .82, H * .28); g.lineTo(W * .78, H * .55); g.lineTo(W * .5, H * .72); g.lineTo(W * .22, H * .55); g.lineTo(W * .18, H * .28); g.closePath(); g.fill(); g.fillStyle = '#23305E'; g.font = '900 64px Lexend, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', W * .5, H * .44); g.fillStyle = '#F3D98A'; g.fillRect(0, H * .88, W, 6); });
const clothWave = (m, t, amp = .12, sp = 4, k = 6, ax = 'x', ph = 0) => { const p = m.geometry.attributes.position, b = m.geometry.userData.base || (m.geometry.userData.base = p.array.slice());
  const bb = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox), lo = ax === 'x' ? bb.min.x : bb.max.y, span = ax === 'x' ? bb.max.x - bb.min.x : bb.max.y - bb.min.y;
  for (let i = 0; i < p.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], u = ax === 'x' ? (x - lo) / span : (lo - y) / span, w = Math.sin(t * sp - u * k + ph); p.setZ(i, b[i * 3 + 2] + w * amp * (.25 + u)); p.setY(i, y + (ax === 'x' ? Math.cos(t * sp * .7 - u * k + ph) * amp * .25 * u : 0)); }
  p.needsUpdate = true; m.geometry.computeVertexNormals(); };
const bannerPost = (sc, x, z) => { const g = new THREE.Group(); g.add(at(std(new THREE.CylinderGeometry(.06, .08, 3.4, 8), { color: 0x23262B, metalness: .5 }), 0, 1.7, 0)); const b = new THREE.Mesh(new THREE.PlaneGeometry(.7, 1.4, 6, 4), new THREE.MeshStandardMaterial({ map: crestTex(), side: THREE.DoubleSide })); b.position.set(.4, 2.5, 0); g.add(b); g.rotation.y = ROW; sc.add(at(g, x, -.25, z));  return b; };
const plaqueTex = (big, small, w = 1024, h = 160) => canvasTex(w, h, (g, W, H) => { g.fillStyle = '#23305E'; g.fillRect(0, 0, W, H); g.fillStyle = '#F3D98A'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = Math.round(H * (small ? .42 : .56)); g.font = `800 ${fs}px Lexend, sans-serif`; while (g.measureText(big).width > W * .9) { fs -= 2; g.font = `800 ${fs}px Lexend, sans-serif`; } g.fillText(big, W / 2, H * (small ? .4 : .52)); if (small) { g.font = `600 ${Math.round(H * .2)}px Lexend, sans-serif`; g.fillStyle = '#C9D2F0'; g.fillText(small, W / 2, H * .8); } });
// ---------- 캠퍼스 도서관 앞 정원: 분수 광장 · 꽃밭 · 벚꽃 · 토피어리 · 꽃바구니 가로등 · 가랜드 · 풍선 ----------
const FLOWER_C = [0xF28CB1, 0xFFE200, 0xE8505B, 0xFFFFFF, 0x9C7BE8, 0xFF9E5E];
function flowerBed(G, cx, cz, t, len, wid = 1.1) { const g = new THREE.Group();
  g.add(at(std(new THREE.BoxGeometry(len + .3, .36, wid + .3), { color: 0x4D8B48, roughness: .9 }), 0, .18, 0));
  g.add(at(std(new THREE.BoxGeometry(len, .1, wid), { color: 0x6B4B33, roughness: 1 }), 0, .38, 0));
  // 꽃송이는 색마다 InstancedMesh 하나 (꽃밭 하나에 꽃 20~40개를 따로 그리던 것 → 색 6번만). 자리 · 크기 · rnd 순서는 그대로
  const fg = new THREE.SphereGeometry(.13, 8, 6), byC = FLOWER_C.map(() => []), o = new THREE.Object3D();
  for (let i = 0; i < len * wid * 9; i++) { o.position.set((rnd() - .5) * len, .46 + rnd() * .14, (rnd() - .5) * wid); o.scale.setScalar(.8 + rnd() * .6); o.updateMatrix(); byC[(i * 7 + (i >> 2)) % FLOWER_C.length].push(o.matrix.clone()); }
  byC.forEach((ms, k) => { if (!ms.length) return; const im = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ color: FLOWER_C[k], roughness: .6 }), ms.length); ms.forEach((m, j) => im.setMatrixAt(j, m)); g.add(im); });
  g.rotation.y = ROW; const [x, z] = along(cx, cz, t); G.add(at(g, x, -.25, z)); }
function blossom(G, x, z, s = 1) { const g = new THREE.Group(); const tr = std(new THREE.CylinderGeometry(.13 * s, .22 * s, 2.2 * s, 8), { color: 0x7A5440 }); tr.position.y = 1.1 * s; g.add(tr);
  bloomCrown(g, s, [[0, 2.6, 0, 1], [.8, 2.3, .3, .8], [-.8, 2.3, -.2, .8], [.2, 2.4, -.8, .75], [-.3, 3.2, .3, .8], [.4, 3.0, .7, .7]]);
  G.add(at(g, x, -.25, z)); return g; }
function topiary(G, x, z) { const g = new THREE.Group(); g.add(at(std(new THREE.CylinderGeometry(.42, .32, .55, 12), { color: 0xD9B45A, roughness: .4, metalness: .4 }), 0, .27, 0));
  [[.55, .5], [.42, 1.2], [.28, 1.75]].forEach(([r, y]) => g.add(at(std(new THREE.SphereGeometry(r, 14, 10), { color: 0x3F7F43, roughness: .9 }), 0, y, 0))); G.add(at(g, x, -.25, z)); }
function libraryGarden(S, roofF) { const sc = S.sc, G = new THREE.Group(), C = -8.9;
  // 광장 (원형 돌바닥 · 동심원 무늬)
  const pz = canvasTex(512, 512, (g, W, H) => { g.fillStyle = '#EDE3D0'; g.fillRect(0, 0, W, H); for (let r = 40; r < 256; r += 36) { g.strokeStyle = r % 72 ? '#D9CCB2' : '#E0B868'; g.lineWidth = r % 72 ? 4 : 7; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); } for (let i = 0; i < 16; i++) { g.strokeStyle = '#D9CCB2'; g.lineWidth = 3; g.beginPath(); g.moveTo(256 + Math.cos(i / 16 * 7) * 60, 256 + Math.sin(i / 16 * 7) * 60); g.lineTo(256 + Math.cos(i / 16 * 7) * 250, 256 + Math.sin(i / 16 * 7) * 250); g.stroke(); } });
  const plaza = std(new THREE.CircleGeometry(3.6, 48), { map: pz, roughness: .9 }, { cast: false }); plaza.rotation.x = -Math.PI / 2; plaza.position.set(C, -.22, C); G.add(plaza);
  // 분수: 바깥 수반 · 물 · 2단 그릇 · 물줄기
  const stone = { color: 0xF1E9DA, roughness: .7 }, water = { color: 0x7FCBEA, roughness: .1, metalness: .2, emissive: 0x2A6E8E, emissiveIntensity: .25 };
  if (JA) { // 일본어: 분수 대신 잉어 연못 (자연석 둘레 · 잉어 셋 · 작은 다리)
    G.add(at(std(new THREE.CylinderGeometry(2.0, 2.0, .06, 32), water), C, -.18, C)); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, r = 2.05 + (i % 3) * .08, rk = std(new THREE.DodecahedronGeometry(.22 + (i % 4) * .05, 0), { color: [0x9A9389, 0xB3ACA0, 0x857E74][i % 3], roughness: .95 }); rk.position.set(C + Math.cos(a) * r, -.12, C + Math.sin(a) * r); G.add(rk); }
    // 잉어: 몸통(앞이 둥글고 뒤로 가늘게) + 등 무늬 + 꼬리지느러미(살랑) · 수면 바로 아래를 8자로 천천히 헤엄 · 머리 쪽을 보며 몸이 휘어요
    const finG = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(-.14, .1, -.2, .12); sh.lineTo(-.16, 0); sh.lineTo(-.2, -.12); sh.quadraticCurveTo(-.14, -.1, 0, 0); const g2 = new THREE.ShapeGeometry(sh, 6); g2.rotateX(-Math.PI / 2); return g2; })();
    const koi = [[0xF7F2EA, 0xE8452F], [0xF08A2E, 0xF7F2EA], [0xF7F2EA, 0x2B2B2E], [0xE8452F, 0xF7F2EA]].map(([c1, c2], i) => { const k = new THREE.Group(), body = std(new THREE.SphereGeometry(.13, 14, 10), { color: c1, roughness: .35 }); body.scale.set(1.9, .42, .7); k.add(body);
      const sp = std(new THREE.SphereGeometry(.09, 12, 8), { color: c2, roughness: .35 }); sp.scale.set(1.3, .35, .75); sp.position.set(.04 - (i % 2) * .1, .025, 0); k.add(sp);
      const tail = new THREE.Group(); tail.position.x = -.22; const tf = new THREE.Mesh(finG, new THREE.MeshStandardMaterial({ color: c1, roughness: .5, side: THREE.DoubleSide, transparent: true, opacity: .9 })); tail.add(tf); k.add(tail);
      [-1, 1].forEach((q) => { const pf = new THREE.Mesh(new THREE.CircleGeometry(.05, 8), new THREE.MeshStandardMaterial({ color: c1, side: THREE.DoubleSide, transparent: true, opacity: .8 })); pf.rotation.x = -Math.PI / 2; pf.position.set(.08, -.01, q * .09); pf.scale.set(1.4, .7, 1); k.add(pf); });
      k.userData.tail = tail; k.scale.setScalar(1.15); G.add(k); return k; }); S.koi = koi; S.koiC = C;
    const br = std(new THREE.TorusGeometry(1.0, .09, 6, 14, Math.PI), { color: 0xC8402E, roughness: .6 }); br.position.set(C, -.2, C); br.rotation.y = ROW; G.add(br);
  } else {
  G.add(at(std(new THREE.CylinderGeometry(1.8, 1.9, .55, 32), stone), C, .02, C)); G.add(at(std(new THREE.CylinderGeometry(1.62, 1.62, .06, 32), water), C, .27, C));
  G.add(at(std(new THREE.CylinderGeometry(.22, .34, 1.4, 12), stone), C, .9, C)); G.add(at(std(new THREE.CylinderGeometry(.95, .4, .3, 24), stone), C, 1.6, C)); G.add(at(std(new THREE.CylinderGeometry(.85, .85, .04, 24), water), C, 1.74, C));
  G.add(at(std(new THREE.CylinderGeometry(.12, .2, .7, 10), stone), C, 2.05, C)); G.add(at(std(new THREE.CylinderGeometry(.45, .2, .18, 18), stone), C, 2.45, C));
  }
  const jet = new THREE.Mesh(new THREE.ConeGeometry(.12, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0xDFF4FF, transparent: true, opacity: .75, emissive: 0x9FDFFF, emissiveIntensity: .3 })); jet.position.set(C, 3.05, C); if (!JA) G.add(jet);
  // 물방울 28개 · 꽃잎 46개는 InstancedMesh 하나씩 (한 프레임에 따로 74번 그리던 것 → 2번). 움직임 · 모양은 그대로 (2026-11-26)
  const DROPS = 28, dg = new THREE.SphereGeometry(.06, 6, 4), dm = new THREE.MeshStandardMaterial({ color: 0xCFEFFF, emissive: 0x9FDFFF, emissiveIntensity: .4 });
  const drops = new THREE.InstancedMesh(dg, dm, DROPS), dO = new THREE.Object3D(); drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage); drops.frustumCulled = false; if (!JA) G.add(drops);
  // 꽃밭: 분수 양옆 · 도서관 양옆
  [-1, 1].forEach((k) => { flowerBed(G, -9.4, -9.4, k * 5.2, 3.6); flowerBed(G, -11.6, -11.6, k * 9.2, 2.6, 1.6); flowerBed(G, -7.9, -7.9, k * 9.6, 2.2); });
  // 토피어리: 계단 양끝 · 광장 입구
  [-1, 1].forEach((k) => { let [x, z] = along(-10.6, -10.6, k * 7.6); if (JA) G.add(at(toro(1.2), x, -.25, z)); else topiary(G, x, z); [x, z] = along(-7.6, -7.6, k * 3.6); if (JA) G.add(at(toro(1.0), x, -.25, z)); else topiary(G, x, z); });
  // 벚꽃 나무 + 꽃잎
  const BL = [[-12.4, 10.2, 1.1], [-12.4, -10.2, 1.1], [-15.6, 12.8, 1.35], [-15.6, -12.8, 1.35], [-9.2, 12.4, .95], [-9.2, -12.4, .95]].map(([c, t, s2]) => { const [x, z] = along(c, c, t); blossom(G, x, z, s2); return [x, z]; });
  const pg = new THREE.PlaneGeometry(.16, .11), pm = new THREE.MeshBasicMaterial({ color: 0xF9C4D6, side: THREE.DoubleSide }), petals = [];
  for (let i = 0; i < 46; i++) { const b = BL[i % BL.length]; petals.push({ x: b[0] + (rnd() - .5) * 2, z: b[1] + (rnd() - .5) * 2, ph: rnd(), sp: .12 + rnd() * .1 }); }
  const petalIm = new THREE.InstancedMesh(pg, pm, petals.length); petalIm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); petalIm.frustumCulled = false; G.add(petalIm);
  // 꽃바구니 가로등
  if (JA) [-4.8, 4.8].forEach((t) => { const [x, z] = along(-7.4, -7.4, t); G.add(ginkgoT(x, z, -.25, 1.0)); });
  if (!JA) [-4.8, 4.8].forEach((t) => { const [x, z] = along(-7.4, -7.4, t); lamp(G, x, z, -.25, false); [[.32, 0], [-.32, 0]].forEach(([a]) => { const [bx, bz] = [x + a * .7071, z - a * .7071]; G.add(at(std(new THREE.SphereGeometry(.24, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2), { color: 0x6B4B33 }), bx, 1.75, bz)); for (let i = 0; i < 7; i++) G.add(at(std(new THREE.SphereGeometry(.09, 6, 4), { color: FLOWER_C[i % 6] }), bx + (rnd() - .5) * .34, 1.8 + rnd() * .12, bz + (rnd() - .5) * .34)); }); });
  // 가랜드: 배너 기둥 사이 삼각 깃발 줄
  const fC = [0xFFE200, 0xF28CB1, 0x7FA7E8, 0x493087, 0xFFFFFF], tri = new THREE.Shape(); tri.moveTo(-.16, 0); tri.lineTo(.16, 0); tri.lineTo(0, -.34); tri.lineTo(-.16, 0); const tg = new THREE.ShapeGeometry(tri); let fi = 0;
  for (let i = -3; i < (JA ? -3 : 3); i += 2) { const [x1, z1] = along(-7.2, -7.2, i * 2.4), [x2, z2] = along(-7.2, -7.2, (i + 2) * 2.4);
    const pts = []; for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push(new THREE.Vector3(x1 + (x2 - x1) * u, 3.0 - Math.sin(u * Math.PI) * .55, z1 + (z2 - z1) * u)); }
    G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3A3A3E })));
    const bunt = S.bunt || (S.bunt = []); for (let k = 1; k < 16; k += 2) { const m = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: fC[fi++ % fC.length], side: THREE.DoubleSide, roughness: .7 })); m.position.copy(pts[k]); m.rotation.order = 'YXZ'; m.rotation.y = ROW; m.userData.ph = k * .7 + i; G.add(m); bunt.push(m); } }
  // 풍선 묶음 (둥실)
  const balloons = []; if (!JA) { const [bx, bz] = along(-8.6, -8.6, 11.2); [[0, 3.6, 0, 0xF28CB1], [.45, 3.3, .2, 0xFFE200], [-.4, 3.35, .25, 0x7FA7E8], [.15, 3.95, -.3, 0x9C7BE8], [-.2, 3.0, -.35, 0xFF9E5E]].forEach(([a, b, c, col], i) => {
    const bb = new THREE.Group(); bb.add(at(std(new THREE.SphereGeometry(.32, 16, 12), { color: col, roughness: .25, metalness: .1 }), 0, 0, 0)); bb.children[0].scale.y = 1.15; const st = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -.36, 0), new THREE.Vector3(-a, -b + .1, -c)]), new THREE.LineBasicMaterial({ color: 0x5A5A5E })); bb.add(st);
    bb.position.set(bx + a, b - .25, bz + c); G.add(bb); balloons.push([bb, b - .25, i]); }); G.add(at(std(new THREE.BoxGeometry(.3, .2, .3), { color: 0xD9B45A }), bx, -.15, bz)); }
  sc.add(bgs(G));
  S.ticks.push((t) => {
    if (S.koi) S.koi.forEach((k, i) => { const w = .16 + i * .025, ph = i * 1.7, f = (tt) => [Math.sin(w * tt + ph) * (1.25 - i * .08), Math.sin(2 * w * tt + ph * 1.3) * (.6 + (i % 2) * .15)], [x, z] = f(t), [x2, z2] = f(t + .05); k.position.set(S.koiC + x, -.148, S.koiC + z); k.rotation.y = -Math.atan2(z2 - z, x2 - x) + Math.sin(t * 3.2 + i) * .12; k.userData.tail.rotation.y = Math.sin(t * 6.5 + i * 2) * .5; });
    for (let i = 0; i < DROPS; i++) { const p = (t * .7 + i / DROPS) % 1, a = i * 2.4; dO.position.set(C + Math.cos(a) * p * 1.25, 3.3 + 2.2 * p * (1 - p) * 2 - p * 1.4, C + Math.sin(a) * p * 1.25); dO.updateMatrix(); drops.setMatrixAt(i, dO.matrix); }
    drops.instanceMatrix.needsUpdate = true;
    jet.scale.y = 1 + Math.sin(t * 6) * .08;
    petals.forEach((u, i) => { const k = (t * u.sp + u.ph) % 1; dO.position.set(u.x + Math.sin(t * .9 + u.ph * 9) * .5 + k * 1.6, 3.6 - k * 3.8, u.z + Math.cos(t * .7 + u.ph * 7) * .4 + k * .6); dO.rotation.set(t * 1.3 + u.ph * 5, t * .8, u.ph * 3); dO.updateMatrix(); petalIm.setMatrixAt(i, dO.matrix); });
    dO.rotation.set(0, 0, 0); petalIm.instanceMatrix.needsUpdate = true;
    balloons.forEach(([b, y, i]) => { b.position.y = y + Math.sin(t * 1.2 + i) * .12; b.rotation.z = Math.sin(t * .9 + i) * .06; });
    roofF.forEach((f, i) => { f.rotation.y = Math.sin(t * 1.3 + i * 2) * .12; if (f.geometry.attributes.position.count > 4) clothWave(f, t, .1, 4.5, 6, 'x', i * 2); });
    (S.bunt || []).forEach((m) => { m.rotation.x = Math.sin(t * 2.6 + m.userData.ph) * .38; }); }); }
// 정면: 아치 창 (rows · cols) · 1층 러스티케이션 · 창 안 따뜻한 불빛 + 책장
const archFacade = (wall, trim, cols, rows, { gothic = false, glass = '#43566E', warm = .35, base = true } = {}) => canvasTex(1024, 512, (g, W, H) => { g.fillStyle = wall; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '80,60,30'},${rnd() * .05})`; g.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 16, 2 + rnd() * 6); }
  if (base) { g.fillStyle = 'rgba(80,60,30,.18)'; for (let y = H * .62; y < H; y += 26) g.fillRect(0, y, W, 3); }
  g.fillStyle = trim; g.fillRect(0, H * .58, W, 12); g.fillRect(0, 0, W, 14);
  const cw = W / cols; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = c * cw + cw * .24, w = cw * .52, y0 = r === 0 ? H * .1 : H * .66, h = r === 0 ? H * .42 : H * .28;
    g.fillStyle = trim; g.beginPath(); g.moveTo(x - 8, y0 + h + 6); g.lineTo(x - 8, y0 + w / 2); if (gothic) { g.lineTo(x + w / 2, y0 - 18); g.lineTo(x + w + 8, y0 + w / 2); } else g.arc(x + w / 2, y0 + w / 2, w / 2 + 8, Math.PI, 0); g.lineTo(x + w + 8, y0 + h + 6); g.fill();
    const lit = rnd() < warm; g.fillStyle = lit ? '#F6C982' : glass; g.beginPath(); g.moveTo(x, y0 + h); g.lineTo(x, y0 + w / 2); if (gothic) { g.lineTo(x + w / 2, y0 - 8); g.lineTo(x + w, y0 + w / 2); } else g.arc(x + w / 2, y0 + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y0 + h); g.fill();
    if (lit) { for (let k = 1; k < 4; k++) { g.fillStyle = 'rgba(120,70,40,.55)'; g.fillRect(x + 3, y0 + h * k / 4, w - 6, 3); for (let b = 0; b < 6; b++) { g.fillStyle = ['#B4533C', '#3E6C8E', '#D9A441', '#5E8C5A'][b % 4]; g.fillRect(x + 4 + b * (w - 8) / 6, y0 + h * k / 4 - 12, (w - 8) / 6 - 2, 12); } } }
    if (gothic) { g.fillStyle = 'rgba(255,255,255,.0)'; const cols2 = ['rgba(210,70,90,.55)', 'rgba(70,120,200,.55)', 'rgba(230,190,60,.55)', 'rgba(90,170,110,.5)']; for (let k = 0; k < 6; k++) { g.fillStyle = cols2[k % 4]; g.fillRect(x + (k % 2) * w / 2, y0 + w / 2 + Math.floor(k / 2) * (h - w / 2) / 3, w / 2, (h - w / 2) / 3); } }
    g.fillStyle = trim; g.fillRect(x + w / 2 - 2, y0 + 6, 4, h - 6); g.fillRect(x, y0 + h * .55, w, 4); } });
const roseTex = () => canvasTex(256, 256, (g, W, H) => { g.fillStyle = '#E8D2A6'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); const C = ['#D2465A', '#3F6FC4', '#E6BE3C', '#5AAA6E', '#8E5CC4'];
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.fillStyle = C[i % 5]; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 104, a, a + TAU / 12 - .05); g.fill(); } g.strokeStyle = '#E8D2A6'; g.lineWidth = 8; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); g.stroke(); }
  g.beginPath(); g.arc(128, 128, 60, 0, 7); g.stroke(); g.fillStyle = '#F3D98A'; g.beginPath(); g.arc(128, 128, 30, 0, 7); g.fill(); g.fillStyle = '#23305E'; g.font = '900 34px Lexend, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 128, 130); });
const flagOn = (g, x, y, z, c, h = 1.6) => { g.add(at(std(new THREE.CylinderGeometry(.04, .05, h, 6), { color: 0xE9E2D4, metalness: .3 }), x, y + h / 2, z)); g.add(at(std(new THREE.SphereGeometry(.07, 8, 6), { color: 0xE2B84E, metalness: .8, roughness: .3 }), x, y + h + .05, z)); const fl = std(new THREE.PlaneGeometry(.9, .5, 6, 1), { color: c, side: THREE.DoubleSide }); fl.geometry.translate(.45, 0, 0); g.add(at(fl, x, y + h - .3, z)); return fl; };
const balus = (g, x, y, z, len, step = .26, r = .05, h = .3, c = 0xF4EDE0) => { const n = Math.round(len / step), im = new THREE.InstancedMesh(new THREE.CylinderGeometry(r * .8, r, h, 6), new THREE.MeshStandardMaterial({ color: c, roughness: .7 }), n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { o.position.set(x - len / 2 + (i + .5) * step, y + h / 2, z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } g.add(im); g.add(at(std(new THREE.BoxGeometry(len + .1, .08, .16), { color: c }), x, y + h + .04, z)); };
const pedi = (g, w, h, d, y, z, mat) => { const p = new THREE.Shape(); p.moveTo(-w / 2, 0); p.lineTo(w / 2, 0); p.lineTo(0, h); p.lineTo(-w / 2, 0); const m = std(new THREE.ExtrudeGeometry(p, { depth: d, bevelEnabled: false }), mat); m.position.set(0, y, z); g.add(m); return m; };
function libBuild(g) {
  if (JA) return CAMPUS_V() === 5 ? todaiLibBuild(g) : jaHallBuild(g);
  const plaque = (w, y, z, txt = JA ? 'パルロ大学 図書館' : 'PALLO UNIVERSITY LIBRARY') => { const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .095), new THREE.MeshBasicMaterial({ map: plaqueTex(txt) })); pl.position.set(0, y, z); g.add(pl); };
  { // 신고전 그랜드 (?library=1): 대리석 · 코린트 기둥 · 금빛 리브 청록 돔 · 날개동 난간 · 지붕 조각상
    const mb = { color: 0xF4EFE6, roughness: .55 }, tr = { color: 0xE4D8C2, roughness: .7 }, gold = { color: 0xE2B84E, roughness: .3, metalness: .85 };
    [0, 1, 2, 3].forEach((i) => g.add(at(std(new THREE.BoxGeometry(15 - i * .5, .26, 7.6 - i * .5), i % 2 ? tr : mb), 0, .13 + i * .26, .5 + i * .2)));
    const fy = 1.04; g.add(at(faceBox(8.6, 4.6, 5, { map: archFacade('#EFE8DC', '#F8F4EC', 4, 2, { warm: .5 }) }, mb), 0, fy + 2.3, -.6));
    [-1, 1].forEach((k) => { g.add(at(faceBox(3.4, 3.8, 4.4, { map: archFacade('#EAE2D4', '#F8F4EC', 2, 2, { warm: .4 }) }, mb), k * 6.0, fy + 1.9, -.8)); g.add(at(std(new THREE.BoxGeometry(3.6, .28, 4.6), tr), k * 6.0, fy + 3.94, -.8)); balus(g, k * 6.0, fy + 4.08, 1.38, 3.4);
      g.add(at(std(new THREE.BoxGeometry(.5, .5, .5), tr), k * 7.4, fy + 4.3, 1.3)); g.add(at(std(new THREE.SphereGeometry(.3, 14, 10), mb), k * 7.4, fy + 4.8, 1.3)); });
    for (let i = 0; i < 6; i++) { const x = -3.4 + i * 1.36, col = new THREE.Group(); col.add(at(std(new THREE.CylinderGeometry(.27, .31, 4.0, 20), { map: canvasTex(128, 32, (gg, W, H) => { gg.fillStyle = '#F6F1E8'; gg.fillRect(0, 0, W, H); gg.fillStyle = 'rgba(150,130,100,.28)'; for (let k = 0; k < W; k += 8) gg.fillRect(k, 0, 3, H); }), roughness: .5 }), 0, 2.3, 0));
      col.add(at(std(new THREE.BoxGeometry(.78, .2, .78), tr), 0, .1, 0)); col.add(at(std(new THREE.CylinderGeometry(.42, .3, .34, 16), mb), 0, 4.45, 0)); col.add(at(std(new THREE.BoxGeometry(.84, .14, .84), tr), 0, 4.68, 0)); const cap = std(new THREE.TorusGeometry(.32, .07, 6, 16), gold); cap.rotation.x = Math.PI / 2; col.add(at(cap, 0, 4.36, 0)); g.add(at(col, x, fy - .1, 2.5)); }
    g.add(at(std(new THREE.BoxGeometry(9.2, .62, 1.5), mb), 0, fy + 4.95, 2.3)); g.add(at(std(new THREE.BoxGeometry(9.4, .16, 1.6), tr), 0, fy + 5.33, 2.3)); plaque(6.2, fy + 4.95, 3.06);
    pedi(g, 9.4, 1.8, .7, fy + 5.41, 2.0, mb); const em = new THREE.Mesh(new THREE.CircleGeometry(.42, 32), new THREE.MeshStandardMaterial({ map: roseTex(), roughness: .4 })); em.position.set(0, fy + 6.05, 2.72); g.add(em);
    g.add(at(std(new THREE.BoxGeometry(8.8, .3, 5.2), tr), 0, fy + 4.75, -.6));
    // 드럼 (기둥 고리) + 청록 돔 + 금빛 리브 + 랜턴
    const dy = fy + 4.9; g.add(at(std(new THREE.CylinderGeometry(2.3, 2.4, .5, 40), tr), 0, dy + .25, -.8)); g.add(at(std(new THREE.CylinderGeometry(2.0, 2.0, 1.5, 40), { map: archFacade('#EFE8DC', '#F8F4EC', 8, 1, { base: false, warm: .6 }) }), 0, dy + 1.25, -.8));
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.add(at(std(new THREE.CylinderGeometry(.08, .09, 1.5, 8), mb), Math.cos(a) * 2.12, dy + 1.25, -.8 + Math.sin(a) * 2.12)); }
    g.add(at(std(new THREE.CylinderGeometry(2.25, 2.25, .2, 40), tr), 0, dy + 2.1, -.8)); const dome = std(new THREE.SphereGeometry(2.05, 40, 20, 0, TAU, 0, Math.PI / 2), { color: 0x2F7F84, roughness: .35, metalness: .35 }); dome.scale.y = 1.12; g.add(at(dome, 0, dy + 2.2, -.8));
    for (let i = 0; i < 12; i++) { const rib = std(new THREE.TorusGeometry(2.07, .045, 6, 24, Math.PI / 2), gold); rib.rotation.set(0, i / 12 * TAU, Math.PI / 2); rib.scale.set(1, 1.12, 1); rib.position.set(0, dy + 2.2, -.8); g.add(rib); }
    g.add(at(std(new THREE.CylinderGeometry(.35, .4, .7, 12), mb), 0, dy + 4.7, -.8)); g.add(at(std(new THREE.SphereGeometry(.38, 16, 8, 0, TAU, 0, Math.PI / 2), gold), 0, dy + 5.05, -.8)); g.add(at(std(new THREE.CylinderGeometry(.03, .05, .9, 6), gold), 0, dy + 5.8, -.8));
    return [flagOn(g, -6.0, fy + 4.1, -1.6, 0xFFE200), flagOn(g, 6.0, fy + 4.1, -1.6, 0xF28CB1)]; }
}
// 일본어 캠퍼스: 기와 팔작지붕 대강당 (흰 회벽 · 검은 목조 틀 · 격자창 불빛 · 중간 차양 · 금빛 샤치 · 현판)
const jaHallTex = () => canvasTex(1024, 384, (g, W, H) => { g.fillStyle = '#F3EEE2'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#3A2A20'; for (let x = 0; x <= W; x += W / 8) g.fillRect(x - 6, 0, 12, H); g.fillRect(0, 0, W, 12); g.fillRect(0, H * .5, W, 14); g.fillRect(0, H - 16, W, 16);
  for (let c = 0; c < 8; c++) { const x = c * W / 8 + 20, w = W / 8 - 40; [[24, H * .5 - 46], [H * .5 + 28, H - 64]].forEach(([y, h]) => { const li = g.createLinearGradient(0, y, 0, y + h); li.addColorStop(0, '#FFF2D0'); li.addColorStop(1, '#F2C27A'); g.fillStyle = li; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(70,48,32,.85)'; for (let k = 1; k < 5; k++) g.fillRect(x + w * k / 5 - 2, y, 4, h); for (let k = 1; k < 4; k++) g.fillRect(x, y + h * k / 4 - 2, w, 4); }); } });
function jaHallBuild(g) { const st = { color: 0xC9C2B4, roughness: .9 }, kw = { map: kawaraTex(), roughness: .6 }, dark = { color: 0x3A2A20, roughness: .85 }, gold = { color: 0xE2B84E, roughness: .3, metalness: .8 };
  [0, 1, 2].forEach((i) => g.add(at(std(new THREE.BoxGeometry(15 - i * .6, .3, 7.6 - i * .5), st), 0, .15 + i * .3, .5 + i * .2)));
  const fy = .9, W = 12.4, D = 5.4, H = 4.4; g.add(at(faceBox(W, H, D, { map: jaHallTex() }, { color: 0xF1ECE0, roughness: .85 }), 0, fy + H / 2, -.6));
  // 중간 차양 (모코시)
  const mk = std(new THREE.BoxGeometry(W + 1.2, .14, 1.3), kw); mk.position.set(0, fy + H * .52, -.6 + D / 2 + .45); mk.rotation.x = .42; g.add(mk); [-1, 1].forEach((k) => { const sd = std(new THREE.BoxGeometry(1.3, .14, D + 1.2), kw); sd.position.set(k * (W / 2 + .45), fy + H * .52, -.6); sd.rotation.z = -k * .42; g.add(sd); });
  // 팔작지붕: 아래 우진각 + 위 맞배 + 용마루 · 샤치
  const ry = fy + H; const hip = std(new THREE.CylinderGeometry(.01, 1, 1, 4, 1, false, Math.PI / 4), kw); hip.scale.set((W + 2.2) / 2 / .7071, 2.0, (D + 2.2) / 2 / .7071); hip.position.set(0, ry + 1.0, -.6); g.add(hip);
  const gs = new THREE.Shape(); gs.moveTo(-D * .32, 0); gs.lineTo(D * .32, 0); gs.lineTo(0, 1.3); gs.lineTo(-D * .32, 0); const gable = std(new THREE.ExtrudeGeometry(gs, { depth: W * .6, bevelEnabled: false }), { color: 0xF1ECE0, roughness: .85 }); gable.rotation.y = Math.PI / 2; gable.position.set(-W * .3, ry + 1.2, -.6); g.add(gable);
  [-1, 1].forEach((k) => { const r = std(new THREE.BoxGeometry(W * .66, .16, D * .5), kw); r.position.set(0, ry + 1.85, -.6 + k * D * .2); r.rotation.x = k * .9; g.add(r); });
  g.add(at(std(new THREE.BoxGeometry(W * .68, .26, .3), { color: 0x3E434C, roughness: .5 }), 0, ry + 2.55, -.6)); [-1, 1].forEach((k) => { const sh = std(new THREE.ConeGeometry(.2, .6, 6), gold); sh.position.set(k * W * .34, ry + 2.85, -.6); sh.rotation.z = k * .35; g.add(sh); });
  // 현관 (작은 맞배 · 기둥) + 현판
  [-1.1, 1.1].forEach((x) => g.add(at(std(new THREE.CylinderGeometry(.14, .16, 2.4, 10), dark), x, fy + 1.2, -.6 + D / 2 + 1.0)));
  [-1, 1].forEach((k) => { const r = std(new THREE.BoxGeometry(1.7, .12, 1.8), kw); r.position.set(k * .72, fy + 2.75, -.6 + D / 2 + .9); r.rotation.z = -k * .5; g.add(r); });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .5), new THREE.MeshBasicMaterial({ map: plaqueTex('パルロ大学 図書館') })); pl.position.set(0, fy + H * .74, -.6 + D / 2 + .02); g.add(pl);
  // 석등 넷
  [-6.4, -3.4, 3.4, 6.4].forEach((x) => g.add(at(toro(1.15), x, .9, 3.4)));
  return []; }
/** 도쿄대 종합도서관 참고 (캠퍼스 시안 5): 갈색 타일 벽돌 · 아치 창 세 층 · 가운데 높은 현관 탑 (큰 아치 셋) · 낮은 검은 기와 지붕 · 은행나무 */
const todaiLibTex = (W0 = 1024, H0 = 384, bays = 10) => jaFace((g, W, H, win) => { g.fillStyle = '#8A4C36'; g.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 6) for (let x = (y / 6 % 2) * 8; x < W; x += 16) { g.fillStyle = `rgba(${rnd() > .5 ? '40,16,8' : '200,130,96'},${rnd() * .2})`; g.fillRect(x, y, 15, 5); }
  g.fillStyle = '#D9C9AE'; g.fillRect(0, 0, W, 14); g.fillRect(0, H * .36, W, 8); g.fillRect(0, H - 40, W, 40);
  for (let b = 0; b < bays; b++) { const x = b * W / bays + 18, w = W / bays - 36; g.fillStyle = '#7A4030'; g.fillRect(b * W / bays - 5, 14, 10, H - 54);
    [[34, H * .36 - 44], [H * .36 + 22, H * .3]].forEach(([y, h]) => win('sash', x, y, w, h));
    const ay = H * .7; g.fillStyle = '#6A3424'; g.beginPath(); g.moveTo(x - 4, H - 44); g.lineTo(x - 4, ay + w / 2); g.arc(x + w / 2, ay + w / 2, w / 2 + 4, Math.PI, 0); g.lineTo(x + w + 4, H - 44); g.fill(); win('shop', x, ay + w / 2, w, H - 48 - ay - w / 2); }
  shade(g, 14, 20, W, .45); }, W0, H0, .5);
function todaiLibBuild(g) { const st = { color: 0xC9C2B4, roughness: .9 }, roofM = { map: kawaraTex(12, 2), color: 0x8A8E98, roughness: .55 }, brick = { color: 0x8A4C36, roughness: .9 }, stone = { color: 0xD9C9AE, roughness: .8 };
  [0, 1, 2].forEach((i) => g.add(at(std(new THREE.BoxGeometry(15 - i * .6, .3, 7.6 - i * .5), st), 0, .15 + i * .3, .5 + i * .2)));
  const fy = .9, W = 12.4, D = 5.4, H = 4.6; g.add(at(faceBox(W, H, D, todaiLibTex(), todaiLibTex(512, 384, 4)), 0, fy + H / 2, -.6)); g.add(at(std(new THREE.BoxGeometry(W + .3, .22, D + .3), stone), 0, fy + H + .1, -.6));
  { const ry = fy + H + .2, rh = 2.0, o = .3, rf = std(ridgeHipGeo(W + o * 2, D + o * 2, rh), { map: seamTex(), roughness: .5, metalness: .2 }); rf.position.set(0, ry, -.6); g.add(rf);
    const rg = std(new THREE.BoxGeometry(W + o * 2 - D - o * 2 + .2, .12, .16), { color: 0x2B3038, roughness: .5 }); rg.position.set(0, ry + rh + .04, -.6); g.add(rg);
    [-4.5, -1.6, 1.6, 4.5].forEach((dx) => { const dm = new THREE.Group(), zf = 1.25; dm.add(at(std(new THREE.BoxGeometry(.8, .75, 1.0), { color: 0x8A4C36, roughness: .9 }), 0, 0, 0)); const wp = new THREE.Mesh(new THREE.PlaneGeometry(.46, .48), new THREE.MeshBasicMaterial({ color: 0xFFE2A8 })); wp.position.set(0, -.02, .505); dm.add(wp); dm.add(at(std(new THREE.BoxGeometry(.04, .48, .02), { color: 0x3A2A24 }), 0, -.02, .515)); dm.add(at(std(new THREE.BoxGeometry(.95, .1, 1.15), { color: 0xD9C9AE }), 0, .42, 0)); dm.position.set(dx, ry + rh * (1 - zf / (D / 2 + o)) + .2, -.6 + zf); g.add(dm); }); }
  // 가운데 현관 탑: 앞으로 나온 벽돌 덩어리 · 큰 아치 셋 · 위로 솟은 작은 탑 · 돌 테두리
  const tw = new THREE.Group(), tf = jaFace((c, Wt, Ht, win) => { c.fillStyle = '#8A4C36'; c.fillRect(0, 0, Wt, Ht); for (let y = 0; y < Ht; y += 6) for (let x = (y / 6 % 2) * 8; x < Wt; x += 16) { c.fillStyle = `rgba(${rnd() > .5 ? '40,16,8' : '200,130,96'},${rnd() * .2})`; c.fillRect(x, y, 15, 5); }
    c.fillStyle = '#D9C9AE'; c.fillRect(0, 0, Wt, 16); c.fillRect(0, Ht * .3, Wt, 10); for (let k = 0; k < 3; k++) { const w = Wt / 3 - 34, x = k * Wt / 3 + 17, ay = Ht * .46, cx = x + w / 2, cy = ay + w / 2;
      c.fillStyle = '#D9C9AE'; c.beginPath(); c.moveTo(x - 9, Ht); c.lineTo(x - 9, cy); c.arc(cx, cy, w / 2 + 9, Math.PI, 0); c.lineTo(x + w + 9, Ht); c.fill(); c.strokeStyle = 'rgba(120,96,70,.5)'; c.lineWidth = 2; for (let q = 0; q <= 8; q++) { const a = Math.PI + q * Math.PI / 8; c.beginPath(); c.moveTo(cx + Math.cos(a) * w / 2, cy + Math.sin(a) * w / 2); c.lineTo(cx + Math.cos(a) * (w / 2 + 9), cy + Math.sin(a) * (w / 2 + 9)); c.stroke(); }
      c.fillStyle = '#2E1E16'; c.beginPath(); c.moveTo(x, Ht); c.lineTo(x, cy); c.arc(cx, cy, w / 2, Math.PI, 0); c.lineTo(x + w, Ht); c.fill();
      const fg = c.createRadialGradient(cx, cy, 2, cx, cy, w / 2 - 6); fg.addColorStop(0, '#FFE2A8'); fg.addColorStop(1, '#D89A58'); c.fillStyle = fg; c.beginPath(); c.moveTo(cx - w / 2 + 6, cy); c.arc(cx, cy, w / 2 - 6, Math.PI, 0); c.closePath(); c.fill(); c.strokeStyle = '#3A2A24'; c.lineWidth = 3; for (let q = 1; q < 6; q++) { const a = Math.PI + q * Math.PI / 6; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * (w / 2 - 6), cy + Math.sin(a) * (w / 2 - 6)); c.stroke(); } c.beginPath(); c.arc(cx, cy, 10, Math.PI, 0); c.stroke();
      c.fillStyle = '#5A3A28'; c.fillRect(x + 6, cy + 6, w - 12, Ht - cy - 6); win('sash', x + 12, cy + 12, w / 2 - 15, Ht - cy - 40); win('sash', cx + 3, cy + 12, w / 2 - 15, Ht - cy - 40); c.fillStyle = '#C9A24A'; c.fillRect(cx - 6, cy + (Ht - cy) * .55, 4, 14); c.fillRect(cx + 2, cy + (Ht - cy) * .55, 4, 14); }
    for (let k = 0; k < 4; k++) win('sash', 30 + k * (Wt - 60) / 4 + 8, 40, (Wt - 60) / 4 - 16, Ht * .3 - 56); shade(c, 16, 18, Wt, .45); }, 512, 512, .6);
  tw.add(at(faceBox(4.2, 6.0, 1.2, tf, todaiLibTex(256, 512, 1)), 0, 3.0, 0)); tw.add(at(std(new THREE.BoxGeometry(4.4, .24, 1.4), stone), 0, 6.1, 0)); tw.add(at(std(new THREE.BoxGeometry(2.0, 1.1, 1.0), brick), 0, 6.75, -.1)); tw.add(at(std(new THREE.BoxGeometry(2.2, .18, 1.2), stone), 0, 7.35, -.1));
  [-1, 1].forEach((k) => tw.add(at(std(new THREE.BoxGeometry(.3, 6.5, .3), stone), k * 2.1, 3.25, .55)));
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.0, .44), new THREE.MeshBasicMaterial({ map: plaqueTex('パルロ大学 図書館') })); pl.position.set(0, 4.55, .61); tw.add(pl); g.add(at(tw, 0, fy, -.6 + D / 2 + .55));
  [0, 1, 2].forEach((k) => g.add(at(std(new THREE.BoxGeometry(4.8 - k * .3, .14, .9 - k * .25), stone), 0, fy + .07 + k * .14, -.6 + D / 2 + 1.55 - k * .2)));
  [-2.7, 2.7].forEach((x) => { const lp = new THREE.Group(); lp.add(at(std(new THREE.CylinderGeometry(.06, .09, 2.4, 8), { color: 0x23262B, metalness: .5, roughness: .4 }), 0, 1.2, 0)); lp.add(at(std(new THREE.BoxGeometry(.32, .42, .32), { color: 0xFFE6B0, emissive: 0xFFB050, emissiveIntensity: .7 }), 0, 2.55, 0)); lp.add(at(std(new THREE.ConeGeometry(.28, .2, 4), { color: 0x23262B }), 0, 2.86, 0)); lp.add(at(halo(0xFFC27A, 1.4, .45), 0, 2.55, 0)); g.add(at(lp, x, fy, -.6 + D / 2 + 1.7)); });
  [-6.4, 6.4].forEach((x) => g.add(at(toro(1.15), x, .9, 3.4)));
  return []; }

// 캠퍼스 1안 · 기둥 도서관 (신고전 · 돔 · 계단 · 배너)
/**
 * 일본어 캠퍼스 도서관 뒤 호수 (사용자 결정 2026-12-03 · 시안 12개 중 호수로).
 * 크게 깔지 말고 긴 타원 · 입체적으로 (사용자 2026-12-03): 흙둑이 솟고 물은 그 안에 내려앉아요 ·
 * 가장자리는 얕은 물(밝게) → 가운데 깊은 물(진하게) · 물가 돌 · 갈대 · 연잎 · 오가는 작은 배 · 양끝 소나무.
 */
function campusLake(S) {
  const sc = S.sc, A = 11.5, B = 3.4;   // 긴 반지름(옆) · 짧은 반지름(앞뒤)
  const lake = new THREE.Group(); const [cx, cz] = along(-20, -20, 0); lake.position.set(cx, -.25, cz); lake.rotation.y = ROW; sc.add(lake);
  const oval = (r, h, y, color, sx = 1, sz = 1, mat = {}) => { const m = std(new THREE.CylinderGeometry(r, r, h, 64), { color, roughness: .9, ...mat }); m.scale.set(A * sx / r, 1, B * sz / r); m.position.y = y; lake.add(m); return m; };
  // 흙둑 (풀빛 비탈 → 모래 물가) · 물은 둑 윗면보다 낮게 → 움푹 들어간 호수
  const ring = (ox, oz, ix, iz, depth, bevel, color, y) => { const sh = new THREE.Shape(); sh.absellipse(0, 0, A * ox, B * oz, 0, Math.PI * 2); const hole = new THREE.Path(); hole.absellipse(0, 0, A * ix, B * iz, 0, Math.PI * 2, true); sh.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel * .6, bevelSegments: 3, curveSegments: 64 }); geo.rotateX(-Math.PI / 2); const m = std(geo, { color, roughness: .92 }); m.position.y = y; lake.add(m); return m; };
  ring(1.2, 1.55, 1.04, 1.12, .22, .3, 0x86B864, 0);       // 풀 둑 (둥글게 솟아요)
  ring(1.05, 1.13, .99, 1.0, .1, .08, 0xD8C49A, .02);        // 모래 물가
  const shallow = oval(1, .2, .06, 0x8ED6E6, 1.01, 1.02, { roughness: .2, metalness: .05 });
  const deep = oval(1, .2, .065, 0x3D92BC, .78, .6, { roughness: .12, metalness: .1, transparent: true, opacity: .9 });
  shallow.userData.water = 1; deep.userData.water = 1;
  // 물가 돌 (둑 위를 빙 둘러 · 크기 · 기울기 조금씩 다르게)
  const rock = { color: 0x9C968C, roughness: .95, flatShading: true };
  for (let k = 0; k < 26; k++) { const th = (k / 26) * Math.PI * 2 + (k % 3) * .05; const r = .22 + ((k * 7) % 5) * .06; const m = std(new THREE.DodecahedronGeometry(r, 0), rock); m.position.set(Math.cos(th) * A * 1.06, .22, Math.sin(th) * B * 1.15); m.rotation.set(k, k * 2, 0); m.scale.y = .7; lake.add(m); }
  // 갈대 (양끝 두 무리)
  const reed = { color: 0x6F8F3E, roughness: .9 }, head = { color: 0x8A5A32 };
  for (const side of [-1, 1]) for (let k = 0; k < 9; k++) { const x = side * (A * .86 - (k % 3) * .35), z = -B * .35 + (k % 4) * .3, h = .7 + (k % 3) * .2; const g = new THREE.Group(); g.add(at(std(new THREE.CylinderGeometry(.025, .035, h, 5), reed), 0, h / 2, 0)); g.add(at(std(new THREE.CapsuleGeometry(.05, .16, 2, 6), head), 0, h, 0)); g.rotation.z = (k % 2 ? .12 : -.1); lake.add(at(g, x, .12, z)); }
  // 연잎 (꽃 몇 개)
  for (const [x, z, f] of [[-7.6, .9, 1], [-6.7, 1.4, 0], [-8.2, -.6, 0], [7.2, -1.1, 1], [8, .4, 0]]) { const pad = std(new THREE.CylinderGeometry(.42, .42, .03, 14), { color: 0x5E9E4E }); pad.position.set(x, .18, z); lake.add(pad); if (f) lake.add(at(std(new THREE.ConeGeometry(.14, .18, 6), { color: 0xF6B6C8 }), x + .1, .27, z)); }
  // 물결 반짝임
  const glints = []; for (let k = 0; k < 10; k++) { const g = new THREE.Mesh(new THREE.BoxGeometry(.8 + (k % 3) * .4, .02, .06), new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: .6 })); g.position.set(-A * .6 + k * A * .13, .18, ((k % 3) - 1) * B * .35); lake.add(g); glints.push([g, k]); }
  // 노 젓는 작은 배
  const boat = new THREE.Group(); boat.add(at(std(new THREE.BoxGeometry(1.5, .22, .62), { color: 0xF4F1EA, roughness: .5 }), 0, .11, 0)); boat.add(at(std(new THREE.BoxGeometry(1.52, .05, .64), { color: 0xC8402E }), 0, .23, 0)); boat.add(at(std(new THREE.CylinderGeometry(.02, .02, 1.1, 5), { color: 0x8A5A32 }), .1, .25, 0, ));
  lake.add(at(boat, 0, .14, 0));
  // 양끝 물가 소나무
  // 뒤쪽 소나무는 지붕 위로 튀어나와 뺐어요 — 양끝에만
  for (const [x, z] of [[-A * 1.22, .4], [-A * 1.1, -B * 1.2], [A * 1.2, -.2], [A * 1.06, -B * 1.3]]) { const t = pineT(0, 0, 0, 1.3); t.position.set(x, .2, z); lake.add(t); }
  S.ticks.push((t) => {
    glints.forEach(([g, k]) => { g.material.opacity = .2 + Math.max(0, Math.sin(t * 1.3 + k * 1.7)) * .55; });
    boat.position.x = Math.sin(t * .14) * A * .5; boat.position.y = .14 + Math.sin(t * 1.4) * .025; boat.rotation.y = Math.cos(t * .14) > 0 ? 0 : Math.PI;
  });
}

function uniLibrary(S) { const sc = S.sc; lawn(sc); const g = new THREE.Group(), stn = { color: 0xE8DCC4, roughness: .85 };
  const roofF = libBuild(g, 1);   // 도서관 시안 (?library=1)
  g.rotation.y = ROW; sc.add(bgs(at(g, -13, -.25, -13)));
  const bans = []; for (let i = -3; i <= 3; i += 2) { const [x, z] = along(-7.2, -7.2, i * 2.4); bans.push(bannerPost(sc, x, z)); }
  S.ticks.push((t) => bans.forEach((b, i) => b && clothWave(b, t, .07, 3.2, 4.5, 'x', i * 1.3)));
  libraryGarden(S, roofF);
  // 도서관 뒤 나무 줄 · 꽃잎은 뺐어요 (벚꽃 → 초록 나무 둘 다 별로라 '차라리 없애' · 사용자 2026-12-03)
  if (JA) campusLake(S);
  benchSitters(sc); crowd(sc, 2, -7, 3, 0); walkers(S); [[-10, 6], [6, -10], [9, 4], [4, 9]].forEach(([x, z], i) => sc.add(JA ? (i % 2 || CAMPUS_V() === 5 ? ginkgoT(x, z, -.25, 1.0) : sakuraT(x, z, -.25, 1.05)) : tree(x, z, -.25, 1.7, i % 2 ? 0x5DAA5E : 0x6DBE6A))); }
/** 잔디 벤치에 앉은 학생들 (2026-11-29): 앉은 사람은 꼭 벤치 위에 — 허공에 앉지 않게 (엉덩이 높이 .26 × 1.15 = 좌판 윗면 .24) */
function benchSitters(sc) { const C = [0x1F4E9C, 0xE0483F, 0xF2C230, 0x2F8F5B, 0xF7F4EE, 0x8E6CF0], wood = { color: 0xB07A4A, roughness: .8 }, iron = { color: 0x2B2B2E, metalness: .4, roughness: .6 };
  [[-8.4, .6, .9], [-6, 3.6, -2.3], [-8.6, 3.8, 2.6]].forEach(([x, z, ry], i) => { const b = new THREE.Group();
    [0, 1, 2].forEach((j) => b.add(at(std(new THREE.BoxGeometry(1.5, .04, .1), wood), 0, .22, -.04 + j * .11)));   // 좌판 (윗면 .24)
    [0, 1].forEach((j) => b.add(at(std(new THREE.BoxGeometry(1.5, .1, .04), wood), 0, .4 + j * .14, -.21)));   // 등받이
    [-.66, .66].forEach((lx) => { b.add(at(std(new THREE.BoxGeometry(.06, .22, .3), iron), lx, .1, .07)); b.add(at(std(new THREE.BoxGeometry(.05, .5, .05), iron), lx, .37, -.21)); });
    [-.36, .36].forEach((px, j) => { const p = person(0, 0, C[(i * 2 + j) % C.length], 1, 0); p.position.set(px, 0, -.04); p.rotation.y = 0; b.add(p); });
    b.rotation.y = ry; sc.add(at(b, x, -.25, z)); }); }
/** 캠퍼스 잔디를 오가는 학생들 (2026-11-29): 두 점 사이를 천천히 왕복 · 걷는 방향을 보고 · 다리 · 팔을 번갈아 흔들며 걸어요 · 동작 줄이기면 서 있어요 */
function walkers(S) { const sc = S.sc, RM = S.el.reduced, C = [0x1F4E9C, 0xE0483F, 0xF2C230, 0x2F8F5B, 0x8E6CF0];
  const paths = [[[-1.2, -8.6], [5.2, -8.6], .42], [[5.6, -10], [-.6, -10], .36], [[3.6, -6.4], [6.8, -7.8], .3], [[-10.4, -1.6], [-10.4, 5], .38], [[-8.6, 5.6], [-4.8, 7.6], .32]];
  const W = paths.map(([a, b, v], i) => { const p = person(a[0], a[1], C[i % C.length], 0); sc.add(p); return { p, a, b, v, L: Math.hypot(b[0] - a[0], b[1] - a[1]), ph: i * 1.7 }; });
  // 걸음은 간 거리에 맞춰요 (한 걸음 STEP) — 발이 미끄러지지 않고, 위아래는 아주 살짝만 (뛰는 느낌 X)
  const STEP = .26;
  S.ticks.push((t) => W.forEach(({ p, a, b, v, L, ph }) => { if (RM) return; const s = t * v + ph, d = s % (2 * L), back = d > L, k = (back ? 2 * L - d : d) / L, g = Math.sin((s / STEP) * Math.PI);
    p.position.set(a[0] + (b[0] - a[0]) * k, -.25 + (1 - Math.abs(Math.cos((s / STEP) * Math.PI))) * .012, a[1] + (b[1] - a[1]) * k); p.rotation.y = Math.atan2((b[0] - a[0]) * (back ? -1 : 1), (b[1] - a[1]) * (back ? -1 : 1));
    const { legs, arms } = p.userData; legs[0].rotation.x = g * .3; legs[1].rotation.x = -g * .3; arms[0].rotation.x = -g * .22; arms[1].rotation.x = g * .22; })); }
// ---------- 여행 · 비즈니스 배경 ----------
const asphaltTex = (rx, ry, base = '#5A5E65') => canvasTex(256, 256, (g, W, H) => { g.fillStyle = base; g.fillRect(0, 0, W, H); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${.03 + rnd() * .05})`; g.fillRect(rnd() * W, rnd() * H, 2, 2); } }, rx, ry);
const ground = (sc, map, y = -.02, size = 140) => { const m = std(new THREE.PlaneGeometry(size, size), { map, roughness: .92 }, { cast: false }); m.rotation.x = -Math.PI / 2; m.position.y = y; sc.add(bgs(m)); return m; };
const strip = (sc, cx, cz, len, wid, col, y = .005, map) => { const m = std(new THREE.PlaneGeometry(len, wid), map ? { map, roughness: .8 } : { color: col, roughness: .8 }, { cast: false }); m.rotation.x = -Math.PI / 2; m.rotation.z = ROW; m.position.set(cx, y, cz); sc.add(bgs(m)); return m; };
const rowDash = (sc, cx, cz, len, col, y = .02, step = 1.6, w = .8, h = .12) => { for (let t = -len / 2; t < len / 2; t += step) { const [x, z] = along(cx, cz, t); const d = new THREE.Mesh(new THREE.BoxGeometry(w, .02, h), new THREE.MeshBasicMaterial({ color: col })); d.rotation.y = ROW; d.position.set(x, y, z); sc.add(d); } };
const palmT = (x, z, y = 0, s = 1) => { const g = new THREE.Group(); const tr = std(new THREE.CylinderGeometry(.1 * s, .16 * s, 2.6 * s, 8), { color: 0xA97B4F }); tr.position.y = 1.3 * s; tr.rotation.z = .15; g.add(tr);
  for (let i = 0; i < 7; i++) { const l = std(new THREE.ConeGeometry(.2 * s, 1.6 * s, 4), { color: i % 2 ? 0x3E9A55 : 0x56B067 }); l.geometry.translate(0, .8 * s, 0); l.position.set(.2 * s, 2.6 * s, 0); l.rotation.set(0, i * .9, Math.PI / 2 - .4); g.add(l); } return at(g, x, y, z); };

// ===== 일본어 여행 상점가 (2026-11-30): 가게마다 다른 집 — 찻집 · 마치야 · 쇼와 간판 건축 · 흙벽 창고(구라) · 3층 여관 =====
// 앞면 그림은 창 자리를 기억해 두었다가 같은 자리만 따뜻하게 빛나는 그림(emissiveMap)을 한 장 더 그려요 → 낮에도 가게 안 · 창이 은은하게 켜져 있어요.
const winDraw = (g, [st, x, y, w, h], glow) => { const li = g.createLinearGradient(0, y, 0, y + h); li.addColorStop(0, glow ? '#FFE6B4' : '#FFF2D6'); li.addColorStop(1, glow ? (st === 'shop' ? '#C9803E' : '#F7B462') : (st === 'shop' ? '#D99A5A' : '#F2C88A')); g.fillStyle = li; g.fillRect(x, y, w, h);
  if (st === 'shoji') { g.fillStyle = glow ? '#000' : 'rgba(74,50,34,.85)'; for (let k = 1; k < 4; k++) g.fillRect(x + w * k / 4 - 1, y, 2, h); for (let k = 1; k < 5; k++) g.fillRect(x, y + h * k / 5 - 1, w, 2); g.fillRect(x + w / 2 - 2, y, 4, h); }
  if (st === 'koshi') { g.fillStyle = glow ? '#000' : '#5A3A28'; for (let k = x + 3; k < x + w - 2; k += 10) g.fillRect(k, y, 5, h); }
  if (st === 'sash') { g.fillStyle = glow ? '#000' : '#3E4A52'; for (let k = 0; k <= 3; k++) g.fillRect(x + (w - 4) * k / 3, y, 4, h); for (let k = 0; k <= 2; k++) g.fillRect(x, y + (h - 4) * k / 2, w, 4); if (!glow) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 8, y + 8, 6, h * .4); } }
  if (st === 'sudare') { g.fillStyle = glow ? 'rgba(0,0,0,.55)' : 'rgba(150,112,64,.8)'; for (let k = y; k < y + h; k += 5) g.fillRect(x, k, w, 2); }
  if (st === 'shop' && !glow) { g.fillStyle = 'rgba(60,36,20,.35)'; g.fillRect(x, y, w, 10); } };
/** 앞면 재질: draw(g, W, H, win) — win(종류, x, y, w, h) 로 창을 그리면 그 자리만 빛나요 */
const jaFace = (draw, W = 256, H = 512, glowK = .55) => { const L = []; const map = canvasTex(W, H, (g) => { draw(g, W, H, (st, x, y, w, h) => { L.push([st, x, y, w, h]); winDraw(g, [st, x, y, w, h], false); }); weather(g, W, H); });
  const emissiveMap = canvasTex(W, H, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); L.forEach((r) => winDraw(g, r, true)); }); return { map, emissive: 0xffffff, emissiveMap, emissiveIntensity: glowK, roughness: .85 }; };
/** 처마 그늘 (위에서 아래로 옅어지는 어둠) · 나뭇결 · 회벽 얼룩 */
const shade = (g, y, h, W, k = .45) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, `rgba(24,14,8,${k})`); gr.addColorStop(1, 'rgba(24,14,8,0)'); g.fillStyle = gr; g.fillRect(0, y, W, h); };
const grain = (g, x, y, w, h, base, step = 12) => { g.fillStyle = base; g.fillRect(x, y, w, h); for (let k = x; k < x + w; k += step) { g.fillStyle = `rgba(30,18,10,${.16 + rnd() * .18})`; g.fillRect(k, y, 2, h); g.fillStyle = `rgba(255,230,190,${rnd() * .07})`; g.fillRect(k + 3, y, step - 5, h); } };
const plasterFill = (g, x, y, w, h, base = '#F3EEE3') => { g.fillStyle = base; g.fillRect(x, y, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(120,100,70,${rnd() * .07})`; g.fillRect(x + rnd() * w, y + rnd() * h, 3 + rnd() * 9, 2 + rnd() * 5); } const gr = g.createLinearGradient(0, y + h * .7, 0, y + h); gr.addColorStop(0, 'rgba(110,90,60,0)'); gr.addColorStop(1, 'rgba(110,90,60,.16)'); g.fillStyle = gr; g.fillRect(x, y, w, h); };
const nameFit = (g, name, x, y, maxW, fs, col, weight = 900) => { g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${weight} ${fs}px Lexend, sans-serif`; while (g.measureText(name).width > maxW && fs > 12) { fs -= 2; g.font = `${weight} ${fs}px Lexend, sans-serif`; } g.fillText(name, x, y); };
const norenDraw = (g, x, y, w, h, n, col, ch) => { for (let k = 0; k < n; k++) { g.fillStyle = col; g.fillRect(x + k * w / n + 2, y, w / n - 4, h); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + k * w / n + 2, y + h - 6, w / n - 4, 6); } if (ch) { g.fillStyle = '#FFF8E8'; g.font = `900 ${Math.round(h * .5)}px Lexend, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x + w / 2, y + h / 2 + 2); } };
const firstCh = (name) => [...name.replace(/\s/g, '')][0];
const GOODS = { cafe: ['#F7F2EA', '#B8865A', '#6B8F7A'], gelato: ['#F4B6C8', '#C9E8D8', '#F7E3A0'], boutique: ['#9FC4C4', '#E9C8B8', '#F7F2EA'], flower: ['#E9A0A8', '#F4E3A0', '#C9A8D8'], books: ['#4E5A7A', '#B8655A', '#6B8F7A'], bakery: ['#D9A45A', '#C98A3E', '#E8C88A'], records: ['#1E1A2B', '#B8655A', '#F2C230'], linen: ['#2B3F7A', '#F7F2EA', '#B8AE9C'], bar: ['#7A2E3A', '#C9A24A', '#F3D9A8'] };
const goods = (g, kind, x, y, w) => { const P = GOODS[kind]; g.fillStyle = '#6E4A32'; g.fillRect(x, y, w, 8); const n = Math.max(3, Math.floor(w / 26)); for (let i = 0; i < n; i++) { g.fillStyle = P[i % 3]; const cx = x + 12 + i * (w - 24) / (n - 1);
  if (kind === 'books' || kind === 'linen' || kind === 'records') g.fillRect(cx - 7, y - 34, 14, 34); else if (kind === 'bar') { g.fillRect(cx - 5, y - 36, 10, 36); g.fillRect(cx - 2, y - 44, 4, 8); } else { g.beginPath(); g.arc(cx, y - 11, 11, 0, 7); g.fill(); } } };
/** 가게 종류 → 집 모양 (SHOPS_JA 순서) */
const SHOP_TYPE_JA = ['chaya', 'machiya', 'showa', 'chaya', 'kura', 'showa', 'ryokan', 'kura', 'machiya'];
const FACE_JA = {
  // 2층 마치야: 무시코마도 · 나무 간판 · 노렌 · 진열 (기존 모양)
  machiya: (sp) => jaFace((g, W, H, win) => { const plaster = ['gelato', 'flower', 'records'].includes(sp[4]); if (plaster) plasterFill(g, 0, 0, W, H, '#F1E9D8'); else grain(g, 0, 0, W, H, '#8A6246');
    g.fillStyle = '#5A3A28'; g.fillRect(0, 0, 10, H); g.fillRect(W - 10, 0, 10, H); g.fillRect(22, 40, W - 44, 122); win('koshi', 28, 46, W - 56, 110);
    g.fillStyle = '#2A1C12'; g.fillRect(16, 196, W - 32, 74); g.fillStyle = '#5E4030'; g.fillRect(22, 202, W - 44, 62); g.strokeStyle = '#D9B45A'; g.lineWidth = 3; g.strokeRect(26, 206, W - 52, 54); nameFit(g, sp[0], W / 2, 234, W * .74, 44, '#F4E6C4');
    [[14, 60], [W - 74, 60]].forEach(([x, w]) => { g.fillStyle = '#7A5238'; g.fillRect(x, 300, w, H - 308); win('koshi', x + 6, 310, w - 12, 110); });
    win('shop', 70, 300, W - 140, H - 308); goods(g, sp[4], 76, 452, W - 152); norenDraw(g, 70, 296, W - 140, 82, 3, sp[3], firstCh(sp[0]));
    shade(g, 0, 30, W); shade(g, 288, 34, W, .5); g.fillStyle = '#3A2618'; g.fillRect(0, H - 8, W, 8); }),
  // 흙벽 창고 (구라): 흰 회벽 · 검은 모서리 · 작은 창 + 덧문 · 옻칠 간판 · 아래 나마코 벽 (회색 판 + 흰 줄눈 마름모) · 묵직한 문
  kura: (sp) => jaFace((g, W, H, win) => { plasterFill(g, 0, 0, W, H);
    g.fillStyle = '#26272B'; g.fillRect(0, 0, 9, H); g.fillRect(W - 9, 0, 9, H);
    g.fillStyle = '#26272B'; g.fillRect(W / 2 - 46, 62, 92, 100); win('shoji', W / 2 - 32, 76, 64, 72); [[W / 2 - 76, 62], [W / 2 + 48, 62]].forEach(([x, y]) => { g.fillStyle = '#E9E4D8'; g.fillRect(x, y, 28, 100); g.strokeStyle = '#26272B'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, 24, 96); });
    g.fillStyle = '#1C1A1A'; g.beginPath(); g.roundRect(28, 196, W - 56, 64, 6); g.fill(); g.strokeStyle = '#C9A24A'; g.lineWidth = 3; g.strokeRect(34, 202, W - 68, 52); nameFit(g, sp[0], W / 2, 229, W * .66, 40, '#E8C86A');
    const ny = 300; g.fillStyle = '#5A5D63'; g.fillRect(0, ny, W, H - ny);
    g.strokeStyle = '#EEEBE3'; g.lineWidth = 5; for (let k = -H; k < W + H; k += 34) { g.beginPath(); g.moveTo(k, ny); g.lineTo(k + (H - ny), H); g.stroke(); g.beginPath(); g.moveTo(k, H); g.lineTo(k + (H - ny), ny); g.stroke(); }
    g.fillStyle = '#26272B'; g.fillRect(0, ny - 6, W, 10); g.fillRect(0, 0, 9, H); g.fillRect(W - 9, 0, 9, H);
    g.fillStyle = '#26272B'; g.fillRect(W / 2 - 52, 330, 104, H - 330); win('shop', W / 2 - 40, 344, 80, H - 352); goods(g, sp[4], W / 2 - 36, 486, 72); norenDraw(g, W / 2 - 40, 344, 80, 54, 2, sp[3], firstCh(sp[0]));
    shade(g, 0, 26, W); shade(g, ny + 4, 26, W, .35); }),
  // 쇼와 간판 건축: 앞면을 지붕보다 높게 세운 판 (동판 녹청 / 모르타르) · 큰 간판 · 철제 창 · 1층 유리문 가게
  showa: (sp, i) => jaFace((g, W, H, win) => { const copper = i % 2 === 0; g.fillStyle = copper ? '#5E9484' : '#EBD9AE'; g.fillRect(0, 0, W, H);
    if (copper) { for (let y = 0; y < H; y += 22) for (let x = (y / 22 % 2) * 11; x < W; x += 22) { g.strokeStyle = 'rgba(30,60,52,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 11, y + 11); g.lineTo(x, y + 22); g.lineTo(x - 11, y + 11); g.closePath(); g.stroke(); } for (let i2 = 0; i2 < 30; i2++) { g.fillStyle = `rgba(140,90,50,${rnd() * .18})`; g.fillRect(rnd() * W, rnd() * H * .6, 3, 20 + rnd() * 50); } }
    else { for (let y = 0; y < H; y += 18) { g.fillStyle = 'rgba(150,110,60,.12)'; g.fillRect(0, y, W, 2); } g.fillStyle = '#B85A3A'; for (let x = 0; x < W; x += 16) g.fillRect(x + 2, 140, 12, 10); }
    g.fillStyle = '#FBF6EA'; g.beginPath(); g.roundRect(16, 18, W - 32, 100, 10); g.fill(); g.strokeStyle = sp[3]; g.lineWidth = 7; g.stroke(); nameFit(g, sp[0], W / 2, 70, W * .76, 56, sp[3]);
    g.fillStyle = 'rgba(30,26,43,.75)'; g.fillRect(0, 124, W, 6);
    [[22, 92], [W - 114, 92]].forEach(([x, w]) => { g.fillStyle = '#F7F2EA'; g.fillRect(x - 5, 160, w + 10, 118); win('sash', x, 165, w, 108); });
    g.fillStyle = 'rgba(30,26,43,.75)'; g.fillRect(0, 296, W, 8); win('shop', 18, 318, W - 36, H - 326); goods(g, sp[4], 30, 470, W - 60);
    g.fillStyle = '#3E4A52'; for (let k = 0; k <= 4; k++) g.fillRect(18 + (W - 40) * k / 4, 318, 4, H - 326); g.fillRect(18, 400, W - 36, 3);
    shade(g, 304, 40, W, .45); g.fillStyle = '#3A3A40'; g.fillRect(0, H - 8, W, 8); }),
  // 단층 찻집 (차야): 굵은 기둥 · 발(스다레) 너머 불빛 · 매단 작은 간판 · 가로 노렌 · 빨간 평상
  chaya: (sp) => jaFace((g, W, H, win) => { grain(g, 0, 0, W, H, '#7A5238', 10); g.fillStyle = '#4A3226'; [0, W / 2 - 6, W - 14].forEach((x) => g.fillRect(x, 0, 14, H));
    win('sudare', 14, 34, W / 2 - 20, 170); win('sudare', W / 2 + 8, 34, W / 2 - 22, 170);
    g.fillStyle = '#4A3226'; g.fillRect(W / 2 - 64, 208, 128, 4); g.fillStyle = '#E8D2A6'; g.fillRect(W / 2 - 58, 216, 116, 52); g.strokeStyle = '#4A3226'; g.lineWidth = 4; g.strokeRect(W / 2 - 58, 216, 116, 52); nameFit(g, sp[0], W / 2, 243, 104, 34, '#3A2618');
    win('shop', 14, 284, W - 28, H - 292); g.fillStyle = '#B8322E'; g.fillRect(30, 440, W - 60, 18); g.fillStyle = '#5E4030'; [36, W - 46].forEach((x) => g.fillRect(x, 458, 10, 40));
    [[70, 432], [W - 70, 432]].forEach(([x, y]) => { g.fillStyle = '#3A3A40'; g.beginPath(); g.arc(x, y, 12, Math.PI, 0); g.fill(); g.fillStyle = '#F7F2EA'; g.fillRect(x + 16, y - 10, 10, 10); });
    norenDraw(g, 14, 280, W - 28, 64, 4, sp[3], firstCh(sp[0])); shade(g, 0, 44, W, .55); shade(g, 272, 30, W, .4); g.fillStyle = '#3A2618'; g.fillRect(0, H - 8, W, 8); }),
  // 3층 여관 · 이자카야: 짙은 나무 · 층마다 장지창 줄 · 큰 나무 간판 · 격자 미닫이
  ryokan: (sp) => jaFace((g, W, H, win) => { grain(g, 0, 0, W, H, '#4E3626', 11); g.fillStyle = '#2E1E14'; g.fillRect(0, 0, 10, H); g.fillRect(W - 10, 0, 10, H);
    [[30, 112], [186, 112]].forEach(([y, h]) => { g.fillStyle = '#2E1E14'; g.fillRect(16, y - 4, W - 32, h + 8); win('shoji', 22, y, W / 2 - 26, h); win('shoji', W / 2 + 4, y, W / 2 - 26, h); });
    g.fillStyle = '#E8D2A6'; g.fillRect(30, 338, W - 60, 46); g.strokeStyle = '#2E1E14'; g.lineWidth = 5; g.strokeRect(30, 338, W - 60, 46); nameFit(g, sp[0], W / 2, 362, W * .7, 36, '#2E1E14');
    win('koshi', 16, 396, 56, 100); win('koshi', W - 72, 396, 56, 100); win('shop', W / 2 - 50, 396, 100, H - 404); norenDraw(g, W / 2 - 50, 396, 100, 50, 2, sp[3], firstCh(sp[0]));
    shade(g, 0, 26, W); shade(g, 160, 26, W, .5); shade(g, 320, 18, W, .5); g.fillStyle = '#2E1E14'; g.fillRect(0, H - 8, W, 8); }),
};
/** 지붕: 맞배 (용마루가 가로) · 우진각 (네모뿔) */
const gableRoof = (g, w, d, y, p, M, ridgeC = 0x3E434C, over = .3) => { const half = d / 2 + over, rl = half / Math.cos(p); [-1, 1].forEach((k) => { const r = std(new THREE.BoxGeometry(w + .6, .14, rl), M); r.position.set(0, y + Math.tan(p) * half / 2, k * half / 2); r.rotation.x = k * p; g.add(r); });
  [-1, 1].forEach((k) => { const ev = std(new THREE.CylinderGeometry(.075, .075, w + .62, 8), { color: 0x8A919C, roughness: .35, metalness: .25 }); ev.rotation.z = Math.PI / 2; ev.position.set(0, y - .03, k * (half + .01)); g.add(ev); });
  const top = y + Math.tan(p) * half; const rg = std(new THREE.CylinderGeometry(.12, .12, w + .7, 8), { color: ridgeC, roughness: .5 }); rg.rotation.z = Math.PI / 2; rg.position.set(0, top + .05, 0); g.add(rg); [-1, 1].forEach((k) => g.add(at(std(new THREE.BoxGeometry(.32, .38, .32), { color: ridgeC, roughness: .5 }), k * (w / 2 + .3), top + .12, 0))); return top; };
const hipRoof = (g, w, d, y, rh, M, over = .45) => { const geo = new THREE.CylinderGeometry(.01, 1, 1, 4, 1, false, Math.PI / 4).toNonIndexed(); geo.computeVertexNormals(); const r = std(geo, M); r.scale.set((w / 2 + over) / .7071, rh, (d / 2 + over) / .7071); r.position.set(0, y + rh / 2, 0); g.add(r); return y + rh; };
const skirt = (g, w, y, z, M, depth = .9, tilt = .36) => { const s = std(new THREE.BoxGeometry(w, .09, depth), M); s.position.set(0, y, z + depth / 2 - .1); s.rotation.x = tilt; g.add(s); };
/** 가게 한 채 (앞 = +z) — 높이 · 전구 줄 높이를 돌려줘요 */
function jaShop(S, g, sp, i, kwT) { const type = SHOP_TYPE_JA[i % SHOP_TYPE_JA.length], kind = sp[4], roofM = { map: kwT, roughness: .55 }, wood = { map: woodTexV(), roughness: .85 }, D = 3;
  const W = { chaya: 4.2, machiya: 4.4, showa: 4.3, kura: 3.9, ryokan: 4.4 }[type], h = { chaya: 3.4, machiya: 4.6 + (i % 2) * .4, showa: 5.3, kura: 4.5, ryokan: 6.6 }[type], F = D / 2;
  const side = type === 'kura' ? { color: 0xF1ECE2, roughness: .9 } : type === 'showa' ? { color: 0xB9AE98, roughness: .9 } : wood;
  g.add(at(faceBox(W, h, D, FACE_JA[type](sp, i), side), 0, h / 2, 0));
  g.add(at(std(new THREE.BoxGeometry(W + .1, .2, D + .1), { color: 0x5A5D63, roughness: .95 }), 0, .1, 0));   // 돌 기단
  g.add(at(contactShadow(W + 1.4, D + 2.0), 0, .012, .5));
  let fy = 2.1;
  if (type === 'machiya') { skirt(g, W + .3, h * .44, F, roofM, 1.0, .32); gableRoof(g, W, D, h + .05, .5, roofM); [-1.55, 1.55].forEach((px) => g.add(at(chochin(false, true), px, h * .34, F + .25)));
    const nor = [-.62, 0, .62].map((nx) => { const n = std(new THREE.PlaneGeometry(.58, .62, 1, 3), { color: new THREE.Color(sp[3]), roughness: .9, side: THREE.DoubleSide }); n.position.set(nx, h * .44 - .38, F + .06); g.add(n); return n; }); S.ticks.push((tt) => nor.forEach((n, k) => { n.rotation.x = Math.sin(tt * 1.6 + k + i) * .06; }));
    if (i % 2 === 0) { const by = h * .66; g.add(at(std(new THREE.BoxGeometry(W - .8, .06, .35), { color: 0x6B4630 }), 0, by, F + .12)); for (let k = 0; k <= 12; k++) g.add(at(std(new THREE.BoxGeometry(.035, .34, .035), { color: 0x4A3226 }), -(W - .8) / 2 + k * (W - .8) / 12, by + .2, F + .28)); g.add(at(std(new THREE.BoxGeometry(W - .8, .05, .05), { color: 0x4A3226 }), 0, by + .38, F + .28)); }
    fy = h * .42; }
  if (type === 'kura') { skirt(g, 1.9, h * .38, F, roofM, .6, .4); const top = gableRoof(g, W, D, h + .05, .62, { color: 0x8A8E98, roughness: .55, map: kwT }, 0x3E434C, .35);
    g.add(at(std(new THREE.BoxGeometry(W + .2, .22, D + .2), { color: 0xF1ECE2, roughness: .9 }), 0, h + .02, 0)); [-1, 1].forEach((k) => { const oni = std(new THREE.BoxGeometry(.2, .55, .5), { color: 0x2E3036, roughness: .5 }); oni.position.set(k * (W / 2 + .32), top + .22, 0); g.add(oni); });
    [-1, 1].forEach((k) => g.add(at(std(new THREE.BoxGeometry(.32, .9, .06), { color: 0x26272B, roughness: .7 }), k * .63, h * .7, F + .05))); fy = h * .38; }
  if (type === 'showa') { const cap = { color: 0xE8E2D4, roughness: .7 }, pw = { color: 0xB9AE98, roughness: .9 }; g.add(at(std(new THREE.BoxGeometry(W - .1, .08, D - .1), { color: 0x6E7680, roughness: .7 }), 0, h - .02, 0));   // 평지붕 + 사방 난간벽 + 갓돌 + 옥상 계단실 · 물탱크
    [[0, F - .06, W, .12], [0, -F + .06, W, .12]].forEach(([x, z, w, d]) => { g.add(at(std(new THREE.BoxGeometry(w, .36, d), pw), x, h + .16, z)); g.add(at(std(new THREE.BoxGeometry(w + .08, .07, d + .08), cap), x, h + .37, z)); }); [-1, 1].forEach((k) => { g.add(at(std(new THREE.BoxGeometry(.12, .36, D), pw), k * (W / 2 - .06), h + .16, 0)); g.add(at(std(new THREE.BoxGeometry(.2, .07, D + .08), cap), k * (W / 2 - .06), h + .37, 0)); });
    g.add(at(std(new THREE.BoxGeometry(1.2, .9, 1.0), pw), -W / 2 + .9, h + .45, -.4)); g.add(at(std(new THREE.BoxGeometry(1.3, .08, 1.1), cap), -W / 2 + .9, h + .94, -.4)); g.add(at(std(new THREE.CylinderGeometry(.32, .32, .55, 12), { color: 0x9C7A5C, roughness: .7 }), W / 2 - .8, h + .55, -.5)); g.add(at(std(new THREE.ConeGeometry(.36, .22, 12), { color: 0x6E5644 }), W / 2 - .8, h + .93, -.5)); [-1, 1].forEach((q) => g.add(at(std(new THREE.CylinderGeometry(.025, .025, .3, 4), { color: 0x2B2B2E }), W / 2 - .8 + q * .2, h + .15, -.5)));
    const aw = std(new THREE.BoxGeometry(W - .3, .06, 1.1), { map: scallopJa(sp[3]), roughness: .8 }); aw.position.set(0, h * .4, F + .5); aw.rotation.x = .38; g.add(aw);
    [-1, 1].forEach((k) => { g.add(at(std(new THREE.SphereGeometry(.12, 10, 8), { color: 0xFFF2C8, emissive: 0xFFC478, emissiveIntensity: 1.2 }), k * (W / 2 - .35), h * .62, F + .12)); g.add(at(halo(0xFFC478, 1.1, .5), k * (W / 2 - .35), h * .62, F + .2)); }); fy = h * .4; }
  if (type === 'chaya') { skirt(g, W + .4, h * .45, F, roofM, .9, .4); hipRoof(g, W, D, h, 1.5, { map: thatchTex(), roughness: 1 }, .55); g.add(at(std(new THREE.BoxGeometry(1.2, .14, .14), { color: 0x4A3A2A }), 0, h + 1.5, 0));
    [-1.75, 1.75].forEach((px) => g.add(at(chochin(false, true), px, h * .66, F + .4))); fy = h * .5; }
  if (type === 'ryokan') { skirt(g, W + .3, h * .69, F, roofM, .8, .34); skirt(g, W + .3, h * .38, F, roofM, .9, .34); hipRoof(g, W, D, h, 1.3, roofM, .5);
    g.add(at(std(new THREE.BoxGeometry(W - .6, .06, .5), { color: 0x6B4630 }), 0, h * .53, F + .22)); for (let k = 0; k <= 12; k++) g.add(at(std(new THREE.BoxGeometry(.035, .4, .035), { color: 0x2E1E14 }), -(W - .6) / 2 + k * (W - .6) / 12, h * .53 + .22, F + .44)); g.add(at(std(new THREE.BoxGeometry(W - .6, .05, .05), { color: 0x2E1E14 }), 0, h * .53 + .44, F + .44));
    [-1.45, 1.45].forEach((px) => { const c = chochin(false, true); c.scale.setScalar(1.8); g.add(at(c, px, h * .2 + .3, F + .35)); }); fy = h * .36; }
  // 세로 간판 (찻집 · 창고 빼고) · 가게 앞 소품
  if (type !== 'chaya' && type !== 'kura') { const vs = new THREE.Mesh(new THREE.PlaneGeometry(.42, 1.5), new THREE.MeshBasicMaterial({ map: tateTex(sp[0].replace(/\s/g, '').slice(0, 3), sp[3], '#FFF8E8'), side: THREE.DoubleSide })); vs.rotation.y = Math.PI / 2; vs.position.set(W / 2 - .15, Math.min(h * .66, h - 1), F + .35); g.add(vs); }
  if (kind === 'cafe' || kind === 'gelato') { g.add(at(std(new THREE.BoxGeometry(1.4, .08, .55), { color: 0xC8322E, roughness: .9 }), -.6, .5, 2.6)); [[-1.2, 2.4], [0, 2.4], [-1.2, 2.8], [0, 2.8]].forEach(([lx, lz]) => g.add(at(std(new THREE.BoxGeometry(.06, .46, .06), { color: 0x5E4030 }), lx, .23, lz)));
    const wg = new THREE.Group(); wg.add(at(std(new THREE.CylinderGeometry(.03, .03, 2.1, 6), { color: 0x7A5A44 }), 0, 1.05, 0)); const cn = std(new THREE.ConeGeometry(1.0, .38, 16, 1, true), { color: 0xC8322E, roughness: .8, side: THREE.DoubleSide }); cn.position.y = 2.05; wg.add(cn); wg.add(at(std(new THREE.CylinderGeometry(.12, .12, .04, 12), { color: 0xF6F1E8 }), 0, 2.2, 0)); g.add(at(wg, .4, 0, 2.7)); }
  if (kind === 'books') { const bk = new THREE.Group(), blk = { color: 0x2B2B2E, roughness: .5 }; [-.32, .32].forEach((bx) => { const wh = std(new THREE.TorusGeometry(.2, .025, 6, 16), blk); wh.position.set(bx, .22, 0); bk.add(wh); }); bk.add(at(std(new THREE.BoxGeometry(.66, .03, .03), { color: 0x3F6FC4 }), 0, .34, 0)); bk.add(at(std(new THREE.BoxGeometry(.03, .28, .03), { color: 0x3F6FC4 }), -.12, .42, 0)); bk.add(at(std(new THREE.BoxGeometry(.14, .04, .08), blk), -.12, .57, 0)); bk.add(at(std(new THREE.BoxGeometry(.22, .14, .16), { color: 0xB8865A }), .32, .5, 0)); g.add(at(bk, -1.2, 0, 2.5)); }
  if (i % 3 === 1) g.add(at(vending(['#C8322E', '#2F6FB8', '#F7F2EA'][i % 3]), W / 2 - .45, 0, 2.15));
  return { h, fy }; }
/** 세로 판자 나뭇결 (옆벽) */
const woodTexV = (() => { let t; return () => t || (t = canvasTex(256, 256, (g, W, H) => grain(g, 0, 0, W, H, '#6B4A36', 16), 2, 2)); })();
const scallopJa = (c) => canvasTex(128, 64, (g, W, H) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? c : '#FBF6EA'; g.fillRect(i * W / 6, 0, W / 6, H - 14); g.beginPath(); g.arc(i * W / 6 + W / 12, H - 14, W / 12, 0, Math.PI); g.fill(); } });
/** 가게 뒤 땅: 돌길 + 뒤 마을 지붕 줄 + 나무 + 낮은 언덕 (여행 일본어) */
const ishiTex = () => canvasTex(256, 256, (g, W, H) => { g.fillStyle = '#9C968A'; g.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 32) for (let x = (y / 32 % 2) * 24; x < W + 48; x += 48) { const l = 62 + rnd() * 12; g.fillStyle = `hsl(36, 8%, ${l}%)`; g.beginPath(); g.roundRect(x - 22, y + 2, 44, 28, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x - 18, y + 5, 30, 3); } }, 40, 12);
function jaTownBack(S) { const sc = S.sc, kw = kawaraTex(), grass = { color: 0x5E7A4E, roughness: .95 };
  const land = std(new THREE.BoxGeometry(130, .6, 64), { map: ishiTex(), roughness: .95 }, { cast: false }); land.rotation.y = ROW; const [lx, lz] = [-(23.8 + 32) * .7071, -(23.8 + 32) * .7071]; land.position.set(lx, -.15, lz); sc.add(bgs(land));
  { const curb = std(new THREE.BoxGeometry(130, .3, .3), { color: 0x7E796E, roughness: .9 }); curb.rotation.y = ROW; curb.position.set(-24.4 * .7071, .1, -24.4 * .7071); sc.add(bgs(curb)); }
  const lawnB = std(new THREE.BoxGeometry(130, .1, 40), grass, { cast: false }); lawnB.rotation.y = ROW; lawnB.position.set(-(31.5 + 20) * .7071, .2, -(31.5 + 20) * .7071); sc.add(bgs(lawnB));
  // 뒤 마을 네 줄: 앞줄은 낮은 집 · 뒤로 갈수록 높은 집 (가게 사이 · 지붕 위 빈틈을 채워요) — 크기 · 벽 · 지붕이 다 달라요
  const walls = [0xF1ECE2, 0x6B4A36, 0xE8DCC4, 0x4E3626, 0xF3EEE3, 0x8A6246];
  [[-24.2, 2.9, 0, 2.6, .45], [-27.0, 3.1, 1.5, 3.4, .55], [-30.0, 3.3, .7, 4.4, .65], [-33.2, 3.5, 2.0, 5.2, .7]].forEach(([c0, step, off, hb, hv], row) => { for (let t = -32 + off, k = row * 3; t <= 32; t += step, k++) { const [x, z] = along(c0, c0, t), w = 2.3 + (k % 3) * .35, hh = hb + ((k * 7) % 5) * hv, g = new THREE.Group();
    g.add(at(std(new THREE.BoxGeometry(w, hh, 2.6), { color: walls[k % walls.length], roughness: .9 }), 0, hh / 2, 0)); g.add(at(contactShadow(w + 1.2, 3.8), 0, .01, 0));
    for (let f = 0; f < Math.floor(hh / 1.3); f++) [-1, 1].forEach((q) => g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(.5, .45), new THREE.MeshBasicMaterial({ color: (k + f + q) % 3 ? 0xFFE2A8 : 0x5A5048 })), q * w * .25, .9 + f * 1.3, 1.31)));
    const roofT = k % 4 === 2 ? { map: thatchTex(), roughness: 1 } : { map: kw, roughness: .55, color: [0xFFFFFF, 0xD8C8B8, 0xC4D0E0][k % 3] };
    if (k % 3 === 1) hipRoof(g, w, 2.6, hh, .9, roofT, .3); else gableRoof(g, w, 2.6, hh, .55, roofT, 0x3E434C, .25);
    g.rotation.y = ROW; sc.add(bgs(at(g, x, .25, z))); } });
  // 뒤 초록 산 · 나무 줄은 뺐어요 — 그 자리까지 건물로 (사용자 요청 2026-12-03 '산 없애고 다 건물로')
}
/** 일본어 맵 조명: 하늘빛 약간 줄이고 앞쪽 낮은 따뜻한 빛 (그림자 없음) → 앞면에 음영 · 따뜻한 기운 */
function jaLight(S, { warm = 0xFFDDB0, k = .55, hemi = 1.2, pos = [14, 6, 6], back = 0 } = {}) { S.sc.traverse((o) => { if (o.isHemisphereLight) o.intensity = hemi; }); const L = new THREE.DirectionalLight(warm, k); L.position.set(...pos); S.sc.add(L); if (back) { const B = new THREE.DirectionalLight(0xC8DCFF, back); B.position.set(-12, 9, -14); S.sc.add(B); } return L; }

// 여행 · 해변 리조트 (바다 · 모래사장 · 야자수 · 호텔 · 요트)
function travelBeach(S) { const sc = S.sc;
  const wt = canvasTex(256, 256, (g, W, H) => { g.fillStyle = '#3BB3D6'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3; for (let i = 0; i < 40; i++) { const x = rnd() * W, y = rnd() * H; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 4, x + 22, y); g.stroke(); } }, 18, 18);
  const sea = std(new THREE.PlaneGeometry(160, 160), { map: wt, roughness: .15, metalness: .15 }, { cast: false }); sea.rotation.x = -Math.PI / 2; sea.position.y = -.05; sc.add(bgs(sea)); S.ticks.push((t) => { wt.offset.set(t * .01, t * .006); });
  const sh = new THREE.Mesh(new THREE.CircleGeometry(8.6, 64), new THREE.MeshBasicMaterial({ color: 0x8FDCEB, transparent: true, opacity: .7 })); sh.rotation.x = -Math.PI / 2; sh.scale.y = 1.15; sh.position.y = -.03; sc.add(bgs(sh));
  // 모래는 상점가 뒤까지 (전엔 상점 앞에 바다 띠가 보였어요 · 2026-12-03) — 앞쪽 끝은 그대로
  // 일본어 맵은 상점 앞에 돌길이 있어서 원래 너비 그대로 (넓히면 길이 모래에 덮였어요)
  const sand = std(new THREE.BoxGeometry(110, .6, JA ? 9 : 13), { color: 0xEFD9A6, roughness: .95 }); sand.rotation.y = ROW; sand.position.set(JA ? -14 : -15.4, -.1, JA ? -14 : -15.4); sc.add(bgs(sand));
  rowDash(sc, -10.8, -10.8, 100, 0xFFFFFF, .02, 2.4, 1.6, .16);
  if (JA) jaTownBack(S);
  const SAND_L = 44, SAND_C = -13.6;
  { // 모래에 쓴 PALLO (손가락으로 판 홈처럼: 밝은 테두리 + 어두운 홈)
    const sandW = canvasTex(2048, 240, (g, W, H) => { g.clearRect(0, 0, W, H); const txt = 'PALLO'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round'; g.lineJoin = 'round';
      const SK = -.24; let fs = 260; g.font = `900 ${fs}px Lexend, sans-serif`;
      while (fs > 40 && (g.measureText(txt).width + fs * .3 > W * .94 || fs * .78 + 34 > H * .9)) { fs -= 4; g.font = `900 ${fs}px Lexend, sans-serif`; }
      const draw = (dx, dy, col, lw) => { g.save(); g.translate(W / 2 + dx, H / 2 + dy); g.transform(1, 0, SK, 1, 0, 0); g.font = `900 ${fs}px Lexend, sans-serif`; g.lineWidth = lw; g.strokeStyle = col; g.strokeText(txt, 0, 0); g.restore(); };
      draw(5, 6, 'rgba(255,250,236,.85)', 26); draw(0, 0, 'rgba(190,152,98,.7)', 18); draw(-1, -1, 'rgba(160,122,74,.45)', 7);
      for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(180,146,96,${rnd() * .15})`; g.fillRect(rnd() * W, rnd() * H, 4, 4); } });
    const pw = new THREE.Mesh(new THREE.PlaneGeometry(SAND_L, SAND_L / 8.5), new THREE.MeshBasicMaterial({ map: sandW, transparent: true, depthWrite: false })); pw.rotation.set(-Math.PI / 2, 0, ROW);
    const [x, z] = along(SAND_C, SAND_C, 1.6); pw.position.set(x, .205, z); sc.add(bgs(pw)); }
  for (let t = -24; t <= 24; t += 4) { const [x, z] = along(-12.2, -12.2, t); sc.add(palmT(x, z, .2, 1.3)); }
  const umb = (x, z, c) => { const g = new THREE.Group(); g.add(at(std(new THREE.CylinderGeometry(.04, .04, 1.8, 6), { color: 0xF7F7F8 }), 0, .9, 0)); const tx = canvasTex(128, 32, (gg, W, H) => { for (let i = 0; i < 8; i++) { gg.fillStyle = i % 2 ? c : '#FFFFFF'; gg.fillRect(i * 16, 0, 16, H); } }); g.add(at(std(new THREE.ConeGeometry(1.1, .45, 16), { map: tx }), 0, 1.9, 0)); g.add(at(std(new THREE.BoxGeometry(1.4, .12, .55), { color: 0xFFFFFF }), .6, .2, .6)); return at(g, x, .2, z); };
  [-10, -6, -2, 2, 6, 10].forEach((t, i) => { const [x, z] = along(-10.6, -10.6, t); sc.add(umb(x, z, ['#E9536A', '#3F5BA9', '#FFC93C'][i % 3])); });
  // 감성 해변 상점가: 파스텔 · 원목 · 아치 창 · 따뜻한 실내 불빛 · 꽃상자 · 칠판 입간판 · 전구 줄
  const SHOPS = JA ? SHOPS_JA : [['Salt & Sun', 'coffee · brunch', '#EFE3CF', '#6B8F7A', 'cafe'], ['Little Gelato', 'handmade', '#F3D3CF', '#B8655A', 'gelato'], ['HY Sea Glass', 'vintage boutique', '#D6E4E0', '#3F6E74', 'boutique'],
    ['Bondi Beach', 'Brunch Café', '#F1E1D8', '#A85F6E', 'flower'], ['The Bubble', 'by master', '#E7DCC8', '#4E5A7A', 'books'], ["Tammy's", 'bakery', '#EADCC4', '#8C6239', 'bakery'],
    ['Xoal Records', 'vinyl', '#DCD6E6', '#5E4E7A', 'records'], ['Linen House', 'slow living', '#EEE8DE', '#7A7466', 'linen'], ['Golden Hour', 'wine bar', '#EAD7B8', '#9C6B2E', 'bar']];
  const SERIF = '"DM Serif Display", Georgia, serif', shopTexs = [];
  const drawShop = (g, W, H, [name, sub, wall, acc, kind, ja]) => { const nameFont = (n) => (ja ? `900 ${Math.round(n * .9)}px Lexend, sans-serif` : `italic 400 ${n}px ${SERIF}`); g.clearRect(0, 0, W, H); g.fillStyle = wall; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(120,90,60,.06)'; for (let i = 0; i < 120; i++) g.fillRect((i * 53) % W, (i * 97) % H, 18, 2);
    // 위층: 아치 창 + 덧창 + 꽃상자
    [40, 150].forEach((y) => [34, 146].forEach((x) => { g.fillStyle = '#F7F2EA'; g.beginPath(); g.moveTo(x - 6, y + 92); g.lineTo(x - 6, y + 30); g.arc(x + 38, y + 30, 44, Math.PI, 0); g.lineTo(x + 82, y + 92); g.fill();
      g.fillStyle = '#F3D9A8'; g.beginPath(); g.moveTo(x, y + 86); g.lineTo(x, y + 30); g.arc(x + 38, y + 30, 38, Math.PI, 0); g.lineTo(x + 76, y + 86); g.fill(); g.fillStyle = 'rgba(255,240,200,.6)'; g.fillRect(x + 36, y - 6, 4, 92); g.fillRect(x, y + 46, 76, 4);
      g.fillStyle = acc; g.globalAlpha = .55; g.fillRect(x - 20, y + 4, 14, 82); g.fillRect(x + 82, y + 4, 14, 82); g.globalAlpha = 1;
      g.fillStyle = '#8C6239'; g.fillRect(x - 4, y + 90, 84, 12); ['#E9A0A8', '#F4E3A0', '#F7F2EA', '#C9A8D8'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(x + 6 + i * 22, y + 88, 7, 0, 7); g.fill(); }); g.fillStyle = '#6E9A6A'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(x + i * 15, y + 86, 6, 3, .4, 0, 7); g.fill(); } }));
    // 간판: 나무 판 위 세리프 이탤릭 + 작은 부제
    g.fillStyle = acc; g.beginPath(); g.roundRect(14, 262, W - 28, 66, 10); g.fill(); g.strokeStyle = 'rgba(255,248,232,.7)'; g.lineWidth = 3; g.beginPath(); g.roundRect(20, 268, W - 40, 54, 7); g.stroke();
    g.fillStyle = '#FFF8E8'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 40; g.font = nameFont(fs); while (g.measureText(name).width > W * .8) { fs -= 2; g.font = nameFont(fs); } g.fillText(name, W / 2, 288);
    g.font = `600 13px Lexend, sans-serif`; g.fillStyle = 'rgba(255,248,232,.85)'; g.fillText(sub.toUpperCase().split('').join(' '), W / 2, 314);
    // 1층: 아치 진열창 (따뜻한 실내) + 원목 문
    g.fillStyle = '#5A4232'; g.beginPath(); g.moveTo(10, 506); g.lineTo(10, 392); g.arc(88, 392, 78, Math.PI, 0); g.lineTo(166, 506); g.fill();
    const lit = g.createRadialGradient(88, 420, 10, 88, 420, 110); lit.addColorStop(0, '#FFE6B0'); lit.addColorStop(1, '#E8B878'); g.fillStyle = lit; g.beginPath(); g.moveTo(18, 500); g.lineTo(18, 394); g.arc(88, 394, 70, Math.PI, 0); g.lineTo(158, 500); g.fill();
    g.strokeStyle = '#5A4232'; g.lineWidth = 3; g.beginPath(); g.moveTo(88, 324); g.lineTo(88, 500); g.moveTo(18, 430); g.lineTo(158, 430); g.stroke();
    const P = { cafe: ['#F7F2EA', '#B8865A', '#F7F2EA'], gelato: ['#F4B6C8', '#F7E3A0', '#C9E8D8'], boutique: ['#9FC4C4', '#E9C8B8', '#F7F2EA'], flower: ['#E9A0A8', '#F4E3A0', '#C9A8D8'], books: ['#4E5A7A', '#B8655A', '#6B8F7A'], bakery: ['#D9A45A', '#C98A3E', '#E8C88A'], records: ['#1E1A2B', '#B8655A', '#F2C230'], linen: ['#F7F2EA', '#D9CDBA', '#B8AE9C'], bar: ['#7A2E3A', '#C9A24A', '#F3D9A8'] }[kind];
    for (let i = 0; i < 4; i++) { g.fillStyle = P[i % 3]; if (kind === 'books') g.fillRect(30 + i * 30, 448, 18, 44); else if (kind === 'records') { g.beginPath(); g.arc(40 + i * 32, 470, 14, 0, 7); g.fill(); g.fillStyle = '#F7F2EA'; g.beginPath(); g.arc(40 + i * 32, 470, 4, 0, 7); g.fill(); } else if (kind === 'flower') { g.beginPath(); g.arc(40 + i * 32, 456, 13, 0, 7); g.fill(); g.fillStyle = '#6E9A6A'; g.fillRect(38 + i * 32, 466, 4, 28); } else if (kind === 'bar') { g.fillRect(36 + i * 32, 446, 10, 46); g.fillRect(34 + i * 32, 440, 14, 8); } else { g.beginPath(); g.arc(40 + i * 32, 476, 13, Math.PI, 0); g.fill(); g.fillRect(27 + i * 32, 476, 26, 14); } }
    g.fillStyle = '#5A4232'; g.fillRect(20, 492, 136, 8);
    g.fillStyle = '#8C6239'; g.beginPath(); g.moveTo(178, 506); g.lineTo(178, 372); g.arc(210, 372, 32, Math.PI, 0); g.lineTo(242, 506); g.fill(); g.fillStyle = '#F3D9A8'; g.beginPath(); g.arc(210, 380, 18, Math.PI, 0); g.fill(); g.fillStyle = '#C9A24A'; g.fillRect(232, 440, 5, 12); };
  const shopTex = (sp) => { const t = canvasTex(256, 512, (g, W, H) => drawShop(g, W, H, sp)); shopTexs.push([t, sp]); return t; };
  const scallop = (c) => canvasTex(128, 64, (g, W, H) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? c : '#FBF6EA'; g.fillRect(i * W / 6, 0, W / 6, H - 14); g.beginPath(); g.arc(i * W / 6 + W / 12, H - 14, W / 12, 0, Math.PI); g.fill(); } });
  const board = (txt, ja) => canvasTex(128, 160, (g, W, H) => { g.fillStyle = '#8C6239'; g.fillRect(0, 0, W, H); g.fillStyle = '#2E3530'; g.fillRect(8, 8, W - 16, H - 16); g.fillStyle = '#F4F1E8'; g.textAlign = 'center'; g.font = ja ? '800 20px Lexend, sans-serif' : `italic 400 26px ${SERIF}`; txt.split('|').forEach((l, i) => g.fillText(l, W / 2, 50 + i * 36)); });
  const BOARD = { cafe: 'flat white|& toast', gelato: 'pistachio|today', boutique: 'new in', flower: 'peonies|$12', books: 'read &|stay', bakery: 'fresh|sourdough', records: 'open|late', linen: 'hello', bar: 'happy|hour 5pm' };
  const bulbM = new THREE.MeshStandardMaterial({ color: 0xFFE7B0, emissive: 0xFFC478, emissiveIntensity: 1.4 }), wireM = new THREE.LineBasicMaterial({ color: 0x3A2E26 });
  const fronts = [];
  const kwT = JA ? kawaraTex() : null;
  SHOPS.forEach((sp, i) => { const t = (i - 4) * 4.6, [x, z] = along(-19.6, -19.6, t), g = new THREE.Group(); let h = 5.4 + (i % 3) * .9, fyJ = 0;
    if (JA) { const r = jaShop(S, g, sp, i, kwT); h = r.h; fyJ = r.fy; } else {
    g.add(at(faceBox(4.4, h, 3, { map: shopTex(sp) }, { color: new THREE.Color(sp[2]).multiplyScalar(.9), roughness: .8 }), 0, h / 2, 0));
    g.add(at(std(new THREE.BoxGeometry(4.6, .22, 3.2), { color: 0xB9775A, roughness: .8 }), 0, h + .11, 0));
    if (i % 2) for (let k = -1.6; k <= 1.6; k += .4) g.add(at(std(new THREE.BoxGeometry(.38, .14, 3.2), { color: 0xC98466, roughness: .8 }), k, h + .26, 0));
    const aw = std(new THREE.BoxGeometry(2.0, .06, 1.0), { map: scallop(sp[3]) }); aw.position.set(-.85, h * .26, 1.85); aw.rotation.x = .42; g.add(aw); }
    const bd = new THREE.Group(); const bm = new THREE.Mesh(new THREE.PlaneGeometry(.55, .7), new THREE.MeshStandardMaterial({ map: board((sp[5] ? BOARD_JA : BOARD)[sp[4]], sp[5]), roughness: .9 })); bm.position.y = .42; bm.rotation.x = -.18; bd.add(bm); bd.position.set(.9, 0, 2.2); g.add(bd);
    const pot = (px) => { const pg = new THREE.Group(); pg.add(at(std(new THREE.CylinderGeometry(.22, .16, .4, 14), { color: 0xC9805A }), 0, .2, 0)); for (let k = 0; k < 5; k++) pg.add(at(std(new THREE.SphereGeometry(.18, 10, 8), { color: k % 2 ? 0x5E8A5A : 0x7AA86E }), Math.cos(k) * .1, .5 + (k % 2) * .12, Math.sin(k) * .1)); pg.position.set(px, 0, 1.75); return pg; };
    g.add(pot(-1.95)); if (i % 3 === 0) g.add(pot(1.95));
    if (sp[4] === 'cafe' || sp[4] === 'bar' || sp[4] === 'bakery') { g.add(at(std(new THREE.CylinderGeometry(.3, .3, .05, 16), { color: 0xF7F2EA }), -.2, .6, 3.2)); g.add(at(std(new THREE.CylinderGeometry(.03, .03, .6, 6), { color: 0x2B2B2E }), -.2, .3, 3.2)); [-.65, .25].forEach((k) => g.add(at(std(new THREE.BoxGeometry(.3, .4, .3), { color: 0x8C6239 }), k, .2, 3.2))); }
    if (sp[4] === 'flower') [0xE9A0A8, 0xF4E3A0, 0xC9A8D8].forEach((c, k) => { g.add(at(std(new THREE.CylinderGeometry(.18, .15, .3, 12), { color: 0x7A5A42 }), -.4 + k * .4, .15, 2.6)); g.add(at(std(new THREE.SphereGeometry(.2, 12, 10), { color: c }), -.4 + k * .4, .42, 2.6)); });
    g.rotation.y = ROW; sc.add(bgs(at(g, x, .15, z))); const [fx, fz] = along(-19.6 + 1.9 * .7071, -19.6 + 1.9 * .7071, t); fronts.push(new THREE.Vector3(fx, .15 + (JA ? fyJ : h * .42), fz)); });
  // 가게 앞 전구 줄 (가게에서 가게로 늘어져요)
  for (let i = 0; i < fronts.length - 1; i++) { const a = fronts[i], b = fronts[i + 1], pts = []; for (let k = 0; k <= 10; k++) { const p = a.clone().lerp(b, k / 10); p.y -= Math.sin(k / 10 * Math.PI) * .5; pts.push(p); if (k % 2) sc.add(JA && k % 4 === 1 ? at(chochin(false, true), p.x, p.y - .3, p.z) : at(new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), bulbM), p.x, p.y - .1, p.z)); } sc.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM)); }
  whenFont(`italic 40px ${SERIF}`, () => shopTexs.forEach(([t, sp]) => { drawShop(t.image.getContext('2d'), t.image.getContext('2d').canvas.width, t.image.getContext('2d').canvas.height, sp); t.needsUpdate = true; }));
  // 상점가 양 끝 뒤 초록 산 두 개는 뺐어요 (사용자 요청 2026-12-04 '산 없애줘. 양쪽에 있는거 둘 다')
  const sail = (c) => { const g = new THREE.Group(); g.add(at(std(new THREE.BoxGeometry(1.6, .3, .5), { color: 0xFFFFFF }), 0, .1, 0)); const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(1.1, 0); s.lineTo(0, 2); s.lineTo(0, 0); const sg = std(new THREE.ShapeGeometry(s), { color: c, side: THREE.DoubleSide }); sg.position.set(-.3, .3, 0); g.add(sg); return g; };
  [[9, 2, 0x3F5BA9], [3, 10, 0xE9536A]].forEach(([x, z, c], i) => { const b = boatMesh(S, c); b.rotation.y = .8; b.scale.setScalar(1.25); sc.add(b); S.ticks.push((t) => { b.position.set(x + Math.sin(t * .2 + i) * 2, Math.sin(t * 1.5 + i) * .05, z + Math.cos(t * .2 + i) * 1.2); }); });
  return { noSea: true }; }
// 일본어 비즈니스: 섬 위 도쿄 타워 (만화 질감 · 굵은 외곽선) — 벌어진 네 다리 · 빨강 / 흰 띠 · 불 켜진 전망대 두 층 · 해 질 녘 주황 빛
function tokyoTowerToon(S, x, y, z) { const sc = S.sc, g = new THREE.Group(), RED = 0xE8452F, WHT = 0xF6F1E8, lit = new THREE.MeshBasicMaterial({ color: 0xFFD98A });
  const rodT = (a, b, r, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = mesh(new THREE.CylinderGeometry(r * .8, r, A.distanceTo(B), 8), c, { line: .025 }); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return m; };
  // 다리 (아래가 넓게 벌어져요) + 다리 사이 띠
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => { g.add(rodT([a * 1.05, 0, b * 1.05], [a * .5, 1.35, b * .5], .11, RED)); g.add(rodT([a * .5, 1.35, b * .5], [a * .34, 2.5, b * .34], .09, RED)); });
  [[.55, .82, WHT], [1.35, .52, RED], [1.95, .42, WHT]].forEach(([yy, r, c]) => { [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const bar = mesh(new THREE.BoxGeometry(a ? .07 : r * 2, .07, b ? .07 : r * 2), c, { line: .015 }); bar.position.set(a * r, yy, b * r); g.add(bar); }); });
  // 아치 (다리 사이 아래)
  [[1, 0], [0, 1]].forEach(([a, b]) => { const arc = mesh(new THREE.TorusGeometry(.55, .05, 6, 16, Math.PI), RED, { line: .015 }); arc.position.set(a * .78, .02, b * .78); arc.rotation.y = a ? Math.PI / 2 : 0; g.add(arc); const arc2 = arc.clone(); arc2.position.set(-a * .78, .02, -b * .78); g.add(arc2); });
  // 큰 전망대
  g.add(at(mesh(new THREE.CylinderGeometry(.62, .55, .42, 8), WHT, { line: .03 }), 0, 2.62, 0)); g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.635, .635, .14, 8), lit), 0, 2.66, 0)); g.add(at(mesh(new THREE.CylinderGeometry(.66, .66, .06, 8), RED, { line: .015 }), 0, 2.86, 0));
  // 몸통: 빨강 / 흰 띠
  const bands = [[2.86, 3.5, .34, .26, RED], [3.5, 3.9, .26, .21, WHT], [3.9, 4.5, .21, .16, RED], [4.5, 4.75, .16, .15, WHT]]; bands.forEach(([y0, y1, r0, r1, c]) => { const m = mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 4), c, { line: .02 }); m.rotation.y = Math.PI / 4; m.position.y = (y0 + y1) / 2; g.add(m); });
  // 작은 전망대 + 첨탑
  g.add(at(mesh(new THREE.CylinderGeometry(.3, .27, .24, 8), WHT, { line: .025 }), 0, 4.87, 0)); g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.31, .31, .08, 8), lit), 0, 4.89, 0));
  [[5.0, 5.4, .12, .09, RED], [5.4, 5.75, .09, .065, WHT], [5.75, 6.1, .065, .045, RED], [6.1, 6.45, .045, .03, WHT], [6.45, 6.8, .03, .015, RED]].forEach(([y0, y1, r0, r1, c]) => { const m = mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 6), c, { line: .012 }); m.position.y = (y0 + y1) / 2; g.add(m); });
  const tip = at(mesh(new THREE.SphereGeometry(.06, 10, 8), 0xFF5A4A, { line: .01 }), 0, 6.85, 0); g.add(tip);
  // 디테일: 다리 사이 X 버팀 (네 면 · 두 층) · 몸통 X 버팀 · 전망대 창살 · 지붕 난간 · 항공 경고등 · 아래 풋타운 건물
  const legAt = (a, b, yy) => { const k = yy <= 1.35 ? yy / 1.35 : (yy - 1.35) / 1.15, r = yy <= 1.35 ? 1.05 + (.5 - 1.05) * k : .5 + (.34 - .5) * k; return [a * r, yy, b * r]; };
  [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]].forEach(([a1, b1, a2, b2]) => [[.0, .65], [.65, 1.35], [1.35, 1.95], [1.95, 2.5]].forEach(([ya, yb], li) => { const c = li % 2 ? WHT : RED;
    g.add(rodT(legAt(a1, b1, ya), legAt(a2, b2, yb), .035, c)); g.add(rodT(legAt(a2, b2, ya), legAt(a1, b1, yb), .035, c)); }));
  [[2.86, 3.5, .34, .26], [3.9, 4.5, .21, .16]].forEach(([ya, yb, ra, rb]) => [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]].forEach(([a1, b1, a2, b2]) => { const f = .7071; g.add(rodT([a1 * ra * f, ya, b1 * ra * f], [a2 * rb * f, yb, b2 * rb * f], .025, WHT)); g.add(rodT([a2 * ra * f, ya, b2 * ra * f], [a1 * rb * f, yb, b1 * rb * f], .025, WHT)); }));
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; g.add(at(new THREE.Mesh(new THREE.BoxGeometry(.03, .16, .03), new THREE.MeshBasicMaterial({ color: 0x5A4A3A })), Math.cos(a) * .64, 2.66, Math.sin(a) * .64)); }
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; g.add(at(mesh(new THREE.BoxGeometry(.02, .12, .02), WHT, { line: 0 }), Math.cos(a) * .64, 2.95, Math.sin(a) * .64)); }
  [[.66, 2.9], [.32, 5.02]].forEach(([r, yy]) => { for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4, l = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFF3A2A })); l.position.set(Math.cos(a) * r, yy, Math.sin(a) * r); g.add(l); } });
  const ft = canvasTex(256, 96, (gg, W, Hh) => { gg.fillStyle = '#ECE6DA'; gg.fillRect(0, 0, W, Hh); for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) { gg.fillStyle = (r + c) % 3 ? '#FFD98A' : '#8FA6C4'; gg.fillRect(8 + c * 25, 10 + r * 28, 16, 18); } });
  g.add(at(faceBox(1.5, .7, 1.5, { map: ft }, { color: 0xECE6DA, roughness: .8 }), 0, .35, 0)); g.add(at(mesh(new THREE.BoxGeometry(1.6, .08, 1.6), 0xF6F1E8, { line: .015 }), 0, .74, 0));
  // 해 질 녘 주황 빛 (도쿄 타워 조명) · 꼭대기 깜빡
  g.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === RED && o.material.emissive) { o.material.emissive = new THREE.Color(0x8A2A0A); } });
  S.ticks.push((t) => { if (tip.material.emissive) tip.material.emissive.setHex(Math.sin(t * 3) > 0 ? 0xFF3020 : 0x000000); });
  g.scale.setScalar(1.32); sc.add(at(g, x, y, z)); glow(sc, x, y + 3.6, z + .6, 0xFFA060, 9, 8); }
// 비즈니스 · 낮 도심 (고층 빌딩 · 택시 · 횡단보도 · PALLO 타워)
const taxi = (c = 0xF2C230) => { const g = new THREE.Group(); g.add(at(std(new THREE.BoxGeometry(1.5, .4, .7), { color: c, roughness: .35 }), 0, .35, 0)); g.add(at(std(new THREE.BoxGeometry(.8, .3, .62), { color: 0x2B2F44, roughness: .2 }), -.1, .68, 0)); [-.5, .5].forEach((x) => [-.33, .33].forEach((z) => g.add(at(std(new THREE.CylinderGeometry(.14, .14, .1, 12), { color: 0x1E1A2B }), x, .14, z)))); g.children.slice(2).forEach((w) => { w.rotation.x = Math.PI / 2; }); return g; };
// ===== 일본어 비즈니스 (2026-11-30): 높이 · 모양이 다른 빌딩들 =====
/** 뒤 도심: 폭 · 높이 · 꼭대기가 다른 빌딩 줄 (세트백 · 안테나 · 피라미드 · 물탱크 · 금 띠 · 둥근 유리탑) + 세로 간판 */
const JA_CITY = [{ h: 6, w: 3.2, kind: 'grid', c: '#B9A58C', side: 0x9C8A74, top: 'tank' }, { h: 14, w: 3.6, kind: 'glass', c: '#5E7FA8', side: 0x4E6A8E, top: 'setback' }, { h: 8.5, w: 2.4, kind: 'deco', c: '#C9B8A0', side: 0xA89880, top: 'pyramid' },
  { h: 4.6, w: 3.8, kind: 'grid', c: '#D8CFC0', side: 0xB8AE9C, top: 'tank' }, { round: 1, h: 12, w: 3.0, c: '#7FA0C4' }, { h: 9.5, w: 3.0, kind: 'grid', c: '#8A8FA0', side: 0x6E7282, top: 'antenna' },
  { h: 16, w: 3.4, kind: 'glass', c: '#6F8FB0', side: 0x56708E, top: 'gold' }, { h: 5.4, w: 2.2, kind: 'deco', c: '#E0C9A8', side: 0xC0A888, top: null }, { h: 11, w: 3.6, kind: 'glass', c: '#8AA7C4', side: 0x6A86A4, top: 'antenna' }, { h: 7, w: 3.0, kind: 'grid', c: '#C4A890', side: 0xA48A72, top: 'setback' }];
function jaCity(S) { const sc = S.sc; JA_CITY.forEach((o, i) => { const t = (i - 4.5) * 4, [x, z] = along(-18, -18, t);
    if (o.round) { const g = new THREE.Group(), body = std(new THREE.CylinderGeometry(o.w / 2, o.w / 2, o.h, 32), { map: glassTex('#7FA0C4', '#E2EEF6'), roughness: .2, metalness: .35 }); body.material.map.repeat.set(3, 1); g.add(at(body, 0, o.h / 2, 0));
      for (let y = 1.6; y < o.h; y += 2.2) g.add(at(std(new THREE.CylinderGeometry(o.w / 2 + .06, o.w / 2 + .06, .14, 32), { color: 0xE8E6E1 }), 0, y, 0)); g.add(at(std(new THREE.CylinderGeometry(o.w / 2 + .1, o.w / 2 + .1, .3, 32), { color: 0xE8E6E1 }), 0, o.h + .15, 0));
      g.add(at(std(new THREE.CylinderGeometry(o.w * .3, o.w * .3, 1.0, 24), { color: 0xC8402E, roughness: .5 }), 0, o.h + .8, 0));
      for (let k = 0; k < 7; k++) { const an = ROW + (k - 3) * .32; g.add(at(chochin(false, true), Math.sin(an) * (o.w / 2 + .35), 2.0 - Math.abs(k - 3) * .04, Math.cos(an) * (o.w / 2 + .35))); }
      sc.add(bgs(at(g, x, 0, z))); return; }
    const g = cityTower(sc, x, 0, z, { w: o.w, h: o.h, d: o.w * (i % 2 ? .85 : 1), kind: o.kind, c: o.c, side: o.side, top: o.top }); g.traverse((m) => { m.userData.bg = 1; });
    { // 1층 처마 아래 빨간 등롱 줄 (저녁이라 은은하게 빛나요) + 늘어진 줄
      const d = o.w * (i % 2 ? .85 : 1), n = Math.max(3, Math.floor(o.w / .72)), y0 = 2.35, pts = [];
      for (let k = 0; k < n; k++) { const lx = -o.w / 2 + .35 + k * (o.w - .7) / (n - 1), sag = Math.sin(k / (n - 1) * Math.PI) * .18; const c = chochin(false, true); c.scale.setScalar(1.05); g.add(at(c, lx, y0 - sag - .3, d / 2 + .4)); pts.push(new THREE.Vector3(lx, y0 - sag, d / 2 + .4)); }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2B2B2E }))); }
    if (i % 2 === 0 && o.h > 5) { const [tx, bg, fg] = TATE[(i / 2) % TATE.length], pl = new THREE.Mesh(new THREE.PlaneGeometry(.75, 3.0), new THREE.MeshBasicMaterial({ map: tateTex(tx, bg, fg) })); pl.position.set(o.w / 2 - .55, Math.min(o.h - 2.0, 5.2), o.w * (i % 2 ? .85 : 1) / 2 + .05); g.add(pl); } }); }
/** 섬 위 빌딩들 (만화 질감): 세트백 오피스 + 안테나 · 둥근 빌딩 · 옥상 광고판 잡거빌딩 · 세로 간판 연필 빌딩 · 기와 가게 */
function jaBizBlocks(S, T2, TOP) { const sc = S.sc;
  sc.add(building(-2.0, T2, -3.4, 1.1, 2.9, 1.1, 0x5E6E8C, 0xD9DEE8, 0xFFE9A8, .42)); sc.add(building(-2.0, T2 + 3.08, -3.4, .72, .9, .72, 0x5E6E8C, 0xD9DEE8, 0xFFE9A8, .42));
  sc.add(at(mesh(new THREE.CylinderGeometry(.03, .05, 1.1, 6), 0xE9E6E0, { line: .015 }), -2.0, T2 + 4.6, -3.4)); sc.add(at(new THREE.Mesh(new THREE.SphereGeometry(.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFF5A4A })), -2.0, T2 + 5.2, -3.4));
  { const cy = new THREE.Group(), lit = new THREE.MeshBasicMaterial({ color: 0xFFE9A8 }); cy.add(at(mesh(new THREE.CylinderGeometry(.55, .55, 2.4, 28), 0xC9C2D8), 0, 1.2, 0)); for (let y = .45; y < 2.3; y += .42) cy.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.556, .556, .16, 28, 1, true), lit), 0, y, 0));
    cy.add(at(mesh(new THREE.CylinderGeometry(.62, .62, .12, 28), 0xE8505B, { line: .02 }), 0, 2.46, 0)); cy.add(at(mesh(new THREE.CylinderGeometry(.3, .3, .3, 20), 0xF7F2EA, { line: .02 }), 0, 2.66, 0)); sc.add(at(cy, -3.8, T2, -3.6)); }
  { sc.add(building(-1.55, T2, -1.55, .9, 1.5, .9, 0xE8DCC4, 0xB8AE9C, 0xFFF3C4, .4)); const bb = new THREE.Group(); [-.35, .35].forEach((x) => bb.add(at(mesh(new THREE.BoxGeometry(.05, .4, .05), 0x3A3A40, { line: 0 }), x, .2, 0)));
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .32), new THREE.MeshBasicMaterial({ map: signTex('カフェ', '#E8505B', '#FFFFFF') })); sg.position.set(0, .52, .03); bb.add(sg); bb.add(at(mesh(new THREE.BoxGeometry(1.04, .36, .05), 0xE8505B, { line: .015 }), 0, .52, 0)); bb.rotation.y = ROW; sc.add(at(bb, -1.55, T2 + 1.68, -1.55)); }
  { sc.add(building(4.8, TOP, -3.4, .7, 3.0, .7, 0x2F6B4A, 0xD9DEE8, 0xFFE200, .4)); const g = new THREE.Group(), pl = new THREE.Mesh(new THREE.PlaneGeometry(.3, 1.2), new THREE.MeshBasicMaterial({ map: tateTex('薬局', '#E8505B', '#FFFFFF'), side: THREE.DoubleSide })); pl.rotation.y = Math.PI / 2; pl.position.set(.38, 2.0, .2); g.add(pl); sc.add(at(g, 4.8, TOP, -3.4)); }
  sc.add(jaHouseToon(-4.6, TOP, 1.6, 1.1, 1.1, .9, 0xF1E6D2)); }

function bizDowntown(S) { const sc = S.sc; ground(sc, canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#C9C6C0'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(90,90,90,.25)'; for (let i = 0; i <= W; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); } }, 40, 40));
  strip(sc, -10.5, -10.5, 120, 5.2, 0, .01, asphaltTex(30, 2)); rowDash(sc, -10.5, -10.5, 110, 0xF7F7F8, .02, 1.8, 1, .1);
  for (let i = -4; i <= 4; i++) { const [x, z] = along(-10.5 + .7071 * 0, -10.5, 0); const d = new THREE.Mesh(new THREE.BoxGeometry(.5, .02, 4.6), new THREE.MeshBasicMaterial({ color: 0xF7F7F8 })); const [cx, cz] = along(-10.5, -10.5, 7 + i * .9); d.rotation.y = ROW; d.position.set(cx, .025, cz); sc.add(d); }
  (JA ? [[SUMI, 2.6, -1.2, 0], [0x2F7A4A, 2, 1.2, 9], [0xF2C230, 1.6, 1.2, 20]] : [[0xF2C230, 2.6, -1.2, 0], [0xF2C230, 2, 1.2, 9], [0x3F5BA9, 1.6, 1.2, 20]]).forEach(([c, v, off, ph]) => { const tx = taxi(c); tx.rotation.y = off < 0 ? ROW : ROW + Math.PI; sc.add(tx); S.ticks.push((t) => { const p = (((t * v + ph) % 60) - 30) * (off < 0 ? 1 : -1), [x, z] = along(-10.5 + off * .7071, -10.5 + off * .7071, p); tx.position.set(x, 0, z); }); });
  const H = [9, 13, 7, 16, 10, 12, 8, 14, 9, 11];
  if (JA) jaCity(S); else H.forEach((h, i) => { const t = (i - 4.5) * 4, [x, z] = along(-18, -18, t), w = 3 + (i % 3) * .5; const b = std(new THREE.BoxGeometry(w, h, w), { map: glassTex(i % 2 ? '#6F8FB0' : '#8AA7C4', '#E2EEF6'), roughness: .2, metalness: .35 }); b.position.set(x, h / 2, z); b.rotation.y = ROW; sc.add(bgs(b));
    const rf = std(new THREE.BoxGeometry(w + .2, .3, w + .2), { color: 0xE8E6E1 }); rf.position.set(x, h + .15, z); rf.rotation.y = ROW; sc.add(rf);
    // 일본어: 빌딩 앞면 세로 간판
    if (JA && i % 2 === 0) { const [tx, bg, fg] = TATE[(i / 2) % TATE.length], sg = new THREE.Group(), pl = new THREE.Mesh(new THREE.PlaneGeometry(.75, 3.0), new THREE.MeshBasicMaterial({ map: tateTex(tx, bg, fg) })); pl.position.set(w / 2 - .55, Math.min(h - 2.2, 5.2), w / 2 + .04); sg.add(pl); sg.rotation.y = ROW; sc.add(bgs(at(sg, x, 0, z))); } });
  if (!JA) { const [px, pz] = along(-18, -18, -2); const ps = new THREE.Mesh(new THREE.PlaneGeometry(3, .9), new THREE.MeshBasicMaterial({ map: signTex('PALLO', '#493087', '#FFE200') })); ps.position.set(px + 1.6, 16.6, pz + 1.6); ps.rotation.y = ROW; sc.add(ps); }
  for (let t = -20; t <= 20; t += 4) { const [x, z] = along(-7.4, -7.4, t); if (Math.hypot(x, z) > 8) { sc.add(JA ? sakuraT(x, z, 0, .9) : tree(x, z, 0, 1.1, 0x6DBE6A)); } const [lx, lz] = along(-13.4, -13.4, t + 2); lamp(sc, lx, lz, 0); }
  return { noSea: true }; }



// ---------- 하늘 · 조명: 카페 = 2 골든아워 (연하게) · 비즈니스 = 3 해 질 녘 ----------
const MOOD = {
  // 일본어 카페 (이네 마을): 맑은 낮 · 파란 바다 · 반짝이는 물
  day: { sky: ['#6EC1EE', '#E9F6FC'], deco: 'sun', hemi: [0xFFFFFF, 0xB9CDB0, 1.1], sun: [0xFFF6E8, 1.75, [-12, 14, 8]], fog: 0xE4F2FA, water: ['#8ED3EE', '#4FA9D6', '#2F86B8', '255,255,255'], night: 0 },
  2: { sky: ['#F9C9A2', '#FFF3E2'], deco: 'low', hemi: [0xFFF2E2, 0xC9AE92, 1.35], sun: [0xFFD6A8, 2.0, [-14, 8, 7]], fog: 0xFAE6D2, water: ['#F9CFAE', '#B4AFC4', '#6F93B4', '255,236,200'], night: 0 },
  3: { sky: ['#26336E', '#F2907A'], deco: 'dusk', hemi: [0xBCB6F0, 0x6A5A7A, .95], sun: [0xFF9C7E, 1.0, [-15, 4, 5]], fog: 0x8E7FA8, water: ['#EE9A86', '#5E5E9C', '#2C3A6E', '255,206,160'], night: .7 }
};
const litGlass = (() => { let t; return () => t || (t = canvasTex(128, 256, (g, W, H) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); for (let y = 4; y < H; y += 16) for (let x = 4; x < W; x += 16) if (rnd() > .38) { g.fillStyle = rnd() > .3 ? '#FFD978' : '#BFE4FF'; g.fillRect(x, y, 10, 10); } }, 1, 3)); })();
function skyOf(m) { return bgTex(m.sky[0], m.sky[1], (g, W, H) => {
  if (m.deco === 'sun') drawSun(g, W * .82, H * .1, 34);
  if (m.deco === 'low') { const gl = g.createRadialGradient(W * .78, H * .42, 10, W * .78, H * .42, W * .75); gl.addColorStop(0, 'rgba(255,246,214,.9)'); gl.addColorStop(.25, 'rgba(255,214,170,.4)'); gl.addColorStop(1, 'rgba(255,214,170,0)'); g.fillStyle = gl; g.fillRect(0, 0, W, H); g.fillStyle = '#FFF1C4'; g.beginPath(); g.arc(W * .78, H * .42, 40, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; [[.2, .16, 30], [.5, .1, 22]].forEach(([x, y, r]) => puff(g, x * W, y * H, r, 'rgba(255,214,190,.7)')); }
  if (m.deco === 'dusk' || m.deco === 'moon') for (let i = 0; i < (m.deco === 'moon' ? 110 : 40); i++) { g.fillStyle = `rgba(255,255,255,${.35 + rnd() * .6})`; g.beginPath(); g.arc(rnd() * W, rnd() * H * (m.deco === 'moon' ? .7 : .4), .8 + rnd() * 2.2, 0, 7); g.fill(); }
  if (m.deco === 'dusk') { const gl = g.createLinearGradient(0, H * .45, 0, H); gl.addColorStop(0, 'rgba(255,150,120,0)'); gl.addColorStop(1, 'rgba(255,190,150,.6)'); g.fillStyle = gl; g.fillRect(0, 0, W, H); }
  if (m.deco === 'moon') drawMoon(g, W * .8, H * .12, 36); }); }
function applyMood(S, m, fogNear = 42, fogFar = 100) { const sc = S.sc, v = new THREE.Vector3(); let n = 0;
  sc.background = skyOf(m); sc.fog = new THREE.Fog(m.fog, fogNear, fogFar); sc.updateMatrixWorld(true);
  const add = [];
  sc.traverse((o) => {
    if (o.isHemisphereLight) { o.color.setHex(m.hemi[0]); o.groundColor.setHex(m.hemi[1]); o.intensity = m.hemi[2]; }
    if (o.isDirectionalLight) { o.color.setHex(m.sun[0]); o.intensity = m.sun[1]; o.position.set(...m.sun[2]); }
    if (o.userData.lampLight) o.intensity = m.night ? 7 : 0;
    const mt = o.material; if (!o.isMesh || !mt || Array.isArray(mt)) return;
    if (mt.map && mt.map.userData && mt.map.userData.glass && m.night) { mt.emissive = new THREE.Color(0xffffff); mt.emissiveMap = litGlass(); mt.emissiveIntensity = m.night * .95; mt.needsUpdate = true; }
    if (o.userData.lamp) { mt.emissiveIntensity = m.night ? 1.8 : .25; if (m.night && n < 10) { o.getWorldPosition(v); add.push(v.clone()); n++; } }
    if (o.userData.water && mt.map) { const c = mt.map.image, g = c.getContext('2d'), W = gg0(c).width, H = gg0(c).height, gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, m.water[0]); gr.addColorStop(.5, m.water[1]); gr.addColorStop(1, m.water[2]); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(${m.water[3]},${.2 + rnd() * .4})`; g.fillRect(rnd() * W, rnd() * H, 8 + rnd() * 26, 2); } mt.map.needsUpdate = true; mt.metalness = m.night ? .4 : .25; } });
  if (m.night) add.forEach((p) => { if (!sc.children.some((c) => c.isPointLight && c.userData.lampLight && c.position.distanceTo(p) < 1)) glow(sc, p.x, p.y - .2, p.z, 0xFFD27A, 7 * m.night, 7); }); }

/** 용마루가 있는 우진각 지붕 (앞뒤 사다리꼴 + 옆 세모) — 넓은 건물이 텐트처럼 보이지 않게 · UV 는 월드 단위 */
function ridgeHipGeo(w, d, h) { const a = w / 2, b = d / 2, r = Math.max(0, a - b), P = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b], [-r, h, 0], [r, h, 0]], pos = [], uv = [];
  const tri = (i, j, k, U) => [i, j, k].forEach((n) => { const p = P[n]; pos.push(...p); uv.push(...U(p)); });
  const fu = (p) => [p[0], Math.hypot(p[2], p[1])], su = (p) => [p[2], Math.hypot(p[0] - Math.sign(p[0] || 1) * r, p[1])];
  tri(0, 1, 5, fu); tri(0, 5, 4, fu); tri(2, 3, 4, fu); tri(2, 4, 5, fu); tri(1, 2, 5, su); tri(3, 0, 4, su);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; }
/** 동판 지붕 (세로 이음줄 · 짙은 청회색) */
const seamTex = () => canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#3C4450'; g.fillRect(0, 0, W, H); for (let x = 0; x < W; x += 16) { g.fillStyle = '#5E6876'; g.fillRect(x, 0, 2, H); g.fillStyle = 'rgba(14,16,20,.45)'; g.fillRect(x + 2, 0, 3, H); } for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,140,150,${rnd() * .08})`; g.fillRect(rnd() * W, rnd() * H, 10, 4); } });
/** 일본어 카페 섬 가게: 쇼와 레트로 순찻집 (기와 없이) — 둥근 모서리 크림 타일 벽 · 갈색 징두리 · 둥근 퇴창 · 반원 줄무늬 차양 · 스테인드 둥근 창 문 · 테라코타 난간 · 옥상 큰 커피잔 간판(김) · 빨간 세로 네온 */
function jaKissa(S, shopIn) { const g = new THREE.Group(), W = 3.2, D = 2.0, F = D / 2, CRM = 0xF1E2C4, BRN = 0x6B3A26, TER = 0xB8644A;
  g.add(at(mesh(new THREE.BoxGeometry(W, .55, D), BRN, { line: .03 }), 0, .275, 0)); g.add(at(mesh(new THREE.BoxGeometry(W, 1.5, D), CRM, { line: .04 }), 0, 1.3, 0));
  [-1, 1].forEach((a) => [-1, 1].forEach((b) => { g.add(at(mesh(new THREE.CylinderGeometry(.16, .16, 2.05, 16), CRM, { line: .02 }), a * W / 2, 1.03, b * F)); g.add(at(mesh(new THREE.CylinderGeometry(.17, .17, .55, 16), BRN, { line: .015 }), a * W / 2, .275, b * F)); }));
  g.add(at(mesh(new THREE.BoxGeometry(W + .1, .06, D + .1), 0xE2B84E, { line: .01 }), 0, .57, 0));
  // 둥근 퇴창 (반원 유리 · 가게 안 불빛) + 위아래 갈색 테
  const bay = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, .95, 24, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ map: shopIn, side: THREE.DoubleSide })); g.add(at(bay, -.72, 1.12, F));
  [.62, 1.62].forEach((y) => { const rim = mesh(new THREE.CylinderGeometry(.68, .68, .1, 24, 1, false, -Math.PI / 2, Math.PI), BRN, { line: .015 }); g.add(at(rim, -.72, y, F)); });
  for (let k = 1; k < 5; k++) { const an = -Math.PI / 2 + k * Math.PI / 5; g.add(at(mesh(new THREE.BoxGeometry(.035, .95, .035), BRN, { line: 0 }), -.72 + Math.sin(an) * .63, 1.12, F + Math.cos(an) * .63)); }
  // 문 + 스테인드 둥근 창 + 놋쇠 손잡이
  g.add(at(mesh(new THREE.BoxGeometry(.66, 1.2, .08), 0x5A2E1E, { line: .02 }), .82, .6, F + .02)); const sg = canvasTex(128, 128, (c, w, h) => { const C = ['#E8505B', '#F2C230', '#3F8F6A', '#3F6FC4', '#F28CB1', '#F7F2EA']; for (let k = 0; k < 12; k++) { c.fillStyle = C[k % 6]; c.beginPath(); c.moveTo(64, 64); c.arc(64, 64, 62, k / 12 * TAU, (k + 1) / 12 * TAU); c.fill(); } c.strokeStyle = '#2B1A12'; c.lineWidth = 4; for (let k = 0; k < 12; k++) { c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(k / 12 * TAU) * 62, 64 + Math.sin(k / 12 * TAU) * 62); c.stroke(); } c.beginPath(); c.arc(64, 64, 20, 0, TAU); c.fillStyle = '#FFE6A8'; c.fill(); c.stroke(); });
  const sw = new THREE.Mesh(new THREE.CircleGeometry(.2, 24), new THREE.MeshBasicMaterial({ map: sg })); sw.position.set(.82, .86, F + .065); g.add(sw); g.add(at(mesh(new THREE.SphereGeometry(.04, 8, 6), 0xE2B84E, { line: 0 }), 1.04, .58, F + .08));
  // 반원 줄무늬 차양 (문 위)
  const aw = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .8, 16, 1, false, 0, Math.PI), new THREE.MeshToonMaterial({ map: stripeTex('#C8322E', '#FBF3E4', 8, true), gradientMap: grad, side: THREE.DoubleSide })); aw.rotation.set(0, 0, Math.PI / 2); aw.rotation.y = Math.PI / 2; aw.rotation.z = 0; aw.rotation.x = Math.PI / 2; aw.position.set(.82, 1.38, F + .4); aw.scale.set(1, 1, .9); g.add(aw);
  // 간판 · 난간 · 옥상
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.0, .42), new THREE.MeshBasicMaterial({ map: textTex('喫茶 PALLO', '#5A2E1E', '#F3D98A', 768, 160, 'Lexend', 84), transparent: true })); pl.position.set(-.35, 1.86, F + .02); g.add(pl);
  g.add(at(mesh(new THREE.BoxGeometry(W + .36, .26, D + .36), TER, { line: .03 }), 0, 2.15, 0)); for (let k = 0; k < 9; k++) g.add(at(mesh(new THREE.BoxGeometry(.1, .14, .06), 0xF1E2C4, { line: 0 }), -1.6 + k * .4, 2.14, F + .19));
  const cup = new THREE.Group(); cup.add(at(mesh(new THREE.CylinderGeometry(.72, .62, .1, 28), 0xFBF6EA, { line: .02 }), 0, .05, 0)); cup.add(at(mesh(new THREE.CylinderGeometry(.46, .34, .62, 28), 0xFBF6EA, { line: .03 }), 0, .41, 0)); cup.add(at(mesh(new THREE.CylinderGeometry(.465, .44, .1, 28), 0xC8322E, { line: 0 }), 0, .55, 0));
  cup.add(at(flat(new THREE.CircleGeometry(.42, 28), 0x6B3A26, 1), 0, .73, 0)); const hd = mesh(new THREE.TorusGeometry(.18, .055, 8, 16), 0xFBF6EA, { line: .015 }); hd.position.set(.5, .42, 0); cup.add(hd);
  const st = [0, 1, 2].map((k) => { const p = mesh(new THREE.SphereGeometry(.13, 12, 10), 0xFFFFFF, { line: .015, cast: false }); p.material.transparent = true; cup.add(p); return p; }); cup.rotation.y = -.3; g.add(at(cup, .35, 2.28, -.2));
  S.ticks.push((t) => st.forEach((p, k) => { const q = (t * .35 + k / 3) % 1; p.position.set(Math.sin(t * 1.3 + k * 2) * .12, .85 + q * 1.0, 0); p.scale.setScalar(.6 + q * 1.1); p.material.opacity = (1 - q) * .85; }));
  // 빨간 세로 네온 (오른쪽 모서리) · 화분
  const ne = new THREE.Mesh(new THREE.PlaneGeometry(.34, 1.0), new THREE.MeshBasicMaterial({ map: tateTex('喫茶', '#C8322E', '#FFF2D8'), side: THREE.DoubleSide })); ne.rotation.y = Math.PI / 2; ne.position.set(W / 2 + .3, 1.35, F - .2); g.add(ne); g.add(at(mesh(new THREE.BoxGeometry(.3, .05, .05), 0x2B2B2E, { line: 0 }), W / 2 + .15, 1.88, F - .2)); g.add(at(halo(0xFF6A4A, 1.1, .3), W / 2 + .32, 1.35, F - .2));
  [-1.45, .2].forEach((px) => { g.add(at(mesh(new THREE.CylinderGeometry(.13, .1, .24, 12), 0xC8704A, { line: .015 }), px, .12, F + .3)); g.add(at(mesh(new THREE.SphereGeometry(.2, 12, 10), 0x5DAA5E, { line: .015 }), px, .4, F + .3)); });
  return g; }

// ================= 3. 카페 · 라테 바다 · 케이크 섬 =================
BUILD.cafe = (EL, SC) => { const ja = JA;
  // 뒤 배경: 멜버른 야라 강변 (cafeRiver)
  const S = stage(EL, { half: 8.8, pos: CAM, target: new THREE.Vector3(-1.0, 6.81, -1.4), bg: bgTex('#F3A27A', '#FCE6C8', (g, W, H) => { const gl = g.createRadialGradient(W * .7, H * .35, 10, W * .7, H * .35, W * .6); gl.addColorStop(0, 'rgba(255,236,170,.9)'); gl.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = gl; g.fillRect(0, 0, W, H); }), az: [.2, 1.2] }), sc = S.sc;
  cafeRiver(S); if (ja) jaLight(S, { warm: 0xFFC890, k: .18, hemi: 1.0 });
  // 라테 잔 받침 + 라테
  const cup = at(mesh(new THREE.CylinderGeometry(7.6, 7.0, 1.2, 72), ja ? 0xD2C6B4 : 0xffffff, { line: .07 }), 0, -.6, 0); cup.userData.bg = 1; sc.add(cup);
  const lat = at(flat(new THREE.CircleGeometry(7.1, 72), 0xC99A6E, 1), 0, .01, 0); lat.userData.bg = 1; sc.add(lat);
  const ring = at(flat(new THREE.RingGeometry(5.6, 7.1, 72), 0xE2BE97, 1), 0, .02, 0); ring.userData.bg = 1; sc.add(ring);
  // 라테 아트 하트
  const hs = new THREE.Shape(); hs.moveTo(0, -1); hs.bezierCurveTo(-1.6, 0, -1.4, 1.3, 0, .6); hs.bezierCurveTo(1.4, 1.3, 1.6, 0, 0, -1);
  const heart = at(flat(new THREE.ShapeGeometry(hs), 0xFFF6E6, 1), 5.1, .03, 4.6); heart.rotation.z = .7; heart.scale.setScalar(.55); heart.userData.bg = 1; sc.add(heart);
  // 케이크 섬: 물결 가장자리 시트 + 크림
  layer(sc, SHAPES.scallop, 6.1, 1.0, 0, 0xE8B77E); layer(sc, SHAPES.scallop, 5.95, .32, 1.0, ja ? 0xD6C09C : 0xFFF6E6, { bevel: .28 });
  const TOP = 1.55;
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, x = Math.cos(a) * 5.75, z = -Math.sin(a) * 5.75; if (a > 4.9 && a < 6.0) continue; const s = at(mesh(new THREE.SphereGeometry(.26, 16, 12), i % 2 ? 0xE9536A : (ja ? 0xDCCCB0 : 0xFFFFFF), { line: .03 }), x, TOP - .05, z); s.scale.y = .8; sc.add(s); }
  const info = stops(S, [[-2.69, 3.62], [-.07, 4.53], [-.49, 1.74], [2.47, 2.89], [1.92, -.06], [4.49, .63], [3.99, -2.1], [2.01, -3.96]], TOP, SC, 0xE8C9A6, [.7, -1.6]);   // 퀘스트 8개: 왼쪽 → 오른쪽 지그재그 (카메라가 낮아 앞뒤가 납작해서, 정류장마다 가로 자리를 달리해요)
  // 카페 건물: CAFÉ PALLO
  const cf = new THREE.Group(), GRN = 0x1F5A4A, CRM = 0xFFF4DE;
  const brick = canvasTex(256, 128, (g, W, H) => { g.fillStyle = '#B8644A'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,230,210,.55)'; for (let y = 0; y < H; y += 16) { g.fillRect(0, y, W, 2); for (let x = (y / 16 % 2) * 16; x < W; x += 32) g.fillRect(x, y, 2, 16); } for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(90,30,20,${rnd() * .2})`; g.fillRect(rnd() * W, rnd() * H, 14, 6); } });
  const shopIn = canvasTex(512, 256, (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#FFD996'); gr.addColorStop(1, '#F2A85C'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#7A4A2C'; g.fillRect(0, H * .62, W, H * .38); g.fillStyle = '#5C3620'; g.fillRect(0, H * .6, W, 10);   // 카운터
    g.fillStyle = '#2B2B2E'; g.fillRect(W * .58, H * .08, W * .3, H * .3); g.fillStyle = '#F3E8D2'; g.font = '700 22px Lexend, sans-serif'; (ja ? ['お品書き', '抹茶ラテ 500', 'ほうじ茶 450', 'あんみつ 600'] : ['MENU', 'Latte  5.0', 'Flat W  4.8', 'Mocha  5.5']).forEach((t2, k) => g.fillText(t2, W * .6, H * (.15 + k * .07)));   // 메뉴판
    [.12, .3, .46].forEach((x) => { g.strokeStyle = '#3A2A20'; g.lineWidth = 3; g.beginPath(); g.moveTo(W * x, 0); g.lineTo(W * x, H * .2); g.stroke(); g.fillStyle = '#FFF3C4'; g.beginPath(); g.arc(W * x, H * .24, 14, 0, 7); g.fill(); });   // 펜던트 조명
    [[.1, '#E9536A'], [.22, '#FFFFFF'], [.34, '#3F5BA9']].forEach(([x, c]) => { g.fillStyle = c; g.fillRect(W * x, H * .48, 26, 30); });   // 컵 · 병
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.moveTo(W * .05, 0); g.lineTo(W * .22, 0); g.lineTo(W * .06, H); g.lineTo(0, H); g.fill(); });
  // 아래 벽돌 · 위 크림 벽 · 몰딩
  const wB = 3.2, wD = 2.0;
  cf.add(at(faceBox(wB, .5, wD, { map: brick }, { color: 0xB8644A }), 0, .25, 0));
  cf.add(at(mesh(new THREE.BoxGeometry(wB, 1.5, wD), CRM, { line: .04 }), 0, 1.25, 0));
  cf.add(at(mesh(new THREE.BoxGeometry(wB + .1, .08, wD + .1), GRN, { line: .02 }), 0, .52, 0));
  // 지붕: 처마 + 난간 + 굴뚝(김)
  cf.add(at(mesh(new THREE.BoxGeometry(wB + .3, .16, wD + .3), GRN, { line: .03 }), 0, 2.06, 0));
  cf.add(at(mesh(new THREE.BoxGeometry(wB + .1, .26, .08), CRM, { line: .02 }), 0, 2.27, wD / 2 + .05));
  cf.add(at(mesh(new THREE.BoxGeometry(.32, .62, .32), 0xB8644A, { line: .02 }), -1.05, 2.4, -.4));
  const cfSteam = []; for (let k = 0; k < 3; k++) { const p = sph(.12, 0xFFFFFF, 0); p.material.transparent = true; cf.add(p); cfSteam.push(p); }
  // 쇼윈도 2개 (초록 틀) + 가운데 초록 문
  [-.95, .95].forEach((wx) => { cf.add(at(mesh(new THREE.BoxGeometry(1.0, .96, .06), GRN, { line: .02 }), wx, 1.12, wD / 2 + .01)); const gl = new THREE.Mesh(new THREE.PlaneGeometry(.86, .82), new THREE.MeshBasicMaterial({ map: shopIn })); gl.position.set(wx, 1.12, wD / 2 + .05); cf.add(gl);
    cf.add(at(mesh(new THREE.BoxGeometry(.04, .82, .03), GRN, { line: 0 }), wx, 1.12, wD / 2 + .06));
    // 꽃상자
    cf.add(at(mesh(new THREE.BoxGeometry(1.0, .16, .22), 0x8A5A36, { line: .02 }), wx, .6, wD / 2 + .14)); for (let k = 0; k < 7; k++) cf.add(at(sph(.065, [0xE8505B, 0xFFE200, 0xF28CB1, 0xFFFFFF][k % 4], .01), wx - .42 + k * .14, .72, wD / 2 + .16)); });
  cf.add(at(mesh(new THREE.BoxGeometry(.56, 1.12, .06), GRN, { line: .02 }), 0, .56, wD / 2 + .02));
  const dg = new THREE.Mesh(new THREE.PlaneGeometry(.36, .5), new THREE.MeshBasicMaterial({ map: shopIn })); dg.position.set(0, .74, wD / 2 + .06); cf.add(dg);
  cf.add(at(sph(.035, 0xE2B84E, .005), .2, .56, wD / 2 + .07));
  // 물결 차양 (청록 · 흰 줄 · 끝이 둥근 물결)
  for (let i = 0; i < 8; i++) { const AWN = ja ? 0x2B3F7A : 0x138A9E, a = mesh(new THREE.BoxGeometry(.4, .06, .7), i % 2 ? 0xFFFFFF : AWN, { line: .015 }); a.position.set(-1.4 + i * .4, 1.74, wD / 2 + .3); a.rotation.x = .5; cf.add(a);
    const sc2 = mesh(new THREE.CylinderGeometry(.2, .2, .05, 16, 1, false, 0, Math.PI), i % 2 ? 0xFFFFFF : AWN, { line: .012 }); sc2.rotation.set(Math.PI / 2, 0, 0); sc2.position.set(-1.4 + i * .4, 1.56, wD / 2 + .62); cf.add(sc2); }
  // 전구 줄 (차양 아래)
  for (let k = 0; k < 13; k++) { const u = k / 12, b = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFFE7A0 })); b.position.set(-1.5 + u * 3.0, 1.5 - Math.sin(u * Math.PI) * .12, wD / 2 + .66); cf.add(b); }
  // 간판: CAFÉ PALLO (초록 바탕 · 금색 글씨 · 컵 아이콘)
  const signT = canvasTex(1024, 256, () => {}); const drawSign = () => { const c = signT.image, g = c.getContext('2d'), W = gg0(c).width, H = gg0(c).height; g.clearRect(0, 0, W, H); g.fillStyle = '#1F5A4A'; g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 40); g.fill(); g.lineWidth = 10; g.strokeStyle = '#E2B84E'; g.stroke();
    g.fillStyle = '#F3D98A'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = ja ? '900 104px Lexend, sans-serif' : '400 118px "DM Serif Display", Georgia, serif'; g.fillText(ja ? '喫茶 PALLO' : 'CAFÉ PALLO', W / 2, H * .54); signT.needsUpdate = true; };
  drawSign(); whenFont('118px "DM Serif Display"', drawSign);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .65), new THREE.MeshBasicMaterial({ map: signT, transparent: true })); sign.position.set(0, 2.0, wD / 2 + .17); cf.add(sign);
  // 옆 돌출 간판 (동그란 컵)
  const blade = new THREE.Group(); blade.add(at(mesh(new THREE.BoxGeometry(.5, .04, .04), 0x2B2B2E, { line: 0 }), .25, 0, 0)); const bd = new THREE.Mesh(new THREE.CircleGeometry(.26, 24), new THREE.MeshBasicMaterial({ map: textTex('P', '#FFE200', '#1E1A2B', 160, 160, 'Lexend', 110) })); bd.position.set(.45, -.3, 0); bd.rotation.y = Math.PI / 2; blade.add(bd); blade.position.set(wB / 2, 1.6, wD / 2 - .2); cf.add(blade);
  // 화분 · 칠판 입간판
  [-.45, .45].forEach((px) => { cf.add(at(mesh(new THREE.CylinderGeometry(.13, .1, .24, 12), 0xC8704A, { line: .015 }), px, .12, wD / 2 + .3)); cf.add(at(sph(.2, 0x5DAA5E), px, .4, wD / 2 + .3)); });
  const cb = new THREE.Group(); [-1, 1].forEach((k) => { const p = mesh(new THREE.BoxGeometry(.44, .6, .04), 0x2B2B2E, { line: .015 }); p.rotation.x = k * .22; p.position.z = k * .07; cb.add(p); }); const cbt = new THREE.Mesh(new THREE.PlaneGeometry(.36, .5), new THREE.MeshBasicMaterial({ map: canvasTex(128, 176, (g, W, H) => { g.fillStyle = '#2B2B2E'; g.fillRect(0, 0, W, H); g.fillStyle = '#F3E8D2'; g.font = '700 20px Lexend'; g.textAlign = 'center'; g.fillText(ja ? '本日' : 'TODAY', W / 2, 40); g.font = '600 16px Lexend'; g.fillText(ja ? '抹茶ラテ' : 'Flat white', W / 2, 80); g.fillText(ja ? 'ほうじ茶' : 'Oat latte', W / 2, 106); g.fillStyle = '#FFE200'; g.fillText('♥ PALLO', W / 2, 146); }) })); cbt.position.set(0, 0, .1); cbt.rotation.x = -.22; cb.add(cbt); cb.position.set(1.05, .3, wD / 2 + .7); cb.rotation.y = -.3; cf.add(cb);
  S.ticks.push((t) => cfSteam.forEach((p, k) => { const q = (t * .3 + k / 3) % 1; p.position.set(-1.05 + Math.sin(t + k) * .06, 2.75 + q * .9, -.4); p.scale.setScalar(.6 + q * 1.3); p.material.opacity = (1 - q) * .7; }));
  const shopB = ja ? jaKissa(S, shopIn) : cf; shopB.rotation.y = .45; sc.add(at(shopB, .25, TOP, -3.0));   // 정면 · 간판이 카메라 쪽을 보게
  const para = (x, z, c) => { const g = new THREE.Group(); g.add(at(mesh(new THREE.CylinderGeometry(.04, .04, 1.4, 8), 0xffffff, { line: .02 }), 0, .7, 0)); g.add(at(mesh(new THREE.ConeGeometry(.9, .45, 10), c, { line: .03 }), 0, 1.5, 0)); g.add(at(mesh(new THREE.CylinderGeometry(.42, .42, .06, 20), 0xffffff, { line: .02 }), 0, .55, 0));
    [-.65, .65].forEach((k) => g.add(at(mesh(new THREE.BoxGeometry(.3, .35, .3), 0xFFF7E6, { line: .02 }), k, .18, 0))); return at(g, x, TOP, z); };
  sc.add(para(-2.8, -.6, ja ? 0xC8322E : 0xE9789B)); sc.add(para(-2.2, -3.6, ja ? 0xD8452F : 0xFFE200));
  if (ja) [-1.62, 1.62].forEach((x) => cf.add(at(chochin(true), x, 1.45, wD / 2 + .22)));
  // 큰 커피잔
  const mug = new THREE.Group(); mug.add(at(mesh(new THREE.CylinderGeometry(.75, .62, 1.2, 28), 0xffffff), 0, .6, 0)); mug.add(at(flat(new THREE.CircleGeometry(.66, 28), 0x7A4A2C, 1), 0, 1.15, 0));
  const hd = mesh(new THREE.TorusGeometry(.32, .09, 10, 20), 0xffffff, { line: .02 }); hd.position.set(.8, .65, 0); mug.add(hd); sc.add(at(mug, -4.0, TOP, -3.25));
  const steam = [0, 1].map((i) => { const s = at(mesh(new THREE.SphereGeometry(.16, 12, 10), 0xffffff, { line: .02, cast: false }), -3.2 + (i ? .2 : -.15), TOP + 1.5, -2.6); sc.add(s); return s; });
  S.ticks.push((t) => steam.forEach((s, i) => { const k = (t * .6 + i * .5) % 1; s.position.y = TOP + 1.4 + k * 1.2; s.scale.setScalar(1 - k * .6); }));
  [[-4.6, -1.0]].forEach(([x, z]) => sc.add(ja ? momiji(x, z, TOP, .8) : tree(x, z, TOP, .75, 0x8FCB7E)));
  if (ja) applyMood(S, MOOD.day, 60, 140); else applyMood(S, MOOD[2], 34, 62);
  return S;
};

// ===== 일본어 캠퍼스 본관 시안 (2026-11-30): 1 목조 교사 · 2 천수각 · 3 신사 회랑 + 오층탑 · 4 나무 루버 현대 건물 =====
/** 본관 모양 (기본 5 = 도쿄대 야스다 강당 참고 · 1~4 는 앞 시안: 목조 교사 · 천수각 · 신사 + 오층탑 · 나무 루버) */
const CAMPUS_V = () => { const v = +(globalThis.__campusV || 0); return v >= 1 && v <= 5 ? v : 5; };
/** 만화 질감 판 (앞면 그림 · 창 불빛) */
const tface = (w, h, face) => { const { roughness, ...f } = face; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshToonMaterial({ gradientMap: grad, ...f })); };
const tmap = (m, map) => { m.material.map = map; m.material.color.setHex(0xffffff); m.material.needsUpdate = true; return m; };
const hipT = (w, d, h, c, top = .01) => { const geo = new THREE.CylinderGeometry(top, 1, 1, 4, 1, false, Math.PI / 4).toNonIndexed(); geo.computeVertexNormals(); const m = mesh(geo, c, { line: .03 }); m.scale.set(w / 2 / .7071, h, d / 2 / .7071); return m; };
const clockFace = (r) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: 0xFBF6EA }))); const rim = new THREE.Mesh(new THREE.RingGeometry(r, r * 1.16, 32), new THREE.MeshBasicMaterial({ color: 0xC9A24A })); rim.position.z = .002; g.add(rim);
  for (let k = 0; k < 12; k++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(r * .06, r * .18, .004), new THREE.MeshBasicMaterial({ color: INK })); tk.position.set(Math.sin(k / 12 * TAU) * r * .8, Math.cos(k / 12 * TAU) * r * .8, .004); tk.rotation.z = -k / 12 * TAU; g.add(tk); }
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(r * .1, r * .6, .005), new THREE.MeshBasicMaterial({ color: INK })); h1.geometry.translate(0, r * .26, 0); h1.position.z = .006; h1.rotation.z = -.9; g.add(h1); const h2 = new THREE.Mesh(new THREE.BoxGeometry(r * .1, r * .85, .005), new THREE.MeshBasicMaterial({ color: INK })); h2.geometry.translate(0, r * .38, 0); h2.position.z = .007; h2.rotation.z = 2.1; g.add(h2); return g; };
const stoneTex = () => canvasTex(256, 128, (g, W, H) => { g.fillStyle = '#8E877C'; g.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 21) for (let x = (y / 21 % 2) * 18; x < W + 36; x += 36) { g.fillStyle = `hsl(35, 7%, ${58 + rnd() * 14}%)`; g.beginPath(); g.roundRect(x - 17, y + 1, 34, 19, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x - 13, y + 3, 22, 3); } }, 4, 1);
function jaSchool(v, plaque, S) { const g = new THREE.Group(), ROOF = 0x4C525C, INKW = 0x3A2A20;
  if (v === 5) { // 도쿄대 야스다 강당 참고: 갈색 타일 벽돌 · 가운데 높은 탑 + 3층 높이 뾰족 아치 현관 · 세로 기둥 줄 · 꼭대기 시계 · 양옆 낮은 날개동
    const brick = (c, W, H) => { c.fillStyle = '#8E4E38'; c.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 6) for (let x = (y / 6 % 2) * 7; x < W; x += 14) { c.fillStyle = `rgba(${rnd() > .5 ? '40,16,8' : '190,120,90'},${rnd() * .22})`; c.fillRect(x, y, 13, 5); } };
    const pilasters = (c, W, x0, x1, y0, y1, n) => { for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n; c.fillStyle = '#7A4030'; c.fillRect(x - 5, y0, 10, y1 - y0); c.fillStyle = 'rgba(255,220,190,.18)'; c.fillRect(x - 5, y0, 3, y1 - y0); } };
    const tower = jaFace((c, W, H, win) => { brick(c, W, H); c.fillStyle = '#D9C9AE'; c.fillRect(0, 0, W, 22); c.fillRect(0, H * .3 - 6, W, 10);
      // 큰 뾰족 아치 (아래 55%)
      const ay = H * .45, ah = H - ay; c.fillStyle = '#6A3424'; c.beginPath(); c.moveTo(W * .14, H); c.lineTo(W * .14, ay + ah * .3); c.quadraticCurveTo(W * .14, ay, W * .5, ay - 10); c.quadraticCurveTo(W * .86, ay, W * .86, ay + ah * .3); c.lineTo(W * .86, H); c.fill();
      win('shop', W * .22, ay + ah * .3, W * .56, ah * .7 - 8); c.fillStyle = '#3A2A24'; for (let k = 1; k < 6; k++) c.fillRect(W * .22 + W * .56 * k / 6 - 2, ay + ah * .3, 4, ah * .7); for (let k = 1; k < 4; k++) c.fillRect(W * .22, ay + ah * .3 + (ah * .7) * k / 4, W * .56, 3);
      c.fillStyle = '#3A2A24'; c.beginPath(); c.moveTo(W * .22, ay + ah * .3); c.quadraticCurveTo(W * .22, ay + 14, W * .5, ay + 6); c.quadraticCurveTo(W * .78, ay + 14, W * .78, ay + ah * .3); c.fill(); win('sash', W * .3, ay + 30, W * .4, ah * .3 - 40);
      // 위: 세로 기둥 사이 좁고 긴 창
      pilasters(c, W, W * .1, W * .9, H * .3 + 4, ay - 14, 5); for (let k = 0; k < 5; k++) { const x = W * .1 + W * .8 * (k + .5) / 5; win('sash', x - 9, H * .33, 18, ay - H * .33 - 26); }
      shade(c, 22, 16, W, .4); }, 256, 768, .55);
    const wingF = jaFace((c, W, H, win) => { brick(c, W, H); c.fillStyle = '#D9C9AE'; c.fillRect(0, 0, W, 16); c.fillRect(0, H - 22, W, 22); pilasters(c, W, 10, W - 10, 18, H - 22, 6);
      for (let k = 0; k < 6; k++) { const x = 10 + (W - 20) * (k + .5) / 6, w = (W - 20) / 6 - 22; c.fillStyle = '#6A3424'; c.beginPath(); c.moveTo(x - w / 2 - 3, H - 30); c.lineTo(x - w / 2 - 3, 40); c.quadraticCurveTo(x, 22, x + w / 2 + 3, 40); c.lineTo(x + w / 2 + 3, H - 30); c.fill(); win('sash', x - w / 2, 44, w, H - 78); } shade(c, 16, 14, W, .4); }, 512, 256, .5);
    const BRK = 0x8E4E38, STN = 0xD9C9AE;
    g.add(at(mesh(new THREE.BoxGeometry(1.25, 3.4, 1.25), BRK), 0, 1.7, 0)); g.add(at(tface(1.25, 3.4, tower), 0, 1.7, .627));
    const ts = tface(1.25, 3.4, tower); ts.rotation.y = Math.PI / 2; g.add(at(ts, .627, 1.7, 0));
    g.add(at(mesh(new THREE.BoxGeometry(1.4, .16, 1.4), STN, { line: .02 }), 0, 3.46, 0)); g.add(at(mesh(new THREE.BoxGeometry(.95, .3, .95), BRK), 0, 3.68, 0)); g.add(at(mesh(new THREE.BoxGeometry(1.05, .1, 1.05), STN, { line: .02 }), 0, 3.86, 0));
    [-1, 1].forEach((a) => [-1, 1].forEach((b) => g.add(at(mesh(new THREE.BoxGeometry(.14, .42, .14), STN, { line: .015 }), a * .58, 3.68, b * .58))));
    const ck = clockFace(.2); ck.position.set(0, 3.0, .64); g.add(ck);
    [-1, 1].forEach((k) => { const wg = new THREE.Group(); wg.add(at(mesh(new THREE.BoxGeometry(1.55, 1.5, 1.05), BRK), 0, .75, 0)); wg.add(at(tface(1.55, 1.5, wingF), 0, .75, .527)); wg.add(at(mesh(new THREE.BoxGeometry(1.65, .1, 1.15), STN, { line: .02 }), 0, 1.53, 0));
      if (k > 0) { const sp = tface(1.05, 1.5, wingF); sp.rotation.y = Math.PI / 2; wg.add(at(sp, .777, .75, 0)); } wg.rotation.y = -k * .18; g.add(at(wg, k * 1.38, 0, -.15 + 0)); });
    [0, 1, 2].forEach((k) => g.add(at(mesh(new THREE.BoxGeometry(1.6 - k * .14, .07, .5 - k * .1), 0xC9C2B4, { line: .015 }), 0, .035 + k * .07, .85 - k * .06)));
    g.add(at(mesh(new THREE.BoxGeometry(1.5, .3, .12), 0x8E877C, { line: .02 }), 1.9, .15, 1.0)); const pq = new THREE.Mesh(new THREE.PlaneGeometry(1.36, .24), new THREE.MeshBasicMaterial({ map: plaque(1.36, .24, 'パルロ大学') })); pq.position.set(1.9, .17, 1.065); g.add(pq);
    return g; }
  if (v === 1) { // 목조 교사: 크림색 비늘판 2층 · 흰 창틀 창 두 줄 · 기와 우진각 · 가운데 현관 박공 + 시계 · 지붕 위 작은 종탑
    const fr = jaFace((c, W, H, win) => { c.fillStyle = '#ECE3C8'; c.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 10) { c.fillStyle = 'rgba(120,100,70,.22)'; c.fillRect(0, y, W, 2); } c.fillStyle = '#6B5444'; c.fillRect(0, H - 22, W, 22); c.fillRect(0, H / 2 - 5, W, 10);
      for (let k = 0; k < 9; k++) { if (k === 4) continue; const x = 14 + k * (W - 28) / 9 + 6, w = (W - 28) / 9 - 12; [[22, H / 2 - 40], [H / 2 + 18, H / 2 - 52]].forEach(([y, h]) => { c.fillStyle = '#FBF8F0'; c.fillRect(x - 5, y - 5, w + 10, h + 10); win('sash', x, y, w, h); }); } shade(c, 0, 18, W, .5); }, 1024, 256, .5);
    g.add(at(mesh(new THREE.BoxGeometry(4.4, 1.9, 1.3), 0xECE3C8), 0, .95, 0)); g.add(at(tface(4.4, 1.9, fr), 0, .95, .652));
    const sd = jaFace((c, W, H, win) => { c.fillStyle = '#E2D8BC'; c.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 10) { c.fillStyle = 'rgba(120,100,70,.22)'; c.fillRect(0, y, W, 2); } c.fillStyle = '#6B5444'; c.fillRect(0, H - 22, W, 22); c.fillRect(0, H / 2 - 5, W, 10); [[W * .3, 22], [W * .3, H / 2 + 18]].forEach(([x, y]) => { c.fillStyle = '#FBF8F0'; c.fillRect(x - 5, y - 5, W * .4 + 10, H / 2 - 42); win('sash', x, y, W * .4, H / 2 - 52); }); }, 256, 256, .4);
    const sp = tface(1.3, 1.9, sd); sp.rotation.y = Math.PI / 2; g.add(at(sp, 2.202, .95, 0));
    const rf = hipT(4.9, 1.8, .85, ROOF); tmap(rf, kawaraTex(6, 1)); g.add(at(rf, 0, 1.9 + .42, 0)); g.add(at(mesh(new THREE.BoxGeometry(4.6, .08, 1.5), INKW, { line: .02 }), 0, 1.92, 0));
    // 현관 (앞으로 나온 박공)
    const en = new THREE.Group(); en.add(at(mesh(new THREE.BoxGeometry(1.1, 1.5, .7), 0xECE3C8), 0, .75, 0));
    const dr = jaFace((c, W, H, win) => { c.fillStyle = '#ECE3C8'; c.fillRect(0, 0, W, H); c.fillStyle = '#6B5444'; c.fillRect(W * .18, H * .28, W * .64, H * .72); win('sash', W * .24, H * .34, W * .52, H * .62); }, 256, 256, .7); en.add(at(tface(1.1, 1.5, dr), 0, .75, .352));
    const tri = new THREE.Shape(); tri.moveTo(-.75, 0); tri.lineTo(.75, 0); tri.lineTo(0, .62); tri.lineTo(-.75, 0); const tg = mesh(new THREE.ExtrudeGeometry(tri, { depth: .9, bevelEnabled: false }), 0xF4EEDC, { line: .025 }); tg.position.set(0, 1.5, -.5); en.add(tg);
    [-1, 1].forEach((k) => { const r = mesh(new THREE.BoxGeometry(.06, 1.02, 1.05), ROOF, { line: .02 }); r.position.set(k * .38, 1.83, -.05); r.rotation.z = k * .9; tmap(r, kawaraTex(1, 2)); en.add(r); });
    const ck = clockFace(.2); ck.position.set(0, 1.74, .41); en.add(ck); const pq = new THREE.Mesh(new THREE.PlaneGeometry(.9, .2), new THREE.MeshBasicMaterial({ map: plaque(.9, .2, 'パルロ大学') })); pq.position.set(0, 1.36, .356); en.add(pq);
    g.add(at(en, 0, 0, .95)); [0, 1].forEach((k) => g.add(at(mesh(new THREE.BoxGeometry(1.2 - k * .14, .07, .3), 0xC9C2B4, { line: .015 }), 0, .035 + k * .07, 1.45 - k * .08)));
    const bt = new THREE.Group(); bt.add(at(mesh(new THREE.BoxGeometry(.36, .36, .36), 0xF4EEDC, { line: .02 }), 0, .18, 0)); bt.add(at(hipT(.6, .6, .32, ROOF), 0, .52, 0)); bt.add(at(mesh(new THREE.SphereGeometry(.08, 10, 8), 0xD9B45A, { line: .01 }), 0, .2, .19)); g.add(at(bt, 0, 2.62, 0));
    return g; }
  if (v === 2) { // 천수각: 돌 성벽(이시가키) 위 흰 회벽 3층 · 층마다 처마 · 앞 지도리 박공 · 금 샤치 · 맨 위 시계
    const base = mesh(new THREE.CylinderGeometry(1, 1.14, 1, 4, 1, false, Math.PI / 4).toNonIndexed(), 0xA49C8E, { line: .04 }); base.geometry.computeVertexNormals(); base.scale.set(3.7 / 2 / .7071, .75, 1.7 / 2 / .7071); tmap(base, stoneTex()); g.add(at(base, 0, .375, 0));
    const tierFace = (n) => jaFace((c, W, H, win) => { c.fillStyle = '#F4F0E6'; c.fillRect(0, 0, W, H); c.fillStyle = '#26272B'; c.fillRect(0, H * .66, W, H * .34); for (let x = 0; x < W; x += 14) { c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(x, H * .66, 2, H * .34); }
      for (let k = 0; k < n; k++) { const w = W / n * .42, x = (k + .5) * W / n - w / 2; c.fillStyle = '#26272B'; c.fillRect(x - 5, H * .16 - 5, w + 10, H * .4 + 10); win('koshi', x, H * .16, w, H * .4); } shade(c, 0, H * .14, W, .5); }, 512, 128, .45);
    const tiers = [[3.4, .95, 1.4, 5], [2.4, .8, 1.1, 4], [1.5, .7, .9, 2]]; let y = .75;
    tiers.forEach(([w, h, d, n], k) => { g.add(at(mesh(new THREE.BoxGeometry(w, h, d), 0xF4F0E6), 0, y + h / 2, 0)); g.add(at(tface(w, h, tierFace(n)), 0, y + h / 2, d / 2 + .002));
      const sf = tierFace(Math.max(1, n - 3)), sp = tface(d, h, sf); sp.rotation.y = Math.PI / 2; g.add(at(sp, w / 2 + .002, y + h / 2, 0)); y += h;
      if (k < 2) { const sk = hipT(w + .9, d + .9, .34, ROOF, .7071 * .72); tmap(sk, kawaraTex(5, 1)); g.add(at(sk, 0, y + .1, 0));
        const tri = new THREE.Shape(); tri.moveTo(-.5, 0); tri.lineTo(.5, 0); tri.lineTo(0, .42); tri.lineTo(-.5, 0); const hf = mesh(new THREE.ExtrudeGeometry(tri, { depth: .5, bevelEnabled: false }), 0xF4F0E6, { line: .02 }); hf.position.set(0, y + .12, d / 2 - .05); g.add(hf);
        [-1, 1].forEach((q) => { const r = mesh(new THREE.BoxGeometry(.05, .72, .66), ROOF, { line: .015 }); r.position.set(q * .27, y + .38, d / 2 + .2); r.rotation.z = q * .87; g.add(r); }); y += .3; } });
    const top = hipT(2.3, 1.6, .65, ROOF); tmap(top, kawaraTex(3, 1)); g.add(at(top, 0, y + .32, 0)); g.add(at(mesh(new THREE.BoxGeometry(.9, .14, .14), 0x2E3036, { line: .015 }), 0, y + .66, 0));
    [-1, 1].forEach((k) => { const sh = mesh(new THREE.ConeGeometry(.1, .34, 6), 0xE2B84E, { line: .015 }); sh.position.set(k * .48, y + .86, 0); sh.rotation.z = k * .4; g.add(sh); });
    const ck = clockFace(.2); ck.position.set(0, .75 + .95 + .3 + .8 + .3 + .38, .455); g.add(ck);
    const pq = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .26), new THREE.MeshBasicMaterial({ map: plaque(1.2, .26, 'パルロ大学') })); pq.position.set(0, .4, 1.06); pq.rotation.x = -.15; g.add(pq);
    return g; }
  if (v === 3) { // 신사 회랑 강당 (주홍 기둥 · 흰 벽 · 초록 동기와 팔작지붕) + 옆 오층탑 (시계)
    const RED = 0xC8402E, GRN = 0x4E8C7A, h = new THREE.Group();
    h.add(at(mesh(new THREE.BoxGeometry(3.1, .22, 1.9), 0xC9C2B4, { line: .02 }), 0, .11, 0));
    const fr = jaFace((c, W, H, win) => { c.fillStyle = '#F4F0E6'; c.fillRect(0, 0, W, H); c.fillStyle = '#C8402E'; for (let k = 0; k <= 6; k++) c.fillRect(k * (W - 18) / 6, 0, 18, H); c.fillRect(0, 0, W, 16); c.fillRect(0, H * .55, W, 12);
      for (let k = 0; k < 6; k++) { const x = k * (W - 18) / 6 + 30, w = (W - 18) / 6 - 42; win('koshi', x, 30, w, H * .55 - 40); } }, 512, 192, .5);
    h.add(at(mesh(new THREE.BoxGeometry(2.6, 1.1, 1.1), 0xF4F0E6), 0, .77, -.1)); h.add(at(tface(2.6, 1.1, fr), 0, .77, .452));
    for (let k = 0; k < 6; k++) h.add(at(mesh(new THREE.CylinderGeometry(.06, .065, 1.15, 10), RED, { line: .02 }), -1.4 + k * .56, .8, .78)); h.add(at(mesh(new THREE.BoxGeometry(3.0, .12, .14), RED, { line: .02 }), 0, 1.38, .78)); h.add(at(mesh(new THREE.BoxGeometry(3.0, .08, .1), 0xE2B84E, { line: .01 }), 0, 1.3, .8));
    const low = hipT(3.7, 2.3, .55, GRN, .7071 * .55); g.add(h); h.add(at(low, 0, 1.6, .05)); const tri = new THREE.Shape(); tri.moveTo(-.55, 0); tri.lineTo(.55, 0); tri.lineTo(0, .5); tri.lineTo(-.55, 0); const gb = mesh(new THREE.ExtrudeGeometry(tri, { depth: 1.7, bevelEnabled: false }), 0xF4F0E6, { line: .02 }); gb.rotation.y = Math.PI / 2; gb.position.set(-.85, 1.86, .05); h.add(gb);
    [-1, 1].forEach((k) => { const r = mesh(new THREE.BoxGeometry(1.9, .07, .8), GRN, { line: .02 }); r.position.set(0, 2.08, .05 + k * .3); r.rotation.x = k * .75; h.add(r); }); h.add(at(mesh(new THREE.BoxGeometry(2.0, .12, .12), 0x2E3036, { line: .015 }), 0, 2.36, .05)); [-1, 1].forEach((k) => h.add(at(mesh(new THREE.ConeGeometry(.08, .26, 6), 0xE2B84E, { line: .01 }), k * 1.0, 2.5, .05)));
    const pq = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .22), new THREE.MeshBasicMaterial({ map: plaque(1.0, .22, 'パルロ大学') })); pq.position.set(0, 1.18, .86); h.add(pq); h.position.x = -.6;
    const pg = new THREE.Group(); let y = 0; for (let i = 0; i < 5; i++) { const w = .78 - i * .09, hh = .42; pg.add(at(mesh(new THREE.BoxGeometry(w * .7, hh, w * .7), RED), 0, y + hh / 2, 0)); y += hh; const rf = hipT(w * 1.35, w * 1.35, .18, 0x3E434C, .7071 * .6); pg.add(at(rf, 0, y + .06, 0)); y += .16; if (i === 2) { const ck = clockFace(.13); ck.position.set(0, y - .38, w * .35 + .01); pg.add(ck); } }
    pg.add(at(hipT(.5, .5, .2, 0x3E434C), 0, y + .1, 0)); pg.add(at(mesh(new THREE.CylinderGeometry(.025, .03, .8, 8), 0xD9B45A, { line: .01 }), 0, y + .55, 0)); for (let k = 0; k < 5; k++) pg.add(at(mesh(new THREE.TorusGeometry(.065, .016, 6, 12), 0xD9B45A, { line: 0 }), 0, y + .3 + k * .1, 0));
    g.add(at(pg, 1.75, 0, -.1)); return g; }
  // 4 · 나무 루버 현대 건물: 밝은 콘크리트 · 따뜻한 유리벽 · 세로 나무 루버 · 얇은 처마 지붕 + 옥상 정원 · 시계탑
  const glass = jaFace((c, W, H, win) => { c.fillStyle = '#E4E0D8'; c.fillRect(0, 0, W, H); win('shop', 10, 14, W - 20, H * .44); win('shop', 10, H * .52, W - 20, H * .44); c.fillStyle = '#3E4A52'; for (let k = 0; k <= 10; k++) c.fillRect(10 + (W - 24) * k / 10, 14, 4, H - 24); c.fillRect(0, H * .47, W, 10); }, 1024, 256, .55);
  g.add(at(mesh(new THREE.BoxGeometry(3.9, 1.7, 1.3), 0xE4E0D8), 0, .85, 0)); g.add(at(tface(3.9, 1.7, glass), 0, .85, .652));
  const sgl = tface(1.3, 1.7, glass); sgl.rotation.y = Math.PI / 2; g.add(at(sgl, 1.952, .85, 0));
  const lv = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, 1.58, .07), new THREE.MeshToonMaterial({ color: 0xC08A5A, gradientMap: grad }), 26), o = new THREE.Object3D(); for (let k = 0; k < 26; k++) { o.position.set(-1.88 + k * .15, .86, .72); o.updateMatrix(); lv.setMatrixAt(k, o.matrix); } lv.castShadow = true; g.add(lv);
  g.add(at(mesh(new THREE.BoxGeometry(4.5, .12, 1.9), 0x3A3A40, { line: .025 }), 0, 1.76, .1)); g.add(at(mesh(new THREE.BoxGeometry(3.4, .14, 1.0), 0x7FB86A, { line: .02 }), .3, 1.88, -.1)); [[-.6, -.1], [.5, -.25], [1.4, 0]].forEach(([x, z], i) => g.add(tree(x, z, 1.9, .42, i % 2 ? 0x6DBE6A : 0x8FCB7E)));
  const tw = new THREE.Group(); tw.add(at(mesh(new THREE.BoxGeometry(.8, 3.5, .8), 0xE4E0D8), 0, 1.75, 0)); for (let k = 0; k < 5; k++) tw.add(at(mesh(new THREE.BoxGeometry(.05, 2.6, .06), 0xC08A5A, { line: 0 }), -.3 + k * .15, 1.4, .43));
  const tb = jaFace((c, W, H, win) => { c.fillStyle = '#E4E0D8'; c.fillRect(0, 0, W, H); win('sash', 12, 12, W - 24, H - 24); }, 256, 128, .7); tw.add(at(tface(.8, .4, tb), 0, 3.1, .402)); tw.add(at(mesh(new THREE.BoxGeometry(1.0, .1, 1.0), 0x3A3A40, { line: .02 }), 0, 3.55, 0));
  const ck = clockFace(.24); ck.position.set(0, 2.62, .47); tw.add(ck); g.add(at(tw, -2.25, 0, .15));
  g.add(at(mesh(new THREE.BoxGeometry(1.7, .36, .14), 0x3A3A40, { line: .02 }), .6, .18, 1.45)); const pq = new THREE.Mesh(new THREE.PlaneGeometry(1.56, .28), new THREE.MeshBasicMaterial({ map: plaque(1.56, .28, 'パルロ大学') })); pq.position.set(.6, .2, 1.522); g.add(pq);
  return g; }

// ================= 4. 캠퍼스 · 하늘에 뜬 섬 =================
BUILD.campus = (EL, SC) => { const ja = JA;
  // 섬은 잔디 위에 놓여요 · 뒤 배경: 기둥 도서관 (uniLibrary)
  const bg = bgTex('#86C6EE', '#F1F7FA', (g, W, H) => { const gl = g.createRadialGradient(W * .18, H * .06, 10, W * .18, H * .06, W * .7); gl.addColorStop(0, 'rgba(255,248,220,.8)'); gl.addColorStop(1, 'rgba(255,248,220,0)'); g.fillStyle = gl; g.fillRect(0, 0, W, H); });
  const S = stage(EL, { half: 9.0, pos: CAM, target: new THREE.Vector3(-.9, ja ? 4.86 : 6.86, -.7), bg, az: [.2, 1.2], fog: new THREE.Fog(0xE6F1F8, 34, 80) }), sc = S.sc;   // 영어: 도서관 돔 꼭대기까지 보이게 위로 (사용자 2026-12-10 "조금만 더" · 4.86 → 6.86) · 일본어는 그대로
  uniLibrary(S); const V = { ground: true }; if (ja) jaLight(S, { back: .25 });
  // 섬 아래 바위 (뒤집힌 원뿔, 울퉁불퉁)
  const cg = new THREE.ConeGeometry(5.6, 5.2, 11, 4); cg.rotateX(Math.PI); const cp = cg.attributes.position;
  for (let i = 0; i < cp.count; i++) { const y = cp.getY(i), k = 1 + (Math.sin(i * 1.7) * .08); if (y < 2.5) { cp.setX(i, cp.getX(i) * k); cp.setZ(i, cp.getZ(i) * k * 1.1); } } cg.computeVertexNormals();
  sc.add(at(mesh(cg, 0x9C7A5C, { line: .06 }), 0, -2.0, 0));
  layer(sc, SHAPES.peanut, 5.7, .8, -.5, 0xC08A5A, { sz: 1.05 }); layer(sc, SHAPES.peanut, 5.5, .45, .3, 0x9ED48A, { sz: 1.05 });
  const TOP = .9;
  // 작은 돌섬들 (둥실둥실)
  const rocks = (V.ground ? [] : [[-7, -1, 3.2, .9], [6.6, 1.4, -3.4, .7], [5.8, -2.6, 4.2, .6]]).map(([x, y, z, s]) => { const g = new THREE.Group(); const c2 = new THREE.ConeGeometry(1.2 * s, 1.6 * s, 7); c2.rotateX(Math.PI); g.add(at(mesh(c2, 0x9C7A5C, { line: .04 }), 0, -.8 * s, 0)); g.add(at(mesh(new THREE.CylinderGeometry(1.25 * s, 1.2 * s, .35 * s, 7), 0x9ED48A, { line: .04 }), 0, .1, 0)); g.add(tree(0, 0, .25 * s, .7 * s)); sc.add(at(g, x, y, z)); return [g, y]; });
  S.ticks.push((t) => rocks.forEach(([g, y], i) => { g.position.y = y + Math.sin(t * 1.3 + i * 2) * .25; }));
  const info = stops(S, [[-2.56, 3.77], [.06, 4.69], [-.7, 1.65], [2.45, 3.17], [1.69, .13], [4.45, 1.2], [3.95, -1.54], [2.85, -3.75]], TOP, SC);   // 퀘스트 8개: 왼쪽 → 오른쪽 지그재그 (정류장마다 화면 가로 자리를 달리해요)
  // 학교 본관: 레드브릭 칼리지풍 · 가운데 시계탑 · 양옆 날개동 · 아치 현관과 기둥 · 계단 · 슬레이트 지붕 · 담쟁이
  const sch = new THREE.Group(), BR = 0xB4553F, ST = 0xEADFC8, SL = 0x4A5566;
  const archWin = (w, h, lit) => { const c = makeCanvas(); c.width = 64; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#EADFC8'; g.beginPath(); g.moveTo(0, 96); g.lineTo(0, 32); g.arc(32, 32, 32, Math.PI, 0); g.lineTo(64, 96); g.fill();
    g.fillStyle = lit ? '#FFD98A' : '#5F7C94'; g.beginPath(); g.moveTo(8, 90); g.lineTo(8, 34); g.arc(32, 34, 24, Math.PI, 0); g.lineTo(56, 90); g.fill(); g.fillStyle = '#EADFC8'; g.fillRect(30, 10, 4, 80); g.fillRect(8, 52, 48, 4);
    const t = canvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true })); };
  const slate = (w, d, h, x, y, z) => { const r = new THREE.CylinderGeometry(d * .62, d * .62, w, 3); r.rotateZ(Math.PI / 2); const m = mesh(r, SL, { line: .03 }); m.scale.set(1, h / (d * .62) * .6, 1); m.position.set(x, y, z); return m; };
  // 날개동 (양옆)
  [-1.45, 1.45].forEach((x) => { sch.add(at(mesh(new THREE.BoxGeometry(1.3, 1.2, 1.2), BR), x, .6, -.05)); sch.add(at(mesh(new THREE.BoxGeometry(1.36, .1, 1.26), ST, { line: .02 }), x, 1.22, -.05)); sch.add(slate(1.3, 1.2, .5, x, 1.48, -.05));
    [-.32, .32].forEach((k) => { const w = archWin(.28, .44, k > 0); w.position.set(x + k, .62, .56); sch.add(w); });
    const dm = new THREE.Group(); dm.add(at(mesh(new THREE.BoxGeometry(.3, .3, .3), ST, { line: .02 }), 0, 0, 0)); dm.add(at(mesh(new THREE.ConeGeometry(.24, .3, 4), SL, { line: .02 }), 0, .3, 0)); dm.children[1].rotation.y = Math.PI / 4; sch.add(at(dm, x, 1.62, .25)); });
  // 본관 (가운데) + 돌 띠
  sch.add(at(mesh(new THREE.BoxGeometry(1.7, 1.75, 1.45), BR), 0, .875, .05));
  [.04, .9, 1.78].forEach((y) => sch.add(at(mesh(new THREE.BoxGeometry(1.78, .09, 1.52), ST, { line: .02 }), 0, y, .05)));
  [-.55, .55].forEach((k) => { const w = archWin(.3, .48, true); w.position.set(k, 1.3, .79); sch.add(w); });
  // 시계탑
  sch.add(at(mesh(new THREE.BoxGeometry(.95, 1.5, .95), BR), 0, 2.55, 0)); sch.add(at(mesh(new THREE.BoxGeometry(1.05, .12, 1.05), ST, { line: .02 }), 0, 3.32, 0));
  [-.42, .42].forEach((x) => [-.42, .42].forEach((z) => sch.add(at(mesh(new THREE.BoxGeometry(.16, 1.6, .16), ST, { line: .02 }), x, 2.6, z))));
  const clkF = new THREE.Mesh(new THREE.CircleGeometry(.3, 32), new THREE.MeshBasicMaterial({ color: 0xFBF6EA })); clkF.position.set(0, 2.75, .48); sch.add(clkF); const clkR = new THREE.Mesh(new THREE.RingGeometry(.3, .35, 32), new THREE.MeshBasicMaterial({ color: 0xC9A24A })); clkR.position.set(0, 2.75, .481); sch.add(clkR);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(.035, .22, .01), new THREE.MeshBasicMaterial({ color: INK })); hand.geometry.translate(0, .1, 0); hand.position.set(0, 2.75, .49); sch.add(hand); const hand2 = new THREE.Mesh(new THREE.BoxGeometry(.035, .15, .01), new THREE.MeshBasicMaterial({ color: INK })); hand2.geometry.translate(0, .07, 0); hand2.position.set(0, 2.75, .49); sch.add(hand2); S.ticks.push((t) => { hand.rotation.z = -t * .5; hand2.rotation.z = -t * .04; });
  const bell = archWin(.34, .42, false); bell.position.set(0, 2.15, .48); sch.add(bell);
  const spire = mesh(new THREE.ConeGeometry(.72, 1.25, 4), SL, { line: .03 }); spire.rotation.y = Math.PI / 4; spire.position.set(0, 4.0, 0); sch.add(spire);
  [-.42, .42].forEach((x) => [-.42, .42].forEach((z) => sch.add(at(mesh(new THREE.ConeGeometry(.08, .4, 6), ST, { line: .015 }), x, 3.58, z))));
  sch.add(at(mesh(new THREE.SphereGeometry(.09, 12, 10), 0xE8C070, { line: .015 }), 0, 4.68, 0)); sch.add(at(mesh(new THREE.CylinderGeometry(.02, .02, .35, 6), 0xE8C070, { line: 0 }), 0, 4.88, 0));
  // 아치 현관: 기둥 2개 · 박공 · 계단
  const por = new THREE.Group(); [-.42, .42].forEach((x) => por.add(at(mesh(new THREE.CylinderGeometry(.07, .08, .78, 12), 0xF7F2EA, { line: .02 }), x, .44, 0)));
  por.add(at(mesh(new THREE.BoxGeometry(1.05, .12, .42), ST, { line: .02 }), 0, .86, 0)); const pd = new THREE.Shape(); pd.moveTo(-.55, 0); pd.lineTo(.55, 0); pd.lineTo(0, .3); pd.lineTo(-.55, 0); const pdm = mesh(new THREE.ExtrudeGeometry(pd, { depth: .4, bevelEnabled: false }), ST, { line: .02 }); pdm.position.set(0, .92, -.2); por.add(pdm);
  const door = archWin(.5, .62, true); door.position.set(0, .4, -.18); por.add(door);
  [0, 1, 2].forEach((k) => por.add(at(mesh(new THREE.BoxGeometry(1.2 - k * .12, .06, .36 - k * .08), ST, { line: .015 }), 0, .03 + k * .06, .12 - k * .04)));
  sch.add(at(por, 0, 0, .95));
  // 담쟁이 (날개동 모서리)
  [[-2.06, .55], [2.06, .55]].forEach(([x, z]) => { for (let k = 0; k < 6; k++) { const iv = mesh(new THREE.SphereGeometry(.14, 8, 6), k % 2 ? 0x4E8A4E : 0x5E9A56, { line: 0 }); iv.scale.set(.5, 1, 1); iv.position.set(x, .15 + k * .17, z - (k % 3) * .25); sch.add(iv); } });
  // PALLO UNIVERSITY 현판 (건물 정면)
  const plaque = (w, h, big, small) => canvasTex(1024, Math.round(1024 * h / w), (g, W, H) => { g.fillStyle = '#23305E'; g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 18); g.fill(); g.lineWidth = 10; g.strokeStyle = '#D9B45A'; g.stroke();
    g.fillStyle = '#F3D98A'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = Math.round(H * (small ? .4 : .5)); g.font = `800 ${fs}px Lexend, sans-serif`; while (g.measureText(big).width > W * .86) { fs -= 2; g.font = `800 ${fs}px Lexend, sans-serif`; } g.fillText(big, W / 2, H * (small ? .42 : .52)); if (small) { g.font = `600 ${Math.round(H * .17)}px Lexend, sans-serif`; g.fillStyle = '#C9D2F0'; g.fillText(small, W / 2, H * .78); } });
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .3), new THREE.MeshBasicMaterial({ map: plaque(1.6, .3, ja ? 'パルロ大学' : 'PALLO UNIVERSITY') })); sg.position.set(0, 1.97, .88); sch.add(sg); sch.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.68, .36, .1), new THREE.MeshBasicMaterial({ color: 0x23305E })), 0, 1.97, .79));
  if (ja) { const js = jaSchool(CAMPUS_V(), plaque, S); js.scale.setScalar(1.18); sc.add(at(js, .6, TOP, -3.7)); } else sc.add(at(sch, .6, TOP, -3.6));
  // 정문: 돌기둥 두 개 + 현판 (카메라 쪽을 봐요)
  const gate = new THREE.Group(); [-1.15, 1.15].forEach((k) => { gate.add(at(mesh(new THREE.BoxGeometry(.42, 1.9, .42), 0xD9CDB8, { line: .03 }), k, .95, 0)); gate.add(at(mesh(new THREE.BoxGeometry(.56, .16, .56), 0xBFB29C, { line: .02 }), k, 1.98, 0)); });
  gate.add(at(mesh(new THREE.BoxGeometry(2.9, .5, .3), 0x23305E, { line: .03 }), 0, 1.75, 0));
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .42), new THREE.MeshBasicMaterial({ map: plaque(2.7, .42, ja ? 'パルロ大学' : 'PALLO UNIVERSITY') })); gp.position.set(0, 1.75, .25); gate.add(gp);
  if (ja) { const ak = akamon(plaque(.9, .2, 'パルロ大学')); ak.rotation.y = .72; sc.add(at(ak, -4.5, TOP, 1.2)); } else { gate.rotation.y = .72; sc.add(at(gate, -4.5, TOP, 1.2)); }
  // 학교 깃발 (P 문장)
  const crest = canvasTex(256, 160, (g, W, H) => { g.fillStyle = '#23305E'; g.fillRect(0, 0, W, H); g.fillStyle = '#F3D98A'; g.beginPath(); g.moveTo(W * .5, H * .12); g.lineTo(W * .7, H * .22); g.lineTo(W * .68, H * .62); g.lineTo(W * .5, H * .9); g.lineTo(W * .32, H * .62); g.lineTo(W * .3, H * .22); g.closePath(); g.fill(); g.fillStyle = '#23305E'; g.font = '900 64px Lexend, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', W * .5, H * .5); });
  // 운동장 트랙
  const trk = mesh(new THREE.TorusGeometry(1.2, .18, 8, 40), 0xD86A4A, { line: .03 }); trk.rotation.x = Math.PI / 2; trk.scale.set(1.3, 1, .4); trk.position.set(3.4, TOP + .02, -3.2); sc.add(trk);
  sc.add(at(flat(new THREE.CircleGeometry(1.1, 32), 0x7FC46F, 1), 3.4, TOP + .03, -3.2)); sc.children[sc.children.length - 1].scale.set(1.3, .9, 1);
  (ja ? [[-1.8, -1.0], [.4, -1.4], [-3.8, -1.6]] : [[-1.8, -1.0], [.4, -1.4], [-2.6, -2.8], [-3.8, -1.6]]).forEach(([x, z], i) => sc.add(ja ? ginkgo(x, z, TOP, .95) : tree(x, z, TOP, .85, i % 2 ? 0x6DBE6A : 0x8FCB7E)));
  const fl = flag(-2.6, TOP, -1.2, 0x23305E); const fc = new THREE.Mesh(new THREE.PlaneGeometry(.78, .43), new THREE.MeshBasicMaterial({ map: crest })); fc.position.set(.42, 1.55, .03); fl.add(fc); fl.rotation.y = .72; sc.add(fl);
  sc.add(cloud(5.6, 5.2, -1, .9));
  return S;
};

// ================= 스터디 맵 3D 시안 (?studymap=1~4) =================
// SC: [[이름, 진도, 'soon'|'cur'|'open'], ...] · 0=HELLO 1=EVERYDAY 2=REAL 3=TOPIC TALK 4=DEBATE
const LV_COL = [[0xD9D4CB, 0xEDE9E1], [0x7CC9A9, 0xA7E0C4], [0xA99BDF, 0xC9BFF0], [0xE9A3B8, 0xF6C6D4], [0xF2C060, 0xFADB94]];
// 아래 카드: 위 줄 k = 'Lv.1 · 3/20과' (레벨은 이름 Lv.0.5 … 에서) · 굵은 줄 n = 섬 이름 (city 가 오면 도시 이름 '오사카')
const lvOf = (n, i) => (/^Lv\.[\d.]+/.exec(n) || [`Lv.${i}`])[0];
function lvInfo(S, SC, i, p, city) { const [n, sub, st] = SC[i] || ['', '', 'soon']; return { n, st, no: i + 1, at: p.clone(), k: sub, goT: '교재 보기', soonT: '커밍순' }; } // 아래 카드: 윗줄 진도만 · 제목은 교재 이름 — 영어 맵과 같게 (사용자 요청 2026-12-05)
function lvTag(S, SC, i, p, dy = 0) { const [n, sub, st] = SC[i] || ['', '', 'soon']; S.label(p, { kind: 'lv', title: n, sub, st }, dy); }
const tagIt = (o, it) => { o.traverse((m) => { m.userData.info = it; }); o.userData.info = it; return o; };

// 화면 좌표(sx 오른쪽 · sy 위쪽) → 바닥 좌표
const SX = (sx, sy) => [sx * .763 - sy * .646, -sx * .646 - sy * .763];
const DOWN = new THREE.Vector3(.646, 0, .763);
const tagUnder = (S, SC, i, x, y, z, r, dy = 4) => lvTag(S, SC, i, new THREE.Vector3(x, y, z).addScaledVector(DOWN, r), dy);


// 몽실 구름 (2안 · 다듬은 버전): 툰 3단 음영 · 외곽선 없음 · 아래 평평 · 아랫면은 연한 하늘빛 그늘 · 크기마다 모양 다르게
const CLOUD_M = (() => { let m; return () => m || (m = new THREE.MeshToonMaterial({ color: 0xFFFFFF, gradientMap: grad, emissive: 0xDCE8F6, emissiveIntensity: .12 })); })();
// 구름 공은 반지름 1 공 두 가지를 모든 구름이 같이 쓰고 크기(scale)로 키워요 — 모양은 그대로, 공을 하나하나 만들지 않아서 지도 만들기 · 첫 그림(GPU 올리기)이 빨라요
// (일본어 스터디 맵 구름 60여 개 = 공 660개를 따로 만들었어요 · 2026-12-03)
const CLOUD_GEO = {}; const cloudBall = (w, h) => CLOUD_GEO[w] || (CLOUD_GEO[w] = new THREE.SphereGeometry(1, w, h));
function puffCloud(x, y, z, s = 1, seed = 1) { const g = new THREE.Group(), R = (k) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const n = 6 + Math.floor(R(1) * 4); for (let i = 0; i < n; i++) { const a = (i / n - .5) * 3.4, r = (.55 + R(i + 3) * .45) * (1 - Math.abs(a) * .16); const sp = new THREE.Mesh(cloudBall(22, 14), CLOUD_M()); sp.scale.setScalar(r * s); sp.position.set(a * s, (r * .35 + R(i + 9) * .25) * s, (R(i + 5) - .5) * .7 * s); g.add(sp); }
  for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(cloudBall(18, 12), CLOUD_M()); sp.scale.setScalar((.5 + R(i + 20) * .25) * s); sp.position.set((R(i + 30) - .5) * 1.6 * s, (.75 + R(i + 40) * .3) * s, (R(i + 50) - .5) * .4 * s); g.add(sp); }
  return at(g, x, y, z); }
// ---------- 레벨 섬 시안 (?isle=N) ----------
const M3 = (geo, c, line = .03) => mesh(geo, c, { line });
const sph = (r, c, line = .02) => M3(new THREE.SphereGeometry(r, 16, 12), c, line);
// 섬 바탕: 1 · 3 · 4 = 흙 + 풀 (가장자리 풀 방울 · 아래 지층 · 늘어진 덩굴) / 2 = 케이크 (스펀지 · 잼 · 크림 · 크림 흘러내림 · 스프링클)
function isle2(sc, R, rad, x, z, y, col, i) { const g = new THREE.Group(); let th;
  const edge = (r, yy, c, n = 18, s = .13) => { for (let k = 0; k < n; k++) { const a = k / n * TAU, rr = r * R(a), d = sph(s * (.8 + (k % 3) * .2), c, 0); d.scale.y = 1.7; d.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr); g.add(d); } };
  { const top = col[1];
    g.add(at(M3(islandGeo(R, rad, .5), 0xC89A6A, .05), 0, .25, 0)); g.add(at(M3(islandGeo(R, rad * 1.03, .2), top, .05), 0, .6, 0)); edge(rad * 1.03, .5, top);
    const c1 = new THREE.ConeGeometry(rad * .95, 1.0, 10, 2); c1.rotateX(Math.PI); g.add(at(M3(c1, 0xA9784E, .04), 0, -.5, 0)); const c2 = new THREE.ConeGeometry(rad * .55, 1.1, 8, 2); c2.rotateX(Math.PI); g.add(at(M3(c2, 0x7A5638, .03), 0, -1.35, 0));
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + i, rr = rad * .9 * R(a), l = .5 + (k % 3) * .3, vn = M3(new THREE.CylinderGeometry(.03, .02, l, 5), 0x5DAA5E, 0); vn.position.set(Math.cos(a) * rr, .3 - l / 2, Math.sin(a) * rr); g.add(vn); g.add(at(sph(.07, 0x6DBE6A, 0), Math.cos(a) * rr, .3 - l, Math.sin(a) * rr)); }
    th = .72; }
  g.position.set(x, y, z); sc.add(g); return [g, y + th]; }
// ================= 놀이공원 레벨 섬 (?isle=9) =================
const stripeTex = (a, b, n = 8, vert = true) => canvasTex(256, 256, (g, W, H) => { for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? b : a; if (vert) g.fillRect(k * W / n, 0, W / n + 1, H); else g.fillRect(0, k * H / n, W, H / n + 1); } });
const tmesh = (geo, map, line = .03) => { const m = M3(geo, 0xffffff, line); m.material.map = map; return m; };
const balloonBunch = (g, x, y, z, A, n = 3, h = .9) => { const cols = [0xF28CB1, 0xFFE200, 0x7FA7E8, 0x7FD6A0, 0xE8505B]; for (let k = 0; k < n; k++) { const b = new THREE.Group(), bl = sph(.13, cols[k % 5], .015); bl.scale.y = 1.2; b.add(bl); const top = new THREE.Vector3((k - (n - 1) / 2) * .14, h + (k % 2) * .12, (k % 2) * .06); b.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -.15, 0), new THREE.Vector3(-top.x, -top.y, -top.z)]), new THREE.LineBasicMaterial({ color: 0x5A5A5E }))); b.position.set(x + top.x, y + top.y, z + top.z); g.add(b); const by = b.position.y; A.push((t) => { b.position.y = by + Math.sin(t * 1.4 + k) * .05; b.rotation.z = Math.sin(t + k) * .08; }); } };
function lvParkMark(S, g, lv, y) { const A = [];
  if (lv === 0) { // 매표소 · 입구 아치 · 풍선
    g.add(at(M3(new THREE.BoxGeometry(.6, .55, .5), 0xFFF3E0), -.3, y + .28, -.2)); const cn = tmesh(new THREE.ConeGeometry(.55, .35, 4, 1, true), stripeTex('#E8505B', '#FFFFFF', 8)); cn.rotation.y = Math.PI / 4; g.add(at(cn, -.3, y + .72, -.2)); g.add(at(sph(.06, 0xFFE200), -.3, y + .92, -.2));
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(.5, .14), new THREE.MeshBasicMaterial({ map: textTex('TICKET', '#23305E', '#FFE200', 512, 140, 'Lexend', 84) })); sg.position.set(-.3, y + .45, .06); g.add(sg);
    [-1, 1].forEach((k) => g.add(at(M3(new THREE.CylinderGeometry(.06, .07, .8, 10), 0xF28CB1), .55 + k * .35, y + .4, .3))); const ar = M3(new THREE.TorusGeometry(.35, .05, 8, 20, Math.PI), 0xFFE200, .02); g.add(at(ar, .55, y + .8, .3));
    for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI, b = new THREE.Mesh(new THREE.SphereGeometry(.03, 6, 4), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xFFF3B0 : 0xFFB3C7 })); b.position.set(.55 + Math.cos(a) * .35, y + .8 + Math.sin(a) * .35, .36); g.add(b); }
    balloonBunch(g, .2, y + .1, .4, A, 3, .8); }
  if (lv === 1) { // 회전목마
    const car = new THREE.Group(); car.add(at(M3(new THREE.CylinderGeometry(.75, .8, .14, 24), 0xFFF3E0), 0, .07, 0)); car.add(at(M3(new THREE.CylinderGeometry(.06, .06, 1.1, 10), 0xFFE200, .015), 0, .65, 0));
    const roof = tmesh(new THREE.ConeGeometry(.85, .45, 16, 1, true), stripeTex('#F28CB1', '#FFF6EE', 16)); car.add(at(roof, 0, 1.4, 0)); car.add(at(M3(new THREE.CylinderGeometry(.85, .85, .1, 24), 0xF28CB1, .02), 0, 1.15, 0)); car.add(at(sph(.08, 0xFFE200), 0, 1.66, 0));
    const horses = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, hp = new THREE.Group(); hp.add(at(M3(new THREE.CylinderGeometry(.015, .015, .95, 6), 0xFFE200, 0), 0, .62, 0)); const body = new THREE.Group(); body.add(at(M3(new THREE.CapsuleGeometry(.07, .18, 4, 8), [0xFFFFFF, 0xC9BFF0, 0xFADB94][k % 3], .015), 0, 0, 0)); body.children[0].rotation.z = Math.PI / 2; body.add(at(sph(.06, [0xFFFFFF, 0xC9BFF0, 0xFADB94][k % 3], .01), .13, .07, 0)); hp.add(body); hp.position.set(Math.cos(a) * .58, 0, Math.sin(a) * .58); hp.rotation.y = -a; car.add(hp); horses.push([body, k]); }
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, b = new THREE.Mesh(new THREE.SphereGeometry(.03, 6, 4), new THREE.MeshBasicMaterial({ color: 0xFFF3B0 })); b.position.set(Math.cos(a) * .86, 1.15, Math.sin(a) * .86); car.add(b); }
    g.add(at(car, 0, y, -.1)); A.push((t) => { car.rotation.y = t * .6; horses.forEach(([b, k]) => { b.position.y = .45 + Math.sin(t * 3 + k) * .1; }); }); }
  if (lv === 2) { // 커피잔 · 팝콘 수레
    const pl = new THREE.Group(); pl.add(at(tmesh(new THREE.CylinderGeometry(.8, .8, .1, 32), canvasTex(256, 256, (gg) => { for (let k = 0; k < 12; k++) { gg.fillStyle = k % 2 ? '#C9BFF0' : '#FFF6EE'; gg.beginPath(); gg.moveTo(128, 128); gg.arc(128, 128, 128, k / 12 * TAU, (k + 1) / 12 * TAU); gg.fill(); } }), .02), 0, .05, 0)); const cups = [];
    [[0xF28CB1, 0], [0x7FD6A0, 2.1], [0xFADB94, 4.2]].forEach(([c, a]) => { const cp = new THREE.Group(); cp.add(at(M3(new THREE.CylinderGeometry(.24, .16, .24, 18), c), 0, .12, 0)); cp.add(at(M3(new THREE.CylinderGeometry(.21, .21, .02, 18), 0x8A5A36, 0), 0, .23, 0)); const hd = M3(new THREE.TorusGeometry(.08, .025, 6, 12), c, .01); hd.position.set(.26, .14, 0); cp.add(hd); cp.position.set(Math.cos(a) * .48, .1, Math.sin(a) * .48); pl.add(cp); cups.push(cp); });
    pl.add(at(M3(new THREE.CylinderGeometry(.12, .16, .3, 14), 0xFFFFFF), 0, .25, 0)); pl.add(at(sph(.09, 0xF28CB1), 0, .45, 0)); g.add(at(pl, -.1, y, -.1)); A.push((t) => { pl.rotation.y = t * .4; cups.forEach((c, k) => { c.rotation.y = t * 2.2 * (k % 2 ? -1 : 1); }); });
    const pc = new THREE.Group(); pc.add(at(M3(new THREE.BoxGeometry(.32, .26, .22), 0xE8505B), 0, .25, 0)); pc.add(at(tmesh(new THREE.BoxGeometry(.3, .22, .2), stripeTex('#E8505B', '#FFFFFF', 6), .015), 0, .5, 0)); for (let k = 0; k < 8; k++) pc.add(at(sph(.04, 0xFFF3C4, 0), (rnd() - .5) * .2, .64 + rnd() * .05, (rnd() - .5) * .14)); [-.12, .12].forEach((k) => { const w = M3(new THREE.CylinderGeometry(.07, .07, .03, 12), 0x2B2B2E, .01); w.rotation.x = Math.PI / 2; pc.add(at(w, k, .07, .12)); }); g.add(at(pc, .85, y, .45)); }
  if (lv === 3) { // 관람차
    const fw = new THREE.Group(), R = .95, hub = 1.25; [-1, 1].forEach((k) => { const lg = M3(new THREE.CylinderGeometry(.04, .05, 1.45, 8), 0x3F5BA9, .015); lg.rotation.z = k * .32; fw.add(at(lg, k * .22, .62, -.1)); const lg2 = lg.clone(); fw.add(at(lg2, k * .22, .62, .1)); });
    const wheel = new THREE.Group(); [-.08, .08].forEach((z) => { const r = M3(new THREE.TorusGeometry(R, .025, 6, 48), 0xF28CB1, .01); r.position.z = z; wheel.add(r); }); for (let k = 0; k < 8; k++) { const sp2 = M3(new THREE.CylinderGeometry(.012, .012, R * 2, 4), 0xFFFFFF, 0); sp2.rotation.z = k / 8 * Math.PI; wheel.add(sp2); }
    for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, b = new THREE.Mesh(new THREE.SphereGeometry(.025, 6, 4), new THREE.MeshBasicMaterial({ color: [0xFFF3B0, 0xFFB3C7, 0xBFE4FF][k % 3] })); b.position.set(Math.cos(a) * R, Math.sin(a) * R, .09); wheel.add(b); }
    wheel.position.set(0, hub, 0); fw.add(wheel); fw.add(at(sph(.09, 0xFFE200), 0, hub, .1)); const gons = []; for (let k = 0; k < 8; k++) { const gd = new THREE.Group(); gd.add(at(M3(new THREE.BoxGeometry(.18, .16, .16), [0xE8505B, 0xFFE200, 0x7FA7E8, 0x7FD6A0][k % 4], .015), 0, -.1, 0)); gd.add(at(M3(new THREE.ConeGeometry(.13, .07, 4), 0xFFFFFF, .01), 0, .02, 0)); fw.add(gd); gons.push(gd); }
    fw.rotation.y = .5; g.add(at(fw, 0, y, -.2)); A.push((t) => { wheel.rotation.z = t * .25; gons.forEach((gd, k) => { const a = t * .25 + k / 8 * TAU; gd.position.set(Math.cos(a) * R, hub + Math.sin(a) * R, 0); }); }); }
  if (lv === 4) { // 롤러코스터 + 성 + 불꽃놀이
    const cs = new THREE.Group(); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], k) => { cs.add(at(M3(new THREE.CylinderGeometry(.1, .11, .7, 10), 0xFFF6EE), a * .25, .35, b * .2)); cs.add(at(M3(new THREE.ConeGeometry(.14, .25, 10), [0xF28CB1, 0x9C7BE8, 0x7FA7E8, 0xFFE200][k]), a * .25, .82, b * .2)); });
    cs.add(at(M3(new THREE.BoxGeometry(.5, .5, .4), 0xFFF6EE), 0, .25, 0)); cs.add(at(M3(new THREE.CylinderGeometry(.13, .14, .55, 10), 0xFFF6EE), 0, .75, 0)); cs.add(at(M3(new THREE.ConeGeometry(.18, .35, 10), 0xF28CB1), 0, 1.2, 0)); cs.add(at(M3(new THREE.CylinderGeometry(.01, .01, .3, 4), 0x1E1A2B, 0), 0, 1.5, 0)); cs.add(at(M3(new THREE.BoxGeometry(.18, .1, .01), 0xFFE200, .005), .09, 1.6, 0)); g.add(at(cs, -.45, y, -.4));
    const P = []; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; P.push(new THREE.Vector3(.25 + Math.cos(a) * .95, .35 + (Math.sin(a * 2) * .5 + .5) * 1.0 + (k > 14 && k < 20 ? .4 : 0), .05 + Math.sin(a) * .7)); }
    const cv = new THREE.CatmullRomCurve3(P, true); g.add(at(M3(new THREE.TubeGeometry(cv, 120, .035, 6, true), 0xE8505B, .012), 0, y, 0)); for (let k = 0; k < 12; k++) { const p = cv.getPointAt(k / 12); g.add(at(M3(new THREE.CylinderGeometry(.015, .015, p.y, 4), 0xFFFFFF, 0), p.x, y + p.y / 2, p.z)); }
    const trn = []; for (let k = 0; k < 3; k++) { const c = M3(new THREE.BoxGeometry(.16, .1, .12), [0xFFE200, 0x7FA7E8, 0x7FD6A0][k], .012); g.add(c); trn.push(c); } A.push((t) => trn.forEach((c, k) => { const u = (t * .12 - k * .022 + 1) % 1, p = cv.getPointAt(u), q = cv.getTangentAt(u); c.position.set(p.x, y + p.y + .06, p.z); c.lookAt(c.position.clone().add(q)); }));
    const fws = []; [[-.6, 2.2, -.4, 0xFF6B8B], [.8, 2.5, 0, 0xFFE200], [.1, 2.8, -.6, 0x7FD6F0]].forEach(([x0, y0, z0, c], k) => { const grp = new THREE.Group(), parts = []; for (let q = 0; q < 14; q++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 4), new THREE.MeshBasicMaterial({ color: c, transparent: true })); const d = new THREE.Vector3(Math.cos(q / 14 * TAU), Math.sin(q / 14 * TAU), (rnd() - .5) * .6).normalize(); m.userData.d = d; grp.add(m); parts.push(m); } grp.position.set(x0, y + y0, z0); g.add(grp); fws.push([grp, parts, k]); });
    A.push((t) => fws.forEach(([grp, parts, k]) => { const q = (t * .45 + k / 3) % 1; parts.forEach((m) => { m.position.copy(m.userData.d).multiplyScalar(q * .6); m.material.opacity = q < .15 ? 0 : 1 - q; m.scale.setScalar(1 - q * .5); }); })); }
  if (A.length) S.ticks.push((t) => A.forEach((f) => f(t))); }
function parkDeco(S, g, lv, y, R, rad) { const ring = (n, k = .9, off = 0) => Array.from({ length: n }, (_, j) => { const a = j / n * TAU + off, r = rad * k * R(a); return [Math.cos(a) * r, Math.sin(a) * r]; }), A = [];
  // 둘레 전구 줄 (기둥 사이 늘어진 줄)
  const posts = ring(10, .92); posts.forEach(([x, z]) => { g.add(at(M3(new THREE.CylinderGeometry(.02, .025, .55, 6), 0x3A3550, 0), x, y + .27, z)); g.add(at(sph(.04, 0xFFE200, .01), x, y + .57, z)); });
  const bulbs = []; posts.forEach(([x1, z1], j) => { const [x2, z2] = posts[(j + 1) % posts.length]; for (let k = 1; k < 5; k++) { const u = k / 5; bulbs.push([x1 + (x2 - x1) * u, y + .5 - Math.sin(u * Math.PI) * .12, z1 + (z2 - z1) * u]); } });
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbs.length), o = new THREE.Object3D(), BC = [0xFFF3B0, 0xFFB3C7, 0xBFE4FF, 0xC9F2C0]; bulbs.forEach((p, j) => { o.position.set(...p); o.updateMatrix(); im.setMatrixAt(j, o.matrix); im.setColorAt(j, new THREE.Color(BC[j % 4])); }); g.add(im);
  A.push((t) => { const on = Math.floor(t * 3) % 2; bulbs.forEach((_, j) => im.setColorAt(j, new THREE.Color((j + on) % 2 ? BC[j % 4] : 0xFFFFFF))); im.instanceColor.needsUpdate = true; });
  // 삼각 깃발 (아래 가장자리) · 바닥 꽃 · 색종이
  ring(14, .8, .2).forEach(([x, z], j) => g.add(at(sph(.05, [0xF28CB1, 0xFFE200, 0x7FA7E8, 0xFFFFFF][j % 4], .01), x, y + .05, z)));
  const cf = []; for (let k = 0; k < 14; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.06, .1), new THREE.MeshBasicMaterial({ color: [0xF28CB1, 0xFFE200, 0x7FA7E8, 0x7FD6A0, 0x9C7BE8][k % 5], side: THREE.DoubleSide, transparent: true })); m.userData = { x: (rnd() - .5) * rad * 1.6, z: (rnd() - .5) * rad * 1.2, ph: rnd() }; g.add(m); cf.push(m); }
  A.push((t) => cf.forEach((m) => { const u = m.userData, q = (t * .22 + u.ph) % 1; m.position.set(u.x + Math.sin(t * 1.5 + u.ph * 9) * .2, y + 2.4 - q * 2.6, u.z); m.rotation.set(t * 3 + u.ph * 5, t * 2, 0); m.material.opacity = q > .85 ? (1 - q) * 6.6 : 1; }));
  // 둘레 풍선 하나씩 떠올라요
  const fb = sph(.12, [0xF28CB1, 0xFFE200, 0x7FA7E8, 0x7FD6A0, 0xE8505B][lv], .015); fb.scale.y = 1.2; g.add(fb); A.push((t) => { const q = (t * .12 + lv * .2) % 1; fb.position.set(rad * .7, y + .4 + q * 3.2, -rad * .3); fb.visible = q < .95; });
  S.ticks.push((t) => A.forEach((f) => f(t))); }
// 2안 · 하늘 계단 섬: 위로 갈수록 높이 · 나무 다리 · 구름 바다
BUILD.study2 = (EL, SC) => {
  const S = stage(EL, { half: 8.6, pos: CAM, target: new THREE.Vector3(0, 3.4, 0), bg: bgTex('#5FB0E8', '#FCE7DC', (g, W, H) => { const gl = g.createRadialGradient(W * .8, H * .12, 6, W * .8, H * .12, W * .6); gl.addColorStop(0, 'rgba(255,248,214,1)'); gl.addColorStop(.25, 'rgba(255,240,200,.55)'); gl.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gl; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = .18; g.fillStyle = '#FFF6D8'; for (let i = 0; i < 6; i++) { const a = 1.9 + i * .22; g.beginPath(); g.moveTo(W * .8, H * .12); g.lineTo(W * .8 + Math.cos(a) * W * 1.2, H * .12 + Math.sin(a) * W * 1.2); g.lineTo(W * .8 + Math.cos(a + .07) * W * 1.2, H * .12 + Math.sin(a + .07) * W * 1.2); g.fill(); } g.restore();
    const bank = (y, r, col, sh) => { for (let x = -r; x < W + r; x += r * .9) { const yy = y + Math.sin(x * .05) * r * .25; g.fillStyle = sh; g.beginPath(); g.arc(x, yy + r * .18, r, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, yy, r, 0, 7); g.fill(); } g.fillStyle = col; g.fillRect(0, y, W, H - y); };
    bank(H * .52, 34, 'rgba(255,232,228,.9)', 'rgba(236,200,210,.6)'); bank(H * .6, 42, 'rgba(255,244,240,.95)', 'rgba(220,214,236,.6)'); bank(H * .7, 50, '#FFFFFF', 'rgba(206,218,238,.8)'); }), az: [.2, 1.2] }), sc = S.sc;
  // 구름 바다: 아래 넓게 깔린 부드러운 구름 (안개 띠 + 몽실 구름 · 천천히 옆으로 흘러요)
  { const fogT = fogDiscTex();
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshBasicMaterial({ map: fogT, transparent: true, depthWrite: false })); fp.rotation.x = -Math.PI / 2; fp.position.y = -2.4; fp.userData.bg = 1; sc.add(fp); }
  const drift = [];
  for (let i = 0; i < 30; i++) { const row = Math.floor(i / 6), [x, z] = SX(-9.5 + (i % 6) * 3.6 + (row % 2) * 1.8, -14 + row * 5.2); const c = puffCloud(x, -2.6 + (i % 3) * .25, z, 1.0 + (i % 4) * .12, i + 1); c.userData.bg = 1; sc.add(c); drift.push([c, x, i]); }
  [[-4.8, -2.6, 1.2, .5], [4.6, 1.0, 2.4, .45], [-4.4, 4.4, 3.4, .42], [4.2, 7.2, 4.4, .38], [-3.6, 8.8, 5.6, .35]].forEach(([a, b, y, k], i) => { const [x, z] = SX(a, b), c = puffCloud(x, y, z, k, i + 50); c.userData.bg = 1; sc.add(c); drift.push([c, x, i + 30]); });
  S.ticks.push((t) => drift.forEach(([c, x, i]) => { c.position.x = x + Math.sin(t * .15 + i) * .5; c.scale.y = 1 + Math.sin(t * .6 + i) * .03; }));
  const SP = [[-3.1, -9.6], [3.3, -4.9], [-3.3, -.3], [3.1, 4.3], [-2.2, 8.6]], H = [0, 1.4, 2.8, 4.2, 5.6], SH = [SHAPES.peanut, SHAPES.bean, SHAPES.squircle, SHAPES.scallop, SHAPES.bean], RAD = [1.4, 1.9, 1.8, 1.8, 1.8], tops = [];
  const ISL = [], OFF = [.75, .15];   // 팔로 자리: 섬 가운데에서 이만큼 (가장자리에 걸치지 않게 안쪽으로)
  const landOn = (k) => { const e = ISL[k]; if (!e) return null; return () => new THREE.Vector3(e.g.position.x + OFF[0], e.g.position.y + e.top, e.g.position.z + OFF[1]); };
  SP.forEach(([a, b], i) => { const [x, z] = SX(a, b), y = H[i], st = (SC[i] || [])[2]; let g, ty;
    [g, ty] = isle2(sc, SH[i], RAD[i], x, z, y, LV_COL[i], i); const mg = new THREE.Group(); mg.position.y = ty - y; mg.scale.setScalar(1.3); g.add(mg); lvParkMark(S, mg, i, 0); parkDeco(S, g, i, ty - y, SH[i], RAD[i]);
    // 커밍순 섬은 색을 빼요
    if (st === 'soon') g.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material) && o.material !== inkMat && o.material.color && !o.material.map && !o.userData.dim) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(0xDDD8CE), .65); o.userData.dim = 1; } });
    tagIt(g, lvInfo(S, SC, i, new THREE.Vector3(x, ty, z))); tops.push(new THREE.Vector3(x, ty, z));
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + i, c = puffCloud(Math.cos(a) * RAD[i] * .8, -1.35 - (k % 2) * .2, Math.sin(a) * RAD[i] * .6, .32, i * 10 + k); g.add(c); }   // 섬 밑 구름 고리
    if (st === 'soon') { g.add(puffCloud(-.6, ty - y + .3, .4, .35, 77)); g.add(puffCloud(.8, ty - y + .1, -.3, .3, 78)); }
    ISL[i] = { g, top: ty - y };
    if (i === (SC.sel != null && SC[SC.sel] ? SC.sel : SC.findIndex((q) => q[2] === 'cur'))) palloRun(S, pallo(sc, x + OFF[0], ty, z + OFF[1], 1.15), ty, { land: (info) => landOn(info.no - 1), home: landOn(i) });   // 캐릭터는 지금 고른 섬에
    tagUnder(S, SC, i, x, y - .2, z, RAD[i] * .95, 6);
    S.ticks.push((t) => { g.position.y = y + Math.sin(t * 1.1 + i * 1.7) * .1; }); });
  return S; };


// ================= 일본어 스터디 맵 · 일본 도시 섬 =================
// 레벨 순서 = 실제 지도의 남서 → 북동: 0 오키나와(Lv.0 · 0.5 두 권) · 1 오사카(Lv.1) · 2 교토(Lv.2) · 3 도쿄(Lv.3) · 4 삿포로(Lv.4)
// 하늘에 뜬 도시 섬마다 그 도시 랜드마크 · 배경은 마쓰리 밤 (달 · 제등 줄 · 불꽃 · 달빛 후지산 · 밤 구름) 그림 한 장
const JP_CITY = [
  // 땅 색이 섬마다 달라요: 오키나와 바다 · 모래 · 잔디 · 오사카 따뜻한 벽돌 포장(도톤보리) · 교토 이끼 정원 · 도쿄 하늘빛 보도 · 삿포로 하얀 눈
  { ko: '오키나와', en: 'OKINAWA', top: 0xF7DFA6, soil: 0xE2BF86, glow: .3 },
  { ko: '오사카', en: 'OSAKA', top: 0xF2B07E, soil: 0xB98263, glow: .28 },
  { ko: '교토', en: 'KYOTO', top: 0x86C46A, soil: 0xB98E6C, glow: .28 },
  { ko: '도쿄', en: 'TOKYO', top: 0xA9B8F0, soil: 0x8E8CB4, glow: .28 },
  { ko: '삿포로', en: 'SAPPORO', top: 0xFFFFFF, soil: 0xC9D6E6, glow: .5 },
];
const VERMIL = 0xE2532D;
// 떠 있는 도시 섬: 흙 판 + 풀(삿포로는 눈) · 아래로 갈수록 좁아지는 바위 뿌리 · 밑에 구름 고리
// 일본 섬 판: islandGeo 와 같은 판 (같은 꼭짓점) — 가운데 맞추기(center)만 한 번에 해요 (three 의 center 는 꼭짓점을 여러 번 훑어서 판 10장에 오래 걸렸어요)
function jpIslandGeo(R, rad, depth) { const sh = new THREE.Shape(), N = 120;
  for (let i = 0; i <= N; i++) { const a = i / N * TAU, r = rad * R(a), x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: .22 * .7, bevelSize: .22, bevelSegments: 3, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); const p = g.attributes.position.array, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = p[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const c = [0, 1, 2].map((k) => -((lo[k] + hi[k]) * .5)); for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] += c[k];
  g.computeVertexNormals(); return g; }
// 일본 맵의 작은 공(sph 와 같은 공): 같은 반지름은 공 하나를 같이 써요 (풀 방울 · 꽃 · 열매 200여 개를 따로 만들었어요 · 모양은 그대로)
const JP_SPH = new Map(); const jpSph = (r, c, line = .02) => { let geo = JP_SPH.get(r); if (!geo) { geo = new THREE.SphereGeometry(r, 16, 12); JP_SPH.set(r, geo); } return M3(geo, c, line); };
function jpIsle(sc, R, rad, x, z, c, i) { const g = new THREE.Group();
  // 모양의 이음매(각도 0 · 오른쪽 앞)에 외곽선이 갈고리처럼 비쳐서, 판을 반 바퀴 돌려 이음매를 뒤로 보내요
  // 풀 판은 흙 판 위에 얹어요 (겹치면 풀 판 외곽선이 흙 옆면으로 비쳐 보여요)
  // 밤 조명에 땅이 회색으로 바래지 않게 윗면은 제 색으로 살짝 빛나요 (glow)
  const lit = (m) => { m.material.emissive.setHex(c.top); m.material.emissiveIntensity = c.glow; return m; };
  [[rad, .35, c.soil, .1], [rad * .96, .2, c.top, .68]].forEach(([r, d, col, yy]) => { const m = M3(jpIslandGeo(R, r, d), col, .05); m.rotation.y = Math.PI; if (col === c.top) lit(m); g.add(at(m, 0, yy, 0)); });
  // 풀 가장자리 몽글몽글
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, rr = rad * .96 * R(a), d = lit(jpSph(.11 * (.8 + (k % 3) * .2), c.top, 0)); d.scale.y = 1.5; d.position.set(Math.cos(a) * rr, .66, Math.sin(a) * rr); g.add(d); }
  // 바위 뿌리 (두 단 원뿔) · 늘어진 덩굴 (삿포로는 고드름처럼 하얗게)
  const c1 = new THREE.ConeGeometry(rad * .92, 1.0, 10, 2); c1.rotateX(Math.PI); g.add(at(M3(c1, 0xA9846E, .04), 0, -.55, 0));
  const c2 = new THREE.ConeGeometry(rad * .5, 1.0, 8, 2); c2.rotateX(Math.PI); g.add(at(M3(c2, 0x7E6457, .03), 0, -1.35, 0));
  const vc = i === 4 ? 0xE8F1FA : 0x5DAA5E;
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + i, rr = rad * .92 * R(a), l = .4 + (k % 3) * .25, vn = M3(new THREE.CylinderGeometry(.03, .015, l, 5), vc, 0); vn.position.set(Math.cos(a) * rr, -.05 - l / 2, Math.sin(a) * rr); g.add(vn); g.add(at(jpSph(.06, i === 4 ? 0xFFFFFF : 0xF6B6C9, 0), Math.cos(a) * rr, -.05 - l, Math.sin(a) * rr)); }
  // 섬 밑 구름 고리
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + i, cl = puffCloud(Math.cos(a) * rad * .8, -1.2 - (k % 2) * .2, Math.sin(a) * rad * .6, .32, i * 10 + k + 300); g.add(cl); }
  g.position.set(x, 0, z); sc.add(g); return [g, .94]; }   // .94 = 풀 판 윗면 (판 .68 + 두께 .1 + 둥근 테 .154) 바로 위
// 고래상어 (츄라우미): 매끈한 몸(넓적한 머리 → 가늘어지는 꼬리) · 등은 푸른 회색에 하얀 점 · 옅은 줄무늬, 배는 하얀색
// 넓은 입 · 반짝이는 작은 눈 · 휘어진 지느러미 · 초승달 꼬리. 길이 약 1 (머리 +x)
// 돌려주는 것: [몸 묶음, 꼬리(흔들기), anim(t) — 꼬리 · 물고기 움직임]
function jpWhaleShark() { const ws = new THREE.Group(), TOP = 0x4E78A8, FIN = 0x456C99;
  // 몸: 옆에서 본 반지름 줄 → 돌려 깎기 (축을 x 로 눕히고 위아래 납작 · 옆으로 넓게)
  const prof = [[0, -.5], [.03, -.47], [.07, -.38], [.11, -.26], [.15, -.12], [.18, .02], [.19, .16], [.185, .28], [.165, .38], [.12, .46], [.06, .5], [0, .51]].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(prof, 36); geo.rotateZ(-Math.PI / 2); geo.scale(1, .74, 1.22);
  // 무늬: u = 몸 둘레(0.75 가 등 한가운데) · v = 꼬리(0) → 머리(1)
  const skin = canvasTex(512, 256, (g, W, H) => { g.fillStyle = '#EEF4FA'; g.fillRect(0, 0, W, H);
    const back = g.createLinearGradient(W * .42, 0, W, 0); back.addColorStop(0, 'rgba(78,120,168,0)'); back.addColorStop(.18, 'rgba(78,120,168,1)'); back.addColorStop(.82, 'rgba(78,120,168,1)'); back.addColorStop(1, 'rgba(78,120,168,0)'); g.fillStyle = back; g.fillRect(W * .42, 0, W * .66, H);
    g.fillStyle = 'rgba(78,120,168,1)'; g.fillRect(0, 0, W * .06, H);
    g.strokeStyle = 'rgba(210,228,246,.55)'; g.lineWidth = 3; for (let k = 1; k < 10; k++) { const y = H * k / 10; g.beginPath(); g.moveTo(W * .52, y); g.lineTo(W * .98, y); g.stroke(); }
    g.lineWidth = 2.5; [.62, .75, .88].forEach((u) => { g.beginPath(); g.moveTo(W * u, H * .05); g.lineTo(W * u, H * .95); g.stroke(); });
    g.fillStyle = '#FFFFFF'; for (let k = 0; k < 10; k++) for (let q = 0; q < 9; q++) { const u = .53 + q * .05 + (k % 2) * .025, v = (k + .5) / 10; if (u > .98) continue; g.beginPath(); g.arc(W * u, H * v, 4.2 - Math.abs(u - .75) * 6, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.9)'; for (let q = 0; q < 14; q++) { g.beginPath(); g.arc(W * (.56 + q * .03), H * .95, 3, 0, TAU); g.fill(); } }, 1, 1);
  skin.colorSpace = THREE.SRGBColorSpace; const body = tmesh(geo, skin, .015); ws.add(body);
  // 얼굴: 넓은 입(호) · 눈(검은 점 + 반짝임)
  const mouth = M3(new THREE.TorusGeometry(.11, .008, 4, 18, Math.PI * .9), 0x1E1A2B, 0); mouth.rotation.set(Math.PI / 2, 0, Math.PI * .55); mouth.position.set(.43, -.04, 0); ws.add(mouth);
  [-1, 1].forEach((k) => { const e = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: 0x1E1A2B })); e.position.set(.39, .02, k * .17); ws.add(e); const hl = new THREE.Mesh(new THREE.SphereGeometry(.006, 6, 4), new THREE.MeshBasicMaterial({ color: 0xFFFFFF })); hl.position.set(.4, .03, k * .185); ws.add(hl); });
  // 지느러미: 얇게 뽑은 휘어진 모양
  const fin = (pts, depth, c) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (let k = 1; k < pts.length; k += 2) s.quadraticCurveTo(...pts[k], ...pts[k + 1]); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * .4, bevelSize: depth * .4, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -depth / 2); return M3(g, c, .01); };
  const d1 = fin([[.08, 0], [.02, .06], [-.06, .17], [-.06, .08], [-.12, 0], [-.02, .02], [.08, 0]], .025, FIN); d1.position.set(-.02, .12, 0); ws.add(d1);
  const d2 = fin([[.03, 0], [0, .03], [-.04, .07], [-.04, .03], [-.06, 0], [-.01, .01], [.03, 0]], .02, FIN); d2.position.set(-.3, .07, 0); ws.add(d2);
  [-1, 1].forEach((k) => { const p = fin([[.06, 0], [0, -.04], [-.16, -.12], [-.08, -.05], [-.06, 0], [0, .01], [.06, 0]], .02, FIN); p.rotation.x = k * 1.15; p.rotation.y = k * -.25; p.position.set(.12, -.06, k * .17); ws.add(p); });
  // 초승달 꼬리 (위쪽이 더 길어요)
  const tail = new THREE.Group(); tail.position.x = -.47; const tf = fin([[0, 0], [-.04, .16], [-.22, .3], [-.1, .14], [-.08, 0], [-.1, -.08], [-.16, -.17], [-.04, -.1], [0, 0]], .025, FIN); tail.add(tf); ws.add(tail);
  // 곁에서 헤엄치던 동갈방어는 뺐어요 (고래상어만)
  const fish = [];
  const anim = (t) => { tail.rotation.y = Math.sin(t * 2.4) * .45; body.rotation.y = Math.sin(t * 2.4 - .8) * .04; fish.forEach(([f, x, y, z, k]) => { f.position.set(x + Math.sin(t * 1.7 + k * 2) * .04, y + Math.sin(t * 2.3 + k) * .02, z + Math.cos(t * 1.9 + k) * .03); f.rotation.y = Math.sin(t * 6 + k) * .25; }); };
  return [ws, tail, anim]; }
// 오키나와 섬의 앞쪽 반은 바다 (얕은 물 · 깊은 물 · 물결 거품 · 파라솔 · 돛단배). 판이 반 바퀴 돌아 있어서 모양 각도 a 의 점은 (-cos a, sin a) 쪽이에요
function jpLagoon(S, g, R, rad, top) { const z0 = .22, line = (x) => z0 + Math.sin(x * 7) * .05;
  const half = (k, zMin, zMax = () => Infinity) => { const sh = new THREE.Shape(); for (let q = 0; q <= 96; q++) { const a = q / 96 * TAU, r = rad * k * R(a), x = -Math.cos(a) * r; let z = Math.sin(a) * r; if (z < zMin(x)) z = zMin(x); if (z > zMax(x)) z = zMax(x); q ? sh.lineTo(x, -z) : sh.moveTo(x, -z); } return sh; };
  // 뒤쪽은 잔디 (앞에서부터 바다 → 모래 띠 → 잔디)
  const grass = flat(new THREE.ShapeGeometry(half(.95, () => -Infinity, (x) => -.18 + Math.sin(x * 5 + 1) * .07)), 0x7CCB62, 1); grass.material.side = THREE.DoubleSide; grass.position.y = top + .006; g.add(grass);
  const sea1 = flat(new THREE.ShapeGeometry(half(.97, line)), 0x8FE3DF, 1); sea1.material.side = THREE.DoubleSide; sea1.position.y = top + .008; g.add(sea1);
  const sea2 = flat(new THREE.ShapeGeometry(half(.8, (x) => line(x) + .32)), 0x3FB4D6, 1); sea2.material.side = THREE.DoubleSide; sea2.position.y = top + .012; g.add(sea2);
  const foam = []; for (let k = 0; k < 16; k++) { const x = -rad * .9 + k / 15 * rad * 1.8, d = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 4), new THREE.MeshBasicMaterial({ color: 0xFFFFFF })); d.scale.set(1.6, .3, 1); d.position.set(x, top + .02, line(x) + .02); g.add(d); foam.push([d, x, k]); }
  const um = new THREE.Group(); um.add(at(M3(new THREE.CylinderGeometry(.012, .012, .5, 5), 0xFFFFFF, 0), 0, .25, 0)); const cn = tmesh(new THREE.ConeGeometry(.3, .14, 12, 1, true), stripeTex('#F28CB1', '#FFFFFF', 12)); um.add(at(cn, 0, .52, 0)); um.add(at(M3(new THREE.BoxGeometry(.3, .02, .14), 0x7FA7E8, .008), .12, .02, .1)); g.add(at(um, -.55, top, .12));
  const bt = new THREE.Group(); bt.add(at(M3(new THREE.BoxGeometry(.32, .07, .13), 0xFFFFFF, .012), 0, .04, 0)); bt.add(at(M3(new THREE.CylinderGeometry(.01, .01, .34, 4), 0x8A5A36, 0), 0, .25, 0)); const sl = new THREE.Shape(); sl.moveTo(0, 0); sl.lineTo(0, .3); sl.lineTo(.18, 0); sl.lineTo(0, 0); const sail = new THREE.Mesh(new THREE.ShapeGeometry(sl), new THREE.MeshBasicMaterial({ color: 0xFFF6EE, side: THREE.DoubleSide })); sail.position.set(.01, .09, 0); bt.add(sail); bt.rotation.y = -.5; g.add(at(bt, .1, top + .01, rad * .62));
  S.ticks.push((t) => { foam.forEach(([d, x, k]) => { d.position.z = line(x) + .02 + Math.sin(t * 1.8 + k) * .025; }); bt.position.y = top + .01 + Math.sin(t * 2) * .015; bt.rotation.z = Math.sin(t * 1.4) * .06; }); }
// 도시 이름 팻말 (영문 · 그림판 글꼴이 라틴 글자만 있어요)
function jpSign(g, txt, x, y, z, ry = .7, k = 1) { const s = new THREE.Group(); [-.22, .22].forEach((k) => s.add(at(M3(new THREE.CylinderGeometry(.02, .025, .36, 6), 0x8A5A36, 0), k, .18, 0)));
  s.add(at(M3(new THREE.BoxGeometry(.64, .2, .04), 0xFFF6EE, .015), 0, .4, 0)); const p = new THREE.Mesh(new THREE.PlaneGeometry(.6, .17), new THREE.MeshBasicMaterial({ map: textTex(txt, '#FFF6EE', '#1E1A2B', 512, 144, 'Lexend', txt.length > 6 ? 74 : 88) })); p.position.set(0, .4, .022); s.add(p);
  s.rotation.y = ry; s.scale.setScalar(k); g.add(at(s, x, y, z)); }
// 툰 야자수: 휘어진 줄기(마디 고리) · 아래로 늘어진 잎(두 마디) · 코코넛 (잎이 바람에 흔들려요)
function jpPalm(g, x, y, z, A, s = 1, ph = 0, dir = 0) { const p = new THREE.Group(), n = 7, H = 1.05 * s, lean = .26 * s, pt = (u) => [lean * u * u, H * u];
  for (let k = 0; k < n; k++) { const [x0, y0] = pt(k / n), [x1, y1] = pt((k + 1) / n), L = Math.hypot(x1 - x0, y1 - y0), r = (.075 - k * .005) * s;
    const seg = M3(new THREE.CylinderGeometry(r * .92, r, L * 1.04, 8), k % 2 ? 0xB9824F : 0xA9733F, .012); seg.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); seg.rotation.z = -Math.atan2(x1 - x0, y1 - y0); p.add(seg);
    const rg = M3(new THREE.TorusGeometry(r * .95, .008 * s, 4, 10), 0x8A5A36, 0); rg.position.set(x1, y1, 0); rg.rotation.x = Math.PI / 2; p.add(rg); }
  const [cx, cy] = pt(1), crown = new THREE.Group(); crown.position.set(cx, cy, 0); p.add(crown);
  for (let k = 0; k < 8; k++) { const fr = new THREE.Group(); fr.rotation.y = k / 8 * TAU + ph; const c1 = k % 2 ? 0x5DB26A : 0x4A9E58;
    const l1 = jpSph(.1 * s, c1, .012); l1.scale.set(2.2, .22, .8); l1.position.set(.2 * s, .04 * s, 0); l1.rotation.z = .25; fr.add(l1);
    const tip = new THREE.Group(); tip.position.set(.4 * s, .07 * s, 0); tip.rotation.z = -.75; const l2 = jpSph(.09 * s, c1, .012); l2.scale.set(2.2, .2, .7); l2.position.set(.17 * s, 0, 0); tip.add(l2); fr.add(tip); crown.add(fr); }
  [[.05, -.06, .04], [-.05, -.07, .03], [0, -.06, -.06]].forEach(([a, b, c]) => crown.add(at(jpSph(.055 * s, 0x7A5230, .01), a * s, b * s, c * s)));
  p.rotation.y = dir; g.add(at(p, x, y, z)); A.push((t) => { crown.rotation.z = Math.sin(t * 1.3 + ph) * .07; crown.rotation.x = Math.cos(t * 1.1 + ph) * .05; }); }
// 단풍나무 (빨강 · 주황 몽실)
function jpMaple(g, x, y, z, s = 1) { const t = new THREE.Group(); t.add(at(M3(new THREE.CylinderGeometry(.04 * s, .07 * s, .5 * s, 7), 0x6B4636, .015), 0, .25 * s, 0));
  [[0, .62, 0, .26, 0xE8553A], [.17, .55, .05, .19, 0xF08A3C], [-.16, .56, -.04, .2, 0xD93E36], [.03, .78, -.06, .18, 0xF2A33A]].forEach(([a, b, c, r, col]) => t.add(at(jpSph(r * s, col, .015), a * s, b * s, c * s))); g.add(at(t, x, y, z)); }
// 눈 덮인 전나무
function jpPine(g, x, y, z, s = 1) { const t = new THREE.Group(); t.add(at(M3(new THREE.CylinderGeometry(.03 * s, .04 * s, .2 * s, 6), 0x7A5440, .01), 0, .1 * s, 0));
  [[.28, .34, .3], [.22, .3, .52], [.15, .24, .72]].forEach(([r, h, yy]) => { t.add(at(M3(new THREE.ConeGeometry(r * s, h * s, 8), 0x3F7F5A, .015), 0, yy * s, 0)); t.add(at(M3(new THREE.ConeGeometry(r * .72 * s, h * .42 * s, 8), 0xFFFFFF, 0), 0, (yy + h * .3) * s, 0)); }); g.add(at(t, x, y, z)); }
// 기와 지붕 (네모 원뿔을 납작하게 · 처마 끝이 살짝 넓게)
const jpRoof = (w, d, h, c) => { const m = M3(new THREE.ConeGeometry(.7071, 1, 4, 1), c, .02); m.rotation.y = Math.PI / 4; m.scale.set(w, h, d); return m; };
const jpTorii = (s = 1, c = VERMIL) => { const t = new THREE.Group(); [-1, 1].forEach((k) => t.add(at(M3(new THREE.CylinderGeometry(.028 * s, .032 * s, .46 * s, 8), c, .012), k * .16 * s, .23 * s, 0)));
  t.add(at(M3(new THREE.BoxGeometry(.46 * s, .045 * s, .07 * s), 0x2B2B2E, .012), 0, .48 * s, 0)); t.add(at(M3(new THREE.BoxGeometry(.42 * s, .03 * s, .06 * s), c, .01), 0, .44 * s, 0)); t.add(at(M3(new THREE.BoxGeometry(.38 * s, .03 * s, .045 * s), c, .01), 0, .36 * s, 0)); return t; };
function jpMark(S, g, lv, y) { const A = [];
  if (lv === 0) { // 오키나와: 슈레이몬(붉은 2층 문) · 시사 한 쌍 · 야자수 · 히비스커스
    const gt = new THREE.Group(); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => gt.add(at(M3(new THREE.CylinderGeometry(.04, .045, .5, 8), 0xC8432E, .012), a * .3, .25, b * .1)));
    gt.add(at(M3(new THREE.BoxGeometry(.74, .08, .3), 0xC8432E, .015), 0, .52, 0)); gt.add(at(jpRoof(1.02, .5, .2, 0xD8603E), 0, .66, 0));
    gt.add(at(M3(new THREE.BoxGeometry(.42, .16, .22), 0xC8432E, .015), 0, .82, 0)); gt.add(at(M3(new THREE.BoxGeometry(.26, .07, .01), 0xF2C230, 0), 0, .83, .115)); gt.add(at(jpRoof(.66, .36, .17, 0xD8603E), 0, .97, 0));
    gt.rotation.y = .7; g.add(at(gt, -.3, y, -.45));
    [-1, 1].forEach((k) => { const sh = new THREE.Group(); const bd = jpSph(.07, 0xE8A04C, .012); bd.scale.set(1, .9, 1.2); sh.add(at(bd, 0, .07, 0)); sh.add(at(jpSph(.065, 0xE8A04C, .012), 0, .16, .05)); sh.add(at(jpSph(.075, 0xC9702E, .01), 0, .19, .01)); sh.add(at(M3(new THREE.BoxGeometry(.13, .04, .13), 0xD9D4CB, .01), 0, .02, 0)); sh.rotation.y = .7; g.add(at(sh, -.3 + k * .34, y, -.06)); });
    jpPalm(g, .45, y, -.55, A, 1, 0, -.6); jpPalm(g, -.85, y, -.3, A, .85, 2, 2.4); jpPalm(g, .72, y, -.12, A, .7, 4, -1.4);
    [[.12, -.82], [-.62, -.72], [.25, -.3]].forEach(([x, z], k) => { g.add(at(jpSph(.1, 0x5DAA5E, .012), x, y + .07, z)); g.add(at(jpSph(.045, [0xE8505B, 0xF28CB1, 0xFFB03B][k], 0), x + .03, y + .15, z + .05)); }); }
  if (lv === 1) { // 오사카: 츠텐카쿠 (꼭대기 불빛이 색을 바꿔요) · 도톤보리 운하 (유람선 · 붉은 다리) · 달리는 사람 간판 · 네온 간판 거리 · 복어 등 · 문어 타코야키
    // (옆, 앞) → 섬 좌표: 옆 = 화면 오른쪽, 앞 = 화면 쪽
    const P = (lat, fr) => [lat * .763 + fr * .646, -lat * .646 + fr * .763];
    // 츠텐카쿠: 네 다리 아치 받침 · 팔각 기둥(세로 네온) · 전망대(창 띠) · 불빛 꼭대기 · 안테나
    const tk = new THREE.Group(), STEEL = 0xDCD9E4;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => tk.add(at(M3(new THREE.BoxGeometry(.07, .36, .07), STEEL, .01), a * .15, .18, b * .15)));
    [[0, -.15, 0], [0, .15, 0], [-.15, 0, 1], [.15, 0, 1]].forEach(([x, z, r]) => { const bm = M3(new THREE.BoxGeometry(.37, .06, .06), STEEL, .008); bm.rotation.y = r * Math.PI / 2; tk.add(at(bm, x, .36, z)); });
    tk.add(at(M3(new THREE.CylinderGeometry(.09, .13, .9, 8), STEEL, .012), 0, .84, 0));
    const neon = new THREE.Mesh(new THREE.BoxGeometry(.05, .62, .02), new THREE.MeshBasicMaterial({ color: 0xFFD25A })); neon.position.set(0, .84, .12); tk.add(neon);
    tk.add(at(M3(new THREE.CylinderGeometry(.18, .15, .17, 8), 0xF2F0F6, .012), 0, 1.36, 0));
    tk.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.185, .185, .05, 8), new THREE.MeshBasicMaterial({ color: 0xFFE9A8 })), 0, 1.37, 0));
    tk.add(at(M3(new THREE.CylinderGeometry(.1, .17, .09, 8), STEEL, .01), 0, 1.49, 0));
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(.075, .085, .1, 8), new THREE.MeshBasicMaterial({ color: 0xFF7FB0 })); crown.position.y = 1.59; tk.add(crown);
    tk.add(at(M3(new THREE.CylinderGeometry(.012, .02, .28, 5), STEEL, 0), 0, 1.78, 0)); const tip = new THREE.Mesh(new THREE.SphereGeometry(.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFF5B5B })); tip.position.y = 1.93; tk.add(tip);
    tk.rotation.y = .7; { const [x0, z0] = P(-.1, -.5); g.add(at(tk, x0, y, z0)); }
    const CROWN = [0xFF7FB0, 0xFFE27A, 0x8FE3FF, 0x9EF09A, 0xC9A7FF];
    A.push((t) => { crown.material.color.setHex(CROWN[Math.floor(t * .8) % CROWN.length]); tip.visible = Math.floor(t * 1.6) % 2 === 0; neon.material.color.setHSL((t * .08) % 1, .9, .62); });
    // 도톤보리 운하: 섬 앞쪽을 가로지르는 물길 (돌 둑 · 물빛) · 붉은 다리 · 오가는 유람선
    const cf = .78, len = 1.7, [cx, cz] = P(0, cf);
    const bank = flat(new THREE.PlaneGeometry(len + .06, .44), 0x9A9590, 1); bank.rotation.z = .7; bank.position.set(cx, y + .008, cz); g.add(bank);
    const water = flat(new THREE.PlaneGeometry(len, .34), 0x3E8FC4, 1); water.rotation.z = .7; water.position.set(cx, y + .012, cz); g.add(water);
    for (let k = 0; k < 5; k++) { const [wx, wz] = P(-.6 + k * .3, cf + (k % 2 ? .05 : -.05)), wl = flat(new THREE.PlaneGeometry(.12, .015), 0xBFE6FF, .9); wl.rotation.z = .7; wl.position.set(wx, y + .016, wz); g.add(wl); }
    { const [bx, bz] = P(-.25, cf), br = new THREE.Group(); br.add(at(M3(new THREE.BoxGeometry(.14, .03, .36), VERMIL, .008), 0, .05, 0)); [-1, 1].forEach((k) => br.add(at(M3(new THREE.BoxGeometry(.012, .05, .34), VERMIL, 0), k * .065, .09, 0))); br.rotation.y = .7; g.add(at(br, bx, y, bz)); }
    const boat = new THREE.Group(); boat.add(at(M3(new THREE.BoxGeometry(.24, .05, .09), 0xFFFFFF, .008), 0, .03, 0)); boat.add(at(M3(new THREE.BoxGeometry(.14, .05, .08), 0x3F5BA9, .006), -.02, .08, 0)); boat.rotation.y = .7; g.add(boat);
    A.push((t) => { const u = Math.sin(t * .35), [bx, bz] = P(.15 + u * .55, cf + .03); boat.position.set(bx, y + .012, bz); boat.rotation.y = .7 + (Math.cos(t * .35) < 0 ? Math.PI : 0); });
    // 네온 간판 거리: 운하 뒤 둑을 따라 건물 · 세로 · 가로 간판이 깜빡여요 (글자 없이 빛 모양만)
    const NE = [0xFF5BA8, 0x5BE7FF, 0xFFE24A, 0xFF8A3D, 0xB18CFF], signs = [];
    [[-.95, .42, .5, 0xF2D3C2], [-.2, .42, .44, 0xF6E7B8]].forEach(([lat, fr, h, c], k) => { const [bx, bz] = P(lat, fr), b = new THREE.Group(); b.add(at(M3(new THREE.BoxGeometry(.24, h, .2), c, .01), 0, h / 2, 0));
      const vs = new THREE.Mesh(new THREE.BoxGeometry(.06, h * .7, .03), new THREE.MeshBasicMaterial({ color: NE[k] })); vs.position.set(-.07, h * .55, .115); b.add(vs);
      const hs = new THREE.Mesh(new THREE.BoxGeometry(.18, .07, .03), new THREE.MeshBasicMaterial({ color: NE[k + 1] })); hs.position.set(.03, h + .06, .03); b.add(hs);
      for (let q = 0; q < 3; q++) b.add(at(new THREE.Mesh(new THREE.BoxGeometry(.05, .04, .01), new THREE.MeshBasicMaterial({ color: 0xFFF3C4 })), .06, .12 + q * .12, .101));
      b.rotation.y = .7; b.scale.setScalar(1.3); g.add(at(b, bx, y, bz)); signs.push([vs, hs, k]); });
    // 달리는 사람 간판 (도톤보리 러닝맨 느낌 · 로고 · 글자 없이): 파란 하늘 · 속도선 · 트랙 · 결승 테이프를 끊으며 두 팔 번쩍 든 웃는 러너 (지도와 같은 굵은 외곽선) · 둘레 전구가 반짝여요
    { const bb = new THREE.Group(), [bx, bz] = P(-.58, .4);
      bb.add(at(M3(new THREE.BoxGeometry(.3, .5, .2), 0x5A5466, .01), 0, .25, 0));
      const art = canvasTex(256, 320, (g, W, H) => { const INKC = '#1E1A2B', SKIN = '#FFD2AE';
          // 하늘 · 속도선 · 트랙 · 결승 테이프
          const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#1F78DA'); sky.addColorStop(.7, '#7CCBFF'); sky.addColorStop(1, '#BDE6FF'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
          g.fillStyle = 'rgba(255,255,255,.22)'; [[40, 70, 70], [30, 120, 54], [46, 176, 62]].forEach(([x, y, l]) => { g.beginPath(); g.roundRect(x - l, y, l, 7, 4); g.fill(); });
          g.fillStyle = '#E7724A'; g.beginPath(); g.moveTo(0, H * .8); g.quadraticCurveTo(W / 2, H * .74, W, H * .8); g.lineTo(W, H); g.lineTo(0, H); g.fill();
          g.strokeStyle = '#FFFFFF'; g.lineWidth = 4; [.84, .9, .96].forEach((y) => { g.beginPath(); g.moveTo(0, H * y); g.quadraticCurveTo(W / 2, H * (y - .05), W, H * y); g.stroke(); });
          g.save(); g.translate(W * .52, H * .5);
          const limb = (pts, w, c) => { g.strokeStyle = INKC; g.lineWidth = w + 7; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(...pts[0]); g.quadraticCurveTo(...pts[1], ...pts[2]); g.stroke(); g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...pts[0]); g.quadraticCurveTo(...pts[1], ...pts[2]); g.stroke(); };
          const blob = (x, y, rx, ry, c, rot = 0) => { g.fillStyle = INKC; g.beginPath(); g.ellipse(x, y, rx + 3.5, ry + 3.5, rot, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
          // 뒷다리 (뒤로 차올림) · 앞다리 (무릎 올림)
          limb([[-6, 34], [-30, 62], [-58, 70]], 15, SKIN); blob(-64, 70, 11, 7, '#E8513F', .3);
          limb([[8, 34], [44, 36], [36, 78]], 15, SKIN); blob(42, 84, 12, 7, '#E8513F', .1);
          // 결승 테이프 (몸 앞을 지나요)
          g.restore(); g.strokeStyle = '#FF4D6D'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, H * .53); g.quadraticCurveTo(W * .5, H * .58, W, H * .5); g.stroke(); g.save(); g.translate(W * .52, H * .5);
          // 팔 (V 로 번쩍)
          limb([[-14, -28], [-40, -46], [-50, -84]], 13, SKIN); blob(-51, -90, 9, 9, SKIN);
          limb([[14, -28], [42, -46], [50, -84]], 13, SKIN); blob(51, -90, 9, 9, SKIN);
          // 몸: 하얀 셔츠 (빨간 띠) · 빨간 바지
          g.fillStyle = INKC; g.beginPath(); g.roundRect(-26, -38, 52, 78, 20); g.fill();
          g.fillStyle = '#E8513F'; g.beginPath(); g.roundRect(-22, 10, 44, 26, 12); g.fill();
          g.fillStyle = '#FFFFFF'; g.beginPath(); g.roundRect(-22, -34, 44, 46, 16); g.fill();
          g.fillStyle = '#E8513F'; g.fillRect(-22, -12, 44, 7);
          // 얼굴: 웃는 눈 · 큰 입 · 볼
          blob(0, -62, 23, 22, SKIN);
          g.fillStyle = '#2B1E16'; g.beginPath(); g.arc(0, -66, 23, Math.PI * 1.08, Math.PI * 1.92); g.closePath(); g.fill(); g.beginPath(); g.ellipse(-14, -78, 9, 6, -.4, 0, TAU); g.fill();
          g.strokeStyle = INKC; g.lineWidth = 3.5; g.lineCap = 'round'; [-9, 9].forEach((x) => { g.beginPath(); g.arc(x, -60, 4.5, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); });
          g.fillStyle = INKC; g.beginPath(); g.moveTo(-8, -52); g.quadraticCurveTo(0, -40, 8, -52); g.closePath(); g.fill();
          g.fillStyle = 'rgba(255,120,140,.55)'; [-15, 15].forEach((x) => { g.beginPath(); g.ellipse(x, -52, 5, 3.5, 0, 0, TAU); g.fill(); });
          g.restore();
          // 반짝이 · 테두리
          g.fillStyle = '#FFF3A0'; [[34, 40], [214, 60], [222, 150]].forEach(([x, y]) => sparkle(g, x, y, 9, '#FFF3A0'));
          g.strokeStyle = '#FFFFFF'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10); });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(.42, .52), new THREE.MeshBasicMaterial({ map: art })); board.position.set(0, .78, .105); bb.add(board);
      bb.add(at(M3(new THREE.BoxGeometry(.46, .56, .03), 0x2A2346, .008), 0, .78, .085));
      const bulbs = []; for (let k = 0; k < 18; k++) { const u = k / 18, per = 2 * (.44 + .54), d = u * per, p = d < .44 ? [-.22 + d, .51] : d < .98 ? [.22, .51 - (d - .44)] : d < 1.42 ? [.22 - (d - .98), -.03] : [-.22, -.03 + (d - 1.42)];
        const b = new THREE.Mesh(new THREE.SphereGeometry(.014, 6, 4), new THREE.MeshBasicMaterial({ color: 0xFFE27A })); b.position.set(p[0], .52 + p[1], .11); bb.add(b); bulbs.push(b); }
      A.push((t) => { const on = Math.floor(t * 3) % 2; bulbs.forEach((b, k) => b.material.color.setHex((k + on) % 2 ? 0xFFE27A : 0xFFFFFF)); });
      bb.rotation.y = .7; bb.scale.setScalar(1.5); g.add(at(bb, bx, y, bz)); }
    A.push((t) => signs.forEach(([vs, hs, k]) => { vs.visible = Math.floor(t * 2 + k) % 5 !== 0; hs.material.color.setHex(NE[(Math.floor(t * .7) + k + 1) % NE.length]); }));
    // 복어 등 (가시 · 동그란 눈) — 둑 위에 매달려 흔들려요
    { const [px, pz] = P(-.05, .45), pf = new THREE.Group(), pb = jpSph(.09, 0xFFE9B0, .01); pf.add(pb); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, sp = M3(new THREE.ConeGeometry(.012, .05, 4), 0xF2B84A, 0); sp.position.set(Math.cos(a) * .09, Math.sin(a) * .09 * .6, Math.sin(a) * .04); sp.rotation.z = a - Math.PI / 2; pf.add(sp); }
      [-1, 1].forEach((k) => pf.add(at(jpSph(.015, 0x1E1A2B, 0), .06, .03, k * .045))); pf.rotation.y = .7 + Math.PI / 2; pf.position.set(px, y + .45, pz); g.add(pf); g.add(at(M3(new THREE.CylinderGeometry(.008, .008, .36, 4), 0x3A3550, 0), px, y + .18, pz)); A.push((t) => { pf.rotation.z = Math.sin(t * 1.6) * .15; }); }
    // 문어 타코야키 가게 (뒤 오른쪽)
    const tko = new THREE.Group(); tko.add(at(M3(new THREE.BoxGeometry(.4, .28, .28), 0xFFF3E0, .015), 0, .14, 0)); tko.add(at(tmesh(new THREE.BoxGeometry(.48, .08, .36), stripeTex('#E8505B', '#FFFFFF', 6), .012), 0, .34, .04));
    const oc = new THREE.Group(); oc.add(at(jpSph(.13, 0xE8505B, .015), 0, 0, 0)); [-1, 1].forEach((k) => oc.add(at(jpSph(.025, 0xFFFFFF, 0), k * .05, .02, .11)));
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, tn = M3(new THREE.CapsuleGeometry(.025, .12, 3, 6), 0xE8505B, .01); tn.position.set(Math.cos(a) * .1, -.12, Math.sin(a) * .1); tn.rotation.z = Math.cos(a) * .6; tn.rotation.x = -Math.sin(a) * .6; oc.add(tn); }
    oc.position.set(0, .62, 0); tko.add(oc); A.push((t) => { oc.position.y = .62 + Math.sin(t * 2) * .04; oc.rotation.y = Math.sin(t * .8) * .4; }); tko.rotation.y = .7; { const [ox, oz] = P(.62, -.3); g.add(at(tko, ox, y, oz)); }
    { const [tx2, tz2] = P(.75, .2); const pk = flat(new THREE.CircleGeometry(.16, 18), 0x7CCB62, 1); pk.position.set(tx2, y + .004, tz2); g.add(pk); g.add(at(jpSph(.08, 0x6DBE6A, .012), tx2, y + .06, tz2)); } }
  if (lv === 2) { // 교토: 오층탑 · 후시미이나리 도리이 길 · 단풍나무 · 모래 정원 · 떨어지는 단풍잎
    const pg = new THREE.Group(); pg.add(at(M3(new THREE.BoxGeometry(.42, .06, .42), 0xD9D4CB, .012), 0, .03, 0)); let yy = .06;
    for (let k = 0; k < 5; k++) { const w = .3 - k * .03; pg.add(at(M3(new THREE.BoxGeometry(w, .16, w), 0x9E5A3C, .012), 0, yy + .08, 0)); yy += .16; pg.add(at(jpRoof(w * 1.9, w * 1.9, .09, 0x4A4045), 0, yy + .03, 0)); yy += .05; }
    pg.add(at(M3(new THREE.CylinderGeometry(.012, .02, .36, 6), 0xC9A24A, 0), 0, yy + .18, 0)); for (let k = 0; k < 4; k++) pg.add(at(M3(new THREE.TorusGeometry(.03, .008, 4, 10), 0xC9A24A, 0), 0, yy + .08 + k * .06, 0).rotateX(Math.PI / 2)); pg.rotation.y = .7; g.add(at(pg, -.42, y, -.38));
    for (let k = 0; k < 5; k++) { const u = k / 4, t = jpTorii(.9); t.rotation.y = .7 + .9; g.add(at(t, -.85 + u * .7, y, .05 + u * .52)); }
    jpMaple(g, .42, y, -.55, 1.05); jpMaple(g, .68, y, -.12, .75);
    // 모래 정원 (가레산스이): 돌 하나 둘레로 갈퀴 자국 고리 · 이끼 섬
    { const gx = .12, gz = .42, gd = flat(new THREE.CircleGeometry(.34, 28), 0xF3EBD8, 1); gd.position.set(gx, y + .004, gz); g.add(gd); g.add(at(jpSph(.09, 0x8C8A86, .012), gx, y + .04, gz)); for (let k = 1; k <= 3; k++) { const rg = flat(new THREE.RingGeometry(.1 + k * .07, .115 + k * .07, 28), 0xC9BFAE, 1); rg.position.set(gx, y + .006, gz); g.add(rg); }
      [[-.62, .55, .16], [.6, .38, .12], [-.15, -.85, .14]].forEach(([x, z, r]) => { const m = flat(new THREE.CircleGeometry(r, 16), 0x8FBF6A, 1); m.position.set(x, y + .006, z); g.add(m); g.add(at(jpSph(r * .45, 0x7FB25E, .01), x, y + .03, z)); }); }
    const pt = []; for (let k = 0; k < 12; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.06, .05), new THREE.MeshBasicMaterial({ color: [0xE8553A, 0xF08A3C, 0xF2C230][k % 3], side: THREE.DoubleSide, transparent: true })); m.userData = { x: (rnd() - .5) * 1.8, z: (rnd() - .5) * 1.4, ph: rnd() }; g.add(m); pt.push(m); }
    A.push((t) => pt.forEach((m) => { const u = m.userData, q = (t * .16 + u.ph) % 1; m.position.set(u.x + Math.sin(t * 1.2 + u.ph * 9) * .25, y + 1.8 - q * 1.9, u.z + q * .3); m.rotation.set(t * 2 + u.ph * 5, t * 1.5, 0); m.material.opacity = q > .85 ? (1 - q) * 6.6 : 1; })); }
  if (lv === 3) { // 도쿄: 도쿄 타워 (빨강 · 하양 띠) · 빌딩 · 꼭대기 불빛
    const tw = new THREE.Group(), RW = (n) => stripeTex('#E8503A', '#FFFFFF', n, false);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const lg = tmesh(new THREE.CylinderGeometry(.025, .04, .62, 5), RW(2), .01); lg.position.set(a * .17, .29, b * .17); lg.rotation.z = -a * .28; lg.rotation.x = b * .28; tw.add(lg); });
    const b1 = tmesh(new THREE.CylinderGeometry(.11, .2, .7, 4), RW(4), .015); b1.rotation.y = Math.PI / 4; tw.add(at(b1, 0, .9, 0)); tw.add(at(M3(new THREE.BoxGeometry(.3, .09, .3), 0xFFFFFF, .012), 0, 1.27, 0));
    const b2 = tmesh(new THREE.CylinderGeometry(.04, .11, .55, 4), RW(4), .012); b2.rotation.y = Math.PI / 4; tw.add(at(b2, 0, 1.59, 0)); tw.add(at(M3(new THREE.BoxGeometry(.14, .06, .14), 0xFFFFFF, .01), 0, 1.84, 0)); tw.add(at(M3(new THREE.CylinderGeometry(.01, .025, .4, 5), 0xE8503A, 0), 0, 2.06, 0));
    const tl = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFFE27A })); tl.position.y = 2.28; tw.add(tl); A.push((t) => { tl.scale.setScalar(.7 + (Math.sin(t * 4) * .5 + .5) * .6); }); g.add(at(tw, -.4, y, -.4));
    [[.38, -.55, .3, .75, 0xCFE7F5, 0x3F5BA9], [.7, -.2, .26, .5, 0xF7C9D2, 0xD0798E], [.08, -.8, .24, .55, 0xFFE7A8, 0xE8A93C], [-.85, .2, .22, .4, 0xE9E2F8, 0x8E6CF0]].forEach(([x, z, w, h, c, r]) => { const b = building(x, y, z, w, h, w, c, r, 0xFFF3C4, .2); b.scale.setScalar(1); g.add(b); });
    // 작은 공원 두 곳
    [[.55, .2, .2], [-.8, -.35, .16]].forEach(([x, z, r]) => { const pk = flat(new THREE.CircleGeometry(r, 18), 0x7CCB62, 1); pk.position.set(x, y + .004, z); g.add(pk); });
    // 시부야 같은 횡단보도 (하얀 줄) · 가로수
    for (let k = 0; k < 6; k++) { const st = flat(new THREE.PlaneGeometry(.06, .36), 0xFFFFFF, .95); st.rotation.z = .7; st.position.set(-.15 + Math.cos(.7) * (k - 2.5) * .1, y + .006, .45 - Math.sin(.7) * (k - 2.5) * .1); g.add(st); }
    for (let k = 0; k < 6; k++) { const st = flat(new THREE.PlaneGeometry(.06, .36), 0xFFFFFF, .95); st.rotation.z = .7 + Math.PI / 2; st.position.set(-.55 + Math.sin(.7) * (k - 2.5) * .1, y + .006, .05 + Math.cos(.7) * (k - 2.5) * .1); g.add(st); }
    [[.55, .2], [-.85, -.3], [.2, .75]].forEach(([x, z]) => { g.add(at(M3(new THREE.CylinderGeometry(.02, .025, .16, 6), 0x7A5440, 0), x, y + .08, z)); g.add(at(jpSph(.09, 0x6DBE6A, .012), x, y + .2, z)); }); }
  if (lv === 4) { // 삿포로: 시계탑 · 눈사람 · 눈 덮인 전나무 · 눈 내림
    const ct = new THREE.Group(); ct.add(at(M3(new THREE.BoxGeometry(.6, .34, .38), 0xF7F4EE, .015), 0, .17, 0)); ct.add(at(jpRoof(.86, .56, .2, 0xC8433A), 0, .44, 0));
    for (let k = 0; k < 3; k++) ct.add(at(M3(new THREE.BoxGeometry(.08, .12, .01), 0x7FA7E8, 0), -.18 + k * .18, .18, .195));
    ct.add(at(M3(new THREE.BoxGeometry(.2, .32, .2), 0xF7F4EE, .012), 0, .66, 0)); const cf = new THREE.Mesh(new THREE.CircleGeometry(.075, 20), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c, W) => { c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.lineWidth = 8; c.strokeStyle = '#1E1A2B'; c.stroke(); c.lineCap = 'round'; c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 26); c.moveTo(64, 64); c.lineTo(90, 72); c.stroke(); }) }));
    cf.position.set(0, .7, .102); ct.add(cf); ct.add(at(jpRoof(.3, .3, .2, 0xC8433A), 0, .92, 0)); ct.add(at(M3(new THREE.CylinderGeometry(.008, .008, .2, 4), 0x1E1A2B, 0), 0, 1.1, 0)); ct.add(at(jpSph(.025, 0xE8505B, 0), 0, 1.2, 0)); ct.rotation.y = .7; g.add(at(ct, -.38, y, -.4));
    const sm = new THREE.Group(); sm.add(at(jpSph(.16, 0xFFFFFF, .015), 0, .14, 0)); sm.add(at(jpSph(.11, 0xFFFFFF, .015), 0, .36, 0)); [-1, 1].forEach((k) => sm.add(at(jpSph(.016, 0x1E1A2B, 0), k * .04, .39, .1))); const ns = M3(new THREE.ConeGeometry(.022, .1, 6), 0xFF8A3D, 0); ns.rotation.x = Math.PI / 2; sm.add(at(ns, 0, .36, .14)); sm.add(at(M3(new THREE.TorusGeometry(.085, .025, 6, 14), 0xE8505B, .01), 0, .28, 0).rotateX(Math.PI / 2)); sm.rotation.y = .7; g.add(at(sm, .38, y, -.5));
    jpPine(g, .1, y, -.85, 1); jpPine(g, -.88, y, .15, .85); jpPine(g, .7, y, -.05, .7);
    const sn = []; for (let k = 0; k < 18; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.022, 6, 4), new THREE.MeshBasicMaterial({ color: 0xFFFFFF })); m.userData = { x: (rnd() - .5) * 2, z: (rnd() - .5) * 1.6, ph: rnd() }; g.add(m); sn.push(m); }
    A.push((t) => sn.forEach((m) => { const u = m.userData, q = (t * .14 + u.ph) % 1; m.position.set(u.x + Math.sin(t * .9 + u.ph * 9) * .12, y + 2.0 - q * 2.0, u.z); })); }
  if (A.length) S.ticks.push((t) => A.forEach((f) => f(t))); }
// ---------- 일본 맵 배경 (한 장 그림 · 마쓰리 밤): 남보라 밤하늘 · 달 · 별 · 제등 줄 · 불꽃 · 달빛 후지산 · 겹산(오층탑 · 소나무 · 도리이) · 구름 바다 (구름은 3D) ----------
// 산 줄기 실루엣 (봉우리 목록 [x, y] · 아래는 바닥까지)
// 은은한 테두리 빛: 같은 선을 넓고 옅게 → 좁고 진하게 여러 번 그어요 (산 경계가 빛을 받아 은은하게 빛나요)
function jpRim(g, path, rgb, k = 1) { if (!rgb) return; [[16, .06], [8, .12], [3.5, .3], [1.5, .5]].forEach(([w, a]) => { g.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * k})`; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); path(); g.stroke(); }); }
function jpRidge(g, W, H, pts, col, y1, rim) { const top = () => pts.forEach(([x, y], k) => { if (!k) g.moveTo(x * W, y * H); else { const [px, py] = pts[k - 1]; g.quadraticCurveTo((px + x) / 2 * W, Math.min(py, y) * H + 18, x * W, y * H); } });
  g.beginPath(); g.moveTo(-10, y1); pts.forEach(([x, y], k) => { if (!k) g.lineTo(x * W, y * H); else { const [px, py] = pts[k - 1]; g.quadraticCurveTo((px + x) / 2 * W, Math.min(py, y) * H + 18, x * W, y * H); } }); g.lineTo(W + 10, y1); g.lineTo(W + 10, H); g.lineTo(-10, H); g.closePath(); g.fillStyle = col; g.fill(); if (rim) jpRim(g, top, rim[0], rim[1]); }
// 소나무 실루엣 (층층이 납작한 잎 덩어리)
function jpPineSil(g, x, y, s, col) { g.fillStyle = col; g.fillRect(x - 2 * s, y - 34 * s, 4 * s, 34 * s);
  [[-14, -30, 16], [10, -40, 14], [-4, -50, 12], [16, -24, 10]].forEach(([dx, dy, r]) => { g.beginPath(); g.ellipse(x + dx * s, y + dy * s, r * s * 1.4, r * s * .55, 0, 0, TAU); g.fill(); }); }
// 오층탑 실루엣 (붉은 지붕 · 진한 몸)
function jpPagodaSil(g, x, y, s) { for (let k = 0; k < 5; k++) { const w = (30 - k * 4) * s, yy = y - k * 15 * s; g.fillStyle = '#7A3E3A'; g.fillRect(x - w * .35, yy - 12 * s, w * .7, 12 * s);
    g.fillStyle = '#B8433A'; g.beginPath(); g.moveTo(x - w, yy - 10 * s); g.quadraticCurveTo(x, yy - 18 * s, x + w, yy - 10 * s); g.lineTo(x + w * .6, yy - 16 * s); g.lineTo(x - w * .6, yy - 16 * s); g.closePath(); g.fill(); }
  g.fillStyle = '#C9A24A'; g.fillRect(x - 1.5 * s, y - 100 * s, 3 * s, 26 * s); }
// 제등 줄: 늘어진 줄에 붉은 · 주황 종이 등불 (번진 불빛 · 검은 위아래 테 · 세로 살)
// lit = 1 이면 불을 환하게 켠 등 (번진 빛 크게 · 밝은 몸통 · 속불)
function jpLanternLine(g, x0, y0, x1, y1, sag, n, s = 1, lit = 0) { g.strokeStyle = '#2A2346'; g.lineWidth = 2.5 * s; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1); g.stroke();
  for (let k = 1; k <= n; k++) { const u = k / (n + 1), x = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * (x0 + x1) / 2 + u * u * x1, y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * ((y0 + y1) / 2 + sag * 2) + u * u * y1 + 14 * s;
    const gr = 46 * s * (1 + .7 * lit), gl = g.createRadialGradient(x, y, 4, x, y, gr); gl.addColorStop(0, `rgba(255,${170 + 30 * lit},110,${.55 + .35 * lit})`); gl.addColorStop(1, 'rgba(255,140,100,0)'); g.fillStyle = gl; g.fillRect(x - gr, y - gr, gr * 2, gr * 2);
    g.fillStyle = lit ? (k % 3 === 1 ? '#FFB45A' : '#FF7A4A') : (k % 3 === 1 ? '#F08A3C' : '#E2473A'); g.beginPath(); g.ellipse(x, y, 13 * s, 16 * s, 0, 0, TAU); g.fill();
    g.fillStyle = lit ? 'rgba(255,246,200,.85)' : 'rgba(255,230,170,.55)'; g.beginPath(); g.ellipse(x - 3 * s * (1 - lit), y - 2 * s * (1 - lit), (5 + 4 * lit) * s, (10 + 2 * lit) * s, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(120,30,30,.45)'; g.lineWidth = 1.2 * s; for (let q = -1; q <= 1; q++) { g.beginPath(); g.ellipse(x, y, 13 * s * (1 - Math.abs(q) * .45), 16 * s, 0, 0, TAU); g.stroke(); }
    g.fillStyle = '#1E1A2B'; g.fillRect(x - 7 * s, y - 19 * s, 14 * s, 4 * s); g.fillRect(x - 7 * s, y + 15 * s, 14 * s, 4 * s); } }
// 그려 둔 불꽃 (방사형 점선 · 가운데 빛)
function jpFireworkPaint(g, x, y, r, col) { const gl = g.createRadialGradient(x, y, 2, x, y, r * 1.2); gl.addColorStop(0, 'rgba(255,240,220,.35)'); gl.addColorStop(1, 'rgba(255,240,220,0)'); g.fillStyle = gl; g.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
  g.fillStyle = col; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; for (let q = 3; q <= 7; q++) { const d = r * q / 7; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, (q === 7 ? 2.6 : 1.6), 0, TAU); g.fill(); } } }
// 후지산 눈 모자: 산 경사를 따라 내려오다 골짜기마다 길고 짧게 흘러내린 눈 (끝이 둥글어요)
// 달이 왼쪽에 있어서 왼쪽은 하얗게 빛나고 오른쪽은 푸른 그늘 · 골짜기 그늘 줄 · 능선 빛 · 아래로 이어진 눈 줄기
function jpFujiSnow(g, W, fx, fy, fb, fw) { const q = (t, x0, cx, x1) => (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1;
  const cy = fb - (fb - fy) * .35, L = (t) => [q(t, fx - W * .05, fx - fw * .32, fx - fw), q(t, fy, cy, fb)], R = (t) => [q(t, fx + W * .05, fx + fw * .32, fx + fw), q(t, fy, cy, fb)];
  const T = .27, [lx, ly] = L(T), [rx] = R(T), N = 13, DRIP = [30, 10, 22, 7, 42, 14, 9, 26, 12, 36, 8, 20, 11];
  const snow = g.createLinearGradient(lx, 0, rx, 0); snow.addColorStop(0, '#FFFFFF'); snow.addColorStop(.45, '#EEF3FF'); snow.addColorStop(.62, '#C7D1F4'); snow.addColorStop(1, '#A9B5E6'); g.fillStyle = snow;
  g.beginPath(); g.moveTo(...L(0)); for (let k = 1; k <= 8; k++) g.lineTo(...L(T * k / 8));
  for (let k = 0; k < N; k++) { const x0 = lx + (rx - lx) * k / N, x1 = lx + (rx - lx) * (k + 1) / N, xm = (x0 + x1) / 2, d = DRIP[k] * (1 - Math.abs(k / (N - 1) - .5) * .5), w = (x1 - x0) * .5;
    g.quadraticCurveTo(x0 + w * .2, ly + d * .55, xm - w * .35, ly + d * .92); g.quadraticCurveTo(xm, ly + d * 1.08, xm + w * .35, ly + d * .92); g.quadraticCurveTo(x1 - w * .2, ly + d * .55, x1, ly); }
  for (let k = 8; k >= 0; k--) g.lineTo(...R(T * k / 8)); g.closePath(); g.fill();
  // 골짜기 그늘 (오른쪽일수록 진하게) · 능선 빛 (왼쪽)
  for (let k = 1; k < N; k += 2) { const u = k / N, xm = lx + (rx - lx) * (k + .5) / N, d = DRIP[k] * .9, a = .12 + u * .3;
    g.fillStyle = `rgba(140,152,214,${a})`; g.beginPath(); g.moveTo(fx + (u - .5) * W * .03, fy + 6); g.quadraticCurveTo(xm - 6, ly - 10, xm - 3, ly + d * .7); g.lineTo(xm + 3, ly + d * .7); g.quadraticCurveTo(xm + 4, ly - 14, fx + (u - .5) * W * .03 + 4, fy + 6); g.closePath(); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.lineCap = 'round'; for (let k = 0; k < 3; k++) { const xm = lx + (rx - lx) * (k * 2 + .5) / N * .9; g.beginPath(); g.moveTo(fx - W * .03 + k * 3, fy + 4); g.quadraticCurveTo(xm + 10, ly - 20, xm, ly + 12); g.stroke(); }
  // 꼭대기: 분화구 테두리 빛
  g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(fx - W * .01, fy + 2, W * .045, 4, 0, 0, TAU); g.fill();
  // 아래로 이어진 가는 눈 줄기 (흘러내린 끝에서)
  [[4, .7], [9, .6]].forEach(([k, s]) => { const xm = lx + (rx - lx) * (k + .5) / N, y0 = ly + DRIP[k] * .8, len = 40 * s; g.fillStyle = k > 6 ? 'rgba(170,182,232,.55)' : 'rgba(236,242,255,.6)';
    g.beginPath(); g.moveTo(xm - 3, y0); g.quadraticCurveTo(xm - 2 + (k - 6) * .8, y0 + len * .6, xm + (k - 6) * 1.6, y0 + len); g.quadraticCurveTo(xm + 2 + (k - 6) * .8, y0 + len * .6, xm + 3, y0); g.closePath(); g.fill(); }); }
// 혜성 꼬리 (신카이 감독 영화 같은 하늘 느낌 · 직접 그린 것): 오른쪽 위에서 왼쪽 아래로 · 청록 → 흰색 → 분홍 빛 띠 · 두 갈래로 갈라지고 붉은 조각이 빛나요 · 갈라진 자리 십자 빛
function jpComet(g, W, H, a = 1) { const streak = (x0, y0, x1, y1, ws) => { ws.forEach(([w, al]) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(120,226,255,${al * a * .2})`); gr.addColorStop(.45, `rgba(170,240,255,${al * a})`); gr.addColorStop(.8, `rgba(255,255,255,${al * a})`); gr.addColorStop(1, `rgba(255,140,210,${al * a})`);
      g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + 18, (y0 + y1) / 2 - 10, x1, y1); g.stroke(); }); };
  const sx = W * .44, sy = H * .17;
  streak(W * .8, -H * .05, sx, sy, [[30, .08], [16, .16], [8, .4], [3, .95]]);
  streak(sx, sy, W * .22, H * .38, [[18, .1], [9, .28], [4, .7], [1.8, 1]]);
  streak(sx, sy, W * .31, H * .35, [[10, .1], [5, .3], [2, .8]]);
  const fx = W * .31, fy = H * .35, fr = g.createRadialGradient(fx, fy, 1, fx, fy, 16); fr.addColorStop(0, `rgba(255,170,170,${a})`); fr.addColorStop(.4, `rgba(255,80,110,${.6 * a})`); fr.addColorStop(1, 'rgba(255,80,110,0)'); g.fillStyle = fr; g.beginPath(); g.arc(fx, fy, 16, 0, TAU); g.fill();
  g.fillStyle = `rgba(255,255,255,${.7 * a})`; [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => { g.beginPath(); g.moveTo(sx + dy * 2, sy + dx * 2); g.lineTo(sx + dx * (dx ? 70 : 3) , sy + dy * (dy ? 70 : 3)); g.lineTo(sx - dy * 2, sy - dx * 2); g.closePath(); g.fill(); });
  const fl = g.createRadialGradient(sx, sy, 0, sx, sy, 22); fl.addColorStop(0, `rgba(255,255,255,${.9 * a})`); fl.addColorStop(1, 'rgba(255,220,240,0)'); g.fillStyle = fl; g.beginPath(); g.arc(sx, sy, 22, 0, TAU); g.fill(); }
// 은하수: 비스듬한 옅은 빛 띠 + 촘촘한 작은 별
function jpMilkyWay(g, W, H, a) { g.save(); g.translate(W * .5, H * .2); g.rotate(-.5); const band = g.createLinearGradient(0, -60, 0, 60); band.addColorStop(0, 'rgba(180,200,255,0)'); band.addColorStop(.5, `rgba(190,210,255,${.22 * a})`); band.addColorStop(1, 'rgba(180,200,255,0)'); g.fillStyle = band; g.fillRect(-W, -60, W * 2, 120);
  for (let k = 0; k < 260; k++) { const x = (rnd() - .5) * W * 2, y = (rnd() + rnd() - 1) * 55; g.fillStyle = `rgba(235,242,255,${(.3 + rnd() * .6) * a})`; g.beginPath(); g.arc(x, y, .6 + rnd() * 1.2, 0, TAU); g.fill(); } g.restore(); }
// 낮 뭉게구름 (높이 솟은 적운): 위는 햇빛에 하얗게 · 아래는 푸른 그늘
function jpCumulus(g, x, y, w, h) { const B = [[0, 0, .3], [.22, -.12, .26], [.42, -.3, .28], [.58, -.12, .24], [.78, 0, .22], [.36, -.5, .22], [.5, -.62, .18], [.2, -.32, .2], [.66, -.36, .2]];
  B.forEach(([bx, by, r]) => { g.fillStyle = 'rgba(176,198,230,.95)'; g.beginPath(); g.arc(x + bx * w, y + by * h + r * w * .18, r * w, 0, TAU); g.fill(); });
  B.forEach(([bx, by, r]) => { const cx = x + bx * w - r * w * .12, cy = y + by * h - r * w * .12, gr = g.createRadialGradient(cx - r * w * .3, cy - r * w * .35, 0, cx, cy, r * w); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(.7, '#F4F8FF'); gr.addColorStop(1, '#DCE8F8'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r * w * .92, 0, TAU); g.fill(); });
  g.fillStyle = 'rgba(176,198,230,.9)'; g.fillRect(x - w * .1, y + h * .02, w * 1.0, h * .06); }
// 마쓰리 밤: 남보라 밤하늘 · 둥근 달 · 별 · 달빛 후지산 · 불 켜진 오층탑 · 제등 줄 · 그려 둔 불꽃 · 밤 구름 · 구름 바다 · 안개
// 시간대별 하늘 · 조명 (일본 맵). under = 아래에서 올라오는 따뜻한 빛 [r, g, b, 세기] · lanterns = 'none'(등불 줄 없음) | 'lit'(환하게) · stars = 별을 더 많이 (그림 별 + 반짝이는 3D 별) · noRim = 산 경계 빛 끄기. 기본은 evening(저녁 7시 반). day = 낮(달 대신 해 · 별 · 불꽃 · 반딧불 없음). 개발 중 비교: globalThis.__jpMood = 'dawn' 등으로 바꾸고 지도를 다시 만들어요
const JP_MOODS = {
  morning: { day: true, cumulus: true, sky: ['#5FA8E8', '#7CBDF0', '#A6D3F6', '#CFE6F8', '#E6F0F8', '#EEF3F8'], glow: .55, ridge: ['#8FA8D8', '#A6BCE2', '#BCCDEA'], fuji: ['#5A80C8', '#7A9AD6', '#A8BDE4'], sea: ['rgba(230,240,250,0)', 'rgba(240,246,252,.92)', '#F4F8FC'], bank: [['rgba(244,248,253,.9)', 'rgba(196,212,234,.5)'], ['rgba(248,251,254,.92)', 'rgba(204,218,238,.5)'], ['rgba(252,253,255,.96)', 'rgba(212,224,240,.5)']], hemi: [0xFFFFFF, 0xC9D6E6, 2.2], dir: [0xFFF6E8, 2.2], cloud: [0xFFFFFF, 0xC8D8EE, .25], fog: 0xF2F6FC },
  noon: { day: true, cumulus: true, sky: ['#3E8EE0', '#5EA6EC', '#86C0F2', '#B4D9F6', '#D6EAF8', '#E6F1FA'], glow: .6, ridge: ['#7F9FD6', '#98B4E0', '#B2C8E8'], fuji: ['#4A74C4', '#6C90D2', '#9DB6E2'], sea: ['rgba(236,244,252,0)', 'rgba(246,250,254,.95)', '#FAFCFE'], bank: [['rgba(248,251,254,.92)', 'rgba(200,216,238,.5)'], ['rgba(250,252,255,.94)', 'rgba(208,222,240,.5)'], ['rgba(253,254,255,.97)', 'rgba(216,228,244,.5)']], hemi: [0xFFFFFF, 0xD2DEEC, 2.4], dir: [0xFFFFF4, 2.4], cloud: [0xFFFFFF, 0xD6E4F4, .3], fog: 0xF6F9FD },
  dawn: { sky: ['#24306A', '#41569A', '#7F95CC', '#D9B8D4', '#EBD3DF', '#DCD6EE'], glow: .4, ridge: ['#6070A8', '#7A86BA', '#9AA2CC'], fuji: ['#3E58A0', '#5E74B6', '#9A9ECC'], sea: ['rgba(190,196,232,0)', 'rgba(206,210,240,.9)', '#CCD0EE'], bank: [['rgba(214,214,242,.85)', 'rgba(150,156,204,.5)'], ['rgba(226,226,246,.9)', 'rgba(162,168,212,.5)'], ['rgba(236,236,250,.95)', 'rgba(172,176,218,.5)']], hemi: [0xE4EAFF, 0x98A2CC, 1.9], dir: [0xFFE4E0, 1.7], cloud: [0xE6E8FA, 0x8A94C8, .42], fog: 0xC9CEEE },
  sunset: { under: [255, 176, 104, .45], lanterns: 'none', stars: 1, sky: ['#302E74', '#5E509E', '#BE80B0', '#F4A98A', '#F6C3A2', '#E7B9C2'], glow: .42, ridge: ['#8A6FA8', '#A67FAE', '#C59BB8'], fuji: ['#5A5CA8', '#7C70B6', '#C08FB4'], sea: ['rgba(236,178,170,0)', 'rgba(244,196,188,.9)', '#E9C2CC'], bank: [['rgba(246,206,200,.85)', 'rgba(204,150,168,.5)'], ['rgba(250,220,212,.9)', 'rgba(214,166,182,.5)'], ['rgba(252,232,226,.95)', 'rgba(222,178,192,.5)']], hemi: [0xFFE6D8, 0xC79CA8, 2.0], dir: [0xFFD2A6, 2.0], cloud: [0xF7DDE2, 0xC98AA0, .4], fog: 0xF0CFD4 },
  evening: { milky: .35, sky: ['#13235A', '#25408A', '#4B5FA8', '#9C78B8', '#E8A0B4', '#F4C0B8'], glow: .6, ridge: ['#4A4E8E', '#6A5E9E', '#8C74AA'], fuji: ['#2E4690', '#4A5CA4', '#8E78B0'], sea: ['rgba(200,160,200,0)', 'rgba(220,178,210,.9)', '#D8B4D4'], bank: [['rgba(226,190,220,.85)', 'rgba(160,126,180,.5)'], ['rgba(236,204,228,.9)', 'rgba(172,138,190,.5)'], ['rgba(244,218,236,.95)', 'rgba(182,150,198,.5)']], hemi: [0xF0E0FA, 0xA08CC0, 1.85], dir: [0xFFE0CC, 1.8], cloud: [0xEADCF6, 0xA286C4, .42], fog: 0xD2BCE0 },
  night: { milky: 1, under: [255, 150, 92, .55], sky: ['#081028', '#0F2152', '#1A3A7A', '#2A5596', '#3B6AA8', '#4A78B0'], glow: .45, ridge: ['#1D2F5C', '#24386A', '#2E4478'], fuji: ['#1E2E64', '#2A3C78', '#3B4E8A'], sea: ['rgba(70,100,160,0)', 'rgba(88,120,180,.9)', '#5A78B4'], bank: [['rgba(110,140,196,.85)', 'rgba(58,82,138,.55)'], ['rgba(126,156,208,.9)', 'rgba(66,92,148,.55)'], ['rgba(140,168,216,.95)', 'rgba(74,100,156,.55)']], hemi: [0xBFD4FF, 0x4A5C8C, 1.5], dir: [0xFFE2C0, 1.45], cloud: [0xC8D6F4, 0x3E5A9A, .32], fog: 0x6F88C0 },
  midnight: { milky: 1, under: [255, 140, 86, .6], sky: ['#040A1C', '#091637', '#11265A', '#1B3672', '#244282', '#2C4A8A'], glow: .4, ridge: ['#121E42', '#18264E', '#1F305C'], fuji: ['#14204C', '#1C2A5A', '#283868'], sea: ['rgba(44,64,116,0)', 'rgba(56,78,132,.9)', '#3A5490'], bank: [['rgba(74,98,152,.85)', 'rgba(36,52,96,.6)'], ['rgba(86,110,164,.9)', 'rgba(42,60,106,.6)'], ['rgba(98,122,174,.95)', 'rgba(48,66,114,.6)']], hemi: [0xA8BEEE, 0x34446E, 1.25], dir: [0xFFD8B0, 1.3], cloud: [0x9CB0DC, 0x2A3E74, .28], fog: 0x46609A },
};
const jpMood = () => JP_MOODS[globalThis.__jpMood] || JP_MOODS.sunset;
/** 산 경계 빛 색 (낮은 흰빛 · 노을은 복숭아빛 · 밤은 따뜻한 달빛) */
const jpRimRGB = (M) => (M.noRim ? null : M.day ? [255, 255, 255] : M.under && M.under[1] > 170 ? [255, 214, 186] : [255, 228, 206]);
function jpSky(g, W, H) { const M = jpMood();
  const sky = g.createLinearGradient(0, 0, 0, H); [0, .22, .42, .6, .8, 1].forEach((o, k) => sky.addColorStop(o, M.sky[k])); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // 별 (밤만)
  if (!M.day) for (let k = 0; k < (M.stars ? 300 : 120); k++) { const x = rnd() * W, y = rnd() * H * .5, r = .8 + rnd() * 1.8; g.fillStyle = `rgba(255,248,230,${.4 + rnd() * .6})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  if (!M.day) [[.12, .06], [.48, .04], [.9, .17], [.34, .29], ...(M.stars ? [[.06, .22], [.27, .11], [.7, .05], [.96, .08], [.58, .3], [.8, .26], [.18, .4], [.44, .42]] : [])].forEach(([x, y], k) => sparkle(g, x * W, y * H, k < 4 ? 7 : 5));
  if (M.milky) jpMilkyWay(g, W, H, M.milky);

  // 달 · 해 뒤 번진 빛 (달 · 해 자체는 3D · BUILD.japan)
  const mx = W * .2, my = H * .17, gl = g.createRadialGradient(mx, my, 40, mx, my, 280); gl.addColorStop(0, `rgba(255,239,200,${M.glow})`); gl.addColorStop(1, 'rgba(255,236,190,0)'); g.fillStyle = gl;
  // 빛이 닿는 둥근 자리(반지름 280)만 칠해요 — 그 밖은 투명이라 그림은 같고, 폰 그림판이 칠할 픽셀이 반쯤으로 줄어요
  g.fillRect(0, 0, Math.min(W, mx + 290), Math.min(H * .5, my + 290));
  // 그려 둔 불꽃 (밤만)
  // 밤 불꽃 · 별똥별은 3D 로 움직여요 (BUILD.japan · 하늘 불꽃 · 별똥별)
  // 먼 산줄기
  jpRidge(g, W, H, [[-.05, .38], [.12, .31], [.26, .37], [.82, .36], [.95, .3], [1.05, .35]], M.ridge[0], H * .5, [jpRimRGB(M), .7]);
  // 낮: 먼 산 위로 솟은 뭉게구름
  if (M.cumulus) { jpCumulus(g, -W * .1, H * .36, W * .46, H * .26); jpCumulus(g, W * .7, H * .34, W * .42, H * .24); }
  // 달빛 후지산 (남색 · 눈 모자는 연하늘)
  const fx = W * .62, fy = H * .085, fb = H * .47, fw = W * .78;
  const fj = g.createLinearGradient(0, fy, 0, fb); fj.addColorStop(0, M.fuji[0]); fj.addColorStop(.6, M.fuji[1]); fj.addColorStop(1, M.fuji[2]); g.fillStyle = fj;
  g.beginPath(); g.moveTo(fx - fw, fb); g.quadraticCurveTo(fx - fw * .32, fb - (fb - fy) * .35, fx - W * .05, fy); g.lineTo(fx + W * .05, fy); g.quadraticCurveTo(fx + fw * .32, fb - (fb - fy) * .35, fx + fw, fb); g.closePath(); g.fill();
  g.fillStyle = 'rgba(150,170,255,.14)'; g.beginPath(); g.moveTo(fx - W * .05, fy); g.quadraticCurveTo(fx - fw * .32, fb - (fb - fy) * .35, fx - fw, fb); g.lineTo(fx - W * .2, fb); g.closePath(); g.fill();
  jpFujiSnow(g, W, fx, fy, fb, fw);
  // 후지산 경계 빛: 양쪽 비탈 윤곽이 은은하게 빛나요
  jpRim(g, () => { g.moveTo(fx - fw, fb); g.quadraticCurveTo(fx - fw * .32, fb - (fb - fy) * .35, fx - W * .05, fy); g.lineTo(fx + W * .05, fy); g.quadraticCurveTo(fx + fw * .32, fb - (fb - fy) * .35, fx + fw, fb); }, jpRimRGB(M), 1);
  // 혜성 꼬리 (후지산 왼쪽 하늘 · 낮엔 옅게)
  if (M.day) jpComet(g, W, H, .55);
  const mist = (y, h, a) => { const gr = g.createLinearGradient(0, y - h, 0, y + h); gr.addColorStop(0, 'rgba(150,120,200,0)'); gr.addColorStop(.5, `rgba(170,140,210,${a})`); gr.addColorStop(1, 'rgba(150,120,200,0)'); g.fillStyle = gr; g.fillRect(0, y - h, W, h * 2); };
  mist(H * .46, 36, .55);
  // 앞 산줄기 + 불 켜진 오층탑 · 소나무 · 도리이
  jpRidge(g, W, H, [[-.05, .5], [.1, .46], [.3, .52], [.55, .5], [.74, .44], [.9, .48], [1.05, .46]], M.ridge[1], H * .62, [jpRimRGB(M), .85]);
  jpPagodaSil(g, W * .88, H * .47, .9); g.fillStyle = 'rgba(255,214,140,.9)'; for (let k = 0; k < 5; k++) g.fillRect(W * .88 - 3, H * .47 - k * 13.5 - 8, 6, 4);
  jpPineSil(g, W * .22, H * .465, .8, '#3A2E66'); jpPineSil(g, W * .74, H * .455, .9, '#3A2E66'); jpPineSil(g, W * .93, H * .48, .7, '#3A2E66');
  const tx = W * .1, ty = H * .45; g.fillStyle = '#D9432F'; g.fillRect(tx - 13, ty, 4, 24); g.fillRect(tx + 9, ty, 4, 24); g.fillRect(tx - 17, ty + 5, 34, 3); g.fillStyle = '#1E1A2B'; g.beginPath(); g.moveTo(tx - 22, ty - 2); g.quadraticCurveTo(tx, ty + 3, tx + 22, ty - 2); g.lineTo(tx + 20, ty + 2); g.quadraticCurveTo(tx, ty + 6, tx - 20, ty + 2); g.closePath(); g.fill();
  mist(H * .56, 40, .5);
  jpRidge(g, W, H, [[-.05, .62], [.18, .58], [.4, .64], [.62, .6], [.85, .63], [1.05, .58]], M.ridge[2], H * .75, [jpRimRGB(M), .6]);
  // 아래: 밤 구름 바다 (바닥까지)
  const sea = g.createLinearGradient(0, H * .66, 0, H); sea.addColorStop(0, M.sea[0]); sea.addColorStop(.35, M.sea[1]); sea.addColorStop(1, M.sea[2]); g.fillStyle = sea; g.fillRect(0, H * .66, W, H * .34);
  const bank = (y, r, col, sh) => { for (let x = -r; x < W + r; x += r * .95) { const yy = y + Math.sin(x * .045) * r * .25; g.fillStyle = sh; g.beginPath(); g.arc(x, yy + r * .2, r, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, yy, r, 0, TAU); g.fill(); } };
  bank(H * .72, 34, ...M.bank[0]); bank(H * .8, 42, ...M.bank[1]); bank(H * .9, 50, ...M.bank[2]);
  // 아래에서 올라오는 빛 (밤): 화면 아래쪽이 따뜻하게 번져요
  if (M.under) { const [r, gg, b, a] = M.under, ug = g.createLinearGradient(0, H, 0, H * .55); ug.addColorStop(0, `rgba(${r},${gg},${b},${a})`); ug.addColorStop(.45, `rgba(${r},${gg},${b},${a * .45})`); ug.addColorStop(1, `rgba(${r},${gg},${b},0)`); g.fillStyle = ug; g.fillRect(0, H * .55, W, H * .45); }
  // 제등 줄: 위 모서리를 가로질러요 (아래 줄은 3D 라서 구름 앞에 떠요)
  if (M.lanterns !== 'none') { const lit = M.lanterns === 'lit' ? 1 : 0; jpLanternLine(g, -20, H * .015, W * .55, H * .03, 30, 6, 1, lit); jpLanternLine(g, W * .45, H * .03, W + 20, H * .005, 26, 5, 1, lit); } }
/**
 * 일본 맵 하늘 그림 (680 × 860 · 전엔 bgTex): jpSky 가 처음에 하늘 그라데이션으로 판 전체를 덮어서 bgTex 의 바탕 그라데이션은 안 보여요 → 판 전체 대신
 * 오른쪽 끝 두 줄만 칠해요 (폰 그림판은 판을 줄여 칠해서 맨 오른쪽 한 줄이 반쯤만 덮여요 — 그 줄까지 전과 같은 그림). 폰에서 판 한 장 칠하는 시간을 덜어요
 */
function jpSkyTex() { const W = 680, H = 860, c = makeCanvas(); c.width = W * SKY_K; c.height = H * SKY_K; const g = c.getContext('2d'), M = jpMood(), gr = g.createLinearGradient(0, 0, 0, H); if (SKY_K !== 1) g.scale(SKY_K, SKY_K);
  gr.addColorStop(0, M.sky[0]); gr.addColorStop(1, M.sky[5]); g.fillStyle = gr; g.fillRect(W - 2, 0, 2, H); jpSky(g, W, H);
  const t = canvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
/** 섬 둘레를 도는 고래상어 크기 */
const WS_SCALE = 1.8;   // 1.0 은 너무 작았어요 (사용자 · 2026-12-03)
BUILD.japan = (EL, SC) => {
  // 영어 맵(study2)처럼 좌우로 번갈아 · 위로 갈수록 높이 (하늘 계단): 오키나와 → 오사카 → 교토 → 도쿄 → 삿포로 · 마쓰리 밤하늘 · 달빛 후지산 앞에 떠요
  const SP = [[-3.1, -9.6], [3.3, -4.9], [-3.3, -.3], [3.1, 4.3], [-2.2, 8.6]], HT = [0, 1.4, 2.8, 4.2, 5.6], SH = [SHAPES.peanut, SHAPES.squircle, SHAPES.scallop, SHAPES.squircle, SHAPES.bean], RAD = [1.5, 1.5, 1.45, 1.5, 1.55];
  const S = stage(EL, { half: 8.6, pos: CAM, target: new THREE.Vector3(0, 3.4, 0), bg: jpSkyTex(), az: [.2, 1.2] }), sc = S.sc;
  // 구름 바다 (영어 맵 study2 와 같은 방식): 아래 넓게 깔린 안개 판 + 줄지어 흘러가는 몽실 구름 — 밤이라 라벤더빛
  { const fogT = fogDiscTex();
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshBasicMaterial({ map: fogT, color: jpMood().fog, transparent: true, opacity: .85, depthWrite: false })); fp.rotation.x = -Math.PI / 2; fp.position.y = -2.9; fp.userData.bg = 1; sc.add(fp); }
  const drift = [];
  // 밤 구름 재질 (영어 맵 구름 재질은 그대로 두고 따로): 라벤더 · 달빛에 살짝 빛나요
  const JM = jpMood(), NIGHT = new THREE.MeshToonMaterial({ color: JM.cloud[0], gradientMap: grad, emissive: JM.cloud[1], emissiveIntensity: JM.cloud[2] }), night = (c) => { c.traverse((m) => { if (m.isMesh) m.material = NIGHT; }); return c; };
  for (let i = 0; i < 24; i++) { const row = Math.floor(i / 6), [x, z] = SX(-9.5 + (i % 6) * 3.6 + (row % 2) * 1.8, -15 + row * 4.4); const c = night(puffCloud(x, -3.1 + (i % 3) * .25, z, .95 + (i % 4) * .1, i + 1)); c.userData.bg = 1; sc.add(c); drift.push([c, x, i]); }
  // 제등 줄 (3D · 아래): 구름 바다 앞에 떠요 · 오키나와 섬을 가리지 않게 섬 양옆으로 두 줄 (왼쪽 짧게 · 오른쪽 길게) · 붉은 · 주황 등불이 살짝 흔들려요
  if (JM.lanterns !== 'none') { const lit = JM.lanterns === 'lit', lan = [], line = (s0, s1, n, sag) => { const pts = []; for (let k = 0; k <= 30; k++) { const u = k / 30, [x, z] = SX(s0 + u * (s1 - s0), -11.6 + u * .3); pts.push(new THREE.Vector3(x, 1.3 - Math.sin(u * Math.PI) * sag, z)); }
      const cord = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2A2346 })); cord.userData.bg = 1; sc.add(cord);
      for (let k = 1; k <= n; k++) { const p = pts[Math.round(k / (n + 1) * 30)], l = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(.32, 14, 10), new THREE.MeshBasicMaterial({ color: lit ? ((k + lan.length) % 3 === 1 ? 0xFFB45A : 0xFF7A4A) : ((k + lan.length) % 3 === 1 ? 0xF08A3C : 0xE2473A) })); body.scale.y = 1.25; l.add(body);
        if (lit) { const core = new THREE.Mesh(new THREE.SphereGeometry(.17, 10, 8), new THREE.MeshBasicMaterial({ color: 0xFFE7A0, transparent: true, opacity: .8 })); core.scale.y = 1.2; core.position.z = .14; l.add(core); }
        const halo = new THREE.Mesh(new THREE.SphereGeometry(lit ? .72 : .56, 12, 8), new THREE.MeshBasicMaterial({ color: lit ? 0xFF8A3C : 0xFFA070, transparent: true, opacity: lit ? .32 : .22, depthWrite: false })); l.add(halo);
        [-1, 1].forEach((q) => l.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .08, 10), new THREE.MeshBasicMaterial({ color: 0x1E1A2B })), 0, q * .4, 0)));
        l.position.copy(p).add(new THREE.Vector3(0, -.45, 0)); l.userData.bg = 1; sc.add(l); lan.push([l, l.position.y, lan.length]); } };
    line(-10, -5.6, 2, .5); line(-1.2, 10, 6, .9);
    S.ticks.push((t) => lan.forEach(([l, y0, k]) => { l.rotation.z = Math.sin(t * 1.4 + k) * .08; l.position.y = y0 + Math.sin(t * 1.4 + k) * .03; })); }
  // 섬 사이 하늘에 떠 있는 구름
  [[-4.8, -2.6, 1.2, .5], [4.6, 1.0, 2.4, .45], [-4.4, 4.4, 3.4, .42], [4.2, 7.2, 4.4, .38], [-3.6, 8.8, 5.6, .35], [5.2, -8.4, .6, .42]].forEach(([a, b, y, k], i) => { const [x, z] = SX(a, b), c = night(puffCloud(x, y, z, k, i + 70)); c.userData.bg = 1; sc.add(c); drift.push([c, x, i]); });
  // 가운데 구름 띠: 좌우 섬 사이(화면 가운데)를 따라 아래에서 위로 몽실몽실 · 섬보다 낮거나 사이 높이에 떠요
  [[.2, -12.2, -1.4, .62], [1.4, -8.0, -.6, .52], [-.8, -6.4, -.1, .55], [.6, -3.2, .8, .5], [-.4, -.6, 1.6, .5], [1.0, 1.6, 2.4, .46], [-.6, 3.4, 3.0, .44], [.4, 6.2, 3.9, .42], [-1.6, 10.2, 5.0, .38]].forEach(([a, b, y, k], i) => { const [x, z] = SX(a, b), c = night(puffCloud(x, y, z, k, i + 90)); c.userData.bg = 1; sc.add(c); drift.push([c, x, i + 20]); });
  S.ticks.push((t) => drift.forEach(([c, x, i]) => { c.position.x = x + Math.sin(t * .15 + i) * .5; c.scale.y = 1 + Math.sin(t * .6 + i) * .03; }));
  // 밤 조명 (저녁 7시 반쯤): 하늘빛은 밝은 보랏빛 달빛 · 해 대신 따뜻한 등불빛
  sc.traverse((o) => { if (o.isHemisphereLight) { o.color.set(JM.hemi[0]); o.groundColor.set(JM.hemi[1]); o.intensity = JM.hemi[2]; } if (o.isDirectionalLight) { o.color.set(JM.dir[0]); o.intensity = JM.dir[1]; } });
  // 아래에서 올라오는 빛 (밤): 아래 제등 줄 근처 따뜻한 점 조명 세 개 — 구름 바다 · 섬 아래가 주황빛으로 물들어요
  if (JM.under) [-6, 0, 6].forEach((a, k) => { const [x, z] = SX(a, -11.2 + k * .4), L = new THREE.PointLight(new THREE.Color(`rgb(${JM.under[0]},${JM.under[1]},${JM.under[2]})`), 16 * JM.under[3] / .55, 11, 1.4); L.position.set(x, -2.2, z); sc.add(L); });
  // 반짝이는 별 (3D · stars): 하늘 위쪽에 네 갈래 빛 별이 천천히 깜빡여요 — 화면을 늘 향하고 섬들 뒤 멀리
  if (JM.stars && !JM.day) { const f = new THREE.Vector3(0, 3.4, 0).sub(CAM).normalize(), rt = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(rt, f), hw = 8.6, hh = 8.6 * EL.height / EL.width;
    const starT = canvasTex(128, 128, (g, W2) => { const m = W2 / 2, gl = g.createRadialGradient(m, m, 0, m, m, m); gl.addColorStop(0, 'rgba(255,250,232,.9)'); gl.addColorStop(.25, 'rgba(255,246,220,.35)'); gl.addColorStop(1, 'rgba(255,246,220,0)'); g.fillStyle = gl; g.fillRect(0, 0, W2, W2);
      g.fillStyle = 'rgba(255,252,240,1)'; g.beginPath(); g.moveTo(m, 6); g.quadraticCurveTo(m, m, W2 - 6, m); g.quadraticCurveTo(m, m, m, W2 - 6); g.quadraticCurveTo(m, m, 6, m); g.quadraticCurveTo(m, m, m, 6); g.fill(); });
    starT.generateMipmaps = false; starT.minFilter = THREE.LinearFilter; const tw = [];
    for (let k = 0; k < 22; k++) { const sx = rnd() * 2 - 1, sy = 1 - rnd() * .9, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), sz = .22 + rnd() * .32;
      sp.position.set(0, 3.4, 0).addScaledVector(rt, sx * hw).addScaledVector(up, sy * hh).addScaledVector(f, 24); sp.scale.set(sz, sz, 1); sp.userData.bg = 1; sc.add(sp); tw.push([sp, sz, rnd() * TAU, .8 + rnd() * 1.6]); }
    S.ticks.push((t) => tw.forEach(([sp, sz, ph, sp2]) => { const b = .55 + Math.sin(t * sp2 + ph) * .45; sp.material.opacity = .35 + b * .65; sp.scale.set(sz * (.75 + b * .4), sz * (.75 + b * .4), 1); })); }
  // 달 (밤) · 해 (낮): 섬처럼 3D 툰 공 + 외곽선 · 달은 얕은 크레이터, 해는 빛살 고리 — 배경 그림의 빛 번짐 자리(화면 왼쪽 20% · 위 17%)에 섬들 뒤 멀리
  { const f = new THREE.Vector3(0, 3.4, 0).sub(CAM).normalize(), rt = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(rt, f);
    const hw = 8.6, hh = 8.6 * EL.height / EL.width, R = 1.35, c = new THREE.Vector3(0, 3.4, 0).addScaledVector(rt, (.2 * 2 - 1) * hw).addScaledVector(up, (1 - .17 * 2) * hh).addScaledVector(f, 26);
    if (JM.day) { const ball = mesh(new THREE.SphereGeometry(R, 40, 28), 0xFFF1B8, { line: .06, cast: false }); ball.material.emissive.setHex(0xFFD66A); ball.material.emissiveIntensity = .75; ball.position.copy(c); ball.userData.bg = 1; sc.add(ball); }
    else { // 달 (빛나는 보름달): 외곽선 없이 하얗게 빛나는 원판 (가운데 밝고 가장자리 살짝 노랗게) · 옅은 회청색 바다 무늬 · 겹겹이 번지는 달빛 — 늘 화면을 향해요
      const disc = canvasTex(512, 512, (g, W2) => { const x = W2 / 2, y = W2 / 2, Rr = W2 * .46, d = g.createRadialGradient(x - Rr * .2, y - Rr * .25, Rr * .1, x, y, Rr); d.addColorStop(0, '#FFFFFB'); d.addColorStop(.7, '#FFF7E2'); d.addColorStop(1, '#F6E7C4'); g.fillStyle = d; g.beginPath(); g.arc(x, y, Rr, 0, TAU); g.fill();
        const blob = (bx, by, r, seed) => { g.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * TAU, rr = r * (1 + .18 * Math.sin(a * 3 + seed) + .1 * Math.sin(a * 5 + seed * 2)); k ? g.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr) : g.moveTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr); } g.closePath(); g.fill(); };
        g.fillStyle = 'rgba(186,188,210,.2)'; blob(x - Rr * .25, y - Rr * .15, Rr * .32, 1); blob(x + Rr * .22, y + Rr * .2, Rr * .22, 2); blob(x + Rr * .05, y - Rr * .45, Rr * .14, 3); blob(x - Rr * .35, y + Rr * .35, Rr * .12, 4); });
      disc.generateMipmaps = false; disc.minFilter = THREE.LinearFilter;
      const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: disc, transparent: true, depthWrite: false })); moon.scale.set(R * 2 / .92, R * 2 / .92, 1); moon.position.copy(c); moon.userData.bg = 1; sc.add(moon);
      const radial = (a) => { const t = canvasTex(256, 256, (g, W2, H2) => { const gr = g.createRadialGradient(W2 / 2, H2 / 2, 0, W2 / 2, H2 / 2, W2 / 2); gr.addColorStop(0, `rgba(255,246,226,${a})`); gr.addColorStop(.35, `rgba(255,240,210,${a * .45})`); gr.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = gr; g.fillRect(0, 0, W2, H2); }); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
      const haloT = radial(1), halos = [[R * 3.4, .42], [R * 7, .21]].map(([size, op]) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloT, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(size, size, 1); sp.position.copy(c).addScaledVector(f, .5); sp.userData.bg = 1; sc.add(sp); return [sp, op]; });
      S.ticks.push((t) => halos.forEach(([sp, op], k) => { sp.material.opacity = op * (.92 + Math.sin(t * .8 + k) * .08); }));
    }
    if (JM.day) { const rays = new THREE.Group(); for (let k = 0; k < 12; k++) { const ry = new THREE.Mesh(new THREE.PlaneGeometry(.16, .5), new THREE.MeshBasicMaterial({ color: 0xFFE9A0, transparent: true, opacity: .85, side: THREE.DoubleSide })); const a = k / 12 * TAU; ry.position.set(Math.cos(a) * (R + .45), Math.sin(a) * (R + .45), 0); ry.rotation.z = a - Math.PI / 2; rays.add(ry); }
      rays.position.copy(c); rays.lookAt(c.clone().sub(f)); rays.userData.bg = 1; sc.add(rays); S.ticks.push((t) => { rays.rotation.z = t * .15; }); } }
  // 하늘 불꽃 · 별똥별 (밤만): 배경 하늘 자리(화면 비율)에 화면을 향한 판으로 띄워요 — 불꽃은 쏘아 올라가 점점 크게 퍼지며 사라지고, 별똥별은 꼬리를 끌며 하늘을 가로질러요 (계속 되풀이)
  if (!JM.day) { const f = new THREE.Vector3(0, 3.4, 0).sub(CAM).normalize(), rt = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(rt, f), hw = 8.6, hh = 8.6 * EL.height / EL.width, PX = hw * 2 / 680;
    const scr = (x, y, d = 25) => new THREE.Vector3(0, 3.4, 0).addScaledVector(rt, (x * 2 - 1) * hw).addScaledVector(up, (1 - y * 2) * hh).addScaledVector(f, d);
    const tex = (w, h, draw) => { const t = canvasTex(w, h, draw); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
    const glowSp = (map, d) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.userData.bg = 1; sc.add(sp); return sp; };
    const dotT = tex(64, 64, (g, W2) => { const m = W2 / 2, gl = g.createRadialGradient(m, m, 0, m, m, m); gl.addColorStop(0, 'rgba(255,255,255,1)'); gl.addColorStop(.3, 'rgba(255,240,220,.6)'); gl.addColorStop(1, 'rgba(255,240,220,0)'); g.fillStyle = gl; g.fillRect(0, 0, W2, W2); });
    // 불꽃 축제: 하얀 불꽃 그림 세 가지(국화 · 고리 · 반짝이)를 색으로 물들여 써요 — 판을 키우면 퍼져 보여요
    const fwT = (kind) => tex(256, 256, (g, W2) => { const m = W2 / 2, R2 = m * .92, gl = g.createRadialGradient(m, m, 2, m, m, R2); gl.addColorStop(0, 'rgba(255,255,255,.4)'); gl.addColorStop(.5, 'rgba(255,255,255,.08)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, W2, W2); g.fillStyle = '#FFFFFF';
      const dot = (x, y, r, a = 1) => { g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
      if (kind === 0) for (let k = 0; k < 30; k++) { const a = k / 30 * TAU; for (let q = 2; q <= 8; q++) dot(m + Math.cos(a) * R2 * q / 8.4, m + Math.sin(a) * R2 * q / 8.4, q === 8 ? 4.4 : 1.5 + q * .25, .4 + q / 14); }
      if (kind === 1) { for (let k = 0; k < 40; k++) { const a = k / 40 * TAU; dot(m + Math.cos(a) * R2 * .9, m + Math.sin(a) * R2 * .9, 3.6); dot(m + Math.cos(a) * R2 * .8, m + Math.sin(a) * R2 * .8, 1.8, .6); } for (let k = 0; k < 16; k++) { const a = (k + .5) / 16 * TAU; dot(m + Math.cos(a) * R2 * .42, m + Math.sin(a) * R2 * .42, 2.4, .9); } }
      if (kind === 3) for (let k = 0; k < 150; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * R2 * .95; dot(m + Math.cos(a) * d, m + Math.sin(a) * d, .8 + rnd() * 2.2, .4 + rnd() * .6); }
      g.globalAlpha = 1; });
    const KT = { 3: fwT(3) }, COLS = [0xFF8FC0, 0xFFD45A, 0x8FE6FF, 0xC9A0FF, 0xFF6F6F, 0x9EF2A8, 0xFFFFFF];
    // 불꽃 모양: 거의 반짝이(3 · 80%), 국화(0) · 고리(1)는 아주 가끔(10%씩). 금빛 버들은 해파리처럼 늘어져 보여서 뺐어요
    // 하늘 자리: 달(왼쪽 위) · 아래 섬들을 피해 위쪽 하늘에 흩어 터져요
    const SPOT = [[.44, .05], [.58, .1], [.72, .06], [.86, .12], [.95, .26], [.78, .22], [.62, .2], [.5, .14], [.36, .06], [.9, .04], [.68, .3], [.08, .36], [.52, .26], [.96, .1], [.3, .3], [.82, .34], [.06, .06]];
    const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
    const fwk = []; for (let k = 0; k < 8; k++) { const main = glowSp(KT[3]), inner = glowSp(KT[3]), rk = glowSp(dotT), fl = glowSp(dotT), cr = [0, 1, 2, 3, 4].map(() => glowSp(dotT)); fwk.push({ main, inner, rk, fl, cr, T: 2.8 + (k % 5) * .45, ph: k * .53 % 1, n: -1 }); }   // 8개 · 조금 느리게 (12개는 많고 빨랐어요 · 사용자 요청 2026-12-03)
    const FIN = 16;   // 16초마다 마지막 2초는 피날레: 모든 불꽃이 한꺼번에 연달아 터져요
    S.ticks.push((t) => { const fin = (t % FIN) > FIN - 2.4;
      fwk.forEach((w, k) => { const T2 = fin ? 1.3 + (k % 3) * .22 : w.T, cyc = t / T2 + w.ph, n = Math.floor(cyc), q = cyc - n;
        if (n !== w.n) { w.n = n; const h1 = hash(k, n), h2 = hash(n, k + 7), h3 = hash(k + n, 3); const [sx, sy] = SPOT[Math.floor(h1 * SPOT.length)];
          w.at = scr(sx + (h2 - .5) * .08, sy + (h3 - .5) * .06); w.from = w.at.clone().addScaledVector(up, -hh * .45); w.kind = 3; /* 불꽃은 전부 반짝이 (사용자 요청 2026-12-03 — 국화 · 고리는 뺐어요) */ w.R = (fin ? 78 : 46 + h3 * 52) * PX * 2.3;
          const c = COLS[Math.floor(h3 * COLS.length)], c2 = COLS[Math.floor(h1 * 97) % COLS.length]; w.main.material.map = KT[w.kind]; w.main.material.color.setHex(c); w.inner.material.map = KT[3]; w.inner.material.color.setHex(c2); w.rk.material.color.setHex(c); w.fl.material.color.setHex(0xFFF4DC); w.cr.forEach((s) => s.material.color.setHex(0xFFF6E0)); }
        const up2 = .2, k2 = (q - up2) / .7, hideAll = () => { w.main.material.opacity = w.inner.material.opacity = w.fl.material.opacity = 0; w.cr.forEach((s) => { s.material.opacity = 0; }); };
        if (q < up2) { const u = q / up2, e = 1 - (1 - u) * (1 - u); w.rk.position.lerpVectors(w.from, w.at, e); w.rk.position.addScaledVector(rt, Math.sin(u * 9 + k) * .04); w.rk.scale.setScalar(.16 + Math.sin(t * 40 + k) * .04); w.rk.material.opacity = .95 * (1 - u * .3); hideAll(); return; }
        w.rk.material.opacity = 0; if (k2 > 1) { hideAll(); return; }
        const e = 1 - Math.pow(1 - k2, 3), fade = k2 < .5 ? 1 : 1 - (k2 - .5) / .5, drop = k2 * k2 * w.R * .1;
        w.main.position.copy(w.at).addScaledVector(up, -drop); w.main.scale.setScalar(w.R * (.15 + e * .95)); w.main.material.opacity = Math.min(1, fade * 1.15); w.main.material.rotation = k + k2 * .2;
        w.inner.position.copy(w.at).addScaledVector(up, -drop * .7); w.inner.scale.setScalar(w.R * (.08 + e * .5)); w.inner.material.opacity = w.kind === 1 ? fade * .8 : fade * .55; w.inner.material.rotation = -k - k2 * .3;
        w.fl.position.copy(w.at); w.fl.scale.setScalar(w.R * (.7 - k2 * .4)); w.fl.material.opacity = Math.max(0, 1 - k2 * 5);
        // 타닥타닥: 퍼진 끝에서 하얀 반짝이가 톡톡 켜졌다 꺼져요
        w.cr.forEach((s, c) => { const a = c / 5 * TAU + w.n, d = w.R * .42 * (.6 + hash(c, w.n) * .5), on = k2 > .45 && k2 < .9 && Math.sin(t * 30 + c * 5) > .2; s.position.copy(w.at).addScaledVector(rt, Math.cos(a) * d).addScaledVector(up, Math.sin(a) * d - drop); s.scale.setScalar(.12); s.material.opacity = on ? .95 : 0; }); }); });
    // 별똥별 (너의 이름은 혜성처럼): 하늘색 꼬리 → 하얀 몸 → 분홍 머리 · 떨어지다 분홍 조각이 갈라져 나가요
    // 꼬리: 넓은 빛 → 가는 심 겹겹이. 2의 거듭제곱 크기 + 밉맵이라 비스듬히 줄어도 가는 심이 지지직 끊기지 않아요
    const tailT = (head) => { const t = canvasTex(512, 128, (g, W2, H2) => { const gr = g.createLinearGradient(0, 0, W2, 0); gr.addColorStop(0, 'rgba(80,190,255,0)'); gr.addColorStop(.35, 'rgba(100,205,255,1)'); gr.addColorStop(.72, 'rgba(225,246,255,1)'); gr.addColorStop(1, head); g.fillStyle = gr;
      [[.4, .18], [.27, .3], [.16, .6], [.07, 1]].forEach(([w, al]) => { const hw2 = H2 * w; g.globalAlpha = al; g.beginPath(); g.moveTo(0, H2 / 2); g.quadraticCurveTo(W2 * .75, H2 / 2 - hw2, W2 - hw2, H2 / 2 - hw2); g.arc(W2 - hw2, H2 / 2, hw2, -Math.PI / 2, Math.PI / 2); g.quadraticCurveTo(W2 * .75, H2 / 2 + hw2, 0, H2 / 2); g.fill(); }); g.globalAlpha = 1; });
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };   // 반복 끔: 머리 쪽 분홍이 꼬리 끝으로 번져 나오지 않게
    const flareT = tex(128, 128, (g, W2, H2) => { const c = W2 / 2, fl = g.createRadialGradient(c, c, 0, c, c, c * .4); fl.addColorStop(0, 'rgba(255,255,255,1)'); fl.addColorStop(1, 'rgba(255,220,240,0)'); g.fillStyle = fl; g.fillRect(0, 0, W2, H2);
      g.fillStyle = 'rgba(255,255,255,.9)'; [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => { g.beginPath(); g.moveTo(c + dy * 3, c + dx * 3); g.lineTo(c + dx * (dx ? c : 3), c + dy * (dy ? c : 3)); g.lineTo(c - dy * 3, c - dx * 3); g.closePath(); g.fill(); }); });
    // 섬 · 불꽃보다 앞에, 늘 같은 순서로 그려요: 섬에 가려 안 보이거나, 같은 깊이의 불꽃과 앞뒤가 프레임마다 바뀌며 깜빡이지 않게
    const onTop = (sp, k) => { sp.material.depthTest = false; sp.renderOrder = 900 + k; return sp; };
    const mkStar = (head, k) => { const tl = onTop(glowSp(tailT(head)), k), hd = onTop(glowSp(dotT), k + 1); tl.material.blending = THREE.NormalBlending; return { tl, hd }; };   // 꼬리는 보통 섞기: 밝은 후지산 위에서도 하늘색 · 분홍이 하얗게 날아가지 않아요
    // 머리가 p0 에서 d 만큼 왔을 때: 꼬리는 뒤로 len 까지 (출발점 앞으로는 안 나가요)
    const place = (s, p0, dir, d, len, wid, op) => { const ln = Math.max(.01, Math.min(len, d)), hp = p0.clone().addScaledVector(dir, d), ang = Math.atan2(dir.dot(up), dir.dot(rt));
      s.tl.position.copy(hp).addScaledVector(dir, -ln / 2); s.tl.scale.set(ln, wid, 1); s.tl.material.rotation = ang; s.tl.material.opacity = op; s.hd.position.copy(hp); s.hd.scale.setScalar(wid * .7); s.hd.material.opacity = op; };
    const main = mkStar('rgba(255,120,200,1)', 0), frag = mkStar('rgba(255,80,120,1)', 2), flare = onTop(glowSp(flareT), 4);
    // 화면 밖 오른쪽 위에서 들어와 왼쪽 아래 화면 밖으로 다 빠져나가요. 가는 길 45% 지점(후지산 위)에서 분홍 조각이 더 가파르게 갈라져요
    const C0 = scr(.84, -.05), C2 = scr(-.14, .37),   // 달(왼쪽 20% · 위 17%) 오른쪽 위를 스쳐 지나가요 (사용자 요청 2026-12-03)
      // 끝을 왼쪽 아래로 더 (사용자 요청 2026-12-03)
    SPL = .45, C3 = scr(-.1, .75);   // 작은 조각: 왼쪽 아래로 같은 기울기 그대로 화면 밖까지 (전엔 하늘 가운데 .14, .46 에서 끝나 중간에 사라져 보였어요 · 사용자 요청 2026-12-06)
    const DM = C2.clone().sub(C0), LM = DM.length(); DM.normalize();
    // 살짝 곡선으로 떨어져요: 가운데가 위로 볼록 (사용자 요청 2026-12-03)
    const PERP = rt.clone().multiplyScalar(-DM.dot(up)).addScaledVector(up, DM.dot(rt)).normalize(), BOW = -LM * .035;   // 위로 볼록 (아래로 휘어 보였어요)
    // out 을 주면 새 벡터를 만들지 않고 거기에 (매 프레임 쓰는 곳은 out 으로 — 폰에서 쓰레기 줄이기)
    // 곡선은 길 끝을 지나서도 그대로 이어져요 (끝에서 자르면 꼬리 방향이 확 꺾여 마지막에 멈칫해 보였어요 · 2026-12-03)
    const onArc = (d, out = new THREE.Vector3()) => out.copy(C0).addScaledVector(DM, d).addScaledVector(PERP, Math.sin(Math.PI * Math.max(0, d / LM)) * BOW);
    const ARC_A = new THREE.Vector3(), ARC_B = new THREE.Vector3(), ARC_C = new THREE.Vector3(), ARC_P = new THREE.Vector3();
    const C1 = onArc(LM * SPL), DF = C3.clone().sub(C1), LF = DF.length(); DF.normalize();
    const LEN = 9, LENF = 3.6, SPD = LM / 6.4;   // 조금 더 천천히 (4.6초 → 6.4초 · 사용자 요청 2026-12-03)
    // 더 예쁘게: 머리에 반짝 십자빛이 깜빡이며 돌고, 지나간 자리에 반짝이 가루가 톡톡 남았다 사라져요
    const headFl = onTop(glowSp(flareT), 5), DUST = 14, dust = Array.from({ length: DUST }, (_, k) => ({ sp: onTop(glowSp(dotT), 6 + k), at: 0, off: (hash(k, 5) - .5) * .5, col: k % 3 ? 0xFFF6FF : 0xA8E4FF }));
    dust.forEach((u) => u.sp.material.color.setHex(u.col));   // 천천히, 같은 빠르기로 쭉 (끝에서 느려지면 멈칫하는 것처럼 보였어요)
    const FALL = Math.max(LM + LEN, LM * SPL + LF + LENF) / SPD, CT = FALL + 1.2;   // 꼬리까지 화면을 다 빠져나가면 1.2초 쉬고 다음 별똥별
    const hide = (s) => { s.tl.material.opacity = s.hd.material.opacity = 0; };
    S.ticks.push((t) => { const tc = t % CT, d = tc * SPD;
      if (tc > FALL) { hide(main); hide(frag); flare.material.opacity = 0; headFl.material.opacity = 0; dust.forEach((u) => { u.sp.material.opacity = 0; }); return; }
      { const hp = onArc(d, ARC_A), tg = onArc(d + .05, ARC_B).sub(hp).normalize(); place(main, ARC_C.copy(hp).addScaledVector(tg, -d), tg, d, LEN, .7, .62); }   // 조금 더 연하게 (1 → 0.62)
      headFl.position.copy(main.hd.position); headFl.scale.setScalar(1.1 + Math.sin(t * 9) * .25); headFl.material.rotation = t * 1.5; headFl.material.opacity = .5;
      // 가루: 길 위 정해진 자리에 하나씩 — 머리가 지나가면 켜졌다가 서서히 사라져요 (전엔 꼬리 끝 가루가 머리 쪽으로 순간 이동해 별똥별이 튀어 보였어요)
      dust.forEach((u, k) => { const at = (k + .5) / DUST * LM, past = d - at, life = past < 0 ? 0 : Math.max(0, 1 - past / 3.2);
        if (life <= 0) { u.sp.material.opacity = 0; return; }
        u.sp.position.copy(onArc(at, ARC_P)).addScaledVector(up, u.off - past * .05); u.sp.scale.setScalar(.16 * life + .04);
        u.sp.material.opacity = life * (.35 + Math.max(0, Math.sin(t * 14 + k * 2.3)) * .3); });
      const df = d - LM * SPL;
      if (df < 0 || df > LF + LENF) { hide(frag); flare.material.opacity = 0; return; }
      place(frag, C1, DF, df, LENF, .45, .6);
      const v = Math.min(1, df / 3); flare.position.copy(C1); flare.scale.setScalar(1.6 * (1 - v * .5)); flare.material.opacity = (1 - v) * .65; }); }
  // 풍등: 따뜻한 종이 등이 천천히 하늘로 떠올라요 (흔들흔들 · 위에서 흐려졌다가 다시 아래에서)
  { const ls = []; for (let k = 0; k < 7; k++) { const l = new THREE.Group(); l.add(new THREE.Mesh(new THREE.CylinderGeometry(.13, .1, .26, 10), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xFFB45A : 0xFF9A4A, transparent: true })));
      const core = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFFF1B0, transparent: true })); core.position.y = -.08; l.add(core);
      const [x, z] = SX(-5.5 + k * 1.8 + (rnd() - .5), -8 + rnd() * 16); l.scale.setScalar(1.8); l.userData = { x, z, ph: k / 7 + rnd() * .1, bg: 1 }; sc.add(l); ls.push(l); }
    S.ticks.push((t) => ls.forEach((l) => { const u = l.userData, q = (t * .025 + u.ph) % 1; l.position.set(u.x + Math.sin(t * .6 + u.ph * 9) * .3, -1 + q * 10, u.z); l.rotation.z = Math.sin(t * .9 + u.ph * 5) * .08; const o = q < .1 ? q * 10 : q > .8 ? (1 - q) * 5 : 1; l.children.forEach((m) => { m.material.opacity = o; }); })); }
  // 반딧불: 섬 둘레를 천천히 떠다니며 깜빡여요 (밤만)
  if (!JM.day) { const ff = [], ffG = new THREE.SphereGeometry(.045, 6, 4); for (let k = 0; k < 34; k++) { const m = new THREE.Mesh(ffG, new THREE.MeshBasicMaterial({ color: k % 3 ? 0xE8FF8A : 0xFFF3A0, transparent: true })); const [x, z] = SX((rnd() - .5) * 11, -13 + rnd() * 24); m.userData = { x, z, y: -.6 + rnd() * 3.4, ph: rnd() * TAU, bg: 1 }; sc.add(m); ff.push(m); }
    S.ticks.push((t) => ff.forEach((m) => { const u = m.userData; m.position.set(u.x + Math.sin(t * .4 + u.ph) * .6, u.y + Math.sin(t * .7 + u.ph * 2) * .3, u.z + Math.cos(t * .35 + u.ph) * .6); m.material.opacity = .25 + (Math.sin(t * 2.2 + u.ph * 3) * .5 + .5) * .75; })); }
  const ISL = [], OFF = [.62, .18];   // 팔로 자리: 섬 가운데에서 이만큼 (랜드마크 앞)
  const landOn = (k) => { const e = ISL[k]; if (!e) return null; return () => new THREE.Vector3(e.g.position.x + OFF[0], e.g.position.y + e.top, e.g.position.z + OFF[1]); };
  SP.forEach(([a, b], i) => { const [x, z] = SX(a, b), st = (SC[i] || [])[2], C = JP_CITY[i];
    const y0 = HT[i], [g, ty] = jpIsle(sc, SH[i], RAD[i], x, z, C, i); g.position.y = y0; const mg = new THREE.Group(); mg.position.y = ty; mg.scale.setScalar(1.25); g.add(mg); jpMark(S, mg, i, 0);
    if (i === 0) jpLagoon(S, g, SH[i], RAD[i], ty);
    jpSign(g, C.en, i === 0 ? -RAD[i] * .1 : -RAD[i] * .25, ty, i === 0 ? RAD[i] * .05 : RAD[i] * .6, .7, 1.3);
    // 커밍순 섬은 색을 빼요
    if (st === 'soon') g.traverse((m) => { if (m.isMesh && m.material && !Array.isArray(m.material) && m.material !== inkMat && m.material.color && !m.material.map && !m.userData.dim) { m.material = m.material.clone(); m.material.color.lerp(new THREE.Color(0xDDD8CE), .65); if (m.material.emissive) m.material.emissive.lerp(new THREE.Color(0x3A3550), .8); m.userData.dim = 1; } });
    tagIt(g, lvInfo(S, SC, i, new THREE.Vector3(x, y0 + ty, z), C.ko)); ISL[i] = { g, top: ty };
    if (st === 'soon') { g.add(puffCloud(-.5, ty + .35, .4, .34, 87 + i)); g.add(puffCloud(.7, ty + .15, -.3, .3, 97 + i)); }
    if (i === (SC.sel != null && SC[SC.sel] ? SC.sel : SC.findIndex((q) => q[2] === 'cur'))) palloRun(S, pallo(sc, x + OFF[0], y0 + ty, z + OFF[1], 1.15), y0 + ty, { land: (info) => landOn(info.no - 1), home: landOn(i) });
    tagUnder(S, SC, i, x, y0 - .2, z, RAD[i] * .95, 6);
    S.ticks.push((t) => { g.position.y = y0 + Math.sin(t * 1.1 + i * 1.7) * .1; }); });
  // 고래상어: 오키나와 섬(츄라우미 · 맨 아래 섬) 둘레를 천천히 빙빙 돌며 헤엄쳐요 · 꼬리를 흔들며 살짝 오르내려요 (사용자 요청 2026-12-03 — 전엔 하늘 위를 가로질렀어요)
  { const [ws, , anim] = jpWhaleShark(); ws.userData.bg = 1; sc.add(ws); ws.scale.setScalar(WS_SCALE);
    const home = ISL[0], X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), UPV = new THREE.Vector3(), M = new THREE.Matrix4();
    const R = RAD[0] * 2.3, T = 26;   // 섬 가운데에서 거리 · 한 바퀴 26초
    S.ticks.push((t) => { const c = home.g.position, a = -(t / T) * TAU, y = c.y + home.top - .1 + Math.sin(t * .7) * .12;
      ws.position.set(c.x + Math.cos(a) * R, y, c.z + Math.sin(a) * R);
      // 도는 방향(접선)을 보고 헤엄쳐요 · 오르내림에 따라 고개를 살짝
      X.set(Math.sin(a), Math.cos(t * .7) * .06, -Math.cos(a)).normalize(); Z.crossVectors(X, Y).normalize(); M.makeBasis(X, UPV.crossVectors(Z, X), Z); ws.quaternion.setFromRotationMatrix(M);
      anim(t); }); }
  // 섬 밑 구름 고리 · 커밍순 구름도 밤 구름으로
  const day = CLOUD_M(); sc.traverse((m) => { if (m.isMesh && m.material === day) m.material = NIGHT; });
  return S; };


// 일본어 상황 맵: 같은 섬을 일본 분위기로 (위 JA 참고)
['travel', 'biz', 'cafe', 'campus'].forEach((n) => { BUILD[`${n}-ja`] = jaOf(n); });

/**
 * 지도 그리기 (프로토타입 PALLO3D.mount).
 * SC: 스터디 맵 [[이름, 진도, 'soon'|'cur'|'open'], …] (+ SC.sel = 고른 섬) · 상황 맵 [[장면 이름, 아이콘, 'done'|'cur'|'open'|'soon'], …]
 * onOpen(번호): 아래 카드의 버튼을 눌렀을 때
 */
export function mountWorld(host, id, SC, onOpen, firstDraw = true) {
  OPEN = onOpen;
  let f = BUILD[id];
  if (!f) {
    // 데이터 쪽(@/data/maps)이 모르는 프리셋을 미리 걸러요. 여기까지 오면 presets.ts 와 BUILD 가 어긋난 거예요
    if (__DEV__) console.warn(`[maps] BUILD '${id}' 가 없어요 — presets.ts 의 build 이름을 확인하세요. 여행 모양으로 그려요`);
    f = BUILD.travel;
  }
  rndS = RND_SEED;
  const t0 = Date.now();
  const S = f(host, SC);
  const t1 = Date.now();
  // 움직이지 않는 메시를 같은 재질끼리 하나로 합쳐 그리기 수를 줄여요 — 그림 · 움직임 · 누르기는 그대로 (merge-static.ts)
  // firstDraw = false: 첫 그림은 부르는 쪽이 나눠서 (prepSteps → draw · world-view). 합치기도 그 앞에 붙여 프레임 사이사이 나눠서 해요 (한 번에 하면 폰에서 JS 가 오래 멈춰요)
  // 개발용 사진 찍기(host.noMerge): 합치지 않아요 — 정류장 기둥만 숨기거나 보여야 하는데, 합치면 기둥 테두리가 다른 테두리와 한 메시가 돼요
  if (host.noMerge) return S;
  if (!firstDraw) {
    const merge = mergeSteps(S, (m) => {
      if (__DEV__ && m) console.log(`[gl] ${id} 합치기 메시 ${m.before} → ${m.after} · ${m.ms}ms (가장 긴 단계 ${m.longest}ms)`);
    });
    const prep = S.prepSteps;
    S.prepSteps = () => [...merge.splice(0), ...prep()];
    if (__DEV__) console.log(`[gl] ${id} 지도 만들기 ${t1 - t0}ms`);
    return S;
  }
  const m = mergeStatic(S);
  const t2 = Date.now();
  S.draw();
  // 바꾼 지도가 늦게 뜨면 어디가 오래 걸리는지 보려고 (만들기 · 합치기 · 첫 그림 = 셰이더 준비 포함)
  if (__DEV__) console.log(`[gl] ${id} 지도 만들기 ${t1 - t0}ms${m ? ` · 합치기 메시 ${m.before} → ${m.after} ${m.ms}ms` : ''} · 첫 그림 ${Date.now() - t2}ms`);
  return S;
}
export { BUILD, ICO, fogDiscTex };
