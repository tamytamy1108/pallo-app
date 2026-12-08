/**
 * 읽어 주기 언어 · 목소리 고르기 (lib/tts).
 * 안드로이드(삼성 폰)에서 상황 맵 일본어 칩 소리가 한국어 목소리로 나오던 것 (2026-12-08):
 * - expo-speech 안드로이드는 language 'ja-JP' 를 못 알아듣고(Locale.Builder.setLanguage 오류) 폰 기본 언어로 읽어요 → 안드로이드는 'ja' 로 보내요
 * - 안드로이드 일본어 목소리 이름('ja-jp-x-htm-local' · 삼성 엔진 이름)이 목소리 목록에서 빠져서 목소리 없이 보냈어요 → 그 언어 목소리를 골라 보내요
 * - 기기에 일본어 목소리가 아예 없으면 한국어 목소리로 읽지 않고 한 번 알려요
 */
import { Platform } from 'react-native';

type Opts = { language?: string; voice?: string; onDone?: () => void };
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
import { engineLanguageOf, ME, resetVoicesForTest, speak, speechLanguageOf, stopSpeaking, voiceFor, voiceMissing, warmVoices } from '../tts';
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

  test('상황 맵 칩(レポート)을 누르면 일본어(ja)와 일본어 목소리로 보내요', async () => {
    await loadVoices(GOOGLE);
    sayCard('レポート');
    expect(last().text).toBe('レポート');
    expect(last().opts.language).toBe('ja');
    expect(last().opts.voice).toBe('ja-jp-x-htm-local');
  });

  test('일본어 목소리는 여자 · 기기 안 목소리(-local) — 인터넷이 있어야 하는 목소리(-network) · 남자(jac)는 안 골라요', async () => {
    await loadVoices(GOOGLE);
    expect(voiceFor('@base', 'ja-JP', 'f', { name: 'Kyoko', lang: 'ja-JP' })).toBe('ja-jp-x-htm-local');
    expect(voiceFor('Sakura', 'ja-JP', 'f', { name: 'Kyoko', lang: 'ja-JP' })).toBe('ja-jp-x-htm-local');
  });

  test('목소리 이름을 모르는 엔진(삼성 등)도 그 언어 목소리를 골라요', async () => {
    await loadVoices(OTHER_ENGINE);
    expect(baseVoice('教えて')).toBe('SMTl03');
    speak('教えて', { voice: baseVoice('教えて') });
    expect(last().opts).toMatchObject({ language: 'ja', voice: 'SMTl03' });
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
    expect(last().opts).toMatchObject({ language: 'ja', voice: 'ja-jp-x-htm-local' });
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
