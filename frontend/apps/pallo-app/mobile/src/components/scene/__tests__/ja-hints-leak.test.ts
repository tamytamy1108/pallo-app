import { noRuby } from '@/data/ja/furigana';
import type { SceneContent } from '@/data/situation-content';
import { JA_BIZ_B_SCENES } from '@/data/scenes/ja-biz-b';
import { JA_BIZ_SCENES } from '@/data/scenes/ja-biz';
import { JA_CAFE_B_SCENES } from '@/data/scenes/ja-cafe-b';
import { JA_CAFE_SCENES } from '@/data/scenes/ja-cafe';
import { JA_CAMPUS_B_SCENES } from '@/data/scenes/ja-campus-b';
import { JA_CAMPUS_SCENES } from '@/data/scenes/ja-campus';
import { JA_TRAVEL_A_SCENES } from '@/data/scenes/ja-travel-a';
import { JA_TRAVEL_B_SCENES } from '@/data/scenes/ja-travel-b';

import { jaHints, type JaHintInput } from '../ja-hints';
import { quizItems } from '../quiz-items';

// 보기 섞기는 그대로 (parts 는 화면 부품이라 테스트에서 안 불러요)
jest.mock('../parts', () => ({ shuffle: <T,>(a: T[]) => a }));

const ALL: SceneContent[] = Object.values({ ...JA_TRAVEL_A_SCENES, ...JA_TRAVEL_B_SCENES, ...JA_BIZ_SCENES, ...JA_BIZ_B_SCENES, ...JA_CAFE_SCENES, ...JA_CAFE_B_SCENES, ...JA_CAMPUS_SCENES, ...JA_CAMPUS_B_SCENES });

/** 고르기 · 빈칸 문제마다 힌트 입력 (화면과 같은 모양) */
function cases(): JaHintInput[] {
  const out: JaHintInput[] = [];
  for (const c of ALL) {
    for (const lv of [0, 1, 2, 3] as const) {
      for (const it of quizItems(c, lv)) {
        const opts = [it.ans, ...it.opts.slice(0, 3)];
        const blank = it.q?.k === 'blank';
        out.push({ c, lv, ans: it.ans, opts, blank, say: it.top.k === 'bubble' ? it.top.line : undefined, sayShown: true });
      }
    }
    const mis = c.flow.mis;
    for (const L of [1, 2, 3]) mis.forEach((m, i) => out.push({ c, lv: L, say: m.staff[0], sayKo: m.staff[1], sayShown: true, ans: m.lv[L], opts: [m.lv[L], ...mis.filter((_, k) => k !== i).map((x) => x.lv[L]).slice(0, 2)] }));
  }
  return out;
}

const plain = (s: string) => noRuby(s).replace(/[\s。、？！?!…・·]/g, '');

/** 힌트가 정답을 가리키는지: 빈칸 답을 그대로 보여 주거나, 정답 보기에만 든 낱말(2글자+)을 보여 주면 */
function leaks(x: JaHintInput, hints: { k: string; text: string }[]) {
  const others = (x.opts ?? []).filter((o) => o !== x.ans).map(plain);
  return hints.filter((h) => {
    if (h.k === '보기 읽기' || h.k.startsWith('상대 말') || h.k === '문장 읽기') return false;
    const t = plain(h.text.split('\n').map((l) => l.split(' · ')[0]).join('\n'));
    if (x.blank) return t.includes(plain(x.ans));
    const a = plain(x.ans);
    // 힌트 낱말 덩어리 중 정답에는 있고 다른 보기에는 없는 것
    return noRuby(h.text).split(/[\n\s·]+/).map(plain).some((w) => w.length >= 2 && a.includes(w) && others.every((o) => !o.includes(w)));
  });
}

describe('일본어 상황 맵 힌트가 정답을 알려 주지 않아요', () => {
  it('고르기 · 빈칸 문제 전부', () => {
    const cs = cases();
    const bad = cs.filter((x) => leaks(x, jaHints(x)).length);
    if (bad.length) console.log(JSON.stringify(bad.slice(0, 6).map((x) => ({ ans: x.ans, blank: x.blank, opts: x.opts, leak: leaks(x, jaHints(x)) })), null, 1));
    expect(cs.length).toBeGreaterThan(300);
    expect(bad).toEqual([]);
  });
});
