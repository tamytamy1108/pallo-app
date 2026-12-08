/**
 * 누르는 소리를 사이를 두고 만드는 중에 효과음을 끄면, 남은 건 안 만들고 다음에 켤 때 나머지를 마저 만들어요 (2026-12-09).
 * 새 모듈로 따로 봐요 (sfx-preload 테스트는 이미 다 만든 뒤라).
 */
const made: number[] = [];

jest.mock('expo-audio', () => ({
  createAudioPlayer: (src: number) => {
    made.push(src);
    return { volume: 1, seekTo: () => Promise.resolve(), play: () => {} };
  },
}));
jest.mock('expo-haptics', () => ({}));
jest.mock('@/state/app-prefs', () => ({ mockOnlyPersist: () => undefined, savePrefs: () => Promise.resolve() }));

// eslint-disable-next-line import/first
import { applySfxOn, setTapSoundZone } from '../feedback';

const TAP_FILES = 18;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('만드는 중에 끄면 멈추고, 다시 켜면 남은 걸 마저 만들어요 (같은 건 다시 안 만들어요)', () => {
  setTapSoundZone(true);
  // 들어가고 0.8초 뒤부터 0.06초마다 하나 → 세 개 만든 뒤 끄기
  jest.advanceTimersByTime(800 + 60 * 2);
  expect(made).toHaveLength(3);
  applySfxOn(false);
  jest.advanceTimersByTime(10_000);
  expect(made).toHaveLength(3);
  applySfxOn(true);
  jest.advanceTimersByTime(10_000);
  // 앞에서 만든 세 개는 다시 안 만들어서 딱 18개 (jest 에선 소리 파일이 모두 같은 숫자라 개수로 봐요)
  expect(made).toHaveLength(TAP_FILES);
});
