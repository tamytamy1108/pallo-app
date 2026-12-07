/**
 * 상황 맵 AI 미션 대화 (scene/talk): 장난 글자 · 웃음 · 한국어 답에도 교정이 나와요 (사용자 지적 2026-12-04).
 * 채점(grade)은 레슨 대화와 같은 unreadable 규칙, 자연스럽게 말하기는 lesson/level-up + 장면 표현 규칙(sceneNatural).
 */
import type { Mission } from '@/data/situation-content';
import { levelUp } from '@/components/lesson/level-up';
import { dictOf, fixParts, grade, marked, sceneNatural } from '../talk-grade';

const mis = (re: string, lv: string): Mission => ({ t: 't', sit: '', ko: '', re, staff: ['', ''], lv: [lv], kos: [] });
const EN = [mis('window', 'Window, please.')];
const JA = [mis('窓', '窓側の席をお願いします。')];
const REPL = ['Can I have a window seat, please?', "I'd like a window seat."];
const REPL_JA = ['窓側の席をお願いします。'];

/** talk.tsx send 와 같은 순서: 고치기 → 바른 문장에서 자연스럽게 말하기 */
const feedback = (v: string, ja = false) => {
  const fx = marked(fixParts(v, dictOf([], [ja ? REPL_JA : REPL], ja ? JA : EN)), ja ? JA : EN);
  const base = fx.fixed ? fx.text : v;
  return { grade: grade(v, ja ? JA : EN).k, fixed: fx.fixed ? fx.text : null, better: levelUp(v, base, ja ? REPL_JA : REPL, { ja, natural: sceneNatural })?.text ?? null };
};

describe('상황 맵 AI 대화 피드백', () => {
  test.each(['hahhahahahahahaha', 'ejfhajhdjkahdjk', '하남데스', 'Yes', 'asdf qwer zxcv'])('%s → 약한 답 + 모범 답', (v) => {
    expect(feedback(v)).toEqual({ grade: 'weak', fixed: null, better: REPL[0] });
  });
  test('틀린 철자 → 바른 문장 + 공손하게', () => {
    expect(feedback('I wnat a windw seat')).toEqual({ grade: 'ok', fixed: 'I want a window seat', better: "I'd like a window seat." });
  });
  test('거리가 같으면 길이가 같은 낱말로 (seet → seat, set 아님)', () => {
    const dict = new Set(['set', 'seat', 'window']);
    expect(marked(fixParts('a window seet please', dict), EN).text).toBe('a window seat please');
  });
  test.each(['はは', 'ははははは', '하남데스 하남데스'])('일본어 %s → 약한 답 + 모범 답', (v) => {
    expect(feedback(v, true)).toMatchObject({ grade: 'weak', better: REPL_JA[0] });
  });
  test('일본어 わ → は', () => {
    expect(feedback('わたしわ学生です', true).fixed).toBe('わたしは学生です');
  });
});
