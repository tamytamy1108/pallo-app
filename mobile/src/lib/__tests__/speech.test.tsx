/**
 * 듣기 흐름(useSpeech) 테스트.
 * 진짜 마이크 대신 '가짜 음성 인식 엔진'으로, 폰 · 사파리에서 실제로 생기는 일들을 흉내 내요.
 * 실행: npm test
 */
import { act, renderHook } from '@testing-library/react-native';
import { AppState, Platform } from 'react-native';

type Listener = (e?: unknown) => void;

type MockEngine = {
  listeners: Map<string, Set<Listener>>;
  granted: boolean;
  /** 인식 엔진이 있는지 (iOS 받아쓰기 켜짐 · Android Google 앱) */
  engine: boolean;
  start: jest.Mock;
  stop: jest.Mock;
  abort: jest.Mock;
  emit: (name: string, e?: unknown) => void;
  say: (transcript: string, isFinal?: boolean) => void;
  reset: () => void;
};

/** 가짜 엔진: 테스트가 직접 start · result · error · end 소식을 보내요 */
const mockEngine: MockEngine = {
  listeners: new Map<string, Set<Listener>>(),
  granted: true,
  engine: true,
  start: jest.fn(),
  stop: jest.fn(() => mockEngine.emit('end')),
  abort: jest.fn(() => {
    mockEngine.emit('error', { error: 'aborted', message: '' });
    mockEngine.emit('end');
  }),
  emit(name: string, e?: unknown) {
    mockEngine.listeners.get(name)?.forEach((l: Listener) => l(e));
  },
  /** 말이 들림 (조각 · 끝난 조각 여부) */
  say(transcript: string, isFinal = false) {
    mockEngine.emit('result', { isFinal, results: [{ transcript, confidence: 1, segments: [] }] });
  },
  reset() {
    mockEngine.listeners.clear();
    mockEngine.granted = true;
    mockEngine.engine = true;
    mockEngine.start.mockClear();
    mockEngine.stop.mockClear();
    mockEngine.abort.mockClear();
  },
};

jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    isRecognitionAvailable: () => mockEngine.engine,
    requestPermissionsAsync: async () => ({ granted: mockEngine.granted }),
    getPermissionsAsync: async () => ({ granted: mockEngine.granted }),
    start: (o: unknown) => mockEngine.start(o),
    stop: () => mockEngine.stop(),
    abort: () => mockEngine.abort(),
    addListener: (name: string, l: Listener) => {
      if (!mockEngine.listeners.has(name)) mockEngine.listeners.set(name, new Set());
      mockEngine.listeners.get(name)!.add(l);
      return { remove: () => mockEngine.listeners.get(name)?.delete(l) };
    },
  },
}));

// eslint-disable-next-line import/first
import { END_WAIT_MS, ENGINE_POLL_MS, MAX_MIC_FAILS, MAX_RESTARTS, PAUSE_MS, resetDeviceUnsupportedForTest, STUCK_MS, useSpeech } from '../speech';

const setOS = (os: 'ios' | 'web' | 'android') => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

async function setup() {
  const onText = jest.fn();
  const onPause = jest.fn();
  const onEnd = jest.fn();
  const hook = await renderHook(() => useSpeech({ onText, onPause, onEnd }));
  return { hook, onText, onPause, onEnd, s: () => hook.result.current };
}

/** 버튼을 눌러 듣기 시작 → 엔진이 '시작했어요' */
async function begin(s: () => ReturnType<typeof useSpeech>, hints: string[] = []) {
  await act(async () => {
    await s().start(hints);
  });
  await act(() => mockEngine.emit('start'));
}

const lastText = (fn: jest.Mock) => fn.mock.calls.at(-1)?.[0];

beforeEach(() => {
  mockEngine.reset();
  resetDeviceUnsupportedForTest();
  jest.useFakeTimers();
  setOS('ios');
});
afterEach(() => {
  jest.useRealTimers();
});

describe('시작', () => {
  test('영어로 · 말하는 동안 결과 · 문제 낱말 힌트를 주고 시작해요 (폰은 계속 듣기)', async () => {
    const { s } = await setup();
    await begin(s, ['order', 'latte']);
    expect(mockEngine.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'en-US', interimResults: true, continuous: true, contextualStrings: ['order', 'latte'] }));
    expect(s().listening).toBe(true);
  });
  test('웹(사파리)은 계속 듣기가 고장 나기 쉬워서 한 문장씩 들어요', async () => {
    setOS('web');
    const { s } = await setup();
    await begin(s);
    expect(mockEngine.start).toHaveBeenCalledWith(expect.objectContaining({ continuous: false }));
  });
  test('마이크를 허용하지 않으면 시작하지 않고 안내해요', async () => {
    mockEngine.granted = false;
    const { s } = await setup();
    await act(async () => {
      await s().start();
    });
    expect(mockEngine.start).not.toHaveBeenCalled();
    expect(s().problem).toBe('denied');
  });
});

describe('들린 말 모으기', () => {
  test('폰: 매번 지금까지 전체 문장이 와요', async () => {
    const { s, onText } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like"));
    await act(() => mockEngine.say("I'd like to order"));
    expect(lastText(onText)).toBe("I'd like to order");
  });
  test('사파리: 말을 조각으로 보내도 이어 붙여요', async () => {
    setOS('web');
    const { s, onText } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like to", true));
    await act(() => mockEngine.say('order an'));
    expect(lastText(onText)).toBe("I'd like to order an");
    await act(() => mockEngine.say('order an iced latte', true));
    expect(lastText(onText)).toBe("I'd like to order an iced latte");
  });
  test('안드로이드 13+: 쉴 때마다 끝난 조각(segment)을 따로 보내도 앞 조각을 잃지 않아요', async () => {
    setOS('android');
    const { s, onText, onPause } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like"));
    await act(() => mockEngine.say("I'd like", true));
    await act(() => mockEngine.say('a window'));
    expect(lastText(onText)).toBe("I'd like a window");
    await act(() => mockEngine.say('a window seat', true));
    expect(lastText(onText)).toBe("I'd like a window seat");
    await act(() => jest.advanceTimersByTime(PAUSE_MS));
    expect(lastText(onPause)).toBe("I'd like a window seat");
  });
  test('안드로이드: 다른 후보도 앞 조각에 붙여 넘겨요', async () => {
    setOS('android');
    const { s, onText } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like", true));
    await act(() => mockEngine.emit('result', { isFinal: false, results: [{ transcript: 'a window seat' }, { transcript: 'a window sheet' }] }));
    expect(onText.mock.calls.at(-1)?.[1]).toEqual(["I'd like a window sheet"]);
  });
  test('안드로이드 12 이하: 지금까지 전체를 보내도 그대로 써요', async () => {
    setOS('android');
    const { s, onText } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like"));
    await act(() => mockEngine.say("I'd like to order"));
    await act(() => mockEngine.say("I'd like to order", true));
    expect(lastText(onText)).toBe("I'd like to order");
  });
  test('사파리: 같은 조각을 되풀이해 보내도 두 번 붙이지 않아요', async () => {
    setOS('web');
    const { s, onText } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like to", true));
    await act(() => mockEngine.say("I'd like to", true));
    expect(lastText(onText)).toBe("I'd like to");
  });
  test('사파리: 처음부터 다시 보낸 긴 문장은 그대로 써요', async () => {
    setOS('web');
    const { s, onText } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like to", true));
    await act(() => mockEngine.say("I'd like to order", true));
    expect(lastText(onText)).toBe("I'd like to order");
  });
});

describe('사용자가 누를 때까지 계속 듣기', () => {
  test('엔진이 스스로 끝나도 조용히 다시 켜고, 들린 말은 이어져요', async () => {
    const { s, onText, onEnd } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like to"));
    await act(() => mockEngine.emit('end'));
    await act(() => jest.advanceTimersByTime(200));
    expect(mockEngine.start).toHaveBeenCalledTimes(2);
    expect(s().listening).toBe(true);
    expect(onEnd).not.toHaveBeenCalled();
    await act(() => mockEngine.emit('start'));
    await act(() => mockEngine.say('order an iced latte'));
    expect(lastText(onText)).toBe("I'd like to order an iced latte");
  });
  test('아무 말 없음(no-speech) 오류도 그냥 다시 켜요', async () => {
    const { s } = await setup();
    await begin(s);
    await act(() => mockEngine.emit('error', { error: 'no-speech', message: '' }));
    await act(() => mockEngine.emit('end'));
    await act(() => jest.advanceTimersByTime(200));
    expect(mockEngine.start).toHaveBeenCalledTimes(2);
    expect(s().problem).toBeNull();
  });
  test('사용자가 누르면 멈추고, 그때까지 들린 말로 채점해요', async () => {
    const { s, onEnd } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like to have"));
    await act(() => s().stop());
    await act(() => jest.advanceTimersByTime(500));
    expect(onEnd).toHaveBeenCalledWith("I'd like to have");
    expect(s().listening).toBe(false);
    expect(mockEngine.start).toHaveBeenCalledTimes(1);
  });
  test('안드로이드: 멈춘 뒤 끝 신호가 안 와도 잠시 뒤 들린 말로 한 번만 끝내요 (AI 미션 대화 무기한 로딩 · 2026-12-10)', async () => {
    setOS('android');
    const { s, onEnd } = await setup();
    await begin(s);
    await act(() => mockEngine.say('Two bags, please'));
    // 이 엔진은 stop 뒤 '끝'을 안 보내고, abort 뒤에도 늦게 보내요
    mockEngine.stop.mockImplementationOnce(() => undefined);
    mockEngine.abort.mockImplementationOnce(() => undefined);
    await act(() => s().stop());
    await act(() => jest.advanceTimersByTime(END_WAIT_MS - 10));
    expect(onEnd).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(20));
    expect(onEnd).toHaveBeenCalledWith('Two bags, please');
    expect(s().listening).toBe(false);
    expect(mockEngine.abort).toHaveBeenCalled();
    // 늦게 온 '끝' 신호로 두 번 끝내지(보내지) 않아요
    await act(() => mockEngine.emit('end'));
    expect(onEnd).toHaveBeenCalledTimes(1);
    // 다음 듣기는 평소대로 끝나요
    await begin(s);
    await act(() => mockEngine.say('Hi'));
    await act(() => s().stop());
    expect(onEnd).toHaveBeenCalledTimes(2);
  });
  test('안드로이드: 멈춘 바로 뒤 다시 켜도 지난 안전장치 · 늦은 끝 신호가 새 듣기를 끊지 않아요', async () => {
    setOS('android');
    const { s, onEnd } = await setup();
    await begin(s);
    await act(() => mockEngine.say('first'));
    mockEngine.stop.mockImplementationOnce(() => undefined);
    await act(() => s().stop());
    // 0.3초 뒤 다시 누름 — 엔진은 아직 끝 신호를 안 보냈어요
    await act(() => jest.advanceTimersByTime(300));
    mockEngine.abort.mockImplementationOnce(() => undefined);
    let started = false;
    await act(async () => {
      const p = s().start();
      jest.advanceTimersByTime(900);
      await p;
      started = true;
    });
    expect(started).toBe(true);
    await act(() => mockEngine.emit('start'));
    await act(() => mockEngine.say('second'));
    // 지난 안전장치 시계가 다 돌아도 새 듣기는 그대로
    await act(() => jest.advanceTimersByTime(END_WAIT_MS * 2));
    expect(s().listening).toBe(true);
    expect(onEnd).not.toHaveBeenCalledWith('second');
    await act(() => s().stop());
    expect(lastText(onEnd)).toBe('second');
  });
  test('말하다 잠깐 멈추면 듣기는 그대로 두고 채점만 해요', async () => {
    const { s, onPause } = await setup();
    await begin(s);
    await act(() => mockEngine.say("I'd like to have"));
    await act(() => jest.advanceTimersByTime(PAUSE_MS + 10));
    expect(onPause).toHaveBeenCalledWith("I'd like to have");
    expect(s().listening).toBe(true);
  });
  test('소리 없이 멈춰 버리면(사파리) 잠시 뒤 다시 켜요', async () => {
    const { s } = await setup();
    await begin(s);
    await act(() => jest.advanceTimersByTime(STUCK_MS + 10));
    expect(mockEngine.abort).toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(200));
    expect(mockEngine.start).toHaveBeenCalledTimes(2);
  });
  test('너무 자주 끊기면 다시 켜기를 그만두고 안내해요', async () => {
    const { s } = await setup();
    await begin(s);
    for (let k = 0; k <= MAX_RESTARTS; k++) {
      await act(() => mockEngine.emit('end'));
      await act(() => jest.advanceTimersByTime(200));
      await act(() => mockEngine.emit('start'));
    }
    await act(() => mockEngine.emit('end'));
    expect(s().listening).toBe(false);
    expect(s().problem).toBe('other');
  });
});

describe('켜 보니 이 기기에서 안 될 때 — 최대한 막지 않기', () => {
  /** 듣기를 켜고 → 엔진이 오류를 내고 → 끝나요 */
  async function failWith(s: () => ReturnType<typeof useSpeech>, error: string, hints: string[] = []) {
    await begin(s, hints);
    await act(() => mockEngine.emit('error', { error, message: '' }));
    await act(() => mockEngine.emit('end'));
    await act(() => jest.advanceTimersByTime(300));
  }

  test('이 언어를 모르면(language-not-supported) 그 언어만 끄고 단어 카드로 안내해요', async () => {
    const { s } = await setup();
    await failWith(s, 'language-not-supported');
    expect(s().available).toBe(false);
    expect(s().problem).toBe('no-language');
    expect(s().listening).toBe(false);
    expect(mockEngine.start).toHaveBeenCalledTimes(1); // 다시 켜지 않아요
    // 다른 화면(새로 연 듣기)에서도 영어는 처음부터 꺼져 있어요
    const other = await renderHook(() => useSpeech({ onText: jest.fn() }));
    expect(other.result.current.available).toBe(false);
  });
  test('일본어만 모르는 기기는 영어 말하기를 그대로 써요', async () => {
    const { s } = await setup();
    await failWith(s, 'language-not-supported', ['コーヒー']);
    expect(mockEngine.start).toHaveBeenLastCalledWith(expect.objectContaining({ lang: 'ja-JP' }));
    // 일본어 문제는 다시 눌러도 켜지 않아요
    await act(async () => {
      await s().start(['コーヒー']);
    });
    expect(mockEngine.start).toHaveBeenCalledTimes(1);
    // 영어 문제는 돼요
    await begin(s, ['latte']);
    expect(mockEngine.start).toHaveBeenCalledTimes(2);
    expect(mockEngine.start).toHaveBeenLastCalledWith(expect.objectContaining({ lang: 'en-US' }));
    expect(s().available).toBe(true);
  });
  test('받아쓰기가 꺼져 있으면(service-not-allowed) 설정 안내만 하고, 켜고 오면 다시 돼요', async () => {
    const { s } = await setup();
    await failWith(s, 'service-not-allowed');
    expect(s().problem).toBe('service-off');
    expect(s().available).toBe(true);
    expect(mockEngine.start).toHaveBeenCalledTimes(1);
    await begin(s);
    expect(mockEngine.start).toHaveBeenCalledTimes(2);
  });
  test('마이크를 못 켜면(audio-capture) 다른 앱을 닫으라고 안내하고, 다시 누르면 다시 시도해요', async () => {
    const onProblem = jest.fn();
    const hook = await renderHook(() => useSpeech({ onText: jest.fn(), onProblem }));
    const s = () => hook.result.current;
    await failWith(s, 'audio-capture');
    expect(onProblem).toHaveBeenCalledWith('mic-busy');
    expect(s().available).toBe(true);
    expect(s().listening).toBe(false);
    await begin(s);
    expect(mockEngine.start).toHaveBeenCalledTimes(2);
  });
  test(`들린 말 없이 ${MAX_MIC_FAILS}번 이어서 마이크를 못 켜면 말하기를 끄고 단어 카드로`, async () => {
    const { s } = await setup();
    for (let k = 0; k < MAX_MIC_FAILS; k++) await failWith(s, 'audio-capture');
    expect(s().available).toBe(false);
    expect(s().problem).toBe('unavailable');
  });
  test('중간에 말이 한 번이라도 들렸으면 마이크 실패 횟수를 처음부터 다시 세요', async () => {
    const { s } = await setup();
    for (let k = 0; k < MAX_MIC_FAILS - 1; k++) await failWith(s, 'audio-capture');
    await begin(s);
    await act(() => mockEngine.say('hello'));
    await act(() => s().stop());
    await failWith(s, 'audio-capture');
    expect(s().available).toBe(true);
    expect(s().problem).toBe('mic-busy');
  });
  test('엔진이 아직 바쁘면(busy) 알리지 않고 조용히 다시 켜요', async () => {
    const onProblem = jest.fn();
    const hook = await renderHook(() => useSpeech({ onText: jest.fn(), onProblem }));
    const s = () => hook.result.current;
    await failWith(s, 'busy');
    expect(onProblem).not.toHaveBeenCalled();
    expect(mockEngine.start).toHaveBeenCalledTimes(2);
  });
});

describe('안 되는 까닭별 안내 · 고치고 돌아오면 다시 확인', () => {
  /** AppState 를 가짜로: 테스트가 직접 '다른 앱으로 갔다 · 돌아왔다'를 보내요 */
  let onApp: ((st: string) => void) | undefined;
  let spy: jest.SpyInstance;
  beforeEach(() => {
    spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, h) => {
      onApp = h as (st: string) => void;
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });
  });
  afterEach(() => spy.mockRestore());
  const goAwayAndBack = async () => {
    await act(() => onApp?.('background'));
    await act(async () => {
      onApp?.('active');
    });
  };

  test('엔진이 없으면(받아쓰기 꺼짐 · Google 앱 없음) 처음부터 그 까닭으로 안내해요', async () => {
    mockEngine.engine = false;
    resetDeviceUnsupportedForTest();
    const { s } = await setup();
    expect(s().available).toBe(false);
    expect(s().problem).toBe('no-engine');
  });
  test('받아쓰기를 켜고 돌아오면 바로 말하기가 돼요', async () => {
    mockEngine.engine = false;
    resetDeviceUnsupportedForTest();
    const { s } = await setup();
    mockEngine.engine = true;
    await goAwayAndBack();
    expect(s().available).toBe(true);
    expect(s().problem).toBeNull();
  });
  test('앱을 나가지 않고 고쳐도(인터넷 다시 연결) 잠시 뒤 다시 돼요', async () => {
    mockEngine.engine = false;
    resetDeviceUnsupportedForTest();
    const { s } = await setup();
    mockEngine.engine = true;
    await act(() => jest.advanceTimersByTime(ENGINE_POLL_MS + 10));
    expect(s().available).toBe(true);
    expect(s().problem).toBeNull();
  });
  test('이 언어를 몰라 꺼 둔 것도 돌아오면 다시 시도해요', async () => {
    const { s } = await setup();
    await begin(s);
    await act(() => mockEngine.emit('error', { error: 'language-not-supported', message: '' }));
    expect(s().available).toBe(false);
    await goAwayAndBack();
    expect(s().available).toBe(true);
    expect(s().problem).toBeNull();
  });
  test('마이크 권한을 설정에서 허용하고 돌아오면 안내가 사라져요', async () => {
    mockEngine.granted = false;
    const { s } = await setup();
    await act(async () => {
      await s().start();
    });
    expect(s().problem).toBe('denied');
    mockEngine.granted = true;
    await goAwayAndBack();
    expect(s().problem).toBeNull();
  });
  test('허용하지 않고 돌아오면 권한 안내는 그대로예요', async () => {
    mockEngine.granted = false;
    const { s } = await setup();
    await act(async () => {
      await s().start();
    });
    await goAwayAndBack();
    expect(s().problem).toBe('denied');
  });
  test('권한 창처럼 잠깐 가린 것(inactive)은 다시 확인하지 않아요', async () => {
    mockEngine.engine = false;
    resetDeviceUnsupportedForTest();
    const { s } = await setup();
    mockEngine.engine = true;
    await act(() => onApp?.('inactive'));
    await act(() => onApp?.('active'));
    expect(s().problem).toBe('no-engine');
  });
});

describe('여러 번 누르기 (3~4번 뒤 안 들리던 문제)', () => {
  test('듣는 중에 다시 시작하면 이전 듣기를 완전히 끝낸 뒤 새로 켜요', async () => {
    const { s } = await setup();
    await begin(s);
    await begin(s);
    expect(mockEngine.abort).toHaveBeenCalledTimes(1);
    expect(mockEngine.start).toHaveBeenCalledTimes(2);
    const abortOrder = mockEngine.abort.mock.invocationCallOrder[0];
    const secondStart = mockEngine.start.mock.invocationCallOrder[1];
    expect(abortOrder).toBeLessThan(secondStart);
  });
  test('5번 연달아 말하고 멈춰도 매번 들려요', async () => {
    const { s, onEnd } = await setup();
    for (let k = 1; k <= 5; k++) {
      await begin(s);
      await act(() => mockEngine.say(`try ${k}`));
      await act(() => s().stop());
      await act(() => jest.advanceTimersByTime(300));
      expect(lastText(onEnd)).toBe(`try ${k}`);
    }
    expect(mockEngine.start).toHaveBeenCalledTimes(5);
  });
});

describe('멈춰야 할 때', () => {
  test('마이크 권한이 막히면 다시 켜지 않고 안내해요', async () => {
    const { s } = await setup();
    await begin(s);
    await act(() => mockEngine.emit('error', { error: 'not-allowed', message: '' }));
    await act(() => mockEngine.emit('end'));
    await act(() => jest.advanceTimersByTime(300));
    expect(mockEngine.start).toHaveBeenCalledTimes(1);
    expect(s().problem).toBe('denied');
    expect(s().listening).toBe(false);
  });
  test('듣는 중에 잠깐 난 오류(network)는 알리지 않고 계속 들어요 — "다시 눌러요"와 "듣는 중"이 함께 뜨지 않게', async () => {
    const onProblem = jest.fn();
    const hook = await renderHook(() => useSpeech({ onText: jest.fn(), onProblem }));
    const t = () => hook.result.current;
    await begin(t);
    await act(() => mockEngine.emit('error', { error: 'network', message: '' }));
    expect(onProblem).not.toHaveBeenCalled();
    expect(t().problem).toBeNull();
    expect(t().listening).toBe(true);
    // 다시 켜져서 말이 들리면 그냥 이어져요
    await act(() => mockEngine.emit('end'));
    await act(() => jest.advanceTimersByTime(200));
    await act(() => mockEngine.emit('start'));
    await act(() => mockEngine.say('hello'));
    expect(t().problem).toBeNull();
    expect(t().available).toBe(true);
  });
  test('같은 오류로 계속 끊겨 다시 켜기를 그만두면, 그때 그 까닭(network)으로 알려요', async () => {
    const onProblem = jest.fn();
    const hook = await renderHook(() => useSpeech({ onText: jest.fn(), onProblem }));
    const s = () => hook.result.current;
    await begin(s);
    // 엔진이 다시 켜질 때마다(start) 또 인터넷 오류로 끝나요 → MAX_RESTARTS 번 넘게 끊기면 그만둬요
    while (s().listening) {
      await act(() => mockEngine.emit('error', { error: 'network', message: '' }));
      await act(() => mockEngine.emit('end'));
      await act(() => jest.advanceTimersByTime(200));
      if (s().listening) await act(() => mockEngine.emit('start'));
    }
    expect(mockEngine.start).toHaveBeenCalledTimes(MAX_RESTARTS + 1);
    expect(s().problem).toBe('network');
    expect(onProblem.mock.calls).toEqual([['network']]);
  });
  test('듣기를 멈춘 뒤에 난 오류는 바로 알려요', async () => {
    const onProblem = jest.fn();
    const hook = await renderHook(() => useSpeech({ onText: jest.fn(), onProblem }));
    const s = () => hook.result.current;
    await begin(s);
    await act(() => s().stop());
    await act(() => mockEngine.emit('error', { error: 'network', message: '' }));
    expect(onProblem).toHaveBeenCalledWith('network');
  });
  test('조용해서 끝난 건(no-speech) 알리지 않아요', async () => {
    const onProblem = jest.fn();
    const hook = await renderHook(() => useSpeech({ onText: jest.fn(), onProblem }));
    await begin(() => hook.result.current);
    await act(() => mockEngine.emit('error', { error: 'no-speech', message: '' }));
    expect(onProblem).not.toHaveBeenCalled();
  });
  test('전화 등으로 끊기면(interrupted) 멈추고 안내해요', async () => {
    const { s } = await setup();
    await begin(s);
    await act(() => mockEngine.emit('error', { error: 'interrupted', message: '' }));
    await act(() => mockEngine.emit('end'));
    await act(() => jest.advanceTimersByTime(300));
    expect(mockEngine.start).toHaveBeenCalledTimes(1);
    expect(s().problem).toBe('interrupted');
  });
  test('앱이 뒤로 가면 듣기를 멈춰요', async () => {
    let onApp: ((st: string) => void) | undefined;
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, h) => {
      onApp = h as (st: string) => void;
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });
    const { s, onEnd } = await setup();
    await begin(s);
    await act(() => onApp?.('background'));
    await act(() => jest.advanceTimersByTime(300));
    expect(mockEngine.stop).toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalled();
    expect(mockEngine.start).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
  test('화면을 나가면 듣기를 끄고 소식도 그만 받아요', async () => {
    const { s, hook, onText } = await setup();
    await begin(s);
    await hook.unmount();
    expect(mockEngine.abort).toHaveBeenCalled();
    mockEngine.say('after');
    expect(onText).not.toHaveBeenCalledWith('after');
  });
});
