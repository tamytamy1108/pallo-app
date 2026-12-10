/**
 * 일본어 Lv.3 · 4 읽어 주기 — 화면에 요미가나가 없어 기기가 한자 읽기를 스스로 골랐어요 (褐毛和種 · 鍵垢 · 真顔 · 2026-12-11).
 * 교재 데이터(lv34)의 한자 글은 모두 확인한 가나(data/ja/say-lv34)로 보내야 해요 — 새 문장이 들어오면 scripts/gen-ja-say-lv34.mjs.
 */
import fs from 'fs';
import path from 'path';

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: () => Promise.resolve(), getAvailableVoicesAsync: () => Promise.resolve([]) }));

import { voiceTextOf } from '@/lib/tts';
import { JA_SAY_LV34 } from '@/data/ja/say-lv34';
import { listenItemsOf } from '@/data/library';
import { JA_LEVELS } from '@/data/ja/levels';

const KANJI = /[㐀-鿿々]/;
const src = fs.readFileSync(path.join(__dirname, '../../data/ja/lv34.ts'), 'utf8');
const strings = [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`]*)`/g)]
  .map((m) => m[1] ?? m[2] ?? m[3])
  .filter((s) => KANJI.test(s));

describe('일본어 Lv.3 · 4 는 확인한 가나로 읽어요', () => {
  it('교재 글마다 한자 없이 보내요', () => {
    expect(strings.length).toBeGreaterThan(100);
    const left = strings.filter((s) => KANJI.test(voiceTextOf(s)));
    expect(left).toEqual([]);
  });

  it('리스닝 룸 Lv.3 · 4 줄도 한자 없이 보내요', () => {
    const lv34 = JA_LEVELS.filter((L) => L.lv >= 13);
    const items = lv34.flatMap((L) => L.lessons.flatMap((ls) => listenItemsOf(`${L.lv}-${ls.no}`)));
    expect(items.length).toBeGreaterThan(20);
    expect(items.filter((it) => KANJI.test(voiceTextOf(it.en))).map((it) => it.en)).toEqual([]);
  });

  it('잘못 읽기 쉬운 말은 정한 읽기로 보내요', () => {
    const all = Object.values(JA_SAY_LV34).join('');
    for (const r of ['あかげわしゅ', 'むかくわしゅ', 'にほんたんかくしゅ', 'かぎあか', 'まがお', 'しもふり']) expect(all).toContain(r);
    expect(Object.values(JA_SAY_LV34).filter((r) => /[㐀-鿿々0-9A-Za-z○〜]/.test(r))).toEqual([]);
  });

  it('토론 답 칸처럼 이어 붙인 글도 가나로 (まず、 + 근거)', () => {
    const arg = strings.find((s) => /^[^。]+。$/.test(s) && s.length > 15 && JA_SAY_LV34[s.replace(/\s+/g, '')]) ?? '';
    expect(arg).not.toBe('');
    const said = voiceTextOf(`私はAの立場です。理由は三つあります。まず、${arg}`);
    expect(said).not.toMatch(KANJI);
    expect(said.startsWith('わたしはえーのたちばです。りゆうはみっつあります。まず、')).toBe(true);
  });

  it('표에 없는 한자가 남으면 표 읽기를 쓰지 않아요 (상황 맵 · 레슨은 그대로)', () => {
    expect(voiceTextOf('窓側の席をお願いします。')).toBe(voiceTextOf('窓側の席をお願いします。'));
    expect(voiceTextOf('窓側の席をお願いします。')).toMatch(KANJI);
  });
});
