/**
 * 읽어 주기 언어 · 목소리 고르기 (lib/tts).
 * 안드로이드(삼성 폰)에서 상황 맵 일본어 칩 소리가 한국어 목소리로 나오던 것 (2026-12-08):
 * - expo-speech 안드로이드는 language 'ja-JP' 를 못 알아듣고(Locale.Builder.setLanguage 오류) 폰 기본 언어로 읽어요 → 안드로이드는 'ja' 로 보내요
 * - 안드로이드는 목소리 이름을 고르지 않고 언어만 보내요 (폰마다 있는 목소리가 달라 고른 목소리로 소리가 안 나던 것 · 2026-12-10)
 * - 기기에 일본어 목소리가 아예 없으면 한국어 목소리로 읽지 않고 한 번 알려요
 */
import { Platform } from 'react-native';

type Opts = { language?: string; voice?: string; pitch?: number; onDone?: () => void };
type DeviceVoice = { identifier: string; name: string; quality: string; language: string };

const mockCalls: { text: string; opts: Opts }[] = [];
let mockVoices: DeviceVoice[] = [];
const mockWarn = jest.fn();

jest.mock('expo-speech', () => ({
  speak: (text: string, opts: Opts) => mockCalls.push({ text, opts }),
  stop: () => Promise.resolve(),
  getAvailableVoicesAsync: () => Promise.resolve(mockVoices),
  VoiceQuality: { Default: 'Default', Enhanced: 'Enhanced' },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: () => {}, showWarnToast: (...a: unknown[]) => mockWarn(...a) }));
jest.mock('@/lib/speech', () => ({ useSpeech: () => ({}) }));
jest.mock('@/lib/feedback', () => ({ sfx: () => {} }));

// eslint-disable-next-line import/first
import { ANDROID_MALE_PITCH, engineLanguageOf, ME, resetVoicesForTest, speak, speechLanguageOf, stopSpeaking, voiceFor, voiceMissing, warmVoices } from '../tts';
// eslint-disable-next-line import/first
import { sayExpression } from '../say-expression';
// eslint-disable-next-line import/first
import { baseVoice, castOf, sayCard } from '@/components/lesson/voice';

const v = (identifier: string, language: string, quality = 'Enhanced'): DeviceVoice => ({ identifier, name: identifier, quality, language });

/** 안드로이드 구글 음성 엔진 (부호 이름) */
const GOOGLE = [
  v('ko-kr-x-ism-local', 'ko-KR'),
  v('en-us-x-iob-local', 'en-US'),
  v('en-us-x-iol-local', 'en-US'),
  v('ja-jp-x-htm-network', 'ja-JP'),
  v('ja-jp-x-htm-local', 'ja-JP'),
  v('ja-jp-x-jac-local', 'ja-JP'),
  v('ja-JP-language', 'ja-JP'),
];
/** 사람 이름도 구글 부호도 아닌 목소리 이름 (삼성 엔진 등) */
const OTHER_ENGINE = [v('SMTl01', 'ko-KR'), v('SMTl02', 'en-US'), v('SMTl03', 'ja-JP')];
/** 일본어가 없는 엔진 */
const NO_JA = [v('SMTl01', 'ko-KR'), v('SMTl02', 'en-US')];
/** 아이폰 */
const IOS = [v('com.apple.voice.compact.ja-JP.Kyoko', 'ja-JP', 'Default'), v('com.apple.voice.compact.en-AU.Karen', 'en-AU', 'Default'), v('com.apple.voice.compact.ko-KR.Yuna', 'ko-KR', 'Default')];
// 아이폰 목소리 이름은 사람 이름 (Kyoko · Karen)
IOS.forEach((x) => (x.name = x.identifier.split('.').pop() ?? x.name));

const setOS = (os: 'ios' | 'android' | 'web') => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
const flush = () => new Promise((r) => setTimeout(r, 0));
const loadVoices = async (list: DeviceVoice[]) => {
  mockVoices = list;
  resetVoicesForTest();
  warmVoices();
  await flush();
};
const last = () => mockCalls[mockCalls.length - 1];

beforeEach(() => {
  stopSpeaking();
  mockCalls.length = 0;
  mockWarn.mockClear();
});
afterAll(() => setOS('ios'));

describe('글을 읽을 언어 (speechLanguageOf)', () => {
  test('가나 · 한자가 있으면 무엇을 넘기든 일본어', () => {
    expect(speechLanguageOf('レポート')).toBe('ja-JP');
    expect(speechLanguageOf('提出 方法')).toBe('ja-JP');
    expect(speechLanguageOf('いただけますか？', 'en-US')).toBe('ja-JP');
  });
  test('영어 글은 영어 · 넘긴 영어 지역(en-GB)은 그대로', () => {
    expect(speechLanguageOf('I would like a latte.')).toBe('en-US');
    expect(speechLanguageOf('Cheers!', 'en-GB')).toBe('en-GB');
    // 일본어로 넘겼어도 가나 · 한자가 없으면 일본어 목소리로 읽지 않아요
    expect(speechLanguageOf('OK', 'ja-JP')).toBe('en-US');
  });
  test('한국어 뜻(리스닝 룸)은 한국어 그대로', () => {
    expect(speechLanguageOf('리포트 제출 방법을 알려 주실 수 있나요?', 'ko-KR')).toBe('ko-KR');
  });
});

describe('expo-speech 에 넘길 언어 (engineLanguageOf)', () => {
  test('안드로이드는 언어만 (ja-JP 는 expo-speech 안드로이드가 못 알아듣고 폰 기본 언어로 읽어요)', () => {
    expect(engineLanguageOf('ja-JP', 'android')).toBe('ja');
    expect(engineLanguageOf('en-US', 'android')).toBe('en');
    expect(engineLanguageOf('ko-KR', 'android')).toBe('ko');
  });
  test('아이폰 · 웹은 그대로', () => {
    expect(engineLanguageOf('ja-JP', 'ios')).toBe('ja-JP');
    expect(engineLanguageOf('ja-JP', 'web')).toBe('ja-JP');
  });
});

describe('안드로이드', () => {
  beforeAll(() => setOS('android'));

  // 2026-12-10: 안드로이드는 목소리를 이름으로 고르지 않아요 — 폰마다 엔진 · 받아 둔 목소리가 달라 고른 목소리가 없거나 받는 중이면 소리가 안 났어요.
  // 모든 폰에 있는 '그 언어 기본 목소리'(언어만)로 읽고, 남자 인물은 높낮이로 구분해요.
  test('상황 맵 칩(レポート)을 누르면 일본어(ja) 기본 목소리로 보내요 (목소리 이름 없이)', async () => {
    await loadVoices(GOOGLE);
    sayCard('レポート');
    expect(last().text).toBe('レポート');
    expect(last().opts).toMatchObject({ language: 'ja', pitch: 1 });
    expect(last().opts.voice).toBeUndefined();
  });

  test('구글 · 삼성 어느 엔진이든 목소리 이름을 고르지 않아요', async () => {
    for (const list of [GOOGLE, OTHER_ENGINE]) {
      await loadVoices(list);
      expect(voiceFor('@base', 'ja-JP', 'f', { name: 'Kyoko', lang: 'ja-JP' })).toBeUndefined();
      expect(baseVoice('教えて')).toBeUndefined();
      expect(baseVoice('Two bags, please.')).toBeUndefined();
    }
  });

  test('남자 인물은 높낮이를 낮춰 구분 · 여자 · 나 · 일본어는 기본 높낮이 (앞 줄 높낮이가 남지 않게 늘 보내요)', async () => {
    await loadVoices(GOOGLE);
    speak('Hi there.', castOf('Eric', 'Hi there.'));
    expect(last().opts).toMatchObject({ language: 'en', pitch: ANDROID_MALE_PITCH });
    expect(last().opts.voice).toBeUndefined();
    stopSpeaking();
    speak('Hello.', castOf('Emma', 'Hello.'));
    expect(last().opts).toMatchObject({ language: 'en', pitch: 1 });
    stopSpeaking();
    speak('いらっしゃいませ', castOf('Jun', 'いらっしゃいませ'));
    expect(last().opts.pitch).toBe(1);
  });

  test('목소리 목록을 아직 못 받았어도 언어는 ja 로 보내요', async () => {
    resetVoicesForTest();
    speak('を');
    expect(last().opts.language).toBe('ja');
    await flush();
  });

  test('기기에 일본어 목소리가 없으면 한국어 목소리로 읽지 않고 한 번만 알려요 · 영어는 그대로 읽어요', async () => {
    await loadVoices(NO_JA);
    expect(voiceMissing('ja-JP')).toBe(true);
    const end = jest.fn();
    speak('いただけますか？', { onEnd: end });
    sayCard('教えて');
    expect(mockCalls).toEqual([]);
    expect(end).toHaveBeenCalledWith('error');
    expect(mockWarn).toHaveBeenCalledTimes(1);
    expect(mockWarn.mock.calls[0][0]).toBe('이 폰에 일본어 음성이 없어요');
    expect(mockWarn.mock.calls[0][1]).toMatchObject({ label: '설정' });
    speak('Hello');
    expect(last().opts.language).toBe('en');
  });

  test('나(ME)는 기본 읽기 목소리와 같은 목소리 — Karen 이 없어도 내 정답 · 내가 누른 보기가 한 목소리 · 인물은 다른 목소리', async () => {
    await loadVoices(GOOGLE);
    expect(castOf(ME, 'I would like a latte.').voice).toBe(baseVoice('Two bags, please.'));
    expect(castOf('Eric', 'Hi there.').voice).not.toBe(baseVoice('Two bags, please.'));
  });

  test('내 표현함 · 표현 카드: 언어를 안 넘겨도 일본어 표현은 일본어로', async () => {
    await loadVoices(GOOGLE);
    sayExpression('おすすめは何ですか？');
    expect(last().opts).toMatchObject({ language: 'ja' });
    expect(last().opts.voice).toBeUndefined();
    sayExpression('おすすめは何ですか？', { language: 'en-US' });
    expect(last().opts.language).toBe('ja');
  });
});

describe('아이폰', () => {
  beforeAll(() => setOS('ios'));

  test('일본어는 ja-JP · Kyoko 그대로', async () => {
    await loadVoices(IOS);
    sayCard('レポート');
    expect(last().opts).toMatchObject({ language: 'ja-JP', voice: 'com.apple.voice.compact.ja-JP.Kyoko' });
  });

  test('내 표현함 일본어 표현도 ja-JP (전엔 en-US 로 보냈어요)', async () => {
    await loadVoices(IOS);
    sayExpression('おすすめは何ですか？');
    expect(last().opts).toMatchObject({ language: 'ja-JP', voice: 'com.apple.voice.compact.ja-JP.Kyoko' });
  });

  test('내 표현함 영어 표현은 레슨 기본 읽기 목소리(Karen) · 같은 표현을 다시 누르면 멈춰요 (재생 · 멈춤)', async () => {
    await loadVoices(IOS);
    sayExpression('Could you say that again?');
    expect(last().opts).toMatchObject({ language: 'en-US', voice: 'com.apple.voice.compact.en-AU.Karen' });
    expect(last().opts.voice).toBe(baseVoice('Could you say that again?'));
    const n = mockCalls.length;
    sayExpression('Could you say that again?');
    expect(mockCalls).toHaveLength(n);
  });

  test('한국어 뜻 보기(명사 · 한국어 뜻)는 영어 · 일본어 목소리로 읽지 않아요', async () => {
    await loadVoices(IOS);
    speak('명사');
    sayExpression('그건 아직 결정을 못 하겠어요');
    expect(mockCalls).toEqual([]);
  });
});

describe('발음이 애매한 기계 목소리는 절대 안 골라요 (사용자 결정 2026-12-10 · Aiden 이 Reed 로 "meal ai")', () => {
  beforeAll(() => setOS('ios'));
  const iosVoice = (name: string, lang: string, id = `com.apple.voice.compact.${lang}.${name}`) => ({ identifier: id, name, quality: 'Default', language: lang });
  const ROBOTS = [
    ...['Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Sandy', 'Shelley'].flatMap((n) => [
      iosVoice(n, 'en-GB', `com.apple.eloquence.en-GB.${n}`),
      iosVoice(n, 'en-US', `com.apple.eloquence.en-US.${n}`),
      iosVoice(n, 'ja-JP', `com.apple.eloquence.ja-JP.${n}`),
    ]),
    ...['Fred', 'Albert', 'Zarvox', 'Bad News', 'Junior', 'Ralph', 'Kathy', 'Whisper'].map((n) => iosVoice(n, 'en-US', `com.apple.speech.synthesis.voice.${n}`)),
  ];
  const GOOD = [iosVoice('Daniel', 'en-GB'), iosVoice('Samantha', 'en-US'), iosVoice('Karen', 'en-AU'), iosVoice('Tessa', 'en-ZA'), iosVoice('Rishi', 'en-IN'), iosVoice('Kyoko', 'ja-JP')];
  const robotic = (id?: string) => !!id && ROBOTS.some((r) => r.identifier === id);

  test('승무원 Aiden 은 Daniel', async () => {
    await loadVoices([...ROBOTS, ...GOOD]);
    expect(castOf('Aiden', "Here's your vegetarian meal.").voice).toBe('com.apple.voice.compact.en-GB.Daniel');
  });

  test('어떤 인물 · 기본 읽기 · 일본어도 기계 목소리로 가지 않아요', async () => {
    await loadVoices([...ROBOTS, ...GOOD]);
    const people = ['Aiden', 'Logan', 'Lily', 'Sonya', 'Ben', 'Chris', 'Eric', 'Jun', 'Emma', 'Grace', 'Somebody', 'Sakura', ME];
    for (const who of people) {
      expect(robotic(castOf(who, 'Could I get it with oat milk?').voice)).toBe(false);
      expect(robotic(castOf(who, '窓側の席をお願いします').voice)).toBe(false);
    }
    expect(robotic(baseVoice('For here or to go?'))).toBe(false);
    for (let i = 0; i < 20; i++) expect(robotic(voiceFor(`extra-${i}`, 'en-US', i % 2 ? 'm' : 'f'))).toBe(false);
  });

  test('기계 목소리밖에 없는 언어면 목소리를 고르지 않고 기기 기본으로 읽어요', async () => {
    await loadVoices(ROBOTS);
    expect(castOf('Aiden', 'Hello.').voice).toBeUndefined();
    expect(baseVoice('Hello.')).toBeUndefined();
  });
});

describe('영어 목소리는 Samantha · Daniel 둘만 (사용자 결정 2026-12-10 · Karen 의 go · beef 발음)', () => {
  beforeAll(() => setOS('ios'));
  const iosVoice = (name: string, lang: string) => ({ identifier: `com.apple.voice.compact.${lang}.${name}`, name, quality: 'Default', language: lang });
  const DEVICE = ['Karen|en-AU', 'Tessa|en-ZA', 'Moira|en-IE', 'Rishi|en-IN', 'Samantha|en-US', 'Daniel|en-GB', 'Kyoko|ja-JP'].map((x) => iosVoice(...(x.split('|') as [string, string])));
  const SAM = 'com.apple.voice.compact.en-US.Samantha';
  const DAN = 'com.apple.voice.compact.en-GB.Daniel';

  test('나 · 기본 읽기 · 여자 · 성별 모르는 인물은 Samantha, 남자 인물은 Daniel', async () => {
    await loadVoices(DEVICE);
    expect(castOf(ME, "I'll have the beef, please.").voice).toBe(SAM);
    expect(baseVoice('Here you go.')).toBe(SAM);
    for (const who of ['Lily', 'Sonya', 'Emma', 'Grace', 'Nobody', 'Barista']) expect(castOf(who, 'Here you go.').voice).toBe(SAM);
    for (const who of ['Aiden', 'Logan', 'Ben', 'Eric', 'Jun']) expect(castOf(who, 'For dinner, we have chicken or beef.').voice).toBe(DAN);
    expect(castOf('Sakura', '窓側の席をお願いします').voice).toBe('com.apple.voice.compact.ja-JP.Kyoko');
  });

  test('내 표현함 영어 표현도 Samantha', async () => {
    await loadVoices(DEVICE);
    sayExpression('Here you go.');
    expect(last().opts.voice).toBe(SAM);
  });
});
