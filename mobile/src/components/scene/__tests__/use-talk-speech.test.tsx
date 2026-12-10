/**
 * AI 미션 대화 말하기 (테스트 앱 2026-12-10: 음성 인식은 되는데 제출이 안 되고 무기한 로딩 · 대화가 두 번).
 * 멈춤 → 끝 소식 · 마이크 다시 누르기 · 늦은 결과가 겹쳐도 한 번만 보내요.
 */
import { act, renderHook } from '@testing-library/react-native';

type H = { onText: (t: string) => void; onPause?: (t: string) => void; onEnd: (t: string) => void };
let mockH: H;
const mockCtl = { listening: false, stop: jest.fn(), start: jest.fn(async () => undefined) };
jest.mock('@/lib/speech', () => ({
  useSpeech: (handlers: H) => {
    mockH = handlers;
    return mockCtl;
  },
}));

// eslint-disable-next-line import/first
import { useTalkSpeech } from '../use-talk-speech';

const setup = async () => {
  const onSend = jest.fn();
  const onDraft = jest.fn();
  const r = await renderHook(() => useTalkSpeech({ onDraft, onSend }));
  return { r, onSend, onDraft };
};
beforeEach(() => {
  mockCtl.listening = false;
  mockCtl.stop.mockClear();
  mockCtl.start.mockClear();
});

it('잠깐 멈추면 마이크만 끄고, 끝 소식의 마지막 결과로 한 번 보내요', async () => {
  const { r, onSend } = await setup();
  await act(async () => r.result.current.toggle(['hint']));
  expect(mockCtl.start).toHaveBeenCalledWith(['hint']);
  mockCtl.listening = true;
  await act(async () => mockH.onText('I want window'));
  await act(async () => mockH.onPause?.('I want window'));
  expect(mockCtl.stop).toHaveBeenCalled();
  expect(onSend).not.toHaveBeenCalled();
  await act(async () => mockH.onEnd("I'd like a window seat"));
  await act(async () => mockH.onEnd("I'd like a window seat")); // 두 번 와도
  expect(onSend).toHaveBeenCalledTimes(1);
  expect(onSend).toHaveBeenCalledWith("I'd like a window seat");
});

it('끝 결과가 비어 있으면 마지막으로 들린 말로 보내요', async () => {
  const { r, onSend } = await setup();
  await act(async () => r.result.current.toggle([]));
  await act(async () => mockH.onText('Two people'));
  await act(async () => mockH.onEnd(''));
  expect(onSend).toHaveBeenCalledWith('Two people');
});

it('듣는 중에 마이크를 다시 누르면 들린 말로 바로 보내고, 뒤늦은 결과 · 끝 소식은 입력 칸도 안 바꾸고 또 보내지도 않아요', async () => {
  const { r, onSend, onDraft } = await setup();
  await act(async () => r.result.current.toggle([]));
  mockCtl.listening = true;
  await act(async () => mockH.onText('Can I sit here'));
  await act(async () => r.result.current.toggle([]));
  expect(onSend).toHaveBeenCalledWith('Can I sit here');
  onDraft.mockClear();
  await act(async () => mockH.onText('Can I sit here please'));
  await act(async () => mockH.onEnd('Can I sit here please'));
  expect(onDraft).not.toHaveBeenCalled();
  expect(onSend).toHaveBeenCalledTimes(1);
});

it('아무 말도 안 들렸으면 보내지 않아요 · 다시 켜면 새로 한 번 보낼 수 있어요', async () => {
  const { r, onSend } = await setup();
  await act(async () => r.result.current.toggle([]));
  await act(async () => mockH.onEnd('  '));
  expect(onSend).not.toHaveBeenCalled();
  mockCtl.listening = false;
  await act(async () => r.result.current.toggle([]));
  await act(async () => mockH.onEnd('Hello'));
  expect(onSend).toHaveBeenCalledWith('Hello');
});
