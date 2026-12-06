#!/usr/bin/env node
/**
 * 일본어 읽어 주기(기기 음성 Kyoko)가 글자와 다른 말로 읽는 곳 찾기 (2026-12-04 · Word Bank '暇' 를 'か' 로 읽던 일).
 * 맥에서만 돌아요: say(Kyoko) · ffmpeg · mecab + ipadic.
 *   node scripts/check-ja-voice.mjs [보고서.tsv] [--short]
 *
 * 1. src/data 의 글자 중 한자가 든 일본어를 모두 모아요 (카드 · 보기 · 문장 — 앱이 읽어 주는 글은 모두 여기서 와요).
 *    읽을 때와 같게 띄어쓰기 · 《읽기》는 빼요 (lib/study-lang forVoice · lib/tts speak) — 이미 JA_SAY 로 고친 글은 고친 글로 읽어요.
 * 2. 맞는 읽기: 같은 줄에 바로 붙은 가나 읽기(['暇な', 'ひまな', …])가 있으면 그것, 없으면 mecab 이 문맥으로 읽은 것.
 * 3. Kyoko 로 '글자 그대로'와 '맞는 읽기(가나)'를 각각 읽혀 말한 길이를 견줘요 —
 *    높낮이만 다르면 길이가 거의 같고, 다른 말로 읽으면(暇 → か 는 0.20초 · ひま 는 0.28초) 길이가 달라져요.
 *    (낱말 하나씩 따로 만들어 보면 '暇' 와 'か' 는 소리 파일까지 똑같아요)
 * 4. 묶어 읽은 길이가 SUSPECT_RATIO 넘게 다르면 한 글씩 따로 다시 만들어요 — 소리 파일이 똑같으면 괜찮음,
 *    따로 읽어도 길이가 STRONG_RATIO 넘게 다르면 'MISREAD?' → 들어 보고 맞으면 src/data/ja/say-fix.ts 에 가나로 적어요.
 */
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'src', 'data');
const outPath = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) ?? join(tmpdir(), 'ja-voice-report.tsv');
const shortOnly = process.argv.includes('--short');
const cache = join(tmpdir(), 'ja-voice-cache');
mkdirSync(cache, { recursive: true });

const SUSPECT_RATIO = 0.15;
const SUSPECT_SEC = 0.05;
const JOBS = 4;

const JA = /[぀-ヿ㐀-鿿]/;
const KANJI = /[㐀-鿿々〆ヶ]/;
const HANGUL = /[가-힣]/;
const KANA_ONLY = /^[぀-ヿー・\s、。！？!?「」]+$/;
const SKIP = /[0-9A-Za-z０-９Ａ-Ｚａ-ｚ~〜]/;
const kata2hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/** 앱이 읽을 때와 같은 글 (lib/tts speak · lib/study-lang forVoice) */
const voiceText = (s) => s.replace(/《[^》]*》/g, '').replace(/\s+/g, '');

/* ---- 이미 고친 글 (src/data/ja/say-fix.ts) ---- */
const fixSrc = readFileSync(join(dataDir, 'ja', 'say-fix.ts'), 'utf8');
const FIXED = new Map([...fixSrc.matchAll(/^\s*'([^']+)':\s*'([^']+)',/gm)].map((m) => [m[1], m[2]]));

/* ---- 1. 글 모으기 ---- */
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) {
      if (f !== '__tests__') walk(p);
    } else if (/\.(ts|json)$/.test(f) && !/say-fix\.ts$|scene-yomi\.ts$/.test(f)) files.push(p);
  }
})(dataDir);

const LIT = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`]*)`/g;
/** 글 → { where, yomi } (처음 나온 곳) */
const items = new Map();
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, n) => {
    const lits = [...line.matchAll(LIT)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
    lits.forEach((t, k) => {
      if (!t || !JA.test(t) || !KANJI.test(t) || HANGUL.test(t)) return;
      const say = voiceText(t);
      if (!say || items.has(say)) return;
      if (shortOnly && say.replace(/[。、？！?!「」]/g, '').length > 4) return;
      const next = lits[k + 1];
      const yomi = next && KANA_ONLY.test(next) && !KANJI.test(next) ? voiceText(next) : null;
      items.set(say, { where: `${relative(root, f)}:${n + 1}`, yomi });
    });
  });
}

/* ---- 2. 맞는 읽기 (mecab · 한 번에) ---- */
const need = [...items.entries()].filter(([, v]) => !v.yomi).map(([t]) => t);
const mecabOut = execFileSync('mecab', ['-F', '%f[7]\t%m\n', '-U', '%m\t%m\n', '-E', 'EOS\n'], { input: need.join('\n') + '\n', maxBuffer: 1 << 28 }).toString();
let at = 0;
let buf = '';
for (const line of mecabOut.split('\n')) {
  if (line === 'EOS') {
    if (at < need.length) items.get(need[at]).yomi = kata2hira(buf);
    at += 1;
    buf = '';
  } else if (line) {
    const [read, surf] = line.split('\t');
    buf += read && read !== '*' ? read : surf;
  }
}

/* ---- 3. 소리 만들기 · 견주기 ---- */
// say 는 한 번 부를 때마다 2초쯤 걸려서, 글 BATCH 개를 조용한 틈([[slnc]])으로 이어 한 번에 읽고 조용한 곳으로 잘라 길이를 재요.
// 맨 앞에는 버리는 'あ' 를 붙여요 (첫 글 앞의 조용한 곳이 길이에 섞이지 않게)
const BATCH = 60;
const GAP = '。[[slnc 450]]';
const key = (t) => createHash('md5').update(t).digest('hex');
const secOf = new Map();
async function measureBatch(texts) {
  const aiff = join(cache, `${key(texts.join('|'))}.aiff`);
  if (!existsSync(aiff)) await run('say', ['-v', 'Kyoko', '-o', aiff, ['あ', ...texts].join(GAP) + '。']);
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', aiff, '-af', 'silencedetect=noise=-45dB:d=0.3', '-f', 'null', '-']);
  const starts = [...stderr.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  // 조용한 곳 = 글 사이 N 개 (+ 맨 끝에 하나 더 있을 수 있어요). 말한 조각 k = ends[k-1] ~ starts[k] (조각 0 = 'あ' · 마지막은 파일 끝까지)
  const [, h, m, sec] = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr) ?? [];
  const total = Number(h) * 3600 + Number(m) * 60 + Number(sec);
  const N = texts.length;
  if (!(starts.length === N || starts.length === N + 1) || ends.length !== N) return false;
  texts.forEach((t, i) => secOf.set(t, (starts[i + 1] ?? total) - ends[i]));
  return true;
}

const list = [...items.entries()];
const toSay = new Set();
for (const [text, v] of list) {
  if (SKIP.test(text) || !v.yomi) continue;
  const spoken = FIXED.get(text) ?? text;
  if (v.yomi === spoken) continue;
  toSay.add(spoken);
  toSay.add(v.yomi);
}
const queue = [];
const all = [...toSay];
for (let i = 0; i < all.length; i += BATCH) queue.push(all.slice(i, i + BATCH));
let done = 0;
async function worker() {
  while (queue.length) {
    const batch = queue.shift();
    // 조각 수가 안 맞으면(글 안의 긴 쉼 등) 반씩 나눠 다시
    if (!(await measureBatch(batch)) && batch.length > 1) queue.push(batch.slice(0, batch.length / 2), batch.slice(batch.length / 2));
    done += 1;
    if (done % 20 === 0) process.stderr.write(`${done} 묶음 · 남은 ${queue.length}\n`);
  }
}
await Promise.all(Array.from({ length: JOBS }, worker));

const rows = [];
for (const [text, v] of list) {
  const spoken = FIXED.get(text) ?? text;
  if (SKIP.test(text) || !v.yomi || v.yomi === spoken) {
    rows.push({ text, spoken, ...v, state: SKIP.test(text) ? 'skip' : 'ok', a: 0, b: 0 });
    continue;
  }
  const a = secOf.get(spoken);
  const b = secOf.get(v.yomi);
  if (a == null || b == null) {
    rows.push({ text, spoken, ...v, state: 'unknown', a: a ?? 0, b: b ?? 0 });
    continue;
  }
  const diff = Math.abs(a - b);
  rows.push({ text, spoken, ...v, state: b && diff / b > SUSPECT_RATIO && diff > SUSPECT_SEC ? 'SUSPECT' : 'ok', a, b });
}

/* ---- 4. 의심만 한 글씩 따로 다시 (묶어 읽으면 앞뒤 글 때문에 길이가 흔들려요) ---- */
// 따로 만든 소리가 맞는 읽기와 똑같으면 괜찮음 · 길이 차이가 STRONG_RATIO 넘으면 '다르게 읽음'
const STRONG_RATIO = 0.2;
async function single(text) {
  const aiff = join(cache, `one-${key(text)}.aiff`);
  if (!existsSync(aiff)) await run('say', ['-v', 'Kyoko', '-o', aiff, text]);
  const md5 = createHash('md5').update(readFileSync(aiff)).digest('hex');
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', aiff, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_threshold=-45dB:stop_duration=0.05,astats=metadata=0', '-f', 'null', '-']);
  const n = Number(/Number of samples:\s*(\d+)/.exec(stderr)?.[1] ?? 0);
  const rate = Number(/(\d+) Hz/.exec(stderr)?.[1] ?? 22050);
  return { md5, sec: n / rate };
}
const sus = rows.filter((r) => r.state === 'SUSPECT');
async function recheck() {
  while (sus.length) {
    const r = sus.shift();
    const [a, b] = await Promise.all([single(r.spoken), single(r.yomi)]);
    r.a = a.sec;
    r.b = b.sec;
    const diff = Math.abs(a.sec - b.sec);
    r.state = a.md5 === b.md5 ? 'same' : b.sec && diff / b.sec > STRONG_RATIO && diff > SUSPECT_SEC ? 'MISREAD?' : 'ok';
  }
}
await Promise.all(Array.from({ length: JOBS }, recheck));

const RANK = { 'MISREAD?': 0, unknown: 1 };
rows.sort((x, y) => (RANK[x.state] ?? 2) - (RANK[y.state] ?? 2) || x.where.localeCompare(y.where));
writeFileSync(outPath, ['state\ttext\tspoken\texpected\tsec_text\tsec_kana\twhere', ...rows.map((r) => [r.state, r.text, r.spoken === r.text ? '' : r.spoken, r.yomi, r.a.toFixed(3), r.b.toFixed(3), r.where].join('\t'))].join('\n') + '\n');
const count = (s) => rows.filter((r) => r.state === s).length;
console.log(`글 ${rows.length}개 · 괜찮음 ${count('ok') + count('same')} · 다르게 읽는 듯 ${count('MISREAD?')} · 못 잼 ${count('unknown')} · 건너뜀(숫자 · 로마자) ${count('skip')} → ${outPath}`);
