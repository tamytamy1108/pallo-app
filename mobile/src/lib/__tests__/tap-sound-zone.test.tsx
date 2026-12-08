/**
 * 누르는 소리는 라이브러리 · 학습 화면에서만 (2026-12-09 사용자) — 홈 · 라운지 · 이벤트 · 마이 · 설정은 조용히, 당겨서 새로고침 소리는 어디서도 안 내요.
 * 정답 · 오답 · 깡충(홈 퀘스트로 뛰기)처럼 누르는 소리가 아닌 건 어디서나 그대로.
 */
const played: number[] = [];
let mockPath = '/home';

jest.mock('expo-audio', () => ({
  createAudioPlayer: (src: number) => ({ volume: 1, seekTo: () => Promise.resolve(), play: () => played.push(src) }),
}));
jest.mock('expo-haptics', () => ({}));
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
jest.mock('@/state/app-prefs', () => ({ mockOnlyPersist: () => undefined, savePrefs: () => Promise.resolve() }));

// eslint-disable-next-line import/first
import { render, renderHook } from '@testing-library/react-native';
// eslint-disable-next-line import/first
import { useEffect } from 'react';
// eslint-disable-next-line import/first
import { flushTapSound, setTapSoundZone, sfx, tapSound } from '../feedback';
// eslint-disable-next-line import/first
import { isTapSoundPath, useTapSoundZone } from '../sound-zone';

// 라이브러리 · 학습 화면에 들어가면 누르는 소리를 사이를 두고 만들어요 — 그 타이머가 테스트 뒤에 남지 않게
beforeEach(() => {
  jest.useFakeTimers();
  played.length = 0;
  setTapSoundZone(false);
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('누르는 소리를 내는 화면: 라이브러리 · 레슨 · 퀘스트 · 과 · 리스닝 룸 · 자료 · 건너뛰기 테스트 · 교재', () => {
  for (const p of ['/library', '/lesson/1', '/lesson0/a', '/lesson34/b', '/lessonja/c', '/scene/travel', '/scene/travel/mission', '/unit/3', '/listening', '/material', '/skip-test', '/book/en-1']) expect(isTapSoundPath(p)).toBe(true);
  for (const p of ['/', '/home', '/lounge', '/event', '/my', '/me/settings', '/notifications', '/meet/1', '/club/new', '/libraryx', '/onboarding/why']) expect(isTapSoundPath(p)).toBe(false);
});

test('홈 같은 화면에서는 누르는 소리가 안 나요 (버튼 기본 소리 · sfx 둘 다)', () => {
  setTapSoundZone(false);
  for (const n of ['tap', 'back', 'tab', 'toggle', 'open', 'send', 'nav', 'pick', 'soft', 'save', 'big'] as const) sfx(n);
  tapSound('tap', '전체 보기');
  flushTapSound();
  expect(played).toHaveLength(0);
});

test('라이브러리 · 학습 화면에서는 누르는 소리가 나요', () => {
  setTapSoundZone(true);
  sfx('tap');
  tapSound('tap', '퀘스트 열기');
  flushTapSound();
  expect(played).toHaveLength(2);
});

test('누르는 소리가 아닌 건 어디서나 나요 (정답 · 오답 · 깡충) · 당겨서 새로고침 소리는 어디서도 안 나요', () => {
  for (const zone of [false, true]) {
    played.length = 0;
    setTapSoundZone(zone);
    sfx('correct');
    sfx('wrong');
    sfx('hop');
    sfx('pull');
    sfx('refresh');
    expect(played).toHaveLength(3);
  }
});

test('화면 주소가 바뀌면 (루트 레이아웃 useTapSoundZone) 그 화면 기준으로 울려요', async () => {
  mockPath = '/home';
  const view = await renderHook(() => useTapSoundZone());
  sfx('tap');
  expect(played).toHaveLength(0);
  mockPath = '/library';
  await view.rerender({});
  sfx('tap');
  expect(played).toHaveLength(1);
  mockPath = '/me/settings';
  await view.rerender({});
  sfx('tap');
  expect(played).toHaveLength(1);
  await view.unmount();
});

test('새 화면이 열리며 제 effect 에서 내는 누르는 소리도 새 화면 기준이에요 (라이브러리 → 마이: 조용)', async () => {
  function Screen() {
    useEffect(() => sfx('pick'), []);
    return null;
  }
  function Root({ path }: { path: string }) {
    mockPath = path;
    useTapSoundZone();
    return <Screen key={path} />;
  }
  const view = await render(<Root path="/library" />);
  expect(played).toHaveLength(1);
  await view.rerender(<Root path="/me" />);
  expect(played).toHaveLength(1);
  await view.unmount();
});
