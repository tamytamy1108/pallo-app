/**
 * 멤버 가이드 예시 화면 6장을 다시 찍어요 → assets/tutorial/member-guide/<장>.webp (4배 · 무손실 webp).
 * 예시 원본은 components/tutorial/member-guide-mocks — 실제 화면이 바뀌어 원본을 고쳤을 때 돌려요.
 *
 *   npm run storybook -- -p 6087          (다른 창에서)
 *   node scripts/capture-member-guide.mjs  (QA_STORYBOOK_URL 로 주소 바꾸기 · cwebp 필요: brew install webp)
 *
 * 화질: 폰 최고 배율(3배)보다 높은 4배로 찍고 무손실로 줄여요 — 그림이 흐려지지 않아요.
 */
import { execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { launchChrome, sleep } from './qa/cdp.mjs';

const SB = process.env.QA_STORYBOOK_URL ?? 'http://localhost:6087';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets/tutorial/member-guide');
/** 장 이름 — member-guide-mocks SAMPLE_MOCKS 의 키와 같아요 (jest tutorial/__tests__/member-guide-shots 가 맞는지 봐요) */
const SLIDES = ['attend', 'invite', 'race', 'dress', 'note', 'team'];
/** 예시 크기는 폭 390 폰 기준 — member-guide-mocks SHOT_W · SHOT_H 와 같아야 해요 (다르면 멈춰요) */
const PHONE_W = 390;
const SHOT = { width: 274, height: 300 };
const SCALE = 4;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-shot-'));
const chrome = await launchChrome();
try {
  const page = await chrome.newPage();
  await page.send('Emulation.setDeviceMetricsOverride', { width: PHONE_W, height: 844, deviceScaleFactor: SCALE, mobile: true });
  // 움직임 줄이기 — 홈 카드 팔로 · 빛줄기가 움직이는 중간에 찍히지 않게, 찍을 때마다 같은 그림이 나와요
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const slide of SLIDES) {
    await page.goto(`${SB}/iframe.html?id=tutorial-memberguidesamples--${slide}&viewMode=story`, 2500);
    const box = '[data-testid="mg-shot"]';
    if (!(await page.until(`!!document.querySelector('${box}')`, 60000))) throw new Error(`${slide}: 스토리가 안 그려졌어요`);
    // 캐릭터 · 배경 그림이 다 오고 나서
    const loaded = await page.until(`[...document.querySelectorAll('${box} img')].every((i) => i.complete && i.naturalWidth > 0)`, 15000);
    // 그림이 안 온 채로 찍으면 빈 칸 · 반쯤 그린 예시가 '원본'으로 들어가요 — 멈춰요
    if (!loaded) throw new Error(`${slide}: 캐릭터 · 배경 그림이 15초 안에 안 왔어요`);
    await sleep(800);
    const r = await page.eval(`(() => { const b = document.querySelector('${box}').getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; })()`);
    if (Math.round(r.width) !== SHOT.width || Math.round(r.height) !== SHOT.height) throw new Error(`${slide}: 예시 칸이 ${r.width}×${r.height} — ${SHOT.width}×${SHOT.height} 여야 해요 (스토리 틀이 바뀌었어요)`);
    const shot = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 1 }, captureBeyondViewport: true });
    const png = path.join(tmp, `${slide}.png`);
    fs.writeFileSync(png, Buffer.from(shot.data, 'base64'));
    execFileSync('cwebp', ['-quiet', '-lossless', '-exact', '-z', '9', png, '-o', path.join(OUT, `${slide}.webp`)]);
    console.log(`${slide}.webp  ${r.width}×${r.height}pt → ${r.width * SCALE}×${r.height * SCALE}px`);
  }
  if (page.logs.length) console.log(page.logs.slice(0, 5).join('\n'));
} finally {
  await chrome.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
