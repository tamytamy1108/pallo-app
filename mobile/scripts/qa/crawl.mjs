#!/usr/bin/env node
/**
 * 누르는 곳 다 눌러 보기 (클릭 크롤러) — 가짜 서버 웹 앱을 사람(persona)별로 열어 화면의 버튼 · 탭 · 링크 · 체크를 하나씩 눌러요.
 * 누를 때마다 그 화면을 처음 상태로 되돌린 뒤(기기 저장 되살리기 + 다시 열기) 하나만 눌러서, 누른 뒤
 *   어디로 갔는지(주소) · 무엇이 바뀌었는지 · 아무 일도 안 일어났는지 · 에러가 났는지 · 칸이 깨졌는지 · 버튼이 다른 칸에 가려 안 눌리는지 봐요.
 * 눌러서 새 화면으로 가면 그 화면도 (주소 모양마다 한 번) 같은 방법으로 다 눌러요. 누른 뒤 새로 생긴 칸(시트 · 창)의 버튼도 한 번 더 눌러요.
 *
 *   node scripts/qa/crawl.mjs linked                 # 연동 회원으로 다섯 탭에서 시작
 *   node scripts/qa/crawl.mjs guest /lounge /my      # 비회원으로 이 화면들에서 시작
 *
 * 환경 변수: QA_APP_URL(기본 http://localhost:8147) · CRAWL_OUT(기본 qa-crawl) · CRAWL_MAX(화면 수 한도, 기본 150)
 *           CRAWL_CONC(동시에 여는 탭, 기본 3) · CRAWL_SAME(같은 모양 버튼을 몇 개까지 누를지, 기본 2) · CRAWL_DEEP(새로 생긴 칸 버튼 몇 개, 기본 6)
 * 결과: <CRAWL_OUT>/<persona>.json (누른 것마다 한 줄) · <persona>.md (이상한 것만) · 이상한 순간 스크린샷.
 */
import fs from 'node:fs';
import path from 'node:path';

import { launchChrome, sleep } from './cdp.mjs';
import { PAGE_CHECKS } from './page-checks.mjs';

const APP = process.env.QA_APP_URL ?? 'http://localhost:8147';
const OUT = path.resolve(process.env.CRAWL_OUT ?? 'qa-crawl');
const MAX_PAGES = Number(process.env.CRAWL_MAX ?? 150);
const CONC = Number(process.env.CRAWL_CONC ?? 3);
const SAME = Number(process.env.CRAWL_SAME ?? 2);
const DEEP = Number(process.env.CRAWL_DEEP ?? 6);
const WIDTH = Number(process.env.CRAWL_WIDTH ?? 390);

const [who = 'linked', ...startArg] = process.argv.slice(2);
const START = startArg.length ? startArg : ['/home', '/library', '/lounge', '/event', '/my'];

// ---- 주소 모양 (src/app 파일에서) ----
const APP_DIR = path.resolve('src/app');
const ROUTES = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) {
      if (f.name !== '__tests__') walk(p);
      continue;
    }
    if (!/\.tsx$/.test(f.name) || /^(_layout|\+html|\+not-found)/.test(f.name)) continue;
    let r = p.slice(APP_DIR.length).replace(/\.tsx$/, '').replace(/\/index$/, '').replace(/\/\([^)]*\)/g, '');
    ROUTES.push(r || '/');
  }
})(APP_DIR);
/** /meet/m17 → /meet/[id] (맞는 모양이 없으면 주소 그대로) */
const patternOf = (pathname) => {
  const segs = pathname.replace(/\/$/, '').split('/').filter(Boolean);
  let best = null;
  for (const r of ROUTES) {
    const rs = r.split('/').filter(Boolean);
    if (rs.length !== segs.length) continue;
    let dyn = 0;
    if (rs.every((a, i) => (a.startsWith('[') ? (dyn++, true) : a === segs[i]))) if (!best || dyn < best.dyn) best = { r, dyn };
  }
  return best ? best.r : pathname;
};

// ---- 누르면 안 되는 것 (기기 기록을 지우거나 사람을 바꿔 다음 누름이 틀어지는 것) ----
const SKIP = /로그아웃|탈퇴|계정 삭제|기록 지우기|개발 · 사람|^DEV|사람으로 다시 열기|이 사람으로|전화|카카오톡으로|앱스토어|플레이 스토어/;
/** 아래 탭 바 (탭 화면은 따로 시작해요) */
const TAB_LABELS = new Set(['홈', '라이브러리', '라운지', '이벤트', '마이']);
/** 화면에 보이면 이상한 글 */
const BAD_TEXT = /Unmatched Route|This screen doesn.t exist|\bundefined\b|\bNaN\b|\[object Object\]|Something went wrong|TypeError|Cannot read prop|화면을 보여 주지 못했어요|앱을 여는 중에 문제가 생겼어요/;

const IN_PAGE = String.raw`
(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false; } return true; };
  const lab = (el) => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 70);
  const SEL = '[role=button],[role=tab],[role=link],[role=checkbox],[role=radio],[role=switch],a[href],button';
  window.__cr = {
    list() {
      const els = [...document.querySelectorAll(SEL)].filter((e) => vis(e) && e.getAttribute('aria-disabled') !== 'true' && !e.disabled);
      // 버튼 안 버튼은 안쪽만 · 위 화면(쌓인 화면 · 창)에 가려진 아래 화면 버튼은 빼요 (화면 안에 있는데 가운데가 다른 칸이면)
      const onTop = (e) => { const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) return true; const t = document.elementFromPoint(x, y); return !t || e.contains(t) || t.contains(e); };
      const leaf = els.filter((e) => !els.some((o) => o !== e && e.contains(o)) || lab(e)).filter(onTop);
      const seen = {};
      return leaf.map((e) => {
        const role = e.getAttribute('role') || e.tagName.toLowerCase();
        const l = lab(e);
        const shape = role + '|' + l.replace(/[0-9]+/g, '#').slice(0, 30);
        const key = role + '|' + l;
        seen[key] = (seen[key] || 0) + 1;
        const r = e.getBoundingClientRect();
        return { key, n: seen[key] - 1, role, label: l, shape, href: e.getAttribute('href') || '', fixedBottom: r.top > innerHeight - 110 && getComputedStyle(e).position !== 'static' };
      });
    },
    find(key, n) {
      const els = [...document.querySelectorAll(SEL)].filter((e) => vis(e) && e.getAttribute('aria-disabled') !== 'true' && !e.disabled);
      const leaf = els.filter((e) => !els.some((o) => o !== e && e.contains(o)) || lab(e));
      const hits = leaf.filter((e) => ((e.getAttribute('role') || e.tagName.toLowerCase()) + '|' + lab(e)) === key);
      const e = hits[n];
      if (!e) return null;
      e.scrollIntoView({ block: 'center', inline: 'center' });
      const r = e.getBoundingClientRect();
      const x = r.left + Math.min(r.width / 2, r.width - 2), y = r.top + Math.min(r.height / 2, r.height - 2);
      const top = document.elementFromPoint(x, y);
      const covered = !!top && !e.contains(top) && !top.contains(e);
      return { x, y, covered, by: covered ? (top.getAttribute('aria-label') || top.innerText || top.tagName).replace(/\s+/g, ' ').slice(0, 50) : '' };
    },
    // 글 + 켜짐 · 고름 · 펼침 상태 (스위치 · 탭 · 체크는 글이 안 바뀌어요)
    sig() {
      const st = [...document.querySelectorAll('[aria-checked],[aria-selected],[aria-expanded],[aria-pressed]')].filter(vis).map((e) => [e.getAttribute('aria-checked'), e.getAttribute('aria-selected'), e.getAttribute('aria-expanded'), e.getAttribute('aria-pressed')].join('')).join(',');
      // 글 전체 (시트 · 창은 문서 맨 끝에 붙어서 앞부분만 보면 긴 화면에서 바뀐 걸 놓쳐요) + 열린 창 수
      return (document.body.innerText || '').replace(/\s+/g, ' ') + '|' + st + '|' + document.querySelectorAll('[role=dialog],[aria-modal=true]').length;
    },
  };
  return true;
})()`;

const BAD_LOG = /Warning: |Download the React DevTools|BackHandler is not supported|was not wrapped in act|deprecated/i;

async function settle(page) {
  await page.eval(PAGE_CHECKS);
  await page.eval(IN_PAGE);
}

/** 처음 열 때 뜨는 알림 팝업(오늘은 그만 보기) · 가이드는 한 번 닫고 그 상태를 기기 저장으로 남겨요 */
async function dismissFirst(page) {
  for (let i = 0; i < 4; i++) {
    await settle(page);
    const at = await page.eval(`(() => { for (const t of ['오늘은 그만 보기', '건너뛰기']) { const b = __qa.byText(t); if (b) return b; } return null; })()`);
    if (!at) return;
    await page.tapAt(at.cx, at.cy);
    await sleep(900);
  }
}

async function openFresh(page, url, ls, ss) {
  await page.goto(`${APP}/favicon.ico`, 100).catch(() => {});
  await page.eval(`(() => { localStorage.clear(); sessionStorage.clear(); const a = ${JSON.stringify(ls)}; for (const k in a) localStorage.setItem(k, a[k]); const b = ${JSON.stringify(ss)}; for (const k in b) sessionStorage.setItem(k, b[k]); return true; })()`);
  await page.goto(url, 900);
  await settle(page);
}

const store = (page) => page.eval(`(() => { const a = {}, b = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); a[k] = localStorage.getItem(k); } for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); b[k] = sessionStorage.getItem(k); } return [a, b]; })()`);

const pathOf = (u) => {
  const x = new URL(u);
  x.searchParams.delete('who');
  return x.pathname + (x.searchParams.toString() ? '?' + x.searchParams.toString() : '');
};

async function main() {
  fs.mkdirSync(path.join(OUT, who), { recursive: true });
  const rows = [];
  const live = path.join(OUT, `${who}.live.jsonl`);
  fs.writeFileSync(live, '');
  const push0 = rows.push.bind(rows);
  // 하는 동안에도 볼 수 있게 한 줄씩 남겨요
  rows.push = (...r) => {
    for (const x of r) fs.appendFileSync(live, JSON.stringify(x) + '\n');
    return push0(...r);
  };
  const queue = START.map((p) => ({ url: p, from: 'start' }));
  const seenPattern = new Set();
  const chrome = await launchChrome();
  let pages = 0;
  const shot = async (page, name) => page.screenshot(path.join(OUT, who, name.replace(/[^\w가-힣.-]+/g, '_').slice(0, 120) + '.png')).catch(() => '');

  async function crawlPage(job) {
    const page = await chrome.newPage();
    await page.viewport(WIDTH);
    const u = new URL(job.url, APP);
    u.searchParams.set('who', who);
    const url = u.toString();
    try {
      // 처음 한 번: 가이드 끝낸 사람 · 알림 팝업 닫기 → 그 상태를 기준으로
      await page.goto(`${APP}/favicon.ico`, 100).catch(() => {});
      await page.eval(`localStorage.setItem('pallo@${who}-mock-tutorials-done', JSON.stringify({ v: 1, d: ['FIRST_GUIDE', 'MEMBER_GUIDE'] })); true`);
      await page.goto(url, 1200);
      await dismissFirst(page);
      const [ls, ss] = await store(page);
      await openFresh(page, url, ls, ss);
      const landed = await page.eval('location.href');
      const base = await page.eval('__cr.sig()');
      const baseBad = BAD_TEXT.exec(base)?.[0];
      // 불러오는 중(빙글)이 4초 넘게 안 끝나면 이상해요 (3D 지도 기다림은 빼요)
      await sleep(2500);
      const baseChecks = await page.eval(`({ x: __qa.overflowX().length, img: __qa.brokenImages().length, spin: [...document.querySelectorAll('[aria-label="불러오는 중"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !e.closest('[data-testid^="world"]'); }).length })`).catch(() => ({}));
      const baseLogs = page.logs.filter((l) => !BAD_LOG.test(l));
      rows.push({ kind: 'page', url: job.url, landed: pathOf(landed), from: job.from, bad: baseBad, logs: baseLogs.slice(0, 5), checks: baseChecks });
      if (baseBad || baseLogs.length || baseChecks.x || baseChecks.img || baseChecks.spin) await shot(page, `page-${pathOf(landed)}`);
      const all = await page.eval('__cr.list()');
      const baseHref = await page.eval('location.href');
      const baseKeys = all.map((x) => x.key).join('\n');
      // 처음 상태로: 이미 같으면 그대로 · 주소가 바뀌었으면 뒤로 · 칸이 열렸으면 Esc · 그래도 아니면 다시 열기 (다시 열기가 가장 느려요)
      const same = async () => {
        const h = await page.eval('location.href').catch(() => '');
        if (pathOf(h) !== pathOf(baseHref)) return false;
        const k = await page.eval('__cr.list().map((x) => x.key).join("\\n")').catch(() => '');
        return k === baseKeys;
      };
      const restore = async () => {
        await settle(page).catch(() => {});
        if (await same()) return;
        const h = await page.eval('location.href').catch(() => '');
        if (pathOf(h) !== pathOf(baseHref)) {
          await page.eval('history.back()').catch(() => {});
          await sleep(900);
          await settle(page).catch(() => {});
          if (await same()) return;
        }
        // 열린 시트 · 창은 [닫기] (바깥 어두운 칸 · ✕ 모두 '닫기') 로 먼저 닫아 봐요 — 다시 열기보다 훨씬 빨라요
        for (let k = 0; k < 2; k++) {
          const c = await page.eval(`(() => { const b = __qa.byText('닫기'); return b; })()`).catch(() => null);
          if (!c) break;
          await page.tapAt(c.cx, c.cy);
          await sleep(650);
          await settle(page).catch(() => {});
          if (await same()) return;
        }
        for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
        await sleep(700);
        await settle(page).catch(() => {});
        if (await same()) return;
        await openFresh(page, url, ls, ss);
      };
      // 같은 모양(글자 숫자만 다른 줄)은 SAME 개까지 · 아래 탭 바는 빼요
      const per = {};
      const targets = all.filter((t) => {
        if (SKIP.test(t.label)) return false;
        if (t.role === 'tab' && TAB_LABELS.has(t.label) && t.fixedBottom) return false;
        per[t.shape] = (per[t.shape] || 0) + 1;
        return per[t.shape] <= SAME;
      });
      let done = 0;
      for (const t of targets) {
        if (++done % 10 === 0) console.log(`   ${pathOf(landed)}: ${done}/${targets.length}`);
        await restore();
        page.logs = [];
        const at = await page.eval(`__cr.find(${JSON.stringify(t.key)}, ${t.n})`);
        if (!at) {
          rows.push({ kind: 'click', url: job.url, target: t.label, role: t.role, result: 'gone' });
          continue;
        }
        const before = await page.eval('__cr.sig()');
        const beforeList = new Set((await page.eval('__cr.list()')).map((x) => x.key));
        const beforeHref = await page.eval('location.href');
        await page.tapAt(at.x, at.y);
        // 바쁜 기기에서도 화면 이동 · 시트가 다 뜨게 조금 넉넉히
        await sleep(1500);
        await settle(page).catch(() => {});
        const href = await page.eval('location.href').catch(() => beforeHref);
        const after = await page.eval('__cr.sig()').catch(() => before);
        const bad = BAD_TEXT.exec(after)?.[0] && !BAD_TEXT.exec(before) ? BAD_TEXT.exec(after)[0] : '';
        const logs = page.logs.filter((l) => !BAD_LOG.test(l));
        const checks = await page.eval('({ x: __qa.overflowX().slice(0, 3), img: __qa.brokenImages().slice(0, 3) })').catch(() => ({ x: [], img: [] }));
        const moved = pathOf(href) !== pathOf(beforeHref);
        const changed = after !== before;
        const row = { kind: 'click', url: job.url, target: t.label, role: t.role, covered: at.covered ? at.by : '', result: moved ? 'nav' : changed ? 'change' : 'none', to: moved ? pathOf(href) : '', bad, logs: logs.slice(0, 5), overflowX: checks.x?.length ? checks.x : undefined, brokenImg: checks.img?.length ? checks.img : undefined };
        rows.push(row);
        const odd = row.covered || row.result === 'none' || bad || logs.length || checks.x?.length || checks.img?.length;
        if (odd) await shot(page, `${pathOf(landed)}__${t.label}`);
        if (moved) {
          const pat = patternOf(new URL(href).pathname);
          const key = pat + (new URL(href).search.replace(/[?&]who=[^&]*/, '') || '');
          if (!seenPattern.has(key)) {
            seenPattern.add(key);
            queue.push({ url: pathOf(href), from: `${pathOf(landed)} › ${t.label}` });
          }
          continue;
        }
        // 새로 생긴 칸(시트 · 창 · 펼침)의 버튼도 하나씩 (같은 시작 상태에서 t → 그 버튼)
        if (changed) {
          const fresh = (await page.eval('__cr.list()').catch(() => [])).filter((x) => !beforeList.has(x.key) && !SKIP.test(x.label));
          const per2 = {};
          const deep = fresh.filter((x) => ((per2[x.shape] = (per2[x.shape] || 0) + 1) <= 1)).slice(0, DEEP);
          for (const d of deep) {
            await restore();
            page.logs = [];
            const a1 = await page.eval(`__cr.find(${JSON.stringify(t.key)}, ${t.n})`);
            if (!a1) break;
            await page.tapAt(a1.x, a1.y);
            await sleep(1100);
            await settle(page).catch(() => {});
            const a2 = await page.eval(`__cr.find(${JSON.stringify(d.key)}, ${d.n})`).catch(() => null);
            if (!a2) {
              rows.push({ kind: 'deep', url: job.url, via: t.label, target: d.label, result: 'gone' });
              continue;
            }
            const b2 = await page.eval('__cr.sig()');
            const h2 = await page.eval('location.href');
            await page.tapAt(a2.x, a2.y);
            await sleep(1600);
            await settle(page).catch(() => {});
            const href2 = await page.eval('location.href').catch(() => h2);
            const s2 = await page.eval('__cr.sig()').catch(() => b2);
            const bad2 = BAD_TEXT.exec(s2)?.[0] && !BAD_TEXT.exec(b2) ? BAD_TEXT.exec(s2)[0] : '';
            const logs2 = page.logs.filter((l) => !BAD_LOG.test(l));
            const moved2 = pathOf(href2) !== pathOf(h2);
            const r2 = { kind: 'deep', url: job.url, via: t.label, target: d.label, role: d.role, covered: a2.covered ? a2.by : '', result: moved2 ? 'nav' : s2 !== b2 ? 'change' : 'none', to: moved2 ? pathOf(href2) : '', bad: bad2, logs: logs2.slice(0, 5) };
            rows.push(r2);
            if (r2.covered || bad2 || logs2.length) await shot(page, `${pathOf(landed)}__${t.label}__${d.label}`);
            if (moved2) {
              const pat = patternOf(new URL(href2).pathname);
              const key = pat + (new URL(href2).search.replace(/[?&]who=[^&]*/, '') || '');
              if (!seenPattern.has(key)) {
                seenPattern.add(key);
                queue.push({ url: pathOf(href2), from: `${pathOf(landed)} › ${t.label} › ${d.label}` });
              }
            }
          }
        }
      }
    } catch (e) {
      rows.push({ kind: 'error', url: job.url, error: String(e.message ?? e).slice(0, 300) });
    } finally {
      await page.close();
    }
  }

  for (const s of START) seenPattern.add(patternOf(s));
  const running = new Set();
  while ((queue.length || running.size) && pages < MAX_PAGES) {
    while (queue.length && running.size < CONC && pages < MAX_PAGES) {
      const job = queue.shift();
      pages++;
      console.log(`[${pages}] ${job.url}  (${job.from})`);
      const p = crawlPage(job).finally(() => running.delete(p));
      running.add(p);
    }
    if (running.size) await Promise.race(running);
  }
  await Promise.all(running);
  await chrome.close();

  fs.writeFileSync(path.join(OUT, `${who}.json`), rows.map((r) => JSON.stringify(r)).join('\n'));
  const odd = rows.filter((r) => r.kind === 'error' || r.bad || r.covered || r.logs?.length || r.overflowX || r.brokenImg || (r.kind !== 'page' && r.result === 'none') || (r.kind === 'page' && (r.checks?.x || r.checks?.img || r.checks?.spin)));
  const md = [`# 클릭 크롤 · ${who} · 화면 ${pages}개 · 누름 ${rows.filter((r) => r.kind !== 'page').length}개 · 이상 ${odd.length}개`, ''];
  for (const r of odd) {
    const why = [r.kind === 'error' && `크롤 오류 ${r.error}`, r.bad && `이상한 글 "${r.bad}"`, r.covered && `다른 칸에 가려짐(${r.covered})`, r.logs?.length && `에러 ${r.logs.join(' / ')}`, r.overflowX && `가로 넘침 ${JSON.stringify(r.overflowX)}`, r.brokenImg && `그림 안 뜸 ${JSON.stringify(r.brokenImg)}`, r.result === 'none' && '눌러도 아무 변화 없음', r.checks?.x && `화면 가로 넘침 ${r.checks.x}`, r.checks?.img && `그림 안 뜸 ${r.checks.img}`, r.checks?.spin && `불러오는 중이 안 끝남 ${r.checks.spin}`].filter(Boolean).join(' · ');
    md.push(`- ${r.url}${r.via ? ` › ${r.via}` : ''}${r.target ? ` › **${r.target}**` : ''} — ${why}`);
  }
  fs.writeFileSync(path.join(OUT, `${who}.md`), md.join('\n'));
  console.log(md.slice(0, 1).join('\n'), '→', path.join(OUT, `${who}.md`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
