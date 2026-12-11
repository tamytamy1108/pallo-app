#!/usr/bin/env node
/**
 * 읽어 주기에 한자가 남는 일본어 글 → src/data/ja/say-more.ts 에 가나 읽기를 더해요.
 *   1. JA_VOICE_DUMP=/tmp/ja-left.txt npx jest src/data/__tests__/ja-voice-all  (남는 글을 한 줄씩 적어요)
 *   2. node scripts/gen-ja-say-more.mjs /tmp/ja-left.txt
 * 새 줄에는 '// 확인 필요' 가 붙어요 — 읽어 보고 고친 뒤 주석을 지워요 (ja-voice-all 테스트가 주석 남은 줄을 막아요).
 * 맥에 mecab + ipadic 이 있어야 해요.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'ja', 'say-more.ts');
const list = [...new Set(readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean))];
const kata2hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const mecab = (s) =>
  kata2hira(
    execFileSync('mecab', { input: s, encoding: 'utf8' })
      .split('\n')
      .filter((l) => l && l !== 'EOS')
      .map((l) => {
        const [surf, feat] = l.split('\t');
        const f = feat.split(',');
        return f[7] && f[7] !== '*' ? f[7] : surf;
      })
      .join(''),
  );
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const src = readFileSync(out, 'utf8');
const lines = list.filter((s) => !src.includes(`  '${esc(s)}':`)).map((s) => `  '${esc(s)}': '${esc(mecab(s))}', // 확인 필요`);
writeFileSync(out, src.replace(/\n};\n$/, `\n${lines.join('\n')}\n};\n`));
console.log(`새 줄 ${lines.length}`);
