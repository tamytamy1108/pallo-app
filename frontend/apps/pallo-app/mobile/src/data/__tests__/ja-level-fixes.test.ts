/**
 * 레벨별 녹화를 보고 고친 것 (2026-11-30):
 * 1 · Lv.4 私の立場 에서 고른 입장을 뒤 라운드가 이어 써요 · 2 · 1R 이유 세 칸 · 3 · 대화문은 듣고 순서 맞추기
 * 4 · 가나 짝 맞추기는 단계마다 4판 안팎 · 40초 · 5 · Lv.3 생각 질문 · Lv.4 ゆさぶり 질문에 한국어 뜻
 */
import { getJaLesson, JA_LEVELS, JA_LV } from '@/data/ja/levels';
import { jaTalkOf } from '@/data/ja/talk';
import { jaSideOf, jaTasks, type PrevAnswers } from '@/data/ja/tasks';
import type { JaDebateUnit, JaLessonContent } from '@/data/ja/types';
import type { AnswerTask, MatchTask, OrderTask, PickTask, Task } from '@/data/lessons';

const l4 = getJaLesson(JA_LV['4'], 19) as JaDebateUnit;
const B = l4.debate;
/** 私の立場 에서 이 입장을 골랐을 때 */
const picked = (side: 'A' | 'B'): PrevAnswers => (id) => (id === 'jside' ? [`立場 ${side} · ${B[side].t}`] : []);
const answers = (ts: Task[]) => ts.filter((t): t is AnswerTask => t.type === 'answer');

describe('Lv.4 내 입장 이어 쓰기', () => {
  it('私の立場 고르기는 고른 보기를 내 답 0번에 저장해요', () => {
    const pick = jaTasks(l4, 'jside', 'side-key').find((t): t is PickTask => t.type === 'pick');
    expect(pick?.save).toEqual({ key: 'side-key', qi: 0 });
    expect(pick?.opts.map((o) => jaSideOf(() => [o]))).toEqual(['A', 'B']);
    expect(jaSideOf(() => [])).toBeUndefined();
  });

  it('1R 은 이유 세 가지를 한 칸씩 · 예시 답은 내 편 근거', () => {
    const r1 = answers(jaTasks(l4, 'jr1', 'k', picked('B')));
    expect(r1).toHaveLength(3);
    expect(r1.map((t) => t.kick)).toEqual(['1R 最初の主張 · 이유 1/3', '1R 最初の主張 · 이유 2/3', '1R 最初の主張 · 이유 3/3']);
    expect(r1[0].q.ko).toContain(B.B.ko);
    expect(r1[1].q.hint.replace(/\s/g, '')).toContain(B.B.args[1]);
  });

  it('2R 은 상대편 근거에만 반론해요', () => {
    for (const side of ['A', 'B'] as const) {
      const op = side === 'A' ? 'B' : 'A';
      const r2 = answers(jaTasks(l4, 'jr2', 'k', picked(side)));
      expect(r2.map((t) => t.q.en)).toEqual(B[op].args.map((a) => `「${a}」に反論します。`));
    }
    // 입장을 안 고른 예전 진도는 양쪽 2개씩
    expect(answers(jaTasks(l4, 'jr2', 'k'))).toHaveLength(4);
  });

  it('3R AI 는 내 입장의 반대편에서 반론해요', () => {
    const a = jaTalkOf(l4, 'jr3', 'A')!.C;
    const b = jaTalkOf(l4, 'jr3', 'B')!.C;
    expect(a.lines[0][1]).toContain('개인의 자유'); // A 를 고르면 B 편(자유 · 사진이 남음)에서 반론
    expect(b.lines[0][1]).toContain('숨기면'); // B 를 고르면 A 편(숨기면 소중히 여겨지지 않음)에서 반론
    expect(a.turns).toBe(a.replies.length);
    expect(b.lines).toHaveLength(b.replies.length + 1);
  });

  it('ゆさぶり 는 내 입장에 온 질문만 · 한국어 뜻을 보여 줘요', () => {
    const sa = answers(jaTasks(l4, 'jshake', 'k', picked('A')));
    expect(sa.map((t) => t.q.en)).toEqual(B.shakeA);
    expect(sa.every((t) => /[가-힣]{5}/.test(t.q.ko.split('\n')[0]))).toBe(true);
    expect(answers(jaTasks(l4, 'jshake', 'k', picked('B'))).map((t) => t.q.en)).toEqual(B.shakeB);
  });

  it('最終 질문은 처음 입장을 보여 줘요', () => {
    const fin = jaTasks(l4, 'jfinal', 'k', picked('B'));
    const p = fin.find((t): t is PickTask => t.type === 'pick' && t.opts.includes('変わった'));
    expect(p?.q?.ko).toContain('처음 입장 · 立場 B');
    expect(answers(fin)[0].q.ko).toContain('처음 입장 · 立場 B');
  });
});

describe('대화문 · 가나 · 뜻', () => {
  const kana = JA_LEVELS[0].lessons.map((ls) => getJaLesson(JA_LV['0'], ls.no)).filter((D): D is JaLessonContent => D?.kind === 'kana');

  it('대화문 순서 맞추기는 대화를 먼저 들려줘요', () => {
    const D = getJaLesson(JA_LV['0'], 3)!;
    const order = jaTasks(D, 'jdlg', 'k').find((t): t is OrderTask => t.type === 'order');
    expect(order?.listen).toBe(true);
  });

  it('가나 짝 맞추기: 단계마다 5판 이하 · 판마다 30초 (모든 시계 최대 30초)', () => {
    expect(kana.length).toBeGreaterThanOrEqual(2);
    for (const D of kana)
      for (const id of ['kread', 'kmark', 'ksmall']) {
        const ms = jaTasks(D, id, 'k').filter((t): t is MatchTask => t.type === 'match');
        expect([D.unit, id, ms.length > 0 && ms.length <= 5]).toEqual([D.unit, id, true]);
        expect(ms.every((m) => m.time === 30 && m.pairs.length >= 2 && m.pairs.length <= 6)).toBe(true);
      }
  });

  it('Lv.3 内容確認 생각 질문에 한국어 뜻 · 예시 답', () => {
    const l3 = getJaLesson(JA_LV['3'], 19)!;
    const think = answers(jaTasks(l3, 'jcheck', 'k'));
    expect(think.length).toBeGreaterThan(0);
    expect(think.every((t) => t.q.ko.length > 5 && t.q.hint.length > 5)).toBe(true);
  });
});
