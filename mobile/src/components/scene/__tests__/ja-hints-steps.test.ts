/**
 * 일본어 상황 맵 힌트 차례 (ja-hints) — 카드 잇기(미션 익히기) · 듣고 답하기(글자 없는 상대 말) · 빈칸.
 * 정답을 알려 주는 힌트가 없는지는 ja-hints-leak.test 에 있어요.
 */
import { noRuby } from '@/data/ja/furigana';
import { SCENE_CONTENT, type SceneContent } from '@/data/situation-content';

import { jaHints } from '../ja-hints';

const JA: [string, SceneContent][] = Object.entries(SCENE_CONTENT).filter(([id]) => id.startsWith('ja-'));
const KANJI = /[㐀-鿿々]/;
const order = (keys: string[], want: string[]) => keys.filter((k) => want.includes(k));

describe('카드 잇기 (cards)', () => {
  it('힌트는 다섯 개까지 · 카드 읽기 → 낱말 → 문법 → 첫 마디 순서 · 문장 전체 읽기는 없어요', () => {
    for (const [id, c] of JA) {
      for (const lv of [1, 2, 3]) {
        for (const m of c.flow.mis) {
          const ans = m.lv[lv];
          const h = jaHints({ c, lv, ans, say: m.staff[0], cards: true });
          const keys = h.map((x) => x.k);
          expect([id, lv, h.length <= 5]).toEqual([id, lv, true]);
          expect([id, keys]).toEqual([id, order(['카드 읽기', '낱말', '문법', '첫 마디'], keys)]);
          // 정답 문장을 통째로 보여 주는 힌트가 없어요 — '카드 읽기'는 빼고 봐요:
          // 모든 카드에 한자가 있고 짧은 순서가 문장 순서와 같으면 카드 읽기가 정답 순서 그대로예요 (ja-travel-3 고급 · 리뷰에 보고)
          expect([id, h.some((x) => x.k !== '카드 읽기' && noRuby(x.text).replace(/\s/g, '') === ans.replace(/\s/g, ''))]).toEqual([id, false]);
        }
      }
    }
  });

  it('카드 읽기는 읽기가 다 보이지 않는 고급에서만 (초급 히라가나 · 중급 요미가나는 화면에 있어요)', () => {
    const [, c] = JA[0];
    const m = c.flow.mis.find((x) => KANJI.test(x.lv[3])) ?? c.flow.mis[0];
    expect(jaHints({ c, lv: 1, ans: m.lv[1], cards: true }).some((h) => h.k === '카드 읽기')).toBe(false);
    expect(jaHints({ c, lv: 2, ans: m.lv[2], cards: true }).some((h) => h.k === '카드 읽기')).toBe(false);
    expect(jaHints({ c, lv: 3, ans: m.lv[3], cards: true }).some((h) => h.k === '카드 읽기')).toBe(KANJI.test(m.lv[3]));
  });

  it('첫 마디는 정답 첫 어절 + … (한 어절 문장은 없어요)', () => {
    const [, c] = JA[0];
    const ans = c.flow.mis[0].lv[2];
    const first = jaHints({ c, lv: 2, ans, cards: true }).find((h) => h.k === '첫 마디');
    if (ans.trim().split(/\s+/).length >= 2) expect(noRuby(first?.text ?? '')).toBe(`${ans.trim().split(/\s+/)[0]} …`);
    expect(jaHints({ c, lv: 2, ans: 'はい', cards: true }).some((h) => h.k === '첫 마디')).toBe(false);
  });
});

describe('듣고 답하기 (상대 말 글자가 안 보여요)', () => {
  it('낱말 → 상대 말 뜻 → 상대 말 글자 순으로 조금씩', () => {
    for (const [id, c] of JA) {
      for (const m of c.flow.mis) {
        const opts = c.flow.mis.map((x) => x.lv[3]);
        const keys = jaHints({ c, lv: 3, ans: m.lv[3], opts, say: m.staff[0], sayKo: m.staff[1], sayShown: false }).map((h) => h.k);
        expect([id, order(keys, ['낱말', '상대 말 뜻', '상대 말 글자'])]).toEqual([id, order(['낱말', '상대 말 뜻', '상대 말 글자'], keys)]);
        expect([id, keys.includes('상대 말 뜻')]).toEqual([id, true]);
        if (KANJI.test(m.staff[0])) expect([id, keys.includes('상대 말 글자')]).toEqual([id, true]);
      }
    }
  });

  it('뜻이 화면에 보이면(sayKoShown) 뜻 힌트는 없어요', () => {
    const [, c] = JA[0];
    const m = c.flow.mis[0];
    const keys = jaHints({ c, lv: 1, ans: m.lv[1], say: m.staff[0], sayKo: m.staff[1], sayShown: true, sayKoShown: true }).map((h) => h.k);
    expect(keys).not.toContain('상대 말 뜻');
  });
});

describe('빈칸 문제', () => {
  it('문법 힌트는 없어요 (빈칸 답 모양이 보여서) · 빈칸 답이 든 낱말도 없어요', () => {
    for (const [id, c] of JA) {
      for (const q of c.quiz) {
        const b = q[4];
        if (!b) continue;
        const [before, after] = [q[2].slice(0, q[2].indexOf(b)), q[2].slice(q[2].indexOf(b) + b.length)];
        const h = jaHints({ c, lv: 2, ans: b, blank: true, say: `${before}＿＿${after}`, sayShown: true, sayIsQuestion: true, opts: [b, ...q[7]] });
        expect([id, h.some((x) => x.k === '문법')]).toEqual([id, false]);
        expect([id, h.filter((x) => x.k === '낱말').some((x) => noRuby(x.text).includes(b))]).toEqual([id, false]);
      }
    }
  });
});

describe('상대 말 뜻이 보이는 초급 롤플레이 (2026-12-06)', () => {
  it('상대 말에만 든 낱말은 낱말 힌트에 다시 넣지 않아요 (뜻 조각이 이미 보여요)', () => {
    const c = SCENE_CONTENT['ja-travel-1'];
    const m = c.flow.arrive;
    const opts = [m.lv[1], c.flow.mis[0].lv[1], c.flow.mis[1].lv[1]];
    const shown = jaHints({ c, lv: 1, ans: m.lv[1], say: m.staff[0], sayKo: m.staff[1], sayShown: true, sayKoShown: true, opts });
    expect(shown.some((h) => h.k === '낱말' && noRuby(h.text).includes('パスポート'))).toBe(false);
    // 뜻이 화면에도 앞 힌트에도 없으면 낱말 힌트는 그대로 줘요
    const hidden = jaHints({ c, lv: 2, ans: m.lv[2], say: m.staff[0], sayShown: true, opts });
    expect(hidden.some((h) => h.k === '낱말' && noRuby(h.text).includes('パスポート'))).toBe(true);
  });
});

describe('화면 · 앞 힌트에 이미 있는 건 다시 주지 않아요 (중급 · 고급 · 2026-12-06)', () => {
  const c = SCENE_CONTENT['ja-travel-1'];
  const m = c.flow.arrive;
  const opts = [m.lv[2], c.flow.mis[0].lv[2], c.flow.mis[1].lv[2]];
  const words = (h: { k: string; text: string }[]) => h.filter((x) => x.k === '낱말').map((x) => noRuby(x.text)).join('\n');
  it('상대 말 뜻 힌트에 든 뜻의 낱말은 빼요 (여권 · パスポート)', () => {
    const h = jaHints({ c, lv: 2, ans: m.lv[2], say: m.staff[0], sayKo: m.staff[1], sayShown: true, sayKoShown: false, opts });
    expect(h.some((x) => x.k === '상대 말 뜻')).toBe(true);
    expect(words(h)).not.toContain('パスポート');
  });
  it('한국어 상황 설명에 든 뜻의 낱말은 빼요', () => {
    const h = jaHints({ c, lv: 2, ans: m.lv[2], say: m.staff[0], sayShown: true, opts, koShown: ['심사관이 여권을 달라고 해요.'] });
    expect(words(h)).not.toContain('パスポート');
  });
  it('고급: 한자 읽기가 화면에 다 보이면 읽기 힌트 · 보기 읽기 힌트를 주지 않아요', () => {
    const base = { c, lv: 3, ans: m.lv[3], say: m.staff[0], sayKo: m.staff[1], sayShown: true, sayKoShown: false, opts: [m.lv[3], c.flow.mis[0].lv[3]] };
    const shown = jaHints({ ...base, sayReadShown: true, optsReadShown: true }).map((x) => x.k);
    expect(shown).not.toContain('상대 말 읽기');
    expect(shown).not.toContain('보기 읽기');
    const hidden = jaHints({ ...base, sayReadShown: false, optsReadShown: false }).map((x) => x.k);
    expect(hidden).toContain('상대 말 읽기');
  });
});
