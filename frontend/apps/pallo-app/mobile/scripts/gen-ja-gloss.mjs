#!/usr/bin/env node
/**
 * 일본어 상황 맵 낱말별 뜻(B-2) 데이터 도우미 → src/data/scenes/ja-gloss-scenes.json
 * 뜻이 필요한 글 목록은 src/data/scenes/ja-gloss-needs.ts 가 정해요 (테스트와 같아요).
 *
 *   node scripts/gen-ja-gloss.mjs --list             뜻이 아직 없는 글 (없으면 0)
 *   node scripts/gen-ja-gloss.mjs --draft out.jsonl  없는 글을 mecab 으로 조각내 초안 (ko 는 빈칸 — 사람이 채워요)
 *   node scripts/gen-ja-gloss.mjs --check a.jsonl …  채운 초안 검사만
 *   node scripts/gen-ja-gloss.mjs --merge a.jsonl …  채운 초안을 검사해 json 에 넣어요
 *
 * 초안 한 줄 = {"s": 글, "c": [[조각, 뜻, 역할]]} · 역할 n 낱말 · p 조사 · v 서술어. 조각을 이으면(띄어쓰기 빼고) 글과 같아야 해요.
 * 조각 나누기: 어절(띄어쓰기) 안에서 낱말 | 조사 | 서술어(동사 · 형용사 · です 부터 끝까지). いる · ある · おく · しまう · みる 로 시작하는 어절은 앞 서술어에 붙여요.
 * mecab + ipadic 이 있어야 해요 (brew install mecab mecab-ipadic).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const outJson = join(app, 'src', 'data', 'scenes', 'ja-gloss-scenes.json');
const require = createRequire(import.meta.url);

/** 앱 데이터에서 뜻이 필요한 글 · 이미 있는 글을 뽑아요 (esbuild 로 묶어 돌려요) */
function loadNeeds() {
  const esbuild = require('esbuild');
  const dir = mkdtempSync(join(tmpdir(), 'ja-gloss-'));
  const out = join(dir, 'needs.cjs');
  esbuild.buildSync({
    stdin: {
      contents: `import { SCENE_CONTENT } from '@/data/situation-content';
import { jaGlossNeeds } from '@/data/scenes/ja-gloss-needs';
import { glossOf } from '@/data/scenes/ja-gloss';
const n = jaGlossNeeds(SCENE_CONTENT);
const all = [...n.sentences, ...n.words];
console.log(JSON.stringify({ all, missing: all.filter((s) => !glossOf(s)) }));`,
      resolveDir: app,
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: out,
    alias: { '@': join(app, 'src') },
    logLevel: 'error',
  });
  return JSON.parse(execFileSync('node', [out], { encoding: 'utf8', maxBuffer: 1 << 28 }));
}

/* ───────────── mecab 조각 초안 ───────────── */

const AUX_START = new Set(['いる', 'おる', 'ある', 'おく', 'しまう', 'みる']);
const COPULA = new Set(['です', 'だ']);

function mecab(text) {
  const out = execFileSync('mecab', { input: text.replace(/\s+/g, ''), encoding: 'utf8' });
  return out
    .split('\n')
    .filter((l) => l && l !== 'EOS')
    .map((l) => {
      const [surface, feat] = l.split('\t');
      const f = feat.split(',');
      return { s: surface, pos: f[0], pos1: f[1], base: f[6] };
    });
}

/** 어절 하나의 형태소 → [조각, 역할][] */
function chunkWord(ms) {
  const segs = [];
  const push = (role, s) => {
    const last = segs[segs.length - 1];
    if (last && last[1] === role && role !== 'v') last[0] += s;
    else segs.push([s, role]);
  };
  let pred = false;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    if (pred) {
      segs[segs.length - 1][0] += m.s;
      continue;
    }
    if (m.pos === '記号') {
      if (segs.length) segs[segs.length - 1][0] += m.s;
      else segs.push([m.s, 'n']);
      continue;
    }
    const isPred = m.pos === '動詞' || m.pos === '形容詞' || m.pos === '助動詞' || (m.pos === '接頭詞' && ms[i + 1]?.pos === '動詞');
    if (isPred) {
      // 낱말 + する · できる 처럼 붙은 서술어는 낱말까지 서술어로 (予約して · 免税できますか) — です · だ 앞 낱말은 따로
      const last = segs[segs.length - 1];
      if (last && last[1] === 'n' && !COPULA.has(m.base) && m.pos !== '助動詞') {
        last[0] += m.s;
        last[1] = 'v';
      } else segs.push([m.s, 'v']);
      pred = true;
      continue;
    }
    if (m.pos === '助詞' && m.pos1 !== '接続助詞' && segs.length) push('p', m.s);
    else push('n', m.s);
  }
  // 조사만 있는 어절 (では · でも) 은 낱말로
  if (segs.length === 1 && segs[0][1] === 'p') segs[0][1] = 'n';
  return segs;
}

export function draftChunks(sentence) {
  const words = sentence.trim().split(/\s+/);
  const out = [];
  for (const w of words) {
    const ms = mecab(w);
    const segs = chunkWord(ms);
    const head = ms.find((m) => m.pos !== '記号');
    const prev = out[out.length - 1];
    // 보조 동사 어절 (います · おきます) 은 앞 서술어에 붙여요 (予約して います)
    if (prev && prev[2] === 'v' && /[てで]$/.test(prev[0]) && head && head.pos === '動詞' && AUX_START.has(head.base)) {
      prev[0] += ` ${segs.map((x) => x[0]).join('')}`;
      continue;
    }
    for (const [s, role] of segs) out.push([s, '', role]);
  }
  return out;
}

/* ───────────── 검사 · 합치기 ───────────── */

const noSpace = (s) => s.replace(/[\s​]/g, '');

function check(s, c) {
  if (!Array.isArray(c) || !c.length) return '조각 없음';
  if (noSpace(c.map((x) => x[0]).join('')) !== noSpace(s)) return `조각을 이으면 글과 달라요: ${c.map((x) => x[0]).join('|')}`;
  for (const [ja, ko, role] of c) {
    if (!['n', 'p', 'v'].includes(role)) return `역할이 이상해요: ${ja} ${role}`;
    if (!ko || !String(ko).trim()) return `뜻이 비었어요: ${ja}`;
  }
  return null;
}

const readJsonl = (f) =>
  readFileSync(f, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l, i) => {
      try {
        return JSON.parse(l);
      } catch {
        throw new Error(`${f}:${i + 1} JSON 이 아니에요`);
      }
    });

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === '--list') {
    const { all, missing } = loadNeeds();
    for (const s of missing) console.log(s);
    console.error(`뜻 필요 ${all.length} · 없음 ${missing.length}`);
    process.exit(missing.length ? 1 : 0);
  }
  if (cmd === '--draft') {
    const { missing } = loadNeeds();
    const lines = missing.map((s) => JSON.stringify({ s, c: draftChunks(s) }));
    writeFileSync(rest[0], `${lines.join('\n')}\n`);
    console.error(`초안 ${lines.length}줄 → ${rest[0]}`);
    return;
  }
  if (cmd === '--check') {
    // 채운 초안만 검사해요 (json 은 안 바꿔요)
    let bad = 0;
    let n = 0;
    for (const f of rest)
      for (const { s, c } of readJsonl(f)) {
        n++;
        const err = check(s, c);
        if (err) {
          bad++;
          console.error(`✗ ${s} — ${err}`);
        }
      }
    console.error(`검사 ${n}줄 · 틀림 ${bad}`);
    process.exit(bad ? 1 : 0);
  }
  if (cmd === '--merge') {
    const table = JSON.parse(readFileSync(outJson, 'utf8'));
    const { all } = loadNeeds();
    const need = new Set(all);
    let bad = 0;
    let added = 0;
    for (const f of rest)
      for (const { s, c } of readJsonl(f)) {
        const err = check(s, c);
        if (err || !need.has(s)) {
          bad++;
          console.error(`✗ ${s} — ${err ?? '뜻이 필요한 글이 아니에요'}`);
          continue;
        }
        table[s] = c.map(([ja, ko, role]) => [ja, String(ko).trim(), role]);
        added++;
      }
    const sorted = Object.fromEntries(Object.keys(table).sort().map((k) => [k, table[k]]));
    const body = Object.entries(sorted).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`);
    writeFileSync(outJson, `{\n${body.join(',\n')}\n}\n`);
    console.error(`넣음 ${added} · 틀림 ${bad} · 모두 ${Object.keys(sorted).length}`);
    process.exit(bad ? 1 : 0);
  }
  console.error('쓰는 법: --list | --draft out.jsonl | --merge a.jsonl …');
  process.exit(2);
}

main();
