/**
 * 일본어 읽어 주기는 한자를 하나도 남기지 않아요 — 기기(아이폰 Kyoko · 안드로이드 구글)가 한자 읽기를 스스로 고르면
 * 日本 → にっぽん · 褐毛和種 처럼 틀리게 읽을 수 있어요 (사용자 요청 '무조건 읽기 성공' 2026-12-11).
 * 레슨(모든 단계 문제 · AI 대화 대본) · 리스닝 룸 · 상황 맵 장면의 일본어 글을 모두 모아 lib/tts voiceTextOf 로 확인해요.
 * 실패하면: JA_VOICE_DUMP=파일 로 이 테스트를 다시 돌리고 node scripts/gen-ja-say-more.mjs 파일 → 새 읽기를 확인해요.
 */
import fs from 'fs';
import path from 'path';

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: () => Promise.resolve(), getAvailableVoicesAsync: () => Promise.resolve([]) }));

import { voicePlainOf, voiceTextOf } from '@/lib/tts';
import { JA_LEVELS, getJaLesson, jaKindOf } from '@/data/ja/levels';
import { jaStepDefs, type JaKind } from '@/data/ja/steps';
import { jaTasks } from '@/data/ja/tasks';
import { jaTalkOf } from '@/data/ja/talk';
import { listenItemsOf } from '@/data/library';
import { SCENE_CONTENT } from '@/data/situation-content';

const KANJI = /[㐀-鿿々]/;
const HANGUL = /[가-힣]/;
/** 소리로 안 가는 글: 채점용 정규식 */
const NOT_SPOKEN = /[|\\]|\(\?:|\[\^/;

function spokenJa() {
  const found = new Map<string, string>();
  const walk = (o: unknown, where: string, depth = 0) => {
    if (depth > 12 || o == null) return;
    if (typeof o === 'string') {
      for (const p of o.split('\n')) if (KANJI.test(p) && !HANGUL.test(p) && !NOT_SPOKEN.test(p) && !found.has(p)) found.set(p, where);
      return;
    }
    if (Array.isArray(o)) return o.forEach((v) => walk(v, where, depth + 1));
    if (typeof o === 'object') for (const v of Object.values(o as object)) walk(v, where, depth + 1);
  };
  for (const L of JA_LEVELS)
    for (const ls of L.lessons) {
      const D = getJaLesson(L.lv, ls.no);
      if (!D) continue;
      const kind = jaKindOf(D, L.kind as JaKind);
      for (const st of jaStepDefs(kind)) {
        walk(jaTasks(D, st.id, 'k'), `${L.lv}-${ls.no} ${st.id}`);
        for (const side of ['A', 'B'] as const) walk(jaTalkOf(D, st.id, side), `${L.lv}-${ls.no} ${st.id} 대화`);
      }
      walk(listenItemsOf(`${L.lv}-${ls.no}`), `${L.lv}-${ls.no} 리스닝 룸`);
    }
  for (const [id, c] of Object.entries(SCENE_CONTENT)) if (id.startsWith('ja-')) walk(c, id);
  return found;
}

/** 문제 조각 · 보기는 섞여 나와요 — 여러 씨앗으로 돌려 조각을 고루 모아요 */
function spokenJaSeeds(seeds: number[]) {
  const all = new Map<string, string>();
  const real = Math.random;
  for (const seed of seeds) {
    let x = seed;
    Math.random = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (const [k, v] of spokenJa()) if (!all.has(k)) all.set(k, v);
  }
  Math.random = real;
  return all;
}

describe('일본어 읽어 주기에 한자가 남지 않아요', () => {
  const all = spokenJaSeeds([1, 7, 42, 99, 2026]);

  it('레슨 · 리스닝 룸 · 상황 맵 일본어 글을 모았어요', () => {
    expect(all.size).toBeGreaterThan(10000);
  });

  it('모두 가나로 보내요', () => {
    const left = [...all].filter(([s]) => KANJI.test(voiceTextOf(s)));
    if (process.env.JA_VOICE_DUMP) fs.writeFileSync(process.env.JA_VOICE_DUMP, left.map(([s]) => voicePlainOf(s)).join('\n'));
    expect(left.map(([s, w]) => `${w}  ${s}`)).toEqual([]);
  });

  it('읽기 표에 확인 안 된 줄이 없어요', () => {
    for (const f of ['say-more.ts', 'say-lv34.ts']) {
      const src = fs.readFileSync(path.join(__dirname, '../ja', f), 'utf8');
      expect([f, src.includes('확인 필요')]).toEqual([f, false]);
    }
  });
});
