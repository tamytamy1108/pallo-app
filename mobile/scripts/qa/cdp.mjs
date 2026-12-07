/**
 * 설치된 Chrome 을 헤드리스로 띄워 DevTools 프로토콜(CDP)로 움직여요 — 새 의존성 없음 (Node 22+ 의 WebSocket · fetch).
 * scripts/qa/run.mjs 가 써요. 페이지 하나 = Page 하나 (폰 크기 · 터치 · 진짜 마우스 누름 · 스크린샷 · 페이지 안 JS).
 */
import { spawn } from 'node:child_process';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CHROME =
  process.env.CHROME ??
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((p) => fs.existsSync(p));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Chrome 하나를 띄워요. close() 로 끄고 임시 프로필을 지워요 */
export async function launchChrome({ headless = process.env.QA_HEADFUL ? false : true } = {}) {
  if (!CHROME) throw new Error('Chrome 을 못 찾았어요. CHROME=<실행 파일 경로> 로 알려 주세요.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pallo-qa-'));
  const args = [
    `--user-data-dir=${dir}`,
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--hide-scrollbars',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    ...(headless ? ['--headless=new'] : []),
    'about:blank',
  ];
  const proc = spawn(CHROME, args, { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  // 파일이 생겨도 포트 줄이 아직 비어 있을 때가 있어요 — 숫자가 보일 때까지
  let port = '';
  for (let i = 0; i < 300 && !/^\d+$/.test(port); i++) {
    await sleep(50);
    port = fs.existsSync(portFile) ? fs.readFileSync(portFile, 'utf8').split('\n')[0].trim() : '';
  }
  if (!/^\d+$/.test(port)) {
    // 못 뜬 Chrome · 임시 프로필을 남기지 않아요
    proc.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error('Chrome 이 DevTools 포트를 안 열었어요');
  }
  const base = `http://127.0.0.1:${port}`;
  return {
    base,
    async newPage() {
      const t = await fetch(`${base}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json());
      const page = new Page(t.webSocketDebuggerUrl, t.id, base);
      await page.open();
      return page;
    },
    async close() {
      proc.kill('SIGKILL');
      await sleep(200);
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export class Page {
  constructor(ws, id, base) {
    this.wsUrl = ws;
    this.id = id;
    this.base = base;
    this.seq = 0;
    this.wait = new Map();
    this.logs = [];
  }

  open() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = async () => {
        await this.send('Page.enable');
        await this.send('Runtime.enable');
        resolve();
      };
      this.ws.onerror = reject;
      this.ws.onmessage = (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && this.wait.has(msg.id)) {
          const { res, rej } = this.wait.get(msg.id);
          this.wait.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message));
          else res(msg.result);
        } else if (msg.method === 'Page.fileChooserOpened') {
          // 사진 고르기(웹 파일 창): pickFiles 로 정해 둔 파일을 넣어요 (러너 pickFile 단계)
          const files = this.pickFiles ?? [];
          this.pickFiles = null;
          this.send('DOM.setFileInputFiles', { files, backendNodeId: msg.params.backendNodeId }).then(() => (this.picked = true)).catch((e) => this.logs.push(`[파일] ${e.message}`));
        } else if (msg.method === 'Page.javascriptDialogOpening') {
          // alert · confirm 창이 뜨면 페이지가 멈춰요 — 기록하고 바로 닫아요
          this.logs.push(`[창] ${msg.params.type}: ${msg.params.message}`.slice(0, 200));
          this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
        } else if (msg.method === 'Runtime.exceptionThrown') {
          this.logs.push(`[에러] ${msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text}`);
        } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
          this.logs.push(`[console.error] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 400));
        }
      };
    });
  }

  /** 응답이 20초 안에 안 오면 (페이지가 멈춤) 실패로 */
  send(method, params = {}, timeoutMs = 20000) {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => {
      const t = setTimeout(() => {
        this.wait.delete(id);
        rej(new Error(`${method} 응답 없음 (${timeoutMs / 1000}초 · 페이지가 멈췄어요)`));
      }, timeoutMs);
      this.wait.set(id, { res: (v) => (clearTimeout(t), res(v)), rej: (e) => (clearTimeout(t), rej(e)) });
    });
  }

  /** 폰 화면 (터치 · 3배 화면) */
  async viewport(width, height = 844) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }

  async goto(url, settleMs = 1500) {
    await this.send('Page.navigate', { url });
    await this.until('document.readyState === "complete"', 30000);
    await sleep(settleMs);
    // 웹 글꼴이 늦게 와요 — 글꼴이 오고 나서 칸에 맞춰 줄이는 글자(FitText)가 한 번 더 재요
    await this.until('document.fonts && document.fonts.status === "loaded"', 15000);
    await sleep(600);
  }

  /** 페이지 안에서 식(또는 함수 본문)을 돌려 값을 받아요 */
  async eval(expr, arg) {
    const expression = arg === undefined ? expr : `(${expr})(${JSON.stringify(arg)})`;
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  async until(expr, timeout = 15000, every = 150) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        if (await this.eval(expr)) return true;
      } catch {
        /* 아직 페이지가 안 떴어요 */
      }
      await sleep(every);
    }
    return false;
  }

  /** 진짜 손가락처럼 (x, y) 를 눌러요 — RN 웹 Pressable 은 click() 이 아니라 포인터 이벤트로 눌려요 */
  async tapAt(x, y) {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' });
      await sleep(30);
    }
  }

  async scrollBy(dy, x = 200, y = 400) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy });
    await sleep(400);
  }

  async screenshot(file) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  }

  close() {
    this.ws?.close();
    return fetch(`${this.base}/json/close/${this.id}`).catch(() => {});
  }
}

export { sleep };
