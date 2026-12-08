/**
 * 효과음 플레이어를 언제 만드는지 — 앱을 켤 때 44개를 한꺼번에 만들어서 안드로이드에서 켜기가 늦었어요 (2026-12-08).
 * 불러오기만 해서는 하나도 안 만들고, preloadSfx 는 자주 쓰는 것만 하나씩, 나머지는 울릴 때 · warmSfx 로 만들어요.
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
import { preloadSfx, sfx, warmSfx } from '../feedback';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('불러오기만 해서는 플레이어를 하나도 만들지 않아요 (스플래시를 잡지 않게)', () => {
  expect(made).toHaveLength(0);
});

test('preloadSfx 는 자주 쓰는 소리만 하나씩 사이를 두고 만들고, 두 번 불러도 다시 만들지 않아요', () => {
  preloadSfx();
  expect(made).toHaveLength(0); // 한꺼번에 만들지 않아요
  jest.advanceTimersByTime(60);
  expect(made.length).toBeGreaterThan(0);
  jest.advanceTimersByTime(10_000);
  const core = made.length;
  expect(core).toBeGreaterThanOrEqual(20);
  expect(core).toBeLessThan(44); // 장면 · 점수 줄 · 시계 같은 드문 소리는 빼요
  preloadSfx();
  jest.advanceTimersByTime(10_000);
  expect(made).toHaveLength(core);
});

test('드문 소리는 울릴 때 · warmSfx 로 그때 만들어요 (한 번만)', () => {
  const before = made.length;
  warmSfx(['whoosh', 'count-0']);
  expect(made).toHaveLength(before + 2);
  sfx('whoosh');
  expect(made).toHaveLength(before + 2); // 이미 만들었으면 그걸 써요
  sfx('aww');
  expect(made).toHaveLength(before + 3);
});
