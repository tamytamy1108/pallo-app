#!/usr/bin/env node
/**
 * 스터디 맵 레슨 끝까지 넘겨 보기 — 라이브러리에서 섬(레벨)마다 열린 과를 열고, 과의 단계(예습 · 본학습 · 복습)마다 [시작하기!] 로 들어가
 * '개발용 · 다음 문제로' 를 눌러 문제를 하나씩 끝까지 넘겨요. 문제마다 에러 · 이상한 글 · 화면 가로 넘침 · 안 뜬 그림을 보고,
 * 마지막 축하 화면까지 가는지 봐요 (가짜 서버 · 개발용 버튼은 개발 빌드에만 있어요).
 *
 *   node scripts/qa/play-lessons.mjs            # 영어 · 일본어 다
 *   node scripts/qa/play-lessons.mjs ja         # 일본어만
 * 환경 변수: QA_APP_URL(기본 http://localhost:8147) · PLAY_OUT(기본 qa-play) · PLAY_WIDTH(기본 390) · PLAY_ISLES(기본 0,1,2,3,4)
 */
import fs from 'node:fs';
import path from 'node:path';

import { launchChrome, sleep } from './cdp.mjs';
import { PAGE_CHECKS } from './page-checks.mjs';

const APP = process.env.QA_APP_URL ?? 'http://localhost:8147';
const OUT = path.resolve(process.env.PLAY_OUT ?? 'qa-play');
const WIDTH = Number(process.env.PLAY_WIDTH ?? 390);
const LANGS = process.argv[2] ? [process.argv[2]] : ['en', 'ja'];
const WHO = 'linked';
const BAD_TEXT = /Unmatched Route|This screen doesn.t exist|\bundefined\b|\bNaN\b|\[object Object\]|Something went wrong|TypeError|Cannot read prop|화면을 여는 중에 문제가 생겼어요|화면을 보여 주지 못했어요|앱을 여는 중에 문제가 생겼어요/;
const NOISE = /Warning: |Download the React DevTools|BackHandler is not supported|deprecated|speechSynthesis|NotAllowedError/i;

const rows = [];
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(...a);

const chrome = await launchChrome();
const page = await chrome.newPage();
await page.viewport(WIDTH);
// 레슨의 소리 · 말하기는 웹에서 멈출 수 있어요 — 읽어 주기는 바로 끝난 걸로
const NO_TTS = `(() => { try { const s = window.speechSynthesis; if (s && !s.__qa) { s.__qa = 1; s.speak = (u) => { setTimeout(() => { u.onstart && u.onstart(); u.onend && u.onend(); }, 30); }; } } catch {} return true; })()`;

const evalSafe = (e) => page.eval(e).catch(() => null);
const inject = async () => {
  await evalSafe(PAGE_CHECKS);
  await evalSafe(NO_TTS);
};
const labels = () => evalSafe(`[...document.querySelectorAll('[role=button],[role=tab],[role=link],a[href]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.getAttribute('aria-disabled') !== 'true'; }).map((e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\\s+/g, ' ').trim()).filter(Boolean)`);
const tap = async (text, exact = true) => {
  await inject();
  const at = await evalSafe(`__qa.byText(${JSON.stringify(text)}, ${exact})`);
  if (!at) return false;
  await page.tapAt(at.cx, at.cy);
  return true;
};
const shot = (name) => page.screenshot(path.join(OUT, name.replace(/[^\w가-힣.-]+/g, '_').slice(0, 120) + '.png')).catch(() => '');
const libMod = (fn) => evalSafe(`(() => { for (const [k, v] of __r.getModules()) if (/components\\/library\\/library-state\\.ts$/.test(v.verboseName || '')) return (${fn})(__r(k)); return 'no module'; })()`);

async function openLibrary(lang) {
  await page.goto(`${APP}/favicon.ico`, 100).catch(() => {});
  await page.eval(`localStorage.setItem('pallo@${WHO}-mock-tutorials-done', JSON.stringify({ v: 1, d: ['FIRST_GUIDE', 'MEMBER_GUIDE'] })); true`);
  await page.goto(`${APP}/library?who=${WHO}`, 2500);
  await inject();
  if (await tap('오늘은 그만 보기')) await sleep(900);
  // 라이브러리 언어는 번호 (data/library LANGS: 0 영어 · 1 일본어)
  await libMod(`(m) => { m.setLib({ lang: ${lang === 'ja' ? 1 : 0}, sitMode: false }); return 1; }`);
  await sleep(2500);
}

/** 지금 화면에서 문제를 끝까지 넘겨요 — 축하 · 다른 화면이 될 때까지 */
async function playStep(name) {
  const start = await evalSafe('location.href');
  let lastSig = '';
  let stuck = 0;
  /** '이 단계 끝내기'로 끝냈으면 그때 문제 번호 */
  let forced;
  for (let q = 0; q < 60; q++) {
    await inject();
    const sig = await evalSafe(`(document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 4000)`);
    const bad = BAD_TEXT.exec(sig ?? '')?.[0];
    const checks = (await evalSafe(`({ x: __qa.overflowX().slice(0, 3), img: __qa.brokenImages().slice(0, 3), clip: __qa.clipped().slice(0, 3) })`)) ?? {};
    const errs = page.logs.filter((l) => !NOISE.test(l));
    page.logs = [];
    if (bad || errs.length || checks.x?.length || checks.img?.length) {
      rows.push({ step: name, q, url: await evalSafe('location.href'), bad, errs: errs.slice(0, 4), overflowX: checks.x, brokenImg: checks.img, clipped: checks.clip });
      await shot(`${name}-q${q}`);
    }
    const here = await evalSafe('location.href');
    if (here !== start && !/\/lesson|\/scene|\/lesson0|\/lesson34|\/lessonja/.test(here)) return { end: 'left', q, to: here };
    const ls = (await labels()) ?? [];
    // 축하 화면 (이어서 하기 · 다음 과 보기 · 라이브러리로 · 계속하기)
    // 축하 화면은 문제 화면 위에 덮여요 (아래 진도 'n/n' · 개발용 버튼은 그대로 깔려 있어요) — 축하 층(testID celebrate)으로 알아봐요
    const celebrating = await evalSafe(`(() => { const c = document.querySelector('[data-testid="celebrate"]'); if (!c) return false; const r = c.getBoundingClientRect(); return r.width > 1 && r.height > 1; })()`);
    if (celebrating || (ls.some((l) => /이어서 하기|다음 과 보기|다음 회차 보기|라이브러리로/.test(l)) && !ls.some((l) => /개발용 · 다음 문제로/.test(l)))) {
      await shot(`${name}-end`);
      // forced: 문제를 다 넘기지 못해 '이 단계 끝내기'로 끝냈어요 (다음 문제로가 중간에 멈췄을 수 있어요 — 이상 목록에 남겨요)
      return { end: 'celebrate', q, ...(forced ? { forced } : null) };
    }
    if (sig === lastSig) {
      if (++stuck >= 4) {
        await shot(`${name}-stuck`);
        return { end: 'stuck', q, buttons: ls.slice(0, 12) };
      }
    } else stuck = 0;
    lastSig = sig;
    // 두 번 눌러도 그대로면(마지막 문제 · 다음 문제로가 안 듣는 단계) 단계를 끝내 봐요 — 몇 번째 문제에서 끝냈는지 남겨요
    if (stuck >= 2 && (await tap('개발용 · 이 단계 끝내기'))) {
      forced = forced ?? `문제 ${q}에서 끝내기`;
      await sleep(1800);
    }
    else if (await tap('개발용 · 다음 문제로')) await sleep(1100);
    else if (await tap('개발용 · 이 단계 끝내기')) await sleep(1500);
    else if (await tap('다음')) await sleep(1100);
    else if (await tap('계속하기')) await sleep(1100);
    else if (await tap('완료하기')) await sleep(1500);
    else {
      await sleep(800);
    }
  }
  return { end: 'too-long' };
}

for (const lang of LANGS) {
  await openLibrary(lang);
  // 섬(레벨) 번호: PLAY_ISLES=3,4 처럼 고를 수 있어요 (기본 0~4)
  const isles = (process.env.PLAY_ISLES ?? '0,1,2,3,4').split(',').map(Number);
  for (const isle of isles) {
    await openLibrary(lang);
    const ok = await libMod(`(m) => { m.pickIsland(${isle}); return 1; }`);
    if (!ok) break;
    await sleep(2500);
    await inject();
    // 과 목록: 커밍순이 아닌 과 버튼 (예: '1과 Cafe Complaint' · 'The Present')
    const head = await evalSafe(`(() => { const h = [...document.querySelectorAll('div,span')].find((e) => /^Lv\\.\\s?[0-9.]+(\\/[0-9.]+)? · /.test((e.innerText || '').trim()) && e.childElementCount === 0); return h ? h.innerText.trim() : ''; })()`);
    const headOr = head || `섬 ${isle}`;
    const units = ((await labels()) ?? []).filter((l) => !/커밍순|스터디 맵 이어서|맨 위로|공부하는 언어|^(홈|라이브러리|라운지|이벤트|마이|스터디 맵|상황 맵.*)$|알림|과 목록|리스닝 룸|교재 소개/.test(l) && l.length > 2);
    log(`== ${lang} 섬 ${isle} ${headOr}: 과 ${units.length}개 ${units.slice(0, 5).join(' | ')}`);
    for (const unit of units.slice(0, 3)) {
      await openLibrary(lang);
      await libMod(`(m) => { m.pickIsland(${isle}); return 1; }`);
      await sleep(2200);
      if (!(await tap(unit)) && !(await tap(unit, false))) {
        rows.push({ step: `${lang}/${headOr}/${unit}`, note: '과 버튼을 못 눌렀어요' });
        continue;
      }
      await sleep(2500);
      const unitUrl = await evalSafe('location.href');
      if (!/\/unit\/|\/book\//.test(unitUrl ?? '')) {
        rows.push({ step: `${lang}/${headOr}/${unit}`, note: `과를 눌렀는데 ${unitUrl}` });
        continue;
      }
      // 단계 탭(예습 · 본학습 · 복습)마다 단계 버튼
      const tabs = ((await labels()) ?? []).filter((l) => /^(예습|본학습|복습)/.test(l));
      const stepNames = new Set();
      for (const t of tabs.length ? tabs : ['']) {
        if (t) await tap(t);
        await sleep(800);
        for (const l of (await labels()) ?? []) if (!/라이브러리로|과 목록|리스닝 룸|^(예습|본학습|복습)|자료|다운로드|PDF/.test(l) && l.length > 1) stepNames.add(`${t}::${l}`);
      }
      for (const key of stepNames) {
        const [t, step] = key.split('::');
        await page.goto(unitUrl, 1800);
        await inject();
        if (t) await tap(t);
        await sleep(700);
        if (!(await tap(step))) continue;
        await sleep(1200);
        if (await tap('시작하기!')) await sleep(3000);
        else if (await tap('다시 하기')) await sleep(3000);
        else if (await tap('이어서 하기')) await sleep(3000);
        const lessonUrl = await evalSafe('location.href');
        if (!/\/lesson|\/lesson0|\/lesson34|\/lessonja|\/listening|\/material/.test(lessonUrl ?? '')) {
          rows.push({ step: `${lang}/${headOr}/${unit}/${step}`, note: `단계 시작 → ${lessonUrl}` });
          continue;
        }
        page.logs = [];
        const r = await playStep(`${lang}-${headOr}-${unit}-${step}`.slice(0, 90));
        log(`   ${unit} › ${step}: ${r.end}${r.q != null ? ` (문제 ${r.q})` : ''}${r.buttons ? ` 버튼 ${r.buttons.join(' / ')}` : ''}`);
        rows.push({ step: `${lang}/${headOr}/${unit}/${step}`, url: lessonUrl, ...r });
      }
    }
  }
}
await chrome.close();
fs.writeFileSync(path.join(OUT, 'play.json'), rows.map((r) => JSON.stringify(r)).join('\n'));
const odd = rows.filter((r) => r.bad || r.errs?.length || r.overflowX?.length || r.brokenImg?.length || r.note || r.forced || (r.end && r.end !== 'celebrate'));
log(`\n레슨 ${rows.filter((r) => r.end).length}단계 · 이상 ${odd.length}개 → ${path.join(OUT, 'play.json')}`);
for (const r of odd) log(' -', JSON.stringify(r).slice(0, 300));
