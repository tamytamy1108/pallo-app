/** 안드로이드 · 웹 조각 잇기: 같은 말이 두 번 들어가지 않아요 (2026-12-10) */
jest.mock('expo-speech-recognition', () => ({ ExpoSpeechRecognitionModule: { addListener: jest.fn() } }), { virtual: true });
import { joinPiece } from '../speech';

test.each([
  ['', 'I want a window seat', 'I want a window seat'],
  ['I want a', 'I want a window seat', 'I want a window seat'],
  ['I want a window seat', 'window seat', 'I want a window seat'],
  ['I want a', 'want a window seat', 'I want a window seat'],
  ['I want a', 'window seat', 'I want a window seat'],
  // 겹친 낱말이 하나뿐이면 진짜 되풀이일 수 있어 그대로 이어요
  ['Thank you', 'you very much', 'Thank you you very much'],
])('%s + %s → %s', (c, piece, out) => {
  expect(joinPiece(c, piece)).toBe(out);
});
