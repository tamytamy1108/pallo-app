import { getJaLesson, JA_LEVELS, JA_LV, jaDefsFor } from '@/data/ja/levels';
import { jaTalkOf } from '@/data/ja/talk';
import { jaListenItems, jaTasks } from '@/data/ja/tasks';
import type { JaLessonContent } from '@/data/ja/types';
import { BOOKS, findLevel, listenItemsOf, stepsOf, STUDY_STEPS, unitId } from '@/data/library';
import { STUDY_LEVELS } from '@/data/library-lessons';
import { normalize } from '@/lib/words';
import { ruby } from '@/data/ja/furigana';

const all = (): JaLessonContent[] => JA_LEVELS.flatMap((L) => L.lessons.map((ls) => getJaLesson(L.lv, ls.no)).filter((D): D is JaLessonContent => !!D));
const words = (s: string) => s.split(/\s+/).filter(Boolean);
const hasKanji = (s: string) => /[\u3400-\u9fff]/.test(s);

describe('일본어 커리큘럼', () => {
  it('교재 5권 · 과 수 (Lv.0 = Part 1 8 + Part 2 10 · 1 20 · 2 20 · 3 · 4 샘플 회차)', () => {
    expect(JA_LEVELS.map((L) => L.lab)).toEqual(['Lv.0/0.5', 'Lv.1', 'Lv.2', 'Lv.3', 'Lv.4']);
    expect(JA_LEVELS.map((L) => L.lessons.length)).toEqual([18, 20, 20, 1, 1]);
    for (const L of JA_LEVELS) expect(L.lessons.map((ls) => ls.no)).toEqual([...L.lessons.map((ls) => ls.no)].sort((a, b) => a - b));
  });

  it('레벨 코드가 영어 교재와 겹치지 않고 책장에 올라가요', () => {
    const en = new Set(STUDY_LEVELS.map((L) => L.lv));
    for (const L of JA_LEVELS) expect(en.has(L.lv)).toBe(false);
    expect(BOOKS[1].map((b) => b.id)).toEqual(['ja-0', 'ja-1', 'ja-2', 'ja-3', 'ja-4']);
    expect(getJaLesson(JA_LV['0'], 9)?.title).toBe('きょうは こないです');
    expect(getJaLesson(JA_LV['0'], 9)?.titleKo).toMatch(/^Part 2/);
  });

  it('과 화면 단계 = 레슨 화면 단계 (히라가나 · 카타카나 과는 따로)', () => {
    for (const L of JA_LEVELS)
      for (const ls of L.lessons) {
        const D = getJaLesson(L.lv, ls.no)!;
        const unit = stepsOf(L, ls);
        expect(jaDefsFor(D).map((s) => s.id)).toEqual([...unit.pre, ...unit.main, ...unit.post].map((s) => s.id));
      }
    const kana = findLevel(BOOKS, JA_LV['0'])!;
    expect(stepsOf(kana, kana.lessons[0])).toBe(STUDY_STEPS.jaKana);
    expect(stepsOf(kana, kana.lessons[2])).toBe(STUDY_STEPS.jaBasic);
  });

  it('패턴 과: 패턴 3개 · 예문 · 대화문 · 활동이 비어 있지 않아요', () => {
    for (const D of all()) {
      if (D.kind !== 'pattern') continue;
      const at = `${D.lv}-${D.unit}`;
      expect([at, D.patterns.length]).toEqual([at, 3]);
      for (const p of D.patterns) expect([at, p.p, p.ex.length >= 5]).toEqual([at, p.p, true]);
      expect([at, D.dialogue.lines.length > 0]).toEqual([at, true]);
      expect([at, D.act.rows.length >= 4]).toEqual([at, true]);
      expect([at, D.talk.qs.length > 0]).toEqual([at, true]);
      expect([at, D.words.length + D.vocab.length > 0]).toEqual([at, true]);
      if (D.lv >= JA_LV['1']) expect([at, !!D.extra]).toEqual([at, true]);
    }
  });

  it('일본어 문장은 어절 띄어쓰기 · 한자 문장엔 읽기', () => {
    for (const D of all()) {
      if (D.kind !== 'pattern') continue;
      for (const [ja, yomi] of D.patterns.flatMap((p) => p.ex)) {
        expect([ja, ja.includes('\u3000')]).toEqual([ja, false]);
        if (hasKanji(ja)) expect([ja, yomi.length > 0]).toEqual([ja, true]);
      }
    }
  });

  it('모든 단계에 문제가 있고, 고르기 정답이 보기 안 · 카드 문장은 2장 이상', () => {
    for (const D of all())
      for (const s of jaDefsFor(D)) {
        const talk = jaTalkOf(D, s.id);
        if (talk) {
          // AI 대화: 상대 줄 = 내 차례 + 마무리 1줄
          expect([`${D.lv}-${D.unit}:${s.id}`, talk.C.lines.length]).toEqual([`${D.lv}-${D.unit}:${s.id}`, talk.C.replies.length + 1]);
          continue;
        }
        const tasks = jaTasks(D, s.id, 'k');
        expect([`${D.lv}-${D.unit}:${s.id}`, tasks.length > 0]).toEqual([`${D.lv}-${D.unit}:${s.id}`, true]);
        for (const t of tasks) {
          if (t.type === 'pick' && t.ans >= 0) expect(t.opts[t.ans]).toBeTruthy();
          if (t.type === 'match') expect(new Set(t.pairs.map((p) => p[0])).size).toBe(t.pairs.length);
          if (t.type === 'build') expect([t.en, words(t.en).length >= 2]).toEqual([t.en, true]);
        }
      }
  });

  it('채점이 일본어 글자를 지우지 않아요', () => {
    expect(normalize('わたしは せんせい じゃない。')).toBe('わたしは せんせい じゃない');
    expect(normalize('今 福岡で 旅行している。')).toBe('今 福岡で 旅行している');
    expect(normalize("I'd like to")).toBe("i'd like to");
  });

  it('리스닝 룸: 과 id 로 일본어 문장을 받아요', () => {
    const D = getJaLesson(JA_LV['1'], 1)!;
    expect(listenItemsOf(unitId(D.lv, D.unit))).toEqual(jaListenItems(D));
    expect(listenItemsOf(unitId(D.lv, D.unit)).length).toBeGreaterThan(10);
  });

  it('요미가나: 한자 덩어리에만 읽기 · 채점은 표시를 빼고', () => {
    expect(ruby('今 福岡で 旅行している。', 'いま ふくおかで りょこうしている。')).toBe('今《いま》 福岡《ふくおか》で 旅行《りょこう》している。');
    expect(ruby('お腹が 空いた', 'おなかが すいた')).toBe('お腹《なか》が 空《す》いた');
    expect(ruby('今 福岡で', 'いま')).toBe('今 福岡で');
    expect(ruby('金曜日に 休むと 困るけど…。', 'きんようびに やすむと こまるけど…。')).toBe('金曜日《きんようび》に 休《やす》むと 困《こま》るけど…。');
    expect(normalize('旅行《りょこう》している。')).toBe('旅行している');
  });

  it('Lv.2 까지 한자 질문에는 읽기가 있어요', () => {
    for (const D of all()) {
      if (D.kind !== 'pattern' || D.lv > JA_LV['2']) continue;
      for (const q of D.talk.qs) if (hasKanji(q.q)) expect([q.q, (q.qYomi ?? '').length > 0]).toEqual([q.q, true]);
    }
  });

  it('교재 말하기 활동: Lv.1 · 2 AI 대화 · 내 문장 · Lv.2 프리토크 · Lv.3 Before/After · Lv.4 3R · 최종 입장', () => {
    for (const L of JA_LEVELS.filter((x) => x.lv === JA_LV['1'] || x.lv === JA_LV['2']))
      for (const ls of L.lessons) expect([L.lv, ls.no, !!jaTalkOf(getJaLesson(L.lv, ls.no)!, 'jtalk')]).toEqual([L.lv, ls.no, true]);
    const l0 = getJaLesson(JA_LV['0'], 3)!;
    expect(jaTasks(l0, 'jword', 'k').filter((t) => t.type === 'answer')).toHaveLength(2);
    const l2 = getJaLesson(JA_LV['2'], 1)!;
    expect(jaTasks(l2, 'jextra', 'k').filter((t) => t.type === 'answer').length).toBeGreaterThanOrEqual(4);
    const l3 = getJaLesson(JA_LV['3'], 19)!;
    const ba = jaTasks(l3, 'jba', 'k', (id) => (id === 'jwarm' ? ['처음 답'] : []));
    expect(ba[0]?.type === 'answer' && ba[0].q.ko).toBe('처음 답 · 처음 답');
    expect(jaTalkOf(l3, 'jchat')).not.toBeNull();
    const l4 = getJaLesson(JA_LV['4'], 19)!;
    expect(jaTalkOf(l4, 'jr3')).not.toBeNull();
    expect(jaTasks(l4, 'jfinal', 'k').some((t) => t.type === 'pick' && t.opts.includes('変わった'))).toBe(true);
  });
});
