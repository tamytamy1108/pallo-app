#!/usr/bin/env node
/**
 * 배경 음악 자르기 — 받아 둔 원곡(mp3)에서 반복해도 이음매가 안 들리는 짧은 조각을 만들어 assets/bgm/<맵>.m4a 로 (lib/bgm).
 * 조각 = 시작 S 부터 L + F 초. 끝 F 초를 처음 F 초에 겹쳐(앞은 서서히 커지고 뒤는 서서히 작아져요) 붙이면
 * 마지막 → 처음으로 돌아갈 때 곡이 그대로 이어져요. 소리 크기는 곡마다 맞춰요 (loudnorm).
 * 쓰는 법: node scripts/cut-bgm.mjs <원곡 폴더>
 * 원곡은 저장소에 넣지 않아요 (곡 · 출처는 lib/bgm BGM_CREDITS).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SRC = process.argv[2];
if (!SRC) throw new Error('원곡 폴더를 주세요: node scripts/cut-bgm.mjs <폴더>');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'assets/bgm');
/** 겹치는 시간 (초) */
const F = 3;
/** [맵, 원곡 파일, 시작 (초), 길이 (초)] — 시작은 인트로를 건너뛴 본 멜로디 */
const CUTS = [
  ['travel', 'Chee Zee Beach.mp3', 9, 36],
  ['biz', 'Lobby Time.mp3', 8, 36],
  ['cafe', 'Bossa Antigua.mp3', 10, 36],
  ['campus', 'Carefree.mp3', 6, 36],
  ['study2', 'Glitter Blast.mp3', 8, 36],
  ['japan', 'Hot Springs Town.mp3', 4, 36],
  ['biz-ja', 'Kawai Kitsune.mp3', 8, 36],
  ['cafe-ja', 'Ishikari Lore.mp3', 6, 36],
  ['campus-ja', 'Rainbows.mp3', 8, 36],
  ['travel-ja', 'Life of Riley.mp3', 8, 36],
];

fs.mkdirSync(OUT, { recursive: true });
for (const [id, file, s, l] of CUTS) {
  const src = path.join(SRC, file);
  if (!fs.existsSync(src)) {
    console.log(`${id}: ${file} 이 없어서 건너뛰어요`);
    continue;
  }
  const g = [
    `[0:a]loudnorm=I=-20:TP=-2,atrim=start=${s}:duration=${l + F},asetpts=PTS-STARTPTS,asplit=3[a][b][c]`,
    `[a]atrim=0:${F},asetpts=PTS-STARTPTS,afade=t=in:d=${F}[h]`,
    `[b]atrim=${l}:${l + F},asetpts=PTS-STARTPTS,afade=t=out:d=${F}[t]`,
    '[h][t]amix=inputs=2:normalize=0[x]',
    `[c]atrim=${F}:${l},asetpts=PTS-STARTPTS[m]`,
    '[x][m]concat=n=2:v=0:a=1[out]',
  ].join(';');
  const out = path.join(OUT, `${id}.m4a`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-filter_complex', g, '-map', '[out]', '-ar', '44100', '-ac', '2', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out]);
  console.log(`${id}: ${Math.round(fs.statSync(out).size / 1024)}KB · ${l}초 (${file} ${s}초부터)`);
}
