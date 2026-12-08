/**
 * 효과음 플레이어를 언제 만드는지 — 앱을 켤 때 44개를 한꺼번에 만들어서 안드로이드에서 켜기가 늦었어요 (2026-12-08).
 * 불러오기만 해서는 하나도 안 만들고, preloadSfx 는 자주 쓰는 것부터 하나씩 사이를 두고 다 만들어요 (효과음을 꺼 둔 사람은 안 만들어요).
 * 그 전에 울리는 소리는 그때(또는 warmSfx 로 그 화면이 뜰 때) 한 번만 만들어요.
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
import { applySfxOn, preloadSfx, sfx, warmSfx } from '../feedback';

const TOTAL = 44;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('불러오기만 해서는 플레이어를 하나도 만들지 않아요 (스플래시를 잡지 않게)', () => {
  expect(made).toHaveLength(0);
});

test('미리 만들기 전에 울리는 소리는 그때 · warmSfx 로 한 번만 만들어요', () => {
  warmSfx(['whoosh', 'count-0']);
  expect(made).toHaveLength(2);
  sfx('whoosh');
  expect(made).toHaveLength(2); // 이미 만들었으면 그걸 써요
  sfx('aww');
  expect(made).toHaveLength(3);
});

test('효과음을 꺼 두면 미리 만들지 않아요 (울릴 때 만들어요)', () => {
  const before = made.length;
  applySfxOn(false);
  preloadSfx();
  jest.advanceTimersByTime(10_000);
  expect(made).toHaveLength(before);
  applySfxOn(true);
});

test('preloadSfx 는 하나씩 사이를 두고 나머지를 다 만들고, 이미 만든 건 다시 만들지 않아요', () => {
  const before = made.length;
  preloadSfx();
  expect(made).toHaveLength(before); // 한꺼번에 만들지 않아요
  jest.advanceTimersByTime(0);
  expect(made).toHaveLength(before + 1);
  jest.advanceTimersByTime(60);
  expect(made).toHaveLength(before + 2);
  jest.advanceTimersByTime(10_000);
  // 결과 화면 점수 줄 · 축하 장면 소리도 다 미리 (처음 울릴 때 늦지 않게) · 앞에서 만든 세 개는 다시 안 만들어서 딱 44개
  expect(made).toHaveLength(TOTAL);
  preloadSfx();
  jest.advanceTimersByTime(10_000);
  expect(made).toHaveLength(TOTAL);
});
