/**
 * 상황 맵 장면 콘텐츠 모양 검사 — 맵 데이터에 contentId 가 있는 장면은 모두 콘텐츠가 있고,
 * 화면(미션 · 롤플레이 · Bank · 퀴즈 · AI 대화)이 기대하는 개수 · 모양을 지켜요.
 */
import { getMaps } from '../maps';
import { levelWords, SCENE_CONTENT } from '../situation-content';

const openRows = getMaps().filter((m) => !m.hidden && !m.locked);
const sceneIds = openRows.flatMap((m) => m.scenes.map((s) => ({ map: m.id, no: s.no, contentId: s.contentId })));

describe('상황 맵 장면 콘텐츠', () => {
  it('열린 맵의 장면은 모두 콘텐츠가 있어요 (커밍순 장면 없음)', () => {
    for (const s of sceneIds) {
      expect(s.contentId).toBe(`${s.map}-${s.no}`);
      expect(SCENE_CONTENT[s.contentId!]).toBeDefined();
    }
  });

  describe.each(Object.entries(SCENE_CONTENT))('%s', (_id, c) => {
    it('표현 5 · Bank 10 · 직원 질문 6 · 퀴즈 15 · 왕기초 15 (단어 8 + 문법 7)', () => {
      expect(c.expr).toHaveLength(5);
      expect(c.bank).toHaveLength(10);
      expect(c.more).toHaveLength(6);
      expect(c.quiz).toHaveLength(15);
      expect(c.q0).toHaveLength(15);
      expect(c.q0.filter((r) => r[0] === 'w')).toHaveLength(8);
      expect(c.q0.filter((r) => r[0] === 'g')).toHaveLength(7);
    });

    it('롤플레이: 마지막 줄만 끝 표시', () => {
      expect(c.rp.lines.length).toBeGreaterThanOrEqual(4);
      c.rp.lines.forEach((l, i) => expect(l.length === 3).toBe(i === c.rp.lines.length - 1));
      expect(c.rp.chips.length).toBeGreaterThanOrEqual(3);
    });

    it('장면 흐름: 미션 3개 · 모든 순간에 레벨 0~4 문장 (영어 · 한국어)', () => {
      expect(c.flow.mis).toHaveLength(3);
      for (const m of [c.flow.arrive, ...c.flow.mis, c.flow.twist]) {
        expect(m.lv).toHaveLength(5);
        expect(m.kos).toHaveLength(5);
      }
      // 미션 정규식은 Lv.1~3 문장에 걸려야 해요 (Lv.4 는 돌려 말하기도 해서 빼요)
      for (const m of c.flow.mis) {
        const re = new RegExp(m.re, 'i');
        m.lv.slice(1, 4).forEach((x) => expect([m.t, x, re.test(x)]).toEqual([m.t, x, true]));
      }
    });

    it('Bank: 뜻 빈칸 문장에 ___ · 예문에 단어', () => {
      for (const [en, w, blank] of c.bank) {
        expect(blank).toContain('___');
        expect(en.toLowerCase()).toContain(w.toLowerCase());
      }
    });

    it('퀴즈: 빈칸 단어는 정답 문장에 있고 보기가 겹치지 않아요 (빈칸 오답 2개 이상)', () => {
      for (const [, , ans, , blank, near, awk, blankWrong] of c.quiz) {
        expect(near).toHaveLength(2);
        expect(near).not.toContain(ans);
        expect(awk).not.toBe(ans);
        if (blank) {
          expect(ans).toContain(blank);
          expect(blankWrong.length).toBeGreaterThanOrEqual(2);
          expect(blankWrong).not.toContain(blank);
        } else expect(blankWrong).toHaveLength(0);
      }
    });

    it('난이도별 KEY 표현 5 · Word Bank 10 — 초급 · 중급 · 고급이 서로 달라요', () => {
      expect(c.lvs).toBeDefined();
      const norm = (x: string) => x.toLowerCase().replace(/[\s.,!?’'。、？！]/g, '');
      const sets = [1, 2, 3].map((lv) => levelWords(c, lv));
      for (const w of sets) {
        expect(w.expr).toHaveLength(5);
        expect(w.bank).toHaveLength(10);
        for (const [en, word, blank] of w.bank) {
          expect(blank).toContain('___');
          expect([word, norm(en).includes(norm(word))]).toEqual([word, true]);
        }
      }
      // 같은 단어가 두 난이도에 겹치지 않아요
      const words = sets.flatMap((w) => w.bank.map((b) => norm(b[1])));
      expect(new Set(words).size).toBe(words.length);
    });

    it('왕기초: 정답이 오답에 없고 문법 문장에 ___', () => {
      for (const r of c.q0) {
        expect(r[4]).toHaveLength(3);
        expect(r[4]).not.toContain(r[3]);
        if (r[0] === 'g') expect(r[2]).toContain('___');
        else expect(r[2].toLowerCase()).toContain(r[3].toLowerCase());
      }
    });
  });
});
