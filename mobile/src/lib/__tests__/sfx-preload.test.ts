/**
 * 효과음 플레이어를 언제 만드는지 — 앱을 켤 때 44개를 한꺼번에 만들어서 안드로이드에서 켜기가 늦었어요 (2026-12-08).
 * 불러오기만 해서는 하나도 안 만들고, preloadSfx 는 자주 쓰는 것부터 하나씩 사이를 두고 만들어요 (효과음을 꺼 둔 사람은 안 만들어요).
 * 누르는 소리 18개는 홈에서 안 울려서 앱을 켤 때 안 만들고 라이브러리 · 학습 화면에 처음 들어갈 때 만들어요 (2026-12-09),
 * 당겨서 새로고침 소리 2개는 안 내서 만들지 않아요. 그 전에 울리는 소리는 그때(또는 warmSfx 로 그 화면이 뜰 때) 한 번만 만들어요.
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
import { applySfxOn, preloadSfx, setTapSoundZone, sfx, warmSfx } from '../feedback';

/** 소리 파일 44개 = 앱을 켤 때 24 + 누르는 소리 18 (라이브러리 · 학습 화면에 처음 들어갈 때) + 안 내는 새로고침 소리 2 */
const AT_LAUNCH = 25; // 지도 착지 차르르(twinkle) 더해서
const TAP_FILES = 18;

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

test('preloadSfx 는 하나씩 사이를 두고 만들고(누르는 소리 · 새로고침 소리는 빼고), 이미 만든 건 다시 만들지 않아요', () => {
  const before = made.length;
  preloadSfx();
  expect(made).toHaveLength(before); // 한꺼번에 만들지 않아요
  jest.advanceTimersByTime(0);
  expect(made).toHaveLength(before + 1);
  jest.advanceTimersByTime(60);
  expect(made).toHaveLength(before + 2);
  jest.advanceTimersByTime(10_000);
  // 결과 화면 점수 줄 · 축하 장면 소리도 다 미리 (처음 울릴 때 늦지 않게) · 앞에서 만든 세 개는 다시 안 만들어서 딱 25개
  expect(made).toHaveLength(AT_LAUNCH);
  preloadSfx();
  jest.advanceTimersByTime(10_000);
  expect(made).toHaveLength(AT_LAUNCH);
});

test('효과음을 꺼 둔 채 처음 들어가면 안 만들고, 켜는 순간(그 화면에 있으면) 만들어요', () => {
  const before = made.length;
  applySfxOn(false);
  setTapSoundZone(true);
  jest.advanceTimersByTime(10_000);
  expect(made).toHaveLength(before);
  applySfxOn(true);
  jest.advanceTimersByTime(10_000);
  expect(made).toHaveLength(before + TAP_FILES);
  setTapSoundZone(false);
});

test('누르는 소리는 한 번만 만들어요 (다시 들어가도 · 다시 켜도)', () => {
  const before = made.length;
  setTapSoundZone(false);
  setTapSoundZone(true);
  applySfxOn(true);
  jest.advanceTimersByTime(10_000);
  expect(made).toHaveLength(before);
});
