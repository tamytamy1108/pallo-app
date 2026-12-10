#!/usr/bin/env node
/**
 * 사진 지도 찍기 — 폰 라이브러리 지도는 3D 를 만들지 않고 이 사진을 보여 줘요 (사용자 결정 2026-12-10: 폰에서 3D 를 만드느라 맵 · 언어를 바꿀 때 몇 분씩 걸렸어요).
 * 개발 서버(웹 · 3D)를 헤드리스 Chrome 으로 열어 맵마다 찍어요:
 *   상황 맵 (정류장 = 작은 기둥)
 *   - <id>.webp          기본 사진 (정류장 기둥 · 팔로로 없이 · 처음 자세)
 *   - <id>-z<no>.webp    정류장을 눌러 다가간 자세의 사진 (확대해도 또렷하게 · 기둥 없이)
 *   - <id>-<st>-<no>.webp 정류장 기둥 그림 (상태별 · 투명 바탕 · 크게 찍어 확대에도 또렷)
 *   스터디 맵 (정류장 = 섬 하나 · 커밍순이면 색이 빠지고 구름이 덮여요)
 *   - <id>.webp          기본 사진 (섬 없이 · 하늘 · 구름 바다)
 *   - <id>-<st>-<no>.webp 섬 그림 (열림 · 커밍순 · 투명 바탕 · 지도 크기 그대로)
 *   - <id>-z<no>-<st>.webp 그 섬을 눌러 다가간 사진 (그 섬만 · 상태별)
 *   - src/components/library/world/photo-maps.ts  자리 · 크기 · require (앱이 읽어요)
 * 쓰는 법: 개발 서버를 켜고 (8177) `node scripts/capture-map-photos.mjs [ids]` — 지도 모양(scenes.js)을 바꾸면 다시 찍어요.
 * 다른 헤드리스 Chrome 일(측정 · 녹화)과 같이 돌리지 않아요 — 소프트웨어 GL 이 모자라 페이지가 멈춰요.
 */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { launchChrome, sleep } from './qa/cdp.mjs';

const APP = process.env.APP ?? 'http://localhost:8177';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'assets/images/world-photo');
const DATA = path.join(ROOT, 'src/components/library/world/photo-maps.ts');
/** 폰 화면 (화소 비율 3 · 기본 사진은 지도 칸의 3배) */
const W = 390;
const DPR = 3;
/** 상황 맵 기둥 그림은 다가간 배율(2.3)의 2배로 — 폰은 딱 맞지만 넓은 웹 화면(폭 700+)에선 2.5배로 늘어나 기둥 · 아이콘이 흐렸어요 (작은 그림이라 용량은 조금만 · 사용자 2026-12-11) */
const PILLAR_X = 2;
/** 정류장을 누르면 다가가는 배율 (stage focus → fly(at, 2.3)) */
const ZOOM = 2.3;
/** 움직이는 것들이 멈출 시각 (초) */
const T = 4;
/**
 * 맵마다 다른 시각 — 일본어 스터디 맵은 고래상어가 오키나와 섬 야자수 왼쪽에 옆모습으로 보이는 12초 (사용자 2026-12-10)
 * 불꽃은 따로: 피날레(16초마다 마지막 2.4초 · 모든 불꽃이 한꺼번에)인 15초로 — 불꽃 tick 만 그 시각으로 한 번 더 돌려요 (scenes '% FIN')
 */
const T_OF = { japan: 12 };
const FIRE_OF = { japan: 15 };
/**
 * 맵 종류:
 * - sit: 상황 맵 — 기둥 상태 넷 · 팔로로 키 1.45 · 지금 정류장 옆은 더 멀리
 * - study: 스터디 맵 — 섬 모양은 열림 / 커밍순 둘 (지금 · 고른 섬은 열림과 같아요) · 팔로로 키 1.15 · 섬 가운데에서 off 만큼 (scenes.js OFF)
 */
const KINDS = {
  sit: { statuses: ['done', 'cur', 'open', 'soon'], rider: 1.45, spot: [1.65, -0.8, 1.0, -0.55] },
  study: { statuses: ['open', 'soon'], rider: 1.15 },
};
/** 상황 맵 이름표가 정류장에서 앞(z)으로 나온 거리 — scenes.js stops() 의 S.label(z + r + .2 / z + r + .05) 와 같아요 (지금 정류장 r .78 · 다른 정류장 r .58) */
const LABEL_Z = { cur: 0.78 + 0.2, other: 0.58 + 0.05 };
const STUDY_OFF = { study2: [0.75, 0.15], japan: [0.62, 0.18] };
const kindOf = (id) => (STUDY_OFF[id] ? 'study' : 'sit');
/** [칩 글자 (스터디 맵은 없음), 맵 이름] */
const LANGS = [
  { ja: false, maps: [['', 'study2'], ['여행', 'travel'], ['비즈니스', 'biz'], ['카페', 'cafe'], ['캠퍼스', 'campus']] },
  { ja: true, maps: [['', 'japan'], ['여행', 'travel-ja'], ['비즈니스', 'biz-ja'], ['카페', 'cafe-ja'], ['캠퍼스', 'campus-ja']] },
];
const ONLY = process.argv.slice(2);

const findText = (txt) =>
  `(() => { const all=[...document.querySelectorAll('div,span,a,[role=tab],[role=button],[role=menuitem]')]; const el = all.filter(e=>((e.innerText && e.innerText.trim()===${JSON.stringify(txt)}) || e.getAttribute('aria-label')===${JSON.stringify(txt)}) && e.getBoundingClientRect().width>0).pop(); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; })()`;

/** 같은 글자 중 화면 맨 위쪽 것 (findText 는 마지막 것) */
const findTopText = (txt) =>
  `(() => { const els=[...document.querySelectorAll('div,span,[role=menuitem],[role=button]')].filter(e=>e.innerText && e.innerText.trim()===${JSON.stringify(txt)} && e.getBoundingClientRect().width>0).map(e=>e.getBoundingClientRect()).sort((a,b)=>a.top-b.top); const r=els[0]; return r ? {x:r.left+r.width/2,y:r.top+r.height/2} : null; })()`;

async function tap(page, txt) {
  for (let k = 0; k < 40; k++) {
    const at = await page.eval(findText(txt));
    if (at) return page.tapAt(at.x, at.y);
    await sleep(250);
  }
  throw new Error(`'${txt}' 가 없어요`);
}

/** 그 맵이 다 그려지고 카메라가 멈출 때까지 */
async function settled(page, id) {
  // 무거운 맵(카페 · 캠퍼스)은 소프트웨어 GL 로 1분 넘게 걸리기도 해요
  for (let k = 0; ; k++) {
    const ok = await page.eval(`!!(globalThis.__world && globalThis.__world[${JSON.stringify(id)}]) && !document.querySelector('[data-testid=map-wait]')`);
    if (ok) break;
    if (k > 1200) throw new Error(`${id} 지도가 5분 안에 안 그려졌어요`);
    await sleep(250);
  }
  await sleep(3500);
}

// 페이지 안에서: 사진 찍기 도우미
const HELPERS = `
window.__cap = {
  S: (id) => globalThis.__world[id],
  // 정류장(기둥 · 섬)의 번호: 정류장 정보가 붙은 조상 (테두리 · 섬 위 장식 · 섬 밑 구름까지)
  noOf: (o) => { for (let p = o; p; p = p.parent) if (p.userData && p.userData.info) return p.userData.info.no; return 0; },
  meshes: (S, keep) => { const hid = []; S.sc.traverse((o) => { if ((o.isMesh || o.isSprite || o.isLine || o.isPoints) && o.visible && !keep(o)) { o.visible = false; hid.push(o); } }); return () => hid.forEach((o) => (o.visible = true)); },
  pose: (S) => { const c = S.cam; return { p: c.position.clone(), z: c.zoom }; },
  back: (S, s) => { S.cam.position.copy(s.p); S.cam.zoom = s.z; S.cam.updateProjectionMatrix(); S.cam.updateMatrixWorld(true); },
  // 정류장 P 가 가운데로 오고 배율 Z 가 되게 (직교 카메라라 옮기기 + 키우기)
  // 다가간 자리(화면 가운데에 올 점)의 화면 몫 — 가장자리 정류장은 다가간 화면이 사진 밖으로 나가지 않게 안쪽으로 당겨요 (밖은 빈 칸이 보였어요)
  center: (S, P, Z) => { S.cam.updateMatrixWorld(true); const v = P.clone().project(S.cam), m = 1 - 1 / Z; return [(Math.max(-m, Math.min(m, v.x)) + 1) / 2, (1 - Math.max(-m, Math.min(m, v.y))) / 2]; },
  focus: (S, P, Z) => { const c = S.cam; c.updateMatrixWorld(true); const v = P.clone().project(c), m = 1 - 1 / Z; v.x = Math.max(-m, Math.min(m, v.x)); v.y = Math.max(-m, Math.min(m, v.y)); const right = P.clone().setFromMatrixColumn(c.matrixWorld, 0), up = P.clone().setFromMatrixColumn(c.matrixWorld, 1); const hw = (c.right - c.left) / 2 / c.zoom, hh = (c.top - c.bottom) / 2 / c.zoom; c.position.addScaledVector(right, v.x * hw).addScaledVector(up, v.y * hh); c.zoom = Z; c.updateProjectionMatrix(); c.updateMatrixWorld(true); },
  tick: (S) => { S.ticks.forEach((f) => f(window.__T ?? ${T})); if (window.__TF != null) S.ticks.filter((f) => String(f).includes('% FIN')).forEach((f) => f(window.__TF)); },
  // 비스듬한 면(기둥 위 아이콘 · 간판)이 흐려지지 않게 텍스처를 가장 촘촘히 걸러요 (찍을 때만)
  sharp: (S) => { const r = S.renderer(), k = r.capabilities.getMaxAnisotropy(); S.sc.traverse((o) => (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m && m.map && m.map.anisotropy !== k) { m.map.anisotropy = k; m.map.needsUpdate = true; } })); },
  shot: (S) => { __cap.tick(S); __cap.sharp(S); return S.snapshot('image/png', 1); },
  // 하늘(배경 그림)만 찍어 둬요 — 다가간 사진의 하늘을 이걸 키워 깔면, 앱에서 기본 사진을 키워 다가갈 때와 하늘이 똑같아요
  // (3D 하늘은 화면에 붙어 있어서 다가가도 그대로라, 키운 기본 사진에서 또렷한 사진으로 바꾸는 순간 해 · 후지산 · 달이 툭 작아졌어요 · 사용자 2026-12-10)
  sky: async (S) => { const show = __cap.meshes(S, () => false); const img = S.snapshot('image/png', 1).img; show(); const im = new Image(); im.src = img; await im.decode(); return im; },
  zoomSky: (S, sky, P, Z) => { const bg = S.sc.background; if (!bg || !bg.isTexture) return () => {}; const [cx, cy] = __cap.center(S, P, Z), iw = sky.width, ih = sky.height;
    const c = document.createElement('canvas'); c.width = iw; c.height = ih; c.getContext('2d').drawImage(sky, (cx - .5 / Z) * iw, (cy - .5 / Z) * ih, iw / Z, ih / Z, 0, 0, iw, ih);
    const t = new bg.constructor(c); t.colorSpace = bg.colorSpace; t.needsUpdate = true; S.sc.background = t; return () => { S.sc.background = bg; t.dispose(); }; },
  stops: (S) => { const by = new Map(); S.sc.traverse((o) => { const it = o.userData.info; if (it && !by.has(it.no)) by.set(it.no, it); }); return [...by.values()].sort((a, b) => a.no - b.no); },
};`;

/** 오래 걸리는 식 (소프트웨어 GL 로 크게 그리고 PNG 로 바꿔요) */
async function evalLong(page, expr) {
  const r = await page.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, 600000);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}

/** 기본 사진 (정류장 없이) · 정류장 자리 · 이름표 자리 · 팔로로 자리 · 상황 맵은 정류장마다 다가간 사진 */
async function base(page, id) {
  const kind = kindOf(id);
  const off = STUDY_OFF[id] ?? [0, 0];
  const b = await evalLong(page, `(() => {
    const S = __cap.S(${JSON.stringify(id)}); window.__P0 = __cap.pose(S);
    window.__show = __cap.meshes(S, (o) => !__cap.noOf(o));
    const snap = __cap.shot(S), v = (x, y, z) => snap.proj(x, y, z);
    const stops = __cap.stops(S).map((it) => {
      const X = it.at.x, Z = it.at.z, zc = __cap.center(S, it.at, ${ZOOM}).map((q, i) => q * (i ? snap.h : snap.w));
      if (${JSON.stringify(kind)} === 'study') {
        // 섬: 이름표는 섬 아래 (scenes tagUnder) — 그린 이름표 자리를 그대로 · 팔로로는 섬 가운데에서 off
        const l = snap.labels.find((q) => q.spec.kind === 'lv' && q.spec.title === it.n);
        const lab = l ? [l.xy[0], l.xy[1] + l.dy] : v(X, it.at.y, Z);
        const rd = v(X + ${off[0]}, it.at.y, Z + ${off[1]});
        return { no: it.no, n: it.n, world: [X, Z], up: v(X, it.at.y, Z)[1] - v(X, it.at.y + 1, Z)[1], at: v(X, it.at.y, Z), zc, rider: { cur: rd, other: rd }, label: { cur: lab, other: lab } };
      }
      const TOP = it.at.y - .36;
      return { no: it.no, n: it.n, world: [X, Z], up: v(X, TOP, Z)[1] - v(X, TOP + 1, Z)[1], at: v(X, it.at.y, Z), zc,
        rider: { cur: v(X + ${KINDS.sit.spot[0]}, TOP + .02, Z + ${KINDS.sit.spot[1]}), other: v(X + ${KINDS.sit.spot[2]}, TOP + .02, Z + ${KINDS.sit.spot[3]}) },
        label: { cur: v(X, TOP, Z + ${LABEL_Z.cur}).map((q, i) => (i ? q + 2 : q)), other: v(X, TOP, Z + ${LABEL_Z.other}) } };
    });
    // 지금 그려진 이름표(지금 · 다른 정류장 한 가지씩)와 위에서 셈한 자리가 같은지 — scenes.js 의 이름표 자리를 바꾸면 여기서 멈춰요
    if (${JSON.stringify(kind)} === 'sit') for (const l of snap.labels) {
      // 지금 정류장 이름표는 no, 다른 정류장(번호 동그라미)은 num 이에요 (scenes.js stops())
      const no = l.spec.kind === 'min' ? l.spec.num : l.spec.no;
      const s = stops.find((q) => q.no === no);
      if (!s) continue;
      const want = l.spec.kind === 'tag' ? s.label.cur : s.label.other;
      const got = [l.xy[0], l.xy[1] + (l.dy ?? 0)];
      if (Math.hypot(want[0] - got[0], want[1] - got[1]) > 3) throw new Error('이름표 자리가 scenes.js 와 달라요 (정류장 ' + no + ' · LABEL_Z 를 맞춰요)');
    }
    return { w: snap.w, h: snap.h, ppu: snap.ppu, img: snap.img, stops };
  })()`);
  b.zooms = {};
  if (kind === 'sit') {
    for (const s of b.stops) b.zooms[s.no] = await evalLong(page, `(async () => { const S = __cap.S(${JSON.stringify(id)}); window.__sky = window.__sky || await __cap.sky(S); const it = __cap.stops(S).find((x) => x.no === ${s.no}); const undo = __cap.zoomSky(S, window.__sky, it.at, ${ZOOM}); __cap.focus(S, it.at, ${ZOOM}); const img = __cap.shot(S).img; __cap.back(S, window.__P0); undo(); return img; })()`);
  }
  await evalLong(page, `(() => { window.__show(); __cap.back(__cap.S(${JSON.stringify(id)}), window.__P0); return 1; })()`);
  return b;
}

/**
 * 정류장(기둥 · 섬)을 하나씩 투명 바탕에 찍어요 (그 정류장 둘레만 · setViewOffset).
 * 다른 메시는 깊이만 써요(색은 안 그림) — 나무 · 건물 · 앞 섬 뒤에 가린 부분은 사진에서도 가려져요.
 * 상황 맵 기둥은 다가가도 또렷하게 2.3배의 2배(PILLAR_X)로 · 스터디 맵 섬은 지도 크기 그대로 (크게 찍으면 섬 하나가 수 MB 라 폰 메모리가 모자라요 — 다가가면 그 섬만 찍은 사진으로 바꿔요).
 * 스터디 맵은 섬마다 다가간 사진도 (그 섬만 보이게 · 이 상태로).
 */
async function sprites(page, id) {
  const study = kindOf(id) === 'study';
  // 한 번에 다 하면 무거운 맵(일본어 스터디 맵)에서 페이지가 멈춰요 — 준비 · 섬마다 · 정리를 따로 불러요
  await evalLong(page, `(() => {
    const S = __cap.S(${JSON.stringify(id)}); const r = S.renderer();
    const snap = S.snapshot('image/png', 1);
    const all = []; S.sc.traverse((o) => { if ((o.isMesh || o.isSprite || o.isLine || o.isPoints) && o.visible) all.push(o); });
    let basic = null; S.sc.traverse((o) => { if (!basic && o.isMesh && o.material && o.material.isMeshBasicMaterial) basic = o.material; });
    window.__sp = { S, r, snap, all, depth: new basic.constructor({ colorWrite: false, side: 2 }), list: __cap.stops(S), P0: __cap.pose(S), DW: r.domElement.width, DH: r.domElement.height };
    return window.__sp.list.map((it) => it.no);
  })()`);
  const nos = await page.eval('window.__sp.list.map((it) => it.no)');
  const zooms = {};
  if (study) {
    for (const no of nos) {
      // 지도의 섬 그림과 똑같이 겹쳐요: 섬 없는 바탕 위에, 섬만 (안 비치는 것은 깊이만 · 구름처럼 비치는 것은 빼고) 찍어 얹어요
      // (전엔 3D 그대로 찍어서 구름이 섬 밑을 가렸어요 — 지도에선 섬이 구름 위라, 다가가면 섬 아래가 사라지고 Lv.1 말고는 조금씩 달라 보였어요 · 사용자 2026-12-11)
      zooms[no] = await evalLong(page, `(async () => { const { S, r, P0, list, all, depth } = window.__sp; const it = list.find((x) => x.no === ${no});
        window.__sky = window.__sky || await __cap.sky(S);
        const undo = __cap.zoomSky(S, window.__sky, it.at, ${ZOOM});
        __cap.focus(S, it.at, ${ZOOM});
        const hideIsles = __cap.meshes(S, (o) => !__cap.noOf(o));
        const under = __cap.shot(S).img; hideIsles();
        const see = (m) => (Array.isArray(m) ? m : [m]).some((x) => x.transparent || x.opacity < 1);
        const keep = new Map();
        for (const o of all) {
          if (__cap.noOf(o) === it.no) continue;
          if (o.isMesh && !see(o.material)) { keep.set(o, { m: o.material }); o.material = depth; } else { keep.set(o, { v: o.visible }); o.visible = false; }
        }
        const bg = S.sc.background; S.sc.background = null; const cc = { copy(c) { this.c = c.clone(); return this; } }; r.getClearColor(cc); const ca = r.getClearAlpha(); r.setClearColor(0x000000, 0);
        const isle = __cap.shot(S).img;
        r.setClearColor(cc.c, ca); S.sc.background = bg; keep.forEach((k, o) => { if (k.m) o.material = k.m; else o.visible = k.v; });
        __cap.back(S, P0); undo();
        const load = async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; };
        const [a, b] = [await load(under), await load(isle)];
        const c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d'); g.drawImage(a, 0, 0); g.drawImage(b, 0, 0, a.width, a.height);
        return c.toDataURL('image/png'); })()`);
    }
  }
  await evalLong(page, `(() => { const { S, r } = window.__sp; window.__sp.bg = S.sc.background; S.sc.background = null; const cc = { copy(c) { this.c = c.clone(); return this; } }; r.getClearColor(cc); window.__sp.cc = cc; window.__sp.ca = r.getClearAlpha(); r.setClearColor(0x000000, 0); __cap.tick(S); return 1; })()`);
  const out = [];
  for (const no of nos) {
    const one = await evalLong(page, `(async () => {
      const { S, r, snap, all, depth, list } = window.__sp, cam = S.cam, K = ${study ? 1 : ZOOM * PILLAR_X}, W0 = snap.w, H0 = snap.h, D = window.__sp.DW / W0;
      const it = list.find((x) => x.no === ${no});
      // 지도 고리가 부르기 사이사이에 계속 돌아서(섬 둥실 · 움직임) 찍기 바로 전에 그 시각으로 다시 맞춰요 — 안 그러면 섬 그림이 다가간 사진과 몇 px 어긋나요
      __cap.tick(S);
      const see = (m) => (Array.isArray(m) ? m : [m]).some((x) => x.transparent || x.opacity < 1);
      const keep = new Map();
      for (const o of all) {
        if (__cap.noOf(o) === it.no) continue;
        if (o.isMesh && !see(o.material)) { keep.set(o, { m: o.material }); o.material = depth; } else { keep.set(o, { v: o.visible }); o.visible = false; }
      }
      let x0, y0, bw, bh;
      if (${study}) { const [px, py] = snap.proj(it.at.x, it.at.y, it.at.z), p = snap.ppu; x0 = px - 4 * p; y0 = py - 5.5 * p; bw = 8 * p; bh = 10 * p; }
      else { const [px, py] = snap.proj(it.at.x, it.at.y - .2, it.at.z), R = 1.25 * snap.ppu; x0 = px - R; y0 = py - R; bw = 2 * R; bh = 2.2 * R; }
      cam.setViewOffset(W0, H0, x0, y0, bw, bh); cam.updateProjectionMatrix(); r.setSize(Math.round(bw * K * D), Math.round(bh * K * D), false);
      const shot = S.snapshot('image/png', 1).img;
      cam.clearViewOffset(); cam.updateProjectionMatrix();
      keep.forEach((k, o) => { if (k.m) o.material = k.m; else o.visible = k.v; });
      const img = new Image(); img.src = shot; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let a = 1e9, b = 1e9, e = -1, f = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 4) { a = Math.min(a, x); b = Math.min(b, y); e = Math.max(e, x); f = Math.max(f, y); }
      if (e < 0) return null;
      const w = e - a + 1, h = f - b + 1, sx = c.width / bw, sy = c.height / bh; const cut = document.createElement('canvas'); cut.width = w; cut.height = h; cut.getContext('2d').drawImage(c, a, b, w, h, 0, 0, w, h);
      return { no: it.no, box: [x0 + a / sx, y0 + b / sy, w / sx, h / sy], img: cut.toDataURL('image/png') };
    })()`);
    if (one) out.push(one);
  }
  const wh = await evalLong(page, `(() => { const { S, r, snap, DW, DH, cc, ca, bg } = window.__sp; r.setSize(DW, DH, false); r.setClearColor(cc.c, ca); S.sc.background = bg; return { w: snap.w, h: snap.h }; })()`);
  return { ...wh, sprites: out, zooms };
}

/** 기본 사진과 정류장 그림을 같은 칸 크기로 찍었는지 — 다르면 그림 자리(비율로 셈)가 어긋나요 */
function sameSize(m, sp, id) {
  if (Math.abs(m.w - sp.w) > 1 || Math.abs(m.h - sp.h) > 1) throw new Error(`${id}: 기본 사진 ${m.w}x${m.h} · 정류장 그림 ${sp.w}x${sp.h} — 칸 크기가 달라요`);
}

// 다 만든 뒤 한 번에 바꿔 끼워요 — 그 자리에 바로 쓰면 쓰는 동안 빈 파일이라, 켜 둔 개발 서버가 'cannot be an empty file' 오류를 띄웠어요 (사용자 2026-12-11)
const save = (file, dataUrl, alpha = false) => {
  const png = path.join(os.tmpdir(), `pallo-cap-${process.pid}.png`);
  const tmp = path.join(OUT, `.${file}.part`);
  fs.writeFileSync(png, Buffer.from(dataUrl.split(',')[1], 'base64'));
  execFileSync('cwebp', ['-quiet', '-q', alpha ? '92' : '86', ...(alpha ? ['-alpha_q', '100', '-exact'] : []), '-m', '6', png, '-o', tmp]);
  fs.renameSync(tmp, path.join(OUT, file));
  fs.rmSync(png);
};

async function openLibrary(chrome, st, ja, sit) {
  const page = await chrome.newPage();
  await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: 844, deviceScaleFactor: DPR, mobile: true });
  await page.goto(`${APP}/library?who=linked&map=capture&st=${st}`, 4000);
  await page.eval(HELPERS);
  // 언어는 앞 실행에서 바뀐 채 저장될 수 있어요 — 영어 맵도 늘 맞춰요 (안 맞추면 일본어 그림이 영어 파일 이름으로 저장돼요)
  const want = ja ? '일본어' : '영어';
  const other = ja ? '영어' : '일본어';
  const label = (l) => page.eval(findText(`공부하는 언어 ${l}`));
  // 느린 페이지: 언어 버튼이 뜰 때까지 (10초)
  for (let k = 0; !(await label(want)) && !(await label(other)); k++) {
    if (k > 40) throw new Error('언어 버튼이 안 떠요');
    await sleep(250);
  }
  let switched = false;
  for (let k = 0; !(await label(want)); k++) {
    if (k >= 4) throw new Error(`언어를 ${want}로 못 바꿨어요`);
    await tap(page, `공부하는 언어 ${other}`);
    switched = true;
    await sleep(700);
    // 메뉴의 글자는 화면 맨 위쪽 것 (아래 목록에도 같은 글자가 있어요 · 메뉴가 안 열렸으면 다음 확인에서 걸러요)
    const at = await page.eval(findTopText(want));
    if (at) await page.tapAt(at.x, at.y);
    await sleep(1500);
  }
  // 언어를 바꿨으면 다시 불러오는 동안 기다려요
  if (switched) await sleep(2500);
  // 스터디 맵은 라이브러리를 열면 바로 보여요
  if (sit) {
    await tap(page, '상황 맵');
    await sleep(2500);
  }
  return page;
}

// 앱이 읽는 자리 파일 (기존 것에 이번에 찍은 맵만 덮어써요)
// 자리는 소수 다섯 자리까지 — 세 자리면 2.3배로 다가갔을 때 또렷한 사진 · 섬 그림이 1~2pt 어긋나 보였어요 (사용자 2026-12-11 "레벨2 섬이 줌인하면 조금 달라")
const r2 = (v) => Math.round(v * 100000) / 100000;
const r4 = (v) => Math.round(v * 10000) / 10000;
const norm = (m, [x, y]) => [r2(x / m.w), r2(y / m.h)];
function writeData(done) {
  const lines = [];
  for (const [id, m] of Object.entries(done).sort()) {
    const req = (f) => `require('../../../../assets/images/world-photo/${f}')`;
    const K = KINDS[m.kind];
    const stops = m.stops.map((s) => {
      const sp = Object.fromEntries(
        Object.entries(s.sprite).map(([st, [x, y, w, h]]) => [st, `{ img: ${req(`${id}-${st}-${s.no}.webp`)}, box: [${r2(x / m.w)}, ${r2(y / m.h)}, ${r2(w / m.w)}, ${r2(h / m.h)}] }`]),
      );
      const zoom = m.kind === 'study' ? `{ ${K.statuses.map((st) => `${st}: ${req(`${id}-z${s.no}-${st}.webp`)}`).join(', ')} }` : req(`${id}-z${s.no}.webp`);
      return `      { no: ${s.no}, world: [${s.world.map(r2)}], at: [${norm(m, s.at)}], zc: [${norm(m, s.zc)}], zoom: ${zoom}, rider: { cur: [${norm(m, s.rider.cur)}], other: [${norm(m, s.rider.other)}] }, label: { cur: [${norm(m, s.label.cur)}], other: [${norm(m, s.label.other)}] }, sprite: { ${Object.entries(sp).map(([k, v]) => `${k}: ${v}`).join(', ')} } },`;
    });
    const spot = m.kind === 'study' ? [...STUDY_OFF[id], ...STUDY_OFF[id]] : K.spot;
    lines.push({
      id,
      text: `  '${id}': {\n    img: ${req(`${id}.webp`)},${m.kind === 'study' ? '\n    study: true,' : ''}\n    aspect: ${r2(m.w / m.h)},\n    riderH: ${r4((K.rider * m.ppu * 1.05) / m.w)},\n    up: ${r4(m.up / m.w)},\n    spot: [${spot}],\n    stops: [\n${stops.join('\n')}\n    ],\n  },`,
    });
  }
  const head = `/**
 * 사진 지도 자리 · 그림 (scripts/capture-map-photos.mjs 가 만들어요 — 손으로 고치지 않아요).
 * 좌표는 지도 칸 폭 · 높이에 대한 몫 (0~1). 정류장 그림 box = [x, y, w, h] 몫. 다가간 배율 ZOOM.
 * world = 3D 땅 위 자리 (x, z) — 팔로로 점프 거리 · 방향. riderH · up = 팔로로 키 · 3D 위로 1 이 화면에서 몇 (폭에 대한 몫).
 * spot = 팔로로 자리 (정류장에서 3D 로 얼마나: 지금 정류장 x, z · 다른 정류장 x, z).
 * zc = 다가갔을 때 화면 가운데에 오는 점 (보통 정류장 자리 · 가장자리 정류장은 다가간 화면이 사진 안에 있게 안쪽으로).
 * study = 스터디 맵 (정류장 = 섬 · 그림은 열림 / 커밍순 · 다가간 사진도 상태별).
 */
export const PHOTO_ZOOM = ${ZOOM};
export type PhotoStatus = 'done' | 'cur' | 'open' | 'soon';
/** 폰은 require 가 숫자, 웹은 {uri, width, height} */
export type PhotoAsset = number | { uri: string; width?: number; height?: number };
export type PhotoSprite = { img: PhotoAsset; box: [number, number, number, number] };
export type PhotoStop = { no: number; world: [number, number]; at: [number, number]; zc?: [number, number]; zoom: PhotoAsset | Partial<Record<PhotoStatus, PhotoAsset>>; rider: { cur: [number, number]; other: [number, number] }; label: { cur: [number, number]; other: [number, number] }; sprite: Partial<Record<PhotoStatus, PhotoSprite>> };
export type PhotoMap = { img: PhotoAsset; study?: boolean; aspect: number; riderH: number; up: number; spot: [number, number, number, number]; stops: PhotoStop[] };
`;
  const old = fs.existsSync(DATA) ? fs.readFileSync(DATA, 'utf8') : '';
  const keep = [...old.matchAll(/^ {2}'([a-z0-9-]+)': \{\n[\s\S]*?^ {2}\},$/gm)].filter((x) => !done[x[1]]).map((x) => ({ id: x[1], text: x[0] }));
  // 예전 파일에 spot 이 없으면 상황 맵 자리로 채워요
  for (const k of keep) if (!/\n {4}spot: /.test(k.text)) k.text = k.text.replace(/(\n {4}up: [^\n]+)/, `$1\n    spot: [${KINDS.sit.spot}],`);
  const all = [...keep, ...lines].sort((x, y) => x.id.localeCompare(y.id)).map((x) => x.text);
  fs.writeFileSync(DATA, `${head}\nexport const PHOTO_MAPS: Record<string, PhotoMap> = {\n${all.join('\n')}\n};\n`);
}

fs.mkdirSync(OUT, { recursive: true });
const chrome = await launchChrome();
const maps = {};
/** 맵 하나를 새 페이지에서 (한 페이지에 지도를 여럿 만들면 소프트웨어 GL 칸이 모자라 그리기가 깨져요) */
async function onPage(st, ja, chip, id, fn) {
  const page = await openLibrary(chrome, st, ja, !!chip);
  try {
    if (chip) await tap(page, chip);
    await settled(page, id);
    await page.eval(`window.__T = ${T_OF[id] ?? T}; window.__TF = ${FIRE_OF[id] ?? 'null'}`);
    return await fn(page);
  } finally {
    await page.send('Page.close').catch(() => {});
  }
}
try {
  for (const L of LANGS) {
    for (const [chip, id] of L.maps.filter(([, mid]) => !ONLY.length || ONLY.includes(mid))) {
      const kind = kindOf(id);
      // 기본 사진 (정류장은 모두 '열림')
      const b = await onPage('open', L.ja, chip, id, (page) => base(page, id));
      save(`${id}.webp`, b.img);
      for (const [no, img] of Object.entries(b.zooms)) save(`${id}-z${no}.webp`, img);
      const m = { kind, w: b.w, h: b.h, ppu: b.ppu, up: b.stops[0]?.up ?? 0, stops: b.stops.map((x) => ({ ...x, sprite: {} })) };
      console.log(`${id}: 기본 사진 · 정류장 ${b.stops.length}개`);
      // 정류장 그림 (상태마다) · 스터디 맵은 다가간 사진도
      for (const st of KINDS[kind].statuses) {
        const sp = await onPage(st, L.ja, chip, id, (page) => sprites(page, id));
        sameSize(m, sp, id);
        for (const x of sp.sprites) {
          save(`${id}-${st}-${x.no}.webp`, x.img, true);
          const stop = m.stops.find((y) => y.no === x.no);
          if (stop) stop.sprite[st] = x.box;
        }
        for (const [no, img] of Object.entries(sp.zooms)) save(`${id}-z${no}-${st}.webp`, img);
        console.log(`${id}: ${st} 그림 ${sp.sprites.length}개`);
      }
      maps[id] = m;
      writeData({ [id]: m });
    }
  }
} finally {
  await chrome.close();
}
console.log(`자리 파일: ${path.relative(ROOT, DATA)} · 이번에 찍은 맵 ${Object.keys(maps).length}장`);
