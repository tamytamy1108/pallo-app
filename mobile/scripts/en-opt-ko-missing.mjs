#!/usr/bin/env node
/**
 * 영어 상황 퀴즈 보기 중 한국어 뜻이 없는 것을 모두 적어요 (src/data/scenes/en-opt-ko.ts 에 채울 것).
 *   node scripts/en-opt-ko-missing.mjs          → 장면 · 영어 보기 줄마다
 *   node scripts/en-opt-ko-missing.mjs --json   → { "영어": "" } 모양 (표에 붙여 넣기용)
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const jiti = require('jiti')(import.meta.url, { alias: { '@': join(app, 'src') }, interopDefault: true });

const { SCENE_CONTENT } = jiti(join(app, 'src/data/situation-content.ts'));
const { enOptKo, enQuizOptions } = jiti(join(app, 'src/components/scene/en-opt-ko.ts'));

const JA = /[぀-ヿ一-鿿]/;
const missing = new Map();
for (const [id, c] of Object.entries(SCENE_CONTENT)) {
  if (JA.test(c.quiz[0]?.[2] ?? '')) continue;
  for (const o of enQuizOptions(c)) if (!enOptKo(c, o) && !missing.has(o)) missing.set(o, id);
}
if (process.argv.includes('--json')) console.log(JSON.stringify(Object.fromEntries([...missing.keys()].map((k) => [k, ''])), null, 1));
else for (const [o, id] of missing) console.log(`${id}\t${o}`);
console.error(`뜻 없는 영어 보기: ${missing.size}개`);
