/**
 * 고른 기기 목소리가 오류 나면 그 목소리를 빼고 기본 목소리(언어만)로 다시 읽어요 (아이폰 · 웹).
 * 안드로이드는 목소리를 이름으로 고르지 않아요 (tts-lang.test). 테스트 앱 2026-12-10 '음성 기능 일체 작동 안 함' 재발 막기.
 */
type Opts = { voice?: string; language?: string; onDone?: () => void; onStopped?: () => void; onError?: () => void };
const calls: { text: string; opts: Opts }[] = [];

jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) }, Linking: {} }));
jest.mock('expo-speech', () => ({
  speak: (text: string, opts: Opts) => calls.push({ text, opts }),
  stop: () => Promise.resolve(),
}));

// eslint-disable-next-line import/first
import { resetVoicesForTest, speak, stopSpeaking } from '../tts';

beforeEach(() => {
  jest.useFakeTimers();
  stopSpeaking();
  resetVoicesForTest();
  calls.length = 0;
});
afterEach(() => jest.useRealTimers());

const last = () => calls[calls.length - 1];

test('고른 목소리가 오류 나면 기본 목소리로 다시 읽고, 다음부터는 그 목소리를 안 써요', () => {
  const end = jest.fn();
  speak('Hello there.', { voice: 'com.apple.voice.bad', onEnd: end });
  const first = last();
  first.opts.onError?.();
  jest.advanceTimersByTime(100);
  expect(calls).toHaveLength(2);
  expect(last().opts.voice).toBeUndefined();
  expect(last().opts.language).toBe('en-US');
  // 버린 줄의 늦은 소식은 끝으로 치지 않아요
  first.opts.onStopped?.();
  expect(end).not.toHaveBeenCalled();
  last().opts.onDone?.();
  expect(end).toHaveBeenCalledWith('done');
  speak('Again.', { voice: 'com.apple.voice.bad' });
  expect(last().opts.voice).toBeUndefined();
});

test('기본 목소리도 오류면 그냥 끝나요 (다시 보내지 않아요)', () => {
  const end = jest.fn();
  speak('Hi.', { onEnd: end });
  last().opts.onError?.();
  jest.advanceTimersByTime(500);
  expect(calls).toHaveLength(1);
  expect(end).toHaveBeenCalledWith('error');
});

test('멈춘 뒤 온 오류로는 다시 읽지 않아요', () => {
  speak('Hi.', { voice: 'com.apple.voice.x' });
  const first = last();
  stopSpeaking();
  first.opts.onError?.();
  jest.advanceTimersByTime(500);
  expect(calls).toHaveLength(1);
});
