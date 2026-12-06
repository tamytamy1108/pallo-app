import { jaHints } from '@/components/scene/ja-hints';
import { autoRuby, firstRuby, kanaRuby, ruby, rubyFor, rubyModeOfTier } from '@/data/ja/furigana';
import { getJaLesson } from '@/data/ja/levels';
import { jaTasks } from '@/data/ja/tasks';
import { SCENE_CONTENT } from '@/data/situation-content';

const strip = (s: string) => s.replace(/《[^》]*》/g, '').replace(/​/g, '');

describe('상황 맵 요미가나 (읽기 사전)', () => {
  it('장면 문장의 한자에 읽기를 달아요', () => {
    expect(autoRuby('すみません、 抹茶ラテを 一つ ください。')).toBe('すみません、 抹茶《まっちゃ》ラテを 一《ひと》つ ください。');
    expect(autoRuby('店内で お召し上がりですか？')).toBe('店内《てんない》で お召し上《めしあ》がりですか？');
    expect(autoRuby('おすすめは 何ですか？')).toContain('何《なん》');
    expect(autoRuby('三階の 窓口で')).toContain('三階《さんがい》');
  });

  it('숫자는 루비 밖에 두고 조수사만 읽어요', () => {
    expect(autoRuby('500円です。')).toBe('500​円《えん》です。');
  });

  it('모르는 한자 덩어리는 틀리게 읽지 않고 그대로 둬요', () => {
    expect(autoRuby('鬱憤')).toBe('鬱憤');
  });

  it('요미가나를 빼면 원래 글과 같아요 (모든 장면 문장)', () => {
    for (const [id, c] of Object.entries(SCENE_CONTENT)) {
      if (!id.startsWith('ja-')) continue;
      const texts = [...c.flow.mis.flatMap((m) => [...m.lv, m.staff[0]]), ...c.quiz.map((q) => q[2]), ...c.expr.map((e) => e[0])];
      for (const t of texts) expect(strip(autoRuby(t))).toBe(t);
    }
  });
});

describe('난이도별 요미가나', () => {
  it('초급 모두 · 중급 처음 나온 한자만 · 고급 없음', () => {
    expect(rubyModeOfTier(1)).toBe('kana');
    expect(rubyModeOfTier(2)).toBe('all');
    expect(rubyModeOfTier(3)).toBe('first');
    const a = autoRuby('店内で お願いします。');
    const b = autoRuby('はい、 店内で 飲みます。');
    const seen = new Set<string>();
    expect(rubyFor(a, 'first', seen)).toContain('店内《てんない》');
    const second = rubyFor(b, 'first', seen);
    expect(second).not.toContain('店内《');
    expect(second).toContain('飲《の》');
    expect(rubyFor(a, 'none', new Set())).toBe('店内で お願いします。');
  });

  it('한 글에서 같은 낱말이 두 번이면 처음 것만', () => {
    expect(firstRuby('一《ひと》つと 一《ひと》つ', new Set())).toBe('一《ひと》つと 一つ');
  });
});

describe('상황 맵 힌트', () => {
  const c = SCENE_CONTENT['ja-cafe-1'];
  it('고급은 읽기부터, 여러 가지 힌트를 줘요 (초급 · 중급은 화면에 읽기가 다 보여요)', () => {
    const m = c.flow.mis[0];
    const h = jaHints({ c, lv: 3, say: m.staff[0], sayKo: m.staff[1], sayShown: true, sayKoShown: false, ans: m.lv[3], opts: [m.lv[3]] });
    expect(h[0].k).toBe('상대 말 읽기');
    expect(new Set(h.map((x) => x.k)).size).toBeGreaterThanOrEqual(3);
  });
  it('고급 듣기는 글자를 늦게 보여 줘요', () => {
    const m = c.flow.mis[0];
    const h = jaHints({ c, lv: 3, say: m.staff[0], sayKo: m.staff[1], sayShown: false, ans: m.lv[3] });
    expect(h.findIndex((x) => x.k === '상대 말 글자')).toBeGreaterThan(0);
  });
});

describe('교재 요미가나', () => {
  const lv2 = getJaLesson(12, 1);
  it('Lv.2 (중급): 같은 단계에서 다시 나온 한자는 요미가나를 빼요', () => {
    if (!lv2) throw new Error('Lv.2 1과가 없어요');
    const tasks = jaTasks(lv2, 'jpat', 'k');
    const seen = new Map<string, number>();
    for (const t of tasks) {
      if (t.type !== 'shadow') continue;
      for (const m of t.en.matchAll(/([㐀-鿿々]+)《([^》]+)》/g)) seen.set(m[0], (seen.get(m[0]) ?? 0) + 1);
    }
    expect([...seen.values()].every((n) => n === 1)).toBe(true);
  });
  it('Lv.1 (초급): 요미가나를 모두 그대로', () => {
    const lv1 = getJaLesson(11, 1);
    if (!lv1) throw new Error('Lv.1 1과가 없어요');
    const tasks = jaTasks(lv1, 'jpat', 'k');
    expect(tasks.some((t) => t.type === 'shadow' && t.en.includes('《'))).toBe(true);
    expect(tasks.every((t) => t.type !== 'shadow' || !t.hints)).toBe(true);
  });
});

describe('kanaRuby — 초급 히라가나 + 로마자', () => {
  test('한자는 히라가나로 · 가타카나는 그대로, 마디마다 로마자', () => {
    expect(kanaRuby('観光《かんこう》です。')).toBe('か《ka》ん《n》こ《ko》う《u》で《de》す《su》。');
    expect(kanaRuby('ホテル')).toBe('ホ《ho》テ《te》ル《ru》');
  });
  test('きゃ · っ · ー · 조사', () => {
    expect(kanaRuby('きゃく')).toBe('きゃ《kya》く《ku》');
    expect(kanaRuby('ちょっと')).toBe('ちょ《cho》っと《tto》');
    expect(kanaRuby('は')).toBe('は《wa》');
  });
  test('한자 앞 가타카나는 남기고 · 문절 끝 は/へ 는 wa/e · 작은 모음', () => {
    expect(kanaRuby('タクシー乗《の》り場《ば》')).toBe('タ《ta》ク《ku》シー《shii》の《no》り《ri》ば《ba》');
    expect(kanaRuby('目的《もくてき》は')).toBe('も《mo》く《ku》て《te》き《ki》は《wa》');
    expect(kanaRuby('こんにちは。')).toBe('こ《ko》ん《n》に《ni》ち《chi》は《wa》。');
    expect(kanaRuby('チェックイン')).toBe('チェ《che》ック《kku》イ《i》ン《n》');
    expect(kanaRuby('はい')).toBe('は《ha》い《i》');
  });
  test('へは · 말줄임표 앞 は', () => {
    expect(kanaRuby('渋谷《しぶや》へは')).toBe('し《shi》ぶ《bu》や《ya》へ《e》は《wa》');
    expect(kanaRuby('数字《すうじ》は…')).toBe('す《su》う《u》じ《ji》は《wa》…');
  });
  it('Lv.2 따라 말하기 힌트: 카드 읽기만 · 카드에 안 보이는 한자 읽기만 · 문장 순서는 안 알려 줘요 (2026-12-07)', () => {
    let hinted = 0;
    for (let u = 1; u <= 40; u++) {
      const D = getJaLesson(12, u);
      if (!D) continue;
      for (const t of jaTasks(D, 'jpat', 'k')) {
        if (t.type !== 'shadow' || !t.hints?.length) continue;
        hinted++;
        expect(t.hints.map((h) => h.k)).toEqual(['카드 읽기']);
        for (const part of t.hints[0].text.split(/\s{3}/)) {
          expect(part).toContain('《');
          expect(t.en.includes(part)).toBe(false);
        }
      }
    }
    expect(hinted).toBeGreaterThan(0);
  });
  it('괄호 안 한자의 읽기는 괄호를 덮지 않아요 (「酷いね」)', () => {
    expect(ruby('「酷いね」と', '「ひどいね」と')).toBe('「酷《ひど》いね」と');
  });
});
