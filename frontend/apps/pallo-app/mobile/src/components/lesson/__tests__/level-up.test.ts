/**
 * 자연스럽게 말하기 (lesson/level-up) · 답하기 검사 (lesson/answer-check) — 레슨 대화 · AI 대화 · 상황 맵 AI 대화 · 30초 챌린지 · 질문에 답하기가 같이 써요.
 */
import { answerNote, answerProblem, tidyAnswer } from '../answer-check';
import { levelUp } from '../level-up';

const EN = ['Can I have a window seat, please?', "I'd like a window seat."];
const JA = ['窓側の席をお願いします。', '窓側がいいです。'];

describe('levelUp 영어', () => {
  test.each(['ejfhajhdjkahdjk', 'hahahaha', '하남데스', 'Yes', 'asdf qwer zxcv'])('%s → 모범 답으로 이렇게 말해 봐요', (v) => {
    expect(levelUp(v, v, EN)).toEqual({ text: EN[0], ko: '질문에 맞게 한 문장으로 이렇게 말해 봐요' });
  });
  test('고친 문장을 더 자연스럽게 (화면 규칙 먼저)', () => {
    const scene = (s: string) => (/^i want\b/i.test(s) ? s.replace(/^i want\b/i, "I'd like") + '.' : null);
    expect(levelUp('I wnat a windw seat', 'I want a window seat', EN, { natural: scene })?.text).toBe("I'd like a window seat.");
  });
  test('짧은 답은 더 긴 모범 답으로', () => {
    expect(levelUp('I want window', 'I want window', EN)?.ko).toMatch(/조금 더 길게/);
  });
  test('좋은 긴 답은 null', () => {
    expect(levelUp('My friend and I always sit by the window on long trips.', 'My friend and I always sit by the window on long trips.', EN)).toBeNull();
  });
});

describe('levelUp 일본어 (예전엔 레슨 일본어 대화 끝 화면에 없었어요)', () => {
  test.each(['はは', 'ははははは', 'すごよ', '하남데스 하남데스'])('%s → 모범 답', (v) => {
    expect(levelUp(v, v, JA, { ja: true })?.text).toBe(JA[0]);
  });
  test('공손한 말로', () => {
    expect(levelUp('水がほしいです', '水がほしいです', ['お水をください。'], { ja: true })?.text).toBe('水をお願いします。');
  });
  test('충분한 답은 null', () => {
    expect(levelUp('窓側の席をお願いします。', '窓側の席をお願いします。', JA, { ja: true })).toBeNull();
  });
});

describe('질문에 답하기 검사', () => {
  test('일본어 과정도 한국어 · 웃음은 다시 (예전엔 검사 안 함)', () => {
    expect(answerProblem('하남데스', true)).toBe('일본어로 답해 볼까요?');
    expect(answerProblem('ははは', true)).toBe('일본어 문장으로 답해요');
    expect(answerProblem('窓側がいいです', true)).toBeNull();
  });
  test('영어 장난 글자 · 한 낱말', () => {
    expect(answerProblem('ejfhajhdjkahdjk')).toBe('영어 문장으로 답해요');
    expect(answerProblem('Yes')).toBe('한 문장으로 답해요');
  });
  test('바른 문장은 맞춤법까지 (예전엔 대문자 · 마침표만)', () => {
    expect(tidyAnswer('I wnat a windw seat', ['I want a window seat.'])).toBe('I want a window seat.');
    expect(tidyAnswer('わたしわ学生です', [], true)).toBe('わたしは学生です');
    expect(tidyAnswer('hahahaha', [])).toBe('hahahaha');
  });
});

describe('30초 챌린지 내 답 칸 (예전엔 패턴 체크만)', () => {
  test('장난 글자는 알아볼 수 없는 말 + 모범 답', () => {
    expect(answerNote('ejfhajhdjkahdjk', ['MODEL answer here.'], [])).toMatchObject({ bad: 'junk', fixed: null, nat: { text: 'MODEL answer here.' } });
  });
  test('틀린 철자는 바른 문장', () => {
    expect(answerNote('I wnat a windw seat', ["I'd like a window seat, please."], ['window seat']).fixed).toBe('I want a window seat');
  });
  test('일본어도', () => {
    expect(answerNote('わたしわ学生です', ['私は学生です。'], [], true).fixed).toBe('わたしは学生です');
  });
});
