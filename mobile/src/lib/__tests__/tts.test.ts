/**
 * 읽어 주기 도우미 (lib/tts): 이어 읽을 때 '멈춤'을 보내지 않는지 · 저절로 끊긴 줄을 다시 읽는지 · 우리가 멈추면 끝나는지.
 */
type Opts = { onDone?: () => void; onStopped?: () => void; onError?: () => void };
const calls: { text: string; opts: Opts }[] = [];
const stops: number[] = [];

jest.mock('expo-speech', () => ({
  speak: (text: string, opts: Opts) => calls.push({ text, opts }),
  stop: () => {
    stops.push(calls.length);
    return Promise.resolve();
  },
}));

// eslint-disable-next-line import/first
import { isSpeaking, readLines, speak, speakLater, stopIfSaying, stopReaction, stopSpeaking, voiceTextOf } from '../tts';

beforeEach(() => {
  jest.useFakeTimers();
  calls.length = 0;
  stops.length = 0;
  stopSpeaking(); // 앞 테스트가 남긴 줄 정리
  stops.length = 0;
});
afterEach(() => jest.useRealTimers());

const last = () => calls[calls.length - 1];

test('이어 읽기: 앞 줄이 다 끝난 뒤에는 멈춤을 보내지 않아요', () => {
  const lines: number[] = [];
  const fin = jest.fn();
  readLines(['a', 'b', 'c'], { onLine: (i) => lines.push(i), onFinish: fin });
  expect(last().text).toBe('a');
  last().opts.onDone?.();
  jest.advanceTimersByTime(250);
  expect(last().text).toBe('b');
  last().opts.onDone?.();
  jest.advanceTimersByTime(250);
  last().opts.onDone?.();
  jest.advanceTimersByTime(250);
  expect(calls.map((c) => c.text)).toEqual(['a', 'b', 'c']);
  expect(stops).toEqual([]);
  expect(lines).toEqual([0, 1, 2]);
  expect(fin).toHaveBeenCalledTimes(1);
  expect(isSpeaking()).toBe(false);
});

test('저절로 끊긴 줄은 한 번 더 읽고, 두 번째도 끊기면 다음 줄로', () => {
  readLines(['a', 'b'], {});
  last().opts.onStopped?.();
  jest.advanceTimersByTime(250);
  expect(last().text).toBe('a');
  last().opts.onStopped?.();
  jest.advanceTimersByTime(250);
  expect(last().text).toBe('b');
});

test('멈추면(stopSpeaking) 이어 읽기가 끝나고 다시 읽지 않아요', () => {
  const fin = jest.fn();
  readLines(['a', 'b'], { onFinish: fin });
  stopSpeaking();
  expect(fin).toHaveBeenCalledTimes(1);
  calls[0].opts.onStopped?.(); // 멈춤에 따라 뒤늦게 오는 소식
  jest.advanceTimersByTime(1000);
  expect(calls.map((c) => c.text)).toEqual(['a']);
  expect(stops).toHaveLength(1);
});

test('다른 줄이 끼어들면 이어 읽기는 끝나고, 새 줄은 멈춤 뒤 잠깐 있다가 읽어요', () => {
  const fin = jest.fn();
  readLines(['a', 'b'], { onFinish: fin });
  speak('tap');
  expect(fin).toHaveBeenCalledTimes(1);
  expect(stops).toEqual([1]);
  expect(calls.map((c) => c.text)).toEqual(['a']);
  jest.advanceTimersByTime(80);
  expect(last().text).toBe('tap');
  jest.advanceTimersByTime(1000);
  expect(calls.map((c) => c.text)).toEqual(['a', 'tap']);
});

test('읽는 게 없으면 멈춤을 보내지 않아요', () => {
  stopSpeaking();
  speak('x');
  expect(stops).toEqual([]);
  expect(calls.map((c) => c.text)).toEqual(['x']);
});

test('일본어 낱말을 기기 음성이 다른 말로 읽으면 가나로 보내요 (Word Bank 暇 → か 로 읽던 것)', () => {
  speak('暇');
  expect(last().text).toBe('ひま');
  // 문장 속 한자도 화면 읽기대로 모두 가나로 (data/ja/voice-reading) · 띄어쓰기 · 읽기 표시는 빼요
  expect(voiceTextOf('木曜日は 暇です。')).toBe('もくようびはひまです。');
  expect(voiceTextOf('暇《ひま》')).toBe('ひま');
});

describe('리액션 한마디 (reaction) — 다음 줄은 끊지 않고 리액션 뒤에', () => {
  test('리액션을 읽는 중에 온 줄은 리액션이 끝난 뒤에 읽어요 (멈춤 없이)', () => {
    const done = jest.fn();
    speak('Nice try!', { reaction: true });
    speak('I would like a latte.', { onEnd: done });
    expect(calls.map((c) => c.text)).toEqual(['Nice try!']);
    calls[0].opts.onDone?.();
    jest.advanceTimersByTime(0);
    expect(last().text).toBe('I would like a latte.');
    expect(stops).toEqual([]);
    last().opts.onDone?.();
    expect(done).toHaveBeenCalledWith('done');
  });

  test('리액션이 너무 길면(0.9초) 끊고 다음 줄을 읽어요', () => {
    speak('Nice try!', { reaction: true });
    speak('next');
    jest.advanceTimersByTime(900);
    expect(stops).toEqual([1]);
    jest.advanceTimersByTime(80);
    expect(last().text).toBe('next');
  });

  test('기다리는 줄이 둘이면 마지막 것만 · 앞 줄은 replaced 로 끝나요', () => {
    const first = jest.fn();
    speak('Great!', { reaction: true });
    speak('a', { onEnd: first });
    speak('b');
    expect(first).toHaveBeenCalledWith('replaced');
    calls[0].opts.onDone?.();
    jest.advanceTimersByTime(0);
    expect(calls.map((c) => c.text)).toEqual(['Great!', 'b']);
  });

  test('stopSpeaking 은 리액션과 기다리는 줄을 같이 멈춰요', () => {
    const waiting = jest.fn();
    speak('Great!', { reaction: true });
    speak('a', { onEnd: waiting });
    stopSpeaking();
    expect(waiting).toHaveBeenCalledWith('cancelled');
    jest.advanceTimersByTime(2000);
    expect(calls.map((c) => c.text)).toEqual(['Great!']);
    expect(isSpeaking()).toBe(false);
  });

  test('stopReaction 은 리액션만 멈추고 기다리던 줄은 바로 읽어요 · 리액션이 아닌 줄은 안 멈춰요', () => {
    speak('Great!', { reaction: true });
    speak('a');
    stopReaction('Great!');
    jest.advanceTimersByTime(0);
    expect(last().text).toBe('a');
    stops.length = 0;
    stopReaction('Great!');
    stopReaction();
    expect(stops).toEqual([]);
    expect(isSpeaking()).toBe(true);
  });
});

describe('언어 · 때 점검 (2026-12-09)', () => {
  test('한국어만 있는 글은 영어 · 일본어 목소리로 보내지 않고 다 읽은 것처럼 끝내요 · 섞인 글은 한글만 빼요', () => {
    const end = jest.fn();
    speak('명사', { onEnd: end });
    expect(calls).toEqual([]);
    expect(end).toHaveBeenCalledWith('done');
    speak("I'm 서현.");
    expect(last().text).toBe("I'm.");
    // 리스닝 룸 한국어 뜻은 그대로 읽어요
    stopSpeaking();
    jest.advanceTimersByTime(100);
    speak('리포트 제출 방법', { language: 'ko-KR' });
    expect(last().text).toBe('리포트 제출 방법');
  });

  test('이어 읽기: 한국어 줄은 건너뛰고 다음 줄로', () => {
    const fin = jest.fn();
    readLines(['a', '한국어', 'b'], { onFinish: fin });
    last().opts.onDone?.();
    jest.advanceTimersByTime(250);
    jest.advanceTimersByTime(250);
    expect(calls.map((c) => c.text)).toEqual(['a', 'b']);
  });

  test('낱말 카드의 괄호 읽기는 한 번만 읽어요 (食べる (たべる) → 食べる)', () => {
    // 낱말 카드는 화면 읽기(가나)로 한 번만 (data/ja/voice-reading)
    expect(voiceTextOf('食べる (たべる)')).toBe('たべる');
    expect(voiceTextOf('お茶（おちゃ）')).toBe('おちゃ');
    expect(voiceTextOf('Hello (hi)')).toBe('Hello (hi)');
  });

  test('줄마다 목소리 (전체 듣기도 줄 듣기와 같은 목소리)', () => {
    readLines(['a', 'b'], { voice: (l) => `v-${l}` });
    expect(last().opts).toMatchObject({ voice: 'v-a' });
  });

  test('speakLater: 그사이 멈추거나(다음 문제) 다른 줄을 읽기 시작하면 읽지 않아요', () => {
    const run = jest.fn();
    speakLater(run, 500);
    stopSpeaking();
    jest.advanceTimersByTime(600);
    expect(run).not.toHaveBeenCalled();
    speakLater(run, 500);
    speak('tap');
    jest.advanceTimersByTime(600);
    expect(run).not.toHaveBeenCalled();
    speakLater(run, 500);
    jest.advanceTimersByTime(600);
    expect(run).toHaveBeenCalledTimes(1);
  });

  test('stopIfSaying: 같은 글을 읽는 중이면 멈추고 true · 다른 글이면 그대로', () => {
    speak('same');
    expect(stopIfSaying('other')).toBe(false);
    expect(isSpeaking()).toBe(true);
    expect(stopIfSaying('same')).toBe(true);
    expect(isSpeaking()).toBe(false);
  });
});
