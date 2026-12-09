#!/usr/bin/env node
/**
 * 화면 시나리오 테스트 — 폰 크기 웹 앱(또는 Storybook 스토리)을 헤드리스 Chrome 으로 열어
 * 사람처럼 누르고 넘기며, 칸 크기 · 잘린 글자 · 화면 밖으로 삐짐 · 안 뜬 그림 · 있어야 할 것(프로필 등)을 검사해요.
 * 시나리오 목록은 scripts/qa/scenarios.mjs. 새 의존성 없음.
 *
 *   node scripts/qa/run.mjs                    # 전부
 *   node scripts/qa/run.mjs lounge home-guest  # id 가 이 글자로 시작하는 시나리오만
 *   node scripts/qa/run.mjs --list             # 시나리오 목록만
 *
 * 먼저 띄워 둘 것 (시나리오가 쓰는 쪽만):
 *   앱:        EXPO_PUBLIC_DEV_PROFILE=linked npx expo start --web --port 8147   (가짜 서버 · ?who= 로 사람 바꾸기)
 *   Storybook: npm run storybook -- -p 6087
 * 환경 변수: QA_APP_URL(기본 http://localhost:8147) · QA_STORYBOOK_URL(기본 http://localhost:6087)
 *           QA_CONCURRENCY(한꺼번에 여는 탭, 기본 3) · QA_OUT(스크린샷 폴더, 기본 qa-shots) · QA_WIDTHS(예: 360,430 — 시나리오 폭 대신) · QA_HEADFUL=1(창 보이기) · CHROME
 * 결과: 시나리오 × 폭마다 통과/실패와 이유, 스크린샷. 실패가 하나라도 있으면 종료 코드 1.
 */
import path from 'node:path';

import { launchChrome, sleep } from './cdp.mjs';
import { PAGE_CHECKS } from './page-checks.mjs';
import { SCENARIOS } from './scenarios.mjs';

const APP = process.env.QA_APP_URL ?? 'http://localhost:8147';
const SB = process.env.QA_STORYBOOK_URL ?? 'http://localhost:6087';
const OUT = path.resolve(process.env.QA_OUT ?? 'qa-shots');
const FORCE_WIDTHS = process.env.QA_WIDTHS ? process.env.QA_WIDTHS.split(',').map(Number) : null;

const argv = process.argv.slice(2);
if (argv.includes('--list')) {
  for (const s of SCENARIOS) console.log(`${s.id.padEnd(34)} ${s.title}`);
  process.exit(0);
}
const picked = SCENARIOS.filter((s) => argv.length === 0 || argv.some((p) => s.id.startsWith(p)));
if (!picked.length) {
  console.error('맞는 시나리오가 없어요. --list 로 id 를 보세요.');
  process.exit(2);
}

const urlOf = (s) => {
  if (s.story) return `${SB}/iframe.html?id=${s.story}&viewMode=story`;
  const u = new URL(s.path ?? '/home', APP);
  if (s.who) u.searchParams.set('who', s.who);
  return u.toString();
};

const inject = (page) => page.eval(PAGE_CHECKS);

/** 한글 한 음절을 자판으로 칠 때 보이는 조합 단계 (침 → ㅊ · 치 · 침) — 한글이 아니면 그 글자 하나 */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const jamoSteps = (ch) => {
  const c = ch.charCodeAt(0) - 0xac00;
  if (c < 0 || c > 11171) return [ch];
  const l = Math.floor(c / 588);
  const v = Math.floor((c % 588) / 28);
  const t = c % 28;
  const open = String.fromCharCode(0xac00 + l * 588 + v * 28);
  return t ? [CHO[l], open, ch] : [CHO[l], open];
};

/**
 * 일본어 자판 (로마자 입력): 'asagohan' → あ · あs · あさ · … · あさごはん → (스페이스) 朝ご飯 → 확정.
 * 쓸 수 있는 글: JA_READ 에 읽기(로마자 단계)가 있는 것만
 */
const JA_READ = {
  朝ご飯: ['あ', 'あs', 'あさ', 'あさg', 'あさご', 'あさごh', 'あさごは', 'あさごはn', 'あさごはん'],
  こんにちは: ['k', 'こ', 'こn', 'こんn', 'こん', 'こんc', 'こんch', 'こんち', 'こんちn', 'こんちに', 'こんちにh', 'こんちには'],
};
/** 한 칸에 조합 입력: 한글은 음절마다 자모 → 확정, 일본어는 읽기 단계 → 변환 → 확정 */
async function imeType(page, text, ja) {
  const comp = async (t) => {
    await page.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length });
    await sleep(50);
  };
  if (ja) {
    for (const line of text.split('\n')) {
      if (line) {
        const read = JA_READ[line];
        if (!read) throw new Error(`일본어 읽기 단계가 없어요: ${line}`);
        for (const r of read) await comp(r);
        await comp(line);
        await page.send('Input.insertText', { text: line });
        await sleep(70);
      }
      if (line !== text.split('\n').at(-1) || text.endsWith('\n')) await page.send('Input.insertText', { text: '\n' });
    }
    return;
  }
  for (const ch of text) {
    if (ch === '\n') {
      await page.send('Input.insertText', { text: '\n' });
      continue;
    }
    for (const part of jamoSteps(ch)) await comp(part);
    await page.send('Input.insertText', { text: ch });
    await sleep(70);
  }
}

/** 홈을 열면 (조금 늦게) 뜨는 공지 · 안내 팝업을 닫아요 — 2.5초 동안 아무 팝업도 없으면 끝 (없으면 그냥 지나가요) */
async function dismissPopups(page, quietMs = 2500, maxMs = 12000) {
  const end = Date.now() + maxMs;
  let quietSince = Date.now();
  while (Date.now() < end && Date.now() - quietSince < quietMs) {
    await inject(page);
    const at = await page.eval(`(() => { for (const t of ['닫기', '오늘은 그만 보기', '나중에 할게요', '나중에']) { const b = __qa.byText(t); if (b) return b; } return null; })()`);
    if (at) {
      await page.tapAt(at.cx, at.cy);
      await sleep(900);
      quietSince = Date.now();
    } else await sleep(300);
  }
}

/** 찾아서(화면 안으로 넘긴 뒤 자리가 멈추면 다시 찾아서) 눌러요 */
async function tapBy(page, find, what, wait = 900) {
  if (!(await page.eval(find))) throw new Error(`${what} 를 못 찾았어요`);
  await sleep(250);
  const at = await page.eval(find);
  if (!at) throw new Error(`${what} 가 사라졌어요`);
  await page.tapAt(at.cx, at.cy);
  await sleep(wait);
}

async function step(page, s, [kind, a, b, c], shots, w) {
  await inject(page);
  switch (kind) {
    case 'go':
      await page.goto(new URL(a, urlOf(s)).toString().replace(/\?.*$/, '') + (s.who ? `?who=${s.who}` : ''));
      return;
    case 'tap':
      // optional: 없으면 건너뛰어요 (스토리 play 가 먼저 눌렀을 수도 있는 버튼)
      if (b?.optional && !(await page.eval(`__qa.byText(${JSON.stringify(a)}, ${b?.exact ?? true})`))) return;
      return tapBy(page, `__qa.byText(${JSON.stringify(a)}, ${b?.exact ?? true})`, `'${a}'`, b?.wait);
    case 'tapId':
      return tapBy(page, `__qa.byId(${JSON.stringify(a)})`, `testID '${a}'`, b?.wait);
    case 'tapIn': {
      // testID 칸 안의 한 자리 (fx · fy = 칸 폭 · 높이에 곱하는 몫) — 글자가 없는 곳(3D 지도 바다 · 하늘)을 누를 때
      if (!(await page.eval(`__qa.byId(${JSON.stringify(a)})`))) throw new Error(`testID '${a}' 를 못 찾았어요`);
      await sleep(250);
      const at = await page.eval(`__qa.byId(${JSON.stringify(a)})`);
      if (!at) throw new Error(`testID '${a}' 가 사라졌어요`);
      await page.tapAt(at.x + at.w * b.fx, at.y + at.h * b.fy);
      await sleep(b.wait ?? 900);
      return;
    }
    case 'untilText':
      if (!(await page.until(`(${PAGE_CHECKS}) && __qa.hasText(${JSON.stringify(a)})`, b ?? 15000))) throw new Error(`'${a}' 가 안 나타났어요`);
      return;
    case 'wait':
      await sleep(a);
      return;
    case 'type': {
      // 보이는 맨 아래 쓰기 칸에 글 넣기 (대화 답 · 키보드로 친 것처럼) — 들어갔는지 확인해요
      if (!(await page.eval(`(() => { const t = __qa.textField(); if (!t) return false; t.focus(); return true; })()`))) throw new Error('쓰기 칸을 못 찾았어요');
      await page.send('Input.insertText', { text: a });
      await sleep(b?.wait ?? 500);
      const got = await page.eval('(document.activeElement && document.activeElement.value) || ""');
      if (!got.includes(a)) throw new Error(`쓰기 칸에 '${a}' 가 안 들어갔어요 (${JSON.stringify(got)})`);
      return;
    }
    case 'js':
      // 페이지에서 식 하나 (예: 기기 저장 비우기 → 처음 연 사람처럼)
      await page.eval(a);
      return;
    case 'pickFile': {
      // 사진 고르기: a = 누를 글(예: '앨범에서 고르기') · b = 넣을 파일 (기본: 앱 캐릭터 그림). 웹 파일 창을 가로채 파일을 넣어요
      const file = path.resolve(b ?? 'assets/characters/c-upright-yellow.png');
      await page.send('Page.setInterceptFileChooserDialog', { enabled: true });
      page.picked = false;
      page.pickFiles = [file];
      await tapBy(page, `__qa.byText(${JSON.stringify(a)}, true)`, `'${a}'`, 300);
      for (let i = 0; i < 50 && !page.picked; i++) await sleep(100);
      if (!page.picked) throw new Error(`'${a}' 를 눌러도 사진 고르기 창이 안 열렸어요`);
      await sleep(800);
      return;
    }
    case 'imeAll': {
      // 화면에 보이는 글 칸 전부에 한글(b, 기본 '아침')을 자판처럼 조합해서 쳐 보고, '앞 글 + 아침' 이 아니면 실패 (2026-12-07 점검).
      // 숫자 · 전화 · 이메일 · 비밀번호 칸은 빼요. 한글을 아예 안 받는 칸(영문만 · 챌린지 카드 문구)은 a.allowFilter 에 이름을 적어요
      // a.lang 'ja' 면 일본어 자판(로마자 → 가나 → 한자 변환)으로 '朝ご飯'
      const ja = a?.lang === 'ja';
      const text = b ?? (ja ? '朝ご飯' : '아침');
      const allow = new Set(a?.allowFilter ?? []);
      const fields = await page.eval(`(() => {
        const out = [];
        let i = 0;
        for (const el of document.querySelectorAll('input, textarea')) {
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4 || el.disabled || el.readOnly) continue;
          if (['password', 'email', 'tel', 'number', 'checkbox', 'radio', 'file', 'hidden'].includes(el.type)) continue;
          if (['numeric', 'decimal', 'tel', 'email'].includes(el.inputMode)) continue;
          const st = getComputedStyle(el);
          if (st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
          el.dataset.imeIdx = String(i);
          out.push({ i, label: el.getAttribute('aria-label') || el.placeholder || el.name || ('칸 ' + i) });
          i++;
        }
        return out;
      })()`);
      if (!fields.length) throw new Error('글 칸이 없어요');
      const bad = [];
      for (const f of fields) {
        const sel = `[data-ime-idx="${f.i}"]`;
        const before = await page.eval(`(() => { const el = document.querySelector('${sel}'); if (!el) return null; el.scrollIntoView({ block: 'center' }); el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch {} return el.value; })()`);
        if (before === null) continue;
        await sleep(200);
        // 칸을 누르면 글을 미리 넣는 칸(챌린지 소개 '• ')도 있어요 — 누른 뒤 글을 앞 글로
        const start = await page.eval(`document.querySelector('${sel}')?.value ?? ''`);
        await imeType(page, text, ja);
        await sleep(150);
        const after = await page.eval(`document.querySelector('${sel}')?.value ?? ''`);
        if (after === start + text) continue;
        const added = after.replace(start, '');
        const stray = ja ? /[a-z]/i.test(added) : /[ㄱ-ㅣ]/.test(added);
        const none = ja ? !/[぀-ヿ㐀-鿿]/.test(added) : !/[가-힣]/.test(added);
        if (none && allow.has(f.label)) continue;
        bad.push(`${f.label}: ${JSON.stringify(start)} → ${JSON.stringify(after)}${stray ? (ja ? ' (로마자가 남음)' : ' (자모가 따로 남음)') : none ? ' (이 글자를 안 받아요)' : ''}`);
      }
      // 어느 칸을 쳐 봤는지 남겨요 (QA_IME_LOG=1)
      if (process.env.QA_IME_LOG) console.log(`  · ime ${w}: ${fields.map((f) => f.label).join(' · ')}`);
      if (bad.length) throw new Error(`${ja ? '일본어' : '한글'} 조합 입력이 달라요 ${bad.length}칸 — ${bad.join(' · ')}`);
      return;
    }
    case 'ime': {
      // 한글 자판처럼 조합 입력: a = 칸 이름(aria-label) · b = 한 줄 글 (예: '아침') — 음절마다 자모를 조합하다 확정해요.
      // Chrome IME 명령(Input.imeSetComposition = 조합 중 · Input.insertText = 확정). '\n' 은 줄 바꿈으로 확정
      const ok = await page.eval(`(() => { const el = document.querySelector('[aria-label="${a}"]'); if (!el) return false; el.scrollIntoView({ block: 'center' }); el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch {} return true; })()`);
      if (!ok) throw new Error(`'${a}' 칸이 없어요`);
      await sleep(250);
      // c.lang 'ja' 면 일본어 자판 (로마자 → 가나 → 변환)
      await imeType(page, b, c?.lang === 'ja');
      return;
    }
    case 'assertUrl': {
      // 단계 사이에서 화면 주소 확인 (탭을 눌렀는데 안 넘어가면 바로 멈춤)
      const path = await page.eval('location.pathname');
      if (!new RegExp(a).test(path)) throw new Error(`화면 주소가 ${path} 예요 (${a} 이어야 해요)`);
      return;
    }
    case 'reload':
      // 앱을 껐다 켠 것처럼 (같은 사람 · 같은 주소)
      await page.goto(urlOf(s), 4000);
      return;
    case 'scroll':
      await page.scrollBy(a);
      return;
    case 'dismiss':
      await dismissPopups(page);
      return;
    case 'shot':
      shots.push(await page.screenshot(path.join(OUT, `${s.id}--${a}--${w}.png`)));
      return;
    default:
      throw new Error(`모르는 단계 ${kind}`);
  }
}

/** 검사 하나 → 실패 이유(문자열) 또는 null */
async function check(page, [kind, a, b]) {
  await inject(page);
  switch (kind) {
    case 'sameSize': {
      // a: testID 앞부분 — 칸들의 높이(와 dim:'wh' 면 폭)가 모두 같아야 해요
      const bx = await page.eval(`__qa.boxes(${JSON.stringify(a)})`);
      if (bx.length < 2) return `'${a}' 칸이 ${bx.length}개뿐이에요`;
      const tol = b?.tol ?? 1;
      const hs = bx.map((x) => x.h);
      if (Math.max(...hs) - Math.min(...hs) > tol) return `높이가 달라요: ${bx.map((x) => `${x.id.replace(a, '')} ${Math.round(x.h)}`).join(' · ')}`;
      if (b?.dim === 'wh') {
        const ws = bx.map((x) => x.w);
        if (Math.max(...ws) - Math.min(...ws) > tol) return `폭이 달라요: ${bx.map((x) => `${x.id.replace(a, '')} ${Math.round(x.w)}`).join(' · ')}`;
      }
      return null;
    }
    case 'topAligned': {
      const [p, q] = await Promise.all([page.eval(`__qa.boxes(${JSON.stringify(a)})[0]`), page.eval(`__qa.boxes(${JSON.stringify(b)})[0]`)]);
      if (!p || !q) return `'${a}' · '${b}' 를 못 찾았어요`;
      return Math.abs(p.y - q.y) > 2 ? `위 끝이 안 맞아요: ${a} ${Math.round(p.y)} · ${b} ${Math.round(q.y)}` : null;
    }
    case 'visibleId': {
      // b 가 0 이면 '하나도 안 보여야' 해요
      const n = (await page.eval(`__qa.boxes(${JSON.stringify(a)})`)).length;
      if (b === 0) return n === 0 ? null : `'${a}' 가 ${n}개 보여요 (안 보여야 해요)`;
      return n >= (b ?? 1) ? null : `'${a}' 가 ${n}개 보여요 (${b ?? 1}개 이상이어야 해요)`;
    }
    case 'text':
      return (await page.eval(`__qa.hasText(${JSON.stringify(a)})`)) ? null : `'${a}' 가 안 보여요`;
    case 'url': {
      // 지금 화면 주소(경로)가 이 정규식에 맞아야 해요 — 버튼이 맞는 화면으로 데려갔는지
      const path = await page.eval('location.pathname');
      return new RegExp(a).test(path) ? null : `화면 주소가 ${path} 예요 (${a} 이어야 해요)`;
    }
    case 'textExact':
      // 글이 딱 이것인 칸이 보여야 해요 ('D-1' 이 'D-10' 에 맞지 않게)
      return (await page.eval(`__qa.byTextExists(${JSON.stringify(a)})`)) ? null : `'${a}' (딱 이 글) 이 안 보여요`;
    case 'noTextMatch': {
      // 화면 어디에도 이 정규식에 맞는 글이 없어야 해요 (정한 말 · 숨긴 기능이 다시 나타났는지)
      const hit = await page.eval(`(() => { const m = document.body.innerText.match(new RegExp(${JSON.stringify(a)})); return m ? m[0] : null; })()`);
      return hit ? `'${hit}' 가 보여요 (${b ?? a})` : null;
    }
    case 'noText':
      return (await page.eval(`__qa.hasText(${JSON.stringify(a)})`)) ? `'${a}' 가 보이면 안 돼요` : null;
    case 'noClipped': {
      // 잘린 글자 (… 로 줄어듦). a.allow: 줄임이 정한 모양인 글 (예: 긴 제목 한 줄) — 정규식 문자열들
      const allow = (a?.allow ?? []).map((r) => new RegExp(r));
      // a.within: 이 testID 앞부분 칸 안만 봐요 (시트 뒤 피드는 빼고)
      const list = (await page.eval(`__qa.clipped(${JSON.stringify(a?.within ?? '')})`)).filter((c) => !allow.some((r) => r.test(c.text)));
      return list.length ? `잘린 글자: ${list.map((c) => `“${c.text}”${c.button ? ` (버튼 ${c.button})` : ''}`).join(' · ')}` : null;
    }
    case 'listClipped': {
      // 실패는 아니고 알려만 줘요 — 둘러보기에서 '…' 로 줄어든 글을 모아 사람이 봐요
      const list = await page.eval('__qa.clipped()');
      return list.length ? { info: `줄어든 글: ${list.map((c) => `“${c.text}”`).join(' · ')}` } : null;
    }
    case 'noClippedButtons': {
      const list = (await page.eval('__qa.clipped()')).filter((c) => c.button);
      return list.length ? `버튼 글자가 잘렸어요: ${list.map((c) => `“${c.text}”`).join(' · ')}` : null;
    }
    case 'noOverflowX': {
      const list = await page.eval('__qa.overflowX()');
      return list.length ? `화면 밖으로 삐짐: ${list.map((o) => `${o.text || o.tag} (${o.right}/${o.W})`).join(' · ')}` : null;
    }
    case 'noOutlineCross': {
      const list = await page.eval('__qa.outlineCross()');
      return list.length ? `칸 테두리 밖으로 삐짐: ${list.map((o) => `“${o.inner}” ⊄ “${o.card}” (${o.over}px)`).join(' · ')}` : null;
    }
    case 'noPctSqueeze': {
      const list = await page.eval('__qa.pctSqueeze()');
      return list.length ? `% 너비가 겹쳐 좁아진 칸: ${list.map((o) => `“${o.text}” ${o.w}/${o.need}px (${o.maxWidth})`).join(' · ')}` : null;
    }
    case 'noLooseBubble': {
      const list = await page.eval('__qa.looseBubble()');
      return list.length ? `대화 칸 오른쪽이 더 넓어요: ${list.map((o) => `“${o.text}” +${o.gap}px`).join(' · ')}` : null;
    }
    case 'noBrokenImages': {
      const list = await page.eval('__qa.brokenImages()');
      return list.length ? `안 뜬 그림 ${list.length}개: ${list.slice(0, 3).join(' · ')}` : null;
    }
    case 'textInside': {
      // a: testID 앞부분 — 칸마다 글자(글 칸 · SVG 글자)가 칸 안쪽(테두리 b 만큼 뺀)에 다 들어가야 해요 (대표 카드 극한 점검)
      const border = b?.border ?? 2;
      const out = await page.eval(`(() => {
        const bad = [];
        for (const box of document.querySelectorAll('[data-testid^="${a}"]')) {
          const r = box.getBoundingClientRect();
          const inner = { l: r.left + ${border} - 1, t: r.top + ${border} - 1, r: r.right - ${border} + 1, b: r.bottom - ${border} + 1 };
          // 카드 문구만 (testID card-words) — 디자인 장식 글자(유니폼 7 등)는 일부러 가장자리에 걸쳐요
          const words = [...box.querySelectorAll('[data-testid="card-words"]')];
          const texts = words.flatMap((w) => (w.tagName.toLowerCase() === 'svg' ? [...w.querySelectorAll('text')] : [w]));
          for (const t of texts) {
            const q = t.getBoundingClientRect();
            if (q.width < 1) continue;
            const over = Math.max(inner.l - q.left, q.right - inner.r, inner.t - q.top, q.bottom - inner.b);
            if (over > 0.5) { bad.push(box.dataset.testid + ' “' + (t.textContent || '').trim().slice(0, 14) + '” ' + over.toFixed(1) + 'px'); break; }
          }
        }
        return bad;
      })()`);
      return out.length ? `카드 밖으로 나간 글자 ${out.length}장: ${out.slice(0, 8).join(' · ')}` : null;
    }
    case 'noNestedButtons': {
      // 웹: 버튼 안에 버튼(누르는 줄 안 좋아요 버튼 등)은 HTML 에러 · 누르는 곳이 헷갈려요
      // 버튼 · 링크 · 키보드로 누르는 칸(tabindex 0) 안에 또 누르는 것 — RN 웹은 역할 없는 Pressable 도 tabindex 0 이에요
      const n = await page.eval(`(() => { const out = ':is(button,a,[role=button],[role=link],[tabindex="0"])'; return [...document.querySelectorAll(out + ' :is(button,a,[role=button],[role=link])')].map((e) => (e.getAttribute('aria-label') || e.innerText || '').slice(0, 30)); })()`);
      return n.length ? `버튼 안에 버튼 ${n.length}개: ${n.slice(0, 3).join(' · ')}` : null;
    }
    case 'noErrors':
      return null; // 아래에서 page.logs 로 따로 봐요
    case 'js': {
      const r = await page.eval(a);
      return r === true ? null : String(r);
    }
    default:
      return `모르는 검사 ${kind}`;
  }
}

/** 시나리오 하나 × 폭 하나 */
async function runOne(chrome, s, w, hold = {}) {
  const page = await chrome.newPage();
  hold.page = page;
  const shots = [];
  const fails = [];
  const infos = [];
  try {
    await page.viewport(w, s.height ?? 844);
    // 튜토리얼(처음 사용 · 멤버 가이드)은 끝낸 사람으로 — 가짜 서버 /me 가 가입을 마친 사람 모두에게 처음 사용 가이드를 띄워서(2026-12-08~)
    // 어두운 막이 화면을 덮고 [다음]마다 탭을 옮겨요. 문서마다(새로 고침 · localStorage.clear() 뒤에도) 다시 넣어요. 가이드를 볼 시나리오는 tutorials: true
    if (!s.story && !s.tutorials) {
      const done = JSON.stringify(JSON.stringify({ v: 1, d: ['FIRST_GUIDE', 'MEMBER_GUIDE'] }));
      await page.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `try { for (const p of [${JSON.stringify(`pallo@${s.who ?? 'linked'}-`)}, 'pallo-']) if (!localStorage.getItem(p + 'mock-tutorials-done')) localStorage.setItem(p + 'mock-tutorials-done', ${done}); } catch {}`,
      });
    }
    // 스토리는 카드가 스르륵 나타나요 (처음 0.5초쯤 투명) — 다 나타난 뒤 재요
    await page.goto(urlOf(s), s.story ? 3500 : 4000);
    // Storybook 이 코드를 다시 묶는 중이면 빙글빙글만 보여요 — 스토리가 그려질 때까지 (최대 60초)
    if (s.story && !(await page.until(`document.body.classList.contains('sb-show-main') && !!document.querySelector('#storybook-root')?.firstElementChild`, 60000))) throw new Error('스토리가 60초 안에 안 그려졌어요');
    if (s.story) await sleep(1200);
    await inject(page);
    if (!s.story && s.autoDismiss !== false) await dismissPopups(page);
    for (const st of s.steps ?? []) await step(page, s, st, shots, w);
    await sleep(400);
    for (const c of s.expect ?? []) {
      const why = await check(page, c);
      if (why && typeof why === 'object') infos.push(why.info);
      else if (why) fails.push(`${c[0]}: ${why}`);
    }
    if ((s.expect ?? []).some((c) => c[0] === 'noErrors')) {
      const errs = page.logs.filter((l) => !/(Require cycle|DevTools|useNativeDriver|deprecated)/.test(l));
      if (errs.length) fails.push(`noErrors: ${errs.slice(0, 3).join(' | ')}`);
    }
    shots.push(await page.screenshot(path.join(OUT, `${s.id}--end--${w}.png`)));
  } catch (e) {
    fails.push(`멈춤: ${e.message}`);
    shots.push(await page.screenshot(path.join(OUT, `${s.id}--error--${w}.png`)).catch(() => null));
  } finally {
    await page.close();
  }
  console.log(`${fails.length ? '✗' : '✓'} ${s.id} @${w}  ${s.title}`);
  for (const f of fails) console.log(`    - ${f}`);
  for (const f of infos) console.log(`    · ${f}`);
  return { id: s.id, title: s.title, w, fails, infos, shots: shots.filter(Boolean) };
}

// 여러 개를 한꺼번에 (QA_CONCURRENCY, 기본 3) — 일꾼마다 Chrome 하나 (한 Chrome 의 뒤쪽 탭은 그리기를 멈춰서 누르기가 안 끝나요)
const jobs = picked.flatMap((s) => (FORCE_WIDTHS ?? s.widths ?? [390]).map((w) => [s, w]));
const results = [];
let next = 0;
const worker = async () => {
  const chrome = await launchChrome();
  try {
    while (next < jobs.length) {
      const [s, w] = jobs[next++];
      // 한 시나리오가 3분을 넘기면 멈춘 걸로 — 그 탭을 닫고 다음 시나리오로
      const hold = {};
      let timer;
      const limit = new Promise((r) => {
        timer = setTimeout(() => r({ id: s.id, title: s.title, w, fails: ['멈춤: 3분 넘게 안 끝났어요'], infos: [], shots: [], late: true }), 180000);
      });
      const r = await Promise.race([runOne(chrome, s, w, hold), limit]);
      clearTimeout(timer);
      if (r.late) {
        console.log(`✗ ${s.id} @${w}  ${s.title}\n    - ${r.fails[0]}`);
        await hold.page?.close();
      }
      results.push(r);
    }
  } finally {
    await chrome.close();
  }
};
const workers = Math.min(Math.max(1, Number(process.env.QA_CONCURRENCY) || 3), jobs.length);
// 한 일꾼(Chrome)이 못 떠도 다른 일꾼은 끝까지 돌고 각자 Chrome 을 닫아요
const started = await Promise.allSettled(Array.from({ length: workers }, worker));
for (const w of started) if (w.status === 'rejected') results.push({ id: 'chrome', title: 'Chrome 시작', w: 0, fails: [`멈춤: ${w.reason?.message ?? w.reason}`], infos: [], shots: [] });

const bad = results.filter((r) => r.fails.length);
console.log(`\n${results.length - bad.length}/${results.length} 통과 · 스크린샷 ${OUT}`);
process.exit(bad.length ? 1 : 0);
