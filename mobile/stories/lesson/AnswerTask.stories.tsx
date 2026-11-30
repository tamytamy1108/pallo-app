import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { Platform } from 'react-native';
import { userEvent, within } from 'storybook/test';

import { AnswerTask } from '@/components/lesson/answer-task';
import type { AnswerTask as AnswerTaskData } from '@/data/lessons';
import { MAX_MIC_FAILS, resetDeviceUnsupportedForTest, SPEECH_PROBLEM_TEXT, speechProblemTexts } from '@/lib/speech';

import { D1, freshLesson, POOL, tap, wait, withTask } from './_support';

const TASK: AnswerTaskData = { type: 'answer', q: D1.ice[0], qi: 0, key: 'story:answer', pool: POOL };
const LONG: AnswerTaskData = { ...TASK, qi: 1, q: D1.ice[1] };

/**
 * 질문에 답하기 — 질문 말풍선 + 예시 답 → 단어 카드 · 말하기(기본) · 쓰기. 답하면 '처음 답변'으로 저장.
 * 말하기 칸은 마이크(브라우저 음성 인식)가 있어야 해서, 말한 결과 상태는 쓰기 · 단어 카드로 봐요.
 */
const meta = {
  title: 'Lesson/AnswerTask',
  component: AnswerTask,
  args: { task: TASK },
  decorators: [withTask],
  beforeEach: freshLesson(),
} satisfies Meta<typeof AnswerTask>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 말하기 탭 (기본) */
export const Voice: Story = {};
/** 말하기가 어려워요 — 단어 카드 탭으로 시작 */
export const Cards: Story = { parameters: { task: { noSpeak: true } } };
/** 쓰기 탭 */
export const Write: Story = { play: async ({ canvasElement }) => userEvent.click(await within(canvasElement).findByRole('tab', { name: '쓰기' })) };
/** 쓰기 — 적는 중 ([확인] 열림) */
export const Writing: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole('tab', { name: '쓰기' }));
    await userEvent.type(await c.findByLabelText('내 답'), 'I had an iced americano at work.');
  },
};
/** 저장됨 — 정답 띠 '처음 답변으로 저장했어요' */
export const Saved: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole('tab', { name: '쓰기' }));
    await userEvent.type(await c.findByLabelText('내 답'), 'I had an iced americano at work.');
    await tap('확인', canvasElement);
  },
};
/** 소리 끄기 — 질문 듣기 · 결과 듣기 없음 */
export const SoundOff: Story = { parameters: { task: { soundOff: true, noSpeak: true } } };
/** 긴 예시 답 */
export const LongHint: Story = { args: { task: LONG } };

/* ───────────── 말하기가 안 될 때 (폰처럼) ─────────────
 * 스토리북은 웹이라, 이 스토리들 동안만 음성 인식 엔진 · 권한 · 플랫폼 · 안내 글을 폰처럼 바꿔요.
 * phone 값을 바꾸면 가짜 엔진이 그대로 따라요 (예: 설정에서 허용하고 돌아온 척).
 */
const phone = { engine: true, granted: true, error: '', /** 켤 때마다 같은 오류로 끝나요 (계속 끊김) */ repeat: false };
const listeners = new Map<string, Set<(e?: unknown) => void>>();
const emit = (name: string, e?: unknown) => listeners.get(name)?.forEach((l) => l(e));
/** 듣기를 계속하는 오류 (한 번만 내요 — 계속 내면 다시 켜기를 되풀이해요) */
const ONCE = ['network', 'client'];

const fakePhone = (os: 'ios' | 'android', init: Partial<typeof phone>) => () => {
  Object.assign(phone, { engine: true, granted: true, error: '', repeat: false }, init);
  listeners.clear();
  const M = ExpoSpeechRecognitionModule as unknown as Record<string, unknown>;
  const keys = ['isRecognitionAvailable', 'requestPermissionsAsync', 'getPermissionsAsync', 'start', 'stop', 'abort', 'addListener'];
  const real = { os: Platform.OS, texts: { ...SPEECH_PROBLEM_TEXT }, fns: Object.fromEntries(keys.map((k) => [k, M[k]])) };
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
  Object.assign(SPEECH_PROBLEM_TEXT, speechProblemTexts(os));
  const perm = async () => ({ granted: phone.granted, canAskAgain: false, expires: 'never', status: phone.granted ? 'granted' : 'denied' });
  Object.assign(M, {
    isRecognitionAvailable: () => phone.engine,
    requestPermissionsAsync: perm,
    getPermissionsAsync: perm,
    addListener: (name: string, l: (e?: unknown) => void) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(l);
      return { remove: () => listeners.get(name)?.delete(l) };
    },
    start: () =>
      setTimeout(() => {
        emit('start');
        const error = phone.error;
        if (!error) return;
        const keepsListening = ONCE.includes(error) && !phone.repeat;
        if (keepsListening) phone.error = '';
        emit('error', { error, message: '' });
        if (!keepsListening) emit('end');
      }, 50),
    stop: () => emit('end'),
    abort: () => {
      emit('error', { error: 'aborted', message: '' });
      emit('end');
    },
  });
  resetDeviceUnsupportedForTest();
  return () => {
    Object.defineProperty(Platform, 'OS', { get: () => real.os, configurable: true });
    Object.assign(SPEECH_PROBLEM_TEXT, real.texts);
    Object.assign(M, real.fns);
    resetDeviceUnsupportedForTest();
  };
};

const pressMic = async (root: HTMLElement, times = 1) => {
  for (let k = 0; k < times; k++) {
    // 화면이 늦게 그려질 수 있어 버튼을 넉넉히 기다려요
    await userEvent.click(await within(root).findByRole('button', { name: '눌러서 말하기' }, { timeout: 8000 }));
    await wait(400);
  }
};

/** 다른 앱(설정)에 갔다가 돌아온 척: 화면을 숨겼다가 다시 보여요 (웹 AppState 는 화면 보임으로 background · active 를 정해요) */
const leaveAndComeBack = async () => {
  for (const state of ['hidden', 'visible']) {
    Object.defineProperty(document, 'visibilityState', { get: () => state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await wait(300);
  }
  Reflect.deleteProperty(document, 'visibilityState');
};

/** 마이크를 눌렀더니 이 오류가 나는 폰 */
const failsWith = (error: string, os: 'ios' | 'android' = 'ios', presses = 1): Story => ({
  beforeEach: fakePhone(os, { error }),
  play: async ({ canvasElement }) => pressMic(canvasElement, presses),
});

/** 마이크 권한을 안 줬어요 — 안내 + 설정 열기 */
export const MicDenied: Story = { beforeEach: fakePhone('ios', { granted: false }), play: async ({ canvasElement }) => pressMic(canvasElement) };
/** 설정에서 허용하고 돌아오면 — 안내가 사라지고 바로 말할 수 있어요 */
export const MicDeniedThenAllowed: Story = {
  beforeEach: fakePhone('ios', { granted: false }),
  play: async ({ canvasElement }) => {
    await pressMic(canvasElement);
    phone.granted = true;
    await leaveAndComeBack();
  },
};
/** iPhone 받아쓰기가 꺼져 있어요 (또는 인터넷이 끊겼어요) — 처음부터 안내 · 마이크 꺼짐 */
export const NoEngine: Story = { beforeEach: fakePhone('ios', { engine: false }) };
/** 받아쓰기를 켜고 돌아오면 — 마이크가 다시 살아나요 */
export const NoEngineThenOn: Story = {
  beforeEach: fakePhone('ios', { engine: false }),
  play: async () => {
    await wait(500);
    phone.engine = true;
    await leaveAndComeBack();
  },
};
/** Android: Google 음성 인식이 없어요 */
export const NoEngineAndroid: Story = { beforeEach: fakePhone('android', { engine: false }) };
/** 엔진이 이 언어를 몰라요 */
export const NoLanguage = failsWith('language-not-supported');
/** iPhone: 받아쓰기가 꺼져서 엔진이 막았어요 */
export const ServiceOff = failsWith('service-not-allowed');
/** Android: Google 앱 마이크 권한이 꺼져 있어요 */
export const ServiceOffAndroid = failsWith('service-not-allowed', 'android');
/** 다른 앱이 마이크를 쓰고 있어요 */
export const MicBusy = failsWith('audio-capture');
/** 들린 말 없이 3번 이어서 마이크를 못 켰어요 → 말하기 꺼짐 */
export const MicBroken = failsWith('audio-capture', 'ios', MAX_MIC_FAILS);
/** 인터넷이 잠깐 끊겼어요 — 듣기는 계속되니 안내를 띄우지 않아요 (계속 끊겨 그만두면 그때 '인터넷 연결을 확인해 주세요') */
export const Network = failsWith('network');
/** 인터넷이 계속 끊겨 다시 켜기를 그만뒀어요 — 그때 '인터넷 연결을 확인해 주세요' */
export const NetworkKeepsFailing: Story = { beforeEach: fakePhone('ios', { error: 'network', repeat: true }), play: async ({ canvasElement }) => pressMic(canvasElement) };
/** 전화가 와서 멈췄어요 */
export const Interrupted = failsWith('interrupted');
/** 그 밖의 잠깐 문제 — 듣기는 계속되니 안내 없이 '듣는 중' 그대로예요 */
export const Other = failsWith('client');
