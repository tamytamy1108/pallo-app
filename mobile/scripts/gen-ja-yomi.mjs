#!/usr/bin/env node
/**
 * 상황 맵 일본어 장면(src/data/scenes/ja-*.ts)의 한자 낱말 읽기 사전을 만들어요 → src/data/ja/scene-yomi.ts
 * 맥에 mecab + ipadic 이 있어야 해요 (brew install mecab mecab-ipadic).
 *   node scripts/gen-ja-yomi.mjs
 * 낱말 = mecab 형태소 중 한자가 든 것 (한자끼리 붙은 형태소는 하나로: 季節限定 → きせつげんてい).
 * 문맥으로 읽기가 바뀌는 말(何です → なんです 등)은 FIX 에 손으로 적어요 — 다시 뽑아도 남아요.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const sceneDir = join(root, 'data', 'scenes');
const out = join(root, 'data', 'ja', 'scene-yomi.ts');

const KANJI = /[㐀-鿿々〆ヶ]/;
const kata2hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 손으로 고친 읽기 (mecab 이 문맥을 못 보는 말) — 키가 길수록 먼저 맞춰요 */
const FIX = {
  何: 'なに',
  一週間: 'いっしゅうかん',
  一週間熱: 'いっしゅうかんねつ',
  何ですか: 'なんですか',
  何です: 'なんです',
  何でしょう: 'なんでしょう',
  何でしょうか: 'なんでしょうか',
  何の: 'なんの',
  何と: 'なんと',
  何時: 'なんじ',
  何時間: 'なんじかん',
  何人: 'なんにん',
  何名: 'なんめい',
  何名様: 'なんめいさま',
  何回: 'なんかい',
  何番: 'なんばん',
  何番線: 'なんばんせん',
  何階: 'なんがい',
  何日: 'なんにち',
  何分: 'なんぷん',
  何枚: 'なんまい',
  何個: 'なんこ',
  何本: 'なんぼん',
  何か: 'なにか',
  何を: 'なにを',
  何が: 'なにが',
  何も: 'なにも',
  一人: 'ひとり',
  二人: 'ふたり',
  一つ: 'ひとつ',
  二つ: 'ふたつ',
  三つ: 'みっつ',
  一枚: 'いちまい',
  一番: 'いちばん',
  一緒: 'いっしょ',
  今日: 'きょう',
  明日: 'あした',
  昨日: 'きのう',
  今: 'いま',
  方: 'ほう',
  上: 'うえ',
  下: 'した',
  後: 'あと',
  間: 'あいだ',
  私: 'わたし',
  大丈夫: 'だいじょうぶ',
  お願い: 'おねがい',
  日本: 'にほん',
  日本語: 'にほんご',
  円: 'えん',
  様: 'さま',
  入用: 'いりよう',
  ご入用: 'ごいりよう',
  何時に: 'なんじに',
  何時まで: 'なんじまで',
  何時から: 'なんじから',
  何名様です: 'なんめいさまです',
  何分ぐらい: 'なんぷんぐらい',
  何と: 'なんと',
  後で: 'あとで',
  別々: 'べつべつ',
  頼ん: 'たのん',
  出口: 'でぐち',
  午前中: 'ごぜんちゅう',
  降ります: 'おります',
  中です: 'ちゅうです',
  時: 'じ',
  時です: 'ときです',
  方: 'かた',
  方が: 'ほうが',
  方を: 'かたを',
  方に: 'かたに',
  十分: 'じゅっぷん',
  日: 'ひ',
  人: 'にん',
  次: 'つぎ',
  家: 'いえ',
  物: 'もの',
  口: 'くち',
  味: 'あじ',
  色: 'いろ',
  証: 'しょう',
  書き: 'かき',
  年: 'ねん',
  手: 'て',
  声: 'こえ',
  来: 'き',
  中: 'ちゅう',
  作り: 'つくり',
  返し: 'かえし',
  袋: 'ふくろ',
  道: 'みち',
  着: 'ちゃく',
  降り: 'おり',
  行っ: 'いっ',
  三階: 'さんがい',
  一本: 'いっぽん',
  三本: 'さんぼん',
  角: 'かど',
  分別: 'ぶんべつ',
  五日間: 'いつかかん',
  一日: 'いちにち',
  一回: 'いっかい',
  一回目: 'いっかいめ',
  一階: 'いっかい',
  一個: 'いっこ',
  一杯: 'いっぱい',
  三日: 'みっか',
  三日間: 'みっかかん',
  五日: 'いつか',
  四泊: 'よんぱく',
  一泊: 'いっぱく',
  何でしょ: 'なんでしょ',
  何でも: 'なんでも',
  何時が: 'なんじが',
  十分ほど: 'じゅっぷんほど',
  // 2026-12-03 상황 맵 읽기 점검: mecab 이 틀리게 읽은 말 · 뒤 가나 문맥 낱말이 위 FIX 를 못 따른 말
  一杯は: 'いっぱいは',
  一杯ただ: 'いっぱいただ',
  一杯どうぞ: 'いっぱいどうぞ',
  一杯ください: 'いっぱいください',
  紙ください: 'かみください',
  十分くらい: 'じゅっぷんくらい',
  降りませ: 'おりませ',
  後は: 'あとは',
  語の: 'ごの',
  今日中: 'きょうじゅう',
  一言声: 'ひとことこえ',
  一切れ: 'ひときれ',
  一冊: 'いっさつ',
  十冊: 'じゅっさつ',
  十個: 'じゅっこ',
  十日: 'とおか',
  八回: 'はっかい',
  三行: 'さんぎょう',
  四時: 'よじ',
  七時: 'しちじ',
  四人: 'よにん',
  二人目: 'ふたりめ',
  二日目: 'ふつかめ',
  二割増: 'にわりまし',
  日本人: 'にほんじん',
  入り口: 'いりぐち',
  不束者: 'ふつつかもの',
  管理人: 'かんりにん',
  管理人室: 'かんりにんしつ',
  欠品: 'けっぴん',
  高架下: 'こうかした',
  預け: 'あずけ',
  退: 'たい',
  退部: 'たいぶ',
  退寮: 'たいりょう',
  来ら: 'こら',
  夜中: 'よなか',
  既読: 'きどく',
  固め: 'かため',
  豚骨: 'とんこつ',
  鶏: 'とり',
  焙煎: 'ばいせん',
  明洞: 'みょんどん',
  // 2026-12-03 일본어 최종 점검: 何曜日 · お手数 · 〜方 등
  何曜日: 'なんようび',
  何月: 'なんがつ',
  何でした: 'なんでした',
  手数: 'てすう',
  乗り方: 'のりかた',
  分け方: 'わけかた',
  一か月: 'いっかげつ',
  日韓: 'にっかん',
  行った: 'いった',
  後に: 'あとに',
  // 2026-12-04 콘텐츠 검토 (읽기 '높음'): 사람을 높이는 方 · 매운 辛 · 우유 乳 · 음독 낱말
  方な: 'かたな',
  辛: 'から',
  辛い: 'からい',
  辛さ: 'からさ',
  熱め: 'あつめ',
  乳: 'にゅう',
  離: 'り',
  離席: 'りせき',
  今学期: 'こんがっき',
  擦り: 'すり',
  連泊: 'れんぱく',
  米: 'こめ',
  // 장면에서 빠졌지만 AI 대화 · 이름에 남아 있을 수 있는 말 (다시 뽑아도 사전에 남게)
  高橋: 'たかはし',
  小林: 'こばやし',
  脱ぎ: 'ぬぎ',
  // 사전 검수 2026-12-11 (읽어 주기가 이 읽기를 소리로 내요)
  昨日道: 'きのうみち',
  次第声: 'しだいこえ',
  私声: 'わたしこえ',
  私物: 'しぶつ',
  駅下: 'えきした',
  何でし: 'なんでし',
  分かかり: 'ふんかかり',
  上が: 'あが',
  中お: 'なかお',
  着さ: 'きさ',
  既: 'すで',
  行: 'ぎょう',
  骨: 'ほね',
  明: 'めい',
  歩: 'ほ',
};

/** 분(分) 읽기: mecab 은 늘 'ふん' — 숫자 뒤 소리 바뀜을 맞춰요 (二十分 → にじゅっぷん) */
const SOUND = [
  [/じゅうふん/g, 'じゅっぷん'],
  [/いちふん/g, 'いっぷん'],
  [/さんふん/g, 'さんぷん'],
  [/よんふん/g, 'よんぷん'],
  [/ろくふん/g, 'ろっぷん'],
  [/はちふん/g, 'はっぷん'],
  [/なんふん/g, 'なんぷん'],
  [/なにぶん/g, 'なんぷん'],
  [/なにめい/g, 'なんめい'],
  [/はちひゃく/g, 'はっぴゃく'],
  [/さんひゃく/g, 'さんびゃく'],
  [/ろくひゃく/g, 'ろっぴゃく'],
  [/さんせん/g, 'さんぜん'],
  [/はちせん/g, 'はっせん'],
  [/いちにんさま/g, 'ひとりさま'],
  [/ににんさま/g, 'ふたりさま'],
];
const sound = (r) => SOUND.reduce((a, [re, to]) => a.replace(re, to), r);

const strings = new Set();
// 장면 파일 + 난이도별 표현 · 단어 파일 (data/scenes-lv · 2026-12-03)
const lvDir = join(root, 'data', 'scenes-lv');
const files = [sceneDir, lvDir].flatMap((d) => readdirSync(d).filter((f) => f.startsWith('ja-') && f.endsWith('.ts')).map((f) => join(d, f)));
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (KANJI.test(m[1])) strings.add(m[1].replace(/\\n/g, ' '));
}

// 한 줄에 한 문장씩 mecab 에 넣어요 (띄어쓰기 = 어절 경계라 그대로 넣으면 공백을 넘어 붙지 않아요)
const lines = [...strings];
const raw = execFileSync('mecab', [], { input: lines.join('\n') + '\n', maxBuffer: 1 << 28 }).toString();

/** surface → reading → 횟수 */
const seen = new Map();
const add = (s, r) => {
  if (!KANJI.test(s) || !r) return;
  const m = seen.get(s) ?? new Map();
  m.set(r, (m.get(r) ?? 0) + 1);
  seen.set(s, m);
};

let sent = [];
const ctx = [];
/** 숫자 + 조수사: 1人 · 2人 · 1日 등 특별한 읽기만 따로, 나머지는 조수사 읽기 그대로 (숫자는 루비 밖) */
const NUM_SPECIAL = { '1人': 'ひとり', '2人': 'ふたり', '1日': 'ついたち', '2日': 'ふつか', '3日': 'みっか', '4日': 'よっか', '5日': 'いつか', '6日': 'むいか', '7日': 'なのか', '8日': 'ようか', '9日': 'ここのか', '10日': 'とおか', '20日': 'はつか', '1分': 'いっぷん', '3分': 'さんぷん', '4分': 'よんぷん', '6分': 'ろっぷん', '8分': 'はっぷん', '10分': 'じゅっぷん', '1本': 'いっぽん', '3本': 'さんぼん', '1杯': 'いっぱい', '3杯': 'さんばい', '1回': 'いっかい', '1階': 'いっかい', '3階': 'さんがい', '1泊': 'いっぱく', '1枚': 'いちまい' };
const numRead = (n, s, r) => NUM_SPECIAL[n + s] ?? null;
const flush = () => {
  // 수 · 조수사 · 접미사만 하나로 묶어요 (二十分 · 三階 · 二年目 · 何名様 — 소리가 바뀌어서). 다른 한자 낱말끼리는 따로 두고 화면에서 이어 붙여요
  let i = 0;
  while (i < sent.length) {
    const t = sent[i];
    if (!KANJI.test(t.s)) {
      i++;
      continue;
    }
    let s = t.s;
    let r = t.r;
    let j = i + 1;
    while (j < sent.length && /^[㐀-鿿々〆ヶ]+$/.test(sent[j - 1].s) && KANJI.test(sent[j].s[0] ?? '') && (sent[j].suf || (sent[j - 1].num && sent[j].num))) {
      s += sent[j].s;
      r = r && sent[j].r ? r + sent[j].r : '';
      j++;
    }
    add(s, r);
    // 앞뒤 문맥 낱말도 (읽기가 갈리는 말을 문맥으로 가려요): 숫자 + 조수사 (3人 · 1日), 낱말 + 뒤 히라가나 (来て · 方が)
    const prev = sent[i - 1];
    const next = sent[j];
    if (prev && /^[0-9０-９]+$/.test(prev.s)) ctx.push([prev.s + s, numRead(prev.s, s, r)]);
    if (next && /^[ぁ-ゖ]+$/.test(next.s)) ctx.push([s + next.s, r && r + next.s, s]);
    // 붙이기 전 낱말도 남겨 둬요 (다른 문장에서 홀로 나올 때)
    if (j > i + 1) for (let k = i; k < j; k++) add(sent[k].s, sent[k].r);
    i = j;
  }
  sent = [];
};
for (const line of raw.split('\n')) {
  if (line === 'EOS') {
    flush();
    continue;
  }
  if (!line) continue;
  const [s, feat = ''] = line.split('\t');
  const f = feat.split(',');
  const r = f[7] && f[7] !== '*' ? kata2hira(f[7]) : '';
  sent.push({ s, r, num: f[1] === '数' || s === '何', suf: f[1] === '接尾' });
}
flush();

// 숫자 + 조수사는 특별한 읽기만 (숫자 위엔 루비를 안 달아서 키 = '1人' 처럼 숫자째, 값은 조수사 부분만이 아니라 통째 읽기)
// 뒤 히라가나 문맥은 읽기가 갈린 낱말만 (사전이 두 배로 커지지 않게)
const split = new Set([...seen].filter(([, m]) => m.size > 1).map(([s]) => s));
for (const [k, r, base] of ctx) if (r && (!base || split.has(base))) add(k, r);
const dict = {};
const doubt = [];
for (const [s, m] of seen) {
  const best = [...m.entries()].sort((a, b) => b[1] - a[1]);
  dict[s] = sound(best[0][0]);
  if (best.length > 1) doubt.push(`${s}: ${best.map(([r, n]) => `${r}×${n}`).join(' ')}`);
}
Object.assign(dict, FIX);
// 앞 가나(お · ご · 送り仮名)는 화면에서 한자부터 맞추니 키에서 빼요: お願い → 願い (ねがい)
for (const k of Object.keys(dict)) {
  let a = 0;
  const r = dict[k];
  while (a < k.length && !KANJI.test(k[a]) && k[a] === r[a]) a++;
  if (!a) continue;
  const nk = k.slice(a);
  if (!(nk in dict) || nk in FIX === false) dict[nk] = r.slice(a);
  delete dict[k];
}

const keys = Object.keys(dict).sort((a, b) => b.length - a.length || a.localeCompare(b, 'ja'));
const body = keys.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(dict[k])},`).join('\n');
writeFileSync(
  out,
  `/**
 * 상황 맵 일본어 장면의 한자 낱말 읽기 (요미가나) — scripts/gen-ja-yomi.mjs 가 mecab 으로 뽑았어요. 손으로 고치지 말고 스크립트의 FIX 에 적어 다시 뽑아요.
 * 키 = 화면 글자 그대로 (送り仮名 포함), 값 = 히라가나 읽기. data/ja/furigana 의 autoRuby 가 써요.
 */
export const SCENE_YOMI: Record<string, string> = {
${body}
};
`,
);
console.log(`${keys.length} words → ${out}`);
if (doubt.length) console.log(`읽기가 갈린 낱말 ${doubt.length}개:\n${doubt.join('\n')}`);
