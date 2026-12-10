#!/usr/bin/env node
/**
 * 일본어 Lv.3 · 4 (src/data/ja/lv34.ts) 문장마다 가나 읽기 표를 만들어요 → src/data/ja/say-lv34.ts
 * 읽어 주기(lib/tts voiceTextOf)가 한자 대신 이 가나를 기기 음성에 보내요 — Lv.3 · 4 는 화면에 요미가나가 없어
 * 기기가 褐毛和種 · 鍵垢 같은 말을 스스로 잘못 읽었어요 (2026-12-11).
 *   node scripts/gen-ja-say-lv34.mjs
 * 이미 표에 있는 문장은 그대로 두고(손으로 고친 읽기 유지), 새 문장만 mecab 으로 읽어 '// 확인 필요' 를 달아요.
 * 맥에 mecab + ipadic 이 있어야 해요 (brew install mecab mecab-ipadic). 새 줄은 꼭 읽어 보고 고친 뒤 주석을 지워요.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'ja');
const src = readFileSync(join(root, 'lv34.ts'), 'utf8');
const out = join(root, 'say-lv34.ts');

const KANJI = /[㐀-鿿々]/;
const kata2hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/** 문장 단위로 잘라요 (띄어쓰기는 읽을 때처럼 빼요) — lib/tts lv34Reading 이 글 안에서 긴 것부터 찾아 바꿔요 */
const sentencesOf = (s) => s.replace(/\s+/g, '').match(/[^。？！?!]+[。？！?!]*/g) ?? [];

const strings = [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]);
/** 앱이 이어 붙이는 Lv.4 토론 말 틀 (data/ja/tasks 'jr1') */
const EXTRA = ['私はAの立場です。', '私はBの立場です。', '理由は三つあります。', '次に', '最後に'];
const sentences = [...new Set([...strings.filter((s) => KANJI.test(s)).flatMap(sentencesOf), ...EXTRA].filter((s) => KANJI.test(s)))];

const old = existsSync(out) ? Object.fromEntries([...readFileSync(out, 'utf8').matchAll(/^\s*'([^']+)': '([^']+)',/gm)].map((m) => [m[1], m[2]])) : {};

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

const lines = sentences.map((s) => (old[s] ? `  '${s}': '${old[s]}',` : `  '${s}': '${mecab(s)}', // 확인 필요`));
writeFileSync(
  out,
  `/**
 * 일본어 Lv.3 · 4 문장 → 기기 음성에 보낼 가나 읽기 (lib/tts voiceTextOf).
 * scripts/gen-ja-say-lv34.mjs 로 만들고 문장마다 읽기를 확인했어요 — 새 문장은 그 스크립트를 다시 돌려요.
 */
export const JA_SAY_LV34: Record<string, string> = {
${lines.join('\n')}
};
`,
);
console.log(`${sentences.length}문장 · 새 문장 ${sentences.filter((s) => !old[s]).length}`);
