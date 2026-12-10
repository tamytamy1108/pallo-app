import { spokenChoice } from '../quiz-say';

describe('상황 퀴즈: 보기를 누르면 읽을 말 (노란 정답 칸과 같은 소리 · 테스트 앱 2026-12-10)', () => {
  test('맞히면 누른 보기', () => expect(spokenChoice('Window seat', 'Window seat', false)).toBe('Window seat'));
  test('처음 틀리면 누른 보기 (그 보기만 지우고 한 번 더)', () => expect(spokenChoice('Aisle seat', 'Window seat', false)).toBe('Aisle seat'));
  test('두 번째로 틀리면 정답', () => expect(spokenChoice('Middle seat', 'Window seat', true)).toBe('Window seat'));
  test('[정답 보기] = 틀린 보기로 끝내기 → 정답', () => expect(spokenChoice('Aisle seat', 'Window seat', true)).toBe('Window seat'));
  test('한 번 틀린 뒤 맞히면 누른 보기(정답)', () => expect(spokenChoice('Window seat', 'Window seat', true)).toBe('Window seat'));
});
