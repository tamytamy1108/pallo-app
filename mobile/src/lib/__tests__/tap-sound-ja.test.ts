/**
 * 일본어 카드를 누르면 소리가 나는지 (sayTapped) · 다음 단계로 넘어가도 공부 언어가 일본어로 남는지 (holdStudyLang).
 */
const spoken: string[] = [];

jest.mock('expo-speech', () => ({
  speak: (text: string) => spoken.push(text),
  stop: () => Promise.resolve(),
}));
jest.mock('@/lib/speech', () => ({ useSpeech: () => ({}) }));
jest.mock('@/components/ui/toast', () => ({ showToast: () => {} }));
jest.mock('@/lib/feedback', () => ({ sfx: () => {} }));

// eslint-disable-next-line import/first
import { sayTapped } from '@/components/lesson/voice';
// eslint-disable-next-line import/first
import { getStudyLang, holdStudyLang, setStudyLang } from '../study-lang';
// eslint-disable-next-line import/first
import { stopSpeaking } from '../tts';

beforeEach(() => {
  stopSpeaking();
  spoken.length = 0;
  setStudyLang('en');
});

test('일본어 카드는 공부 언어가 영어로 남아 있어도 소리가 나요 (상황 맵 일본어 장면)', () => {
  sayTapped('ほん');
  expect(spoken).toEqual(['ほん']);
});

test('영어 카드는 그대로 조용해요', () => {
  sayTapped('book');
  expect(spoken).toEqual([]);
});

test('요미가나 표시는 빼고 읽어요', () => {
  sayTapped('勉強《べんきょう》');
  // 낱말은 화면 읽기(가나) 그대로 읽어요 — 기기가 한자 읽기를 스스로 고르지 않게 (data/ja/voice-reading)
  expect(spoken).toEqual(['べんきょう']);
});

test('다음 단계 화면이 먼저 열리고 앞 화면이 늦게 닫혀도 일본어로 남아요', () => {
  const releaseFirst = holdStudyLang('ja');
  const releaseNext = holdStudyLang('ja');
  releaseFirst();
  expect(getStudyLang()).toBe('ja');
  releaseNext();
  expect(getStudyLang()).toBe('en');
});
