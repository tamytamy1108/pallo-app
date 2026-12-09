/**
 * 회차 완료 장면 그림(scene-*.tsx)은 그 장면을 띄울 때 그것만 불러요 (celebrate/session-scene).
 * 예전엔 앱을 켤 때 여섯 장면을 다 불러와서 첫 화면이 늦었어요 (2026-12-09). 고르는 장면 · 글자 색은 그대로예요.
 * 글자 색은 하늘 그림을 부르지 않고 작은 파일(sky-night)의 밤 기준 0.72 를 그대로 써요.
 */
const mockLoaded: string[] = [];

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'View' },
  Easing: { out: () => () => 0, cubic: () => 0 },
  useAnimatedStyle: jest.fn(),
  useReducedMotion: jest.fn(),
  useSharedValue: jest.fn(),
  withDelay: jest.fn(),
  withTiming: jest.fn(),
}));
jest.mock('../kit', () => ({ preloadSceneHeroes: jest.fn() }));
jest.mock('../scene-sky', () => {
  mockLoaded.push('sky');
  return { SkyScene: () => null };
});
jest.mock('../scene-balloon', () => {
  mockLoaded.push('balloon');
  return { BalloonScene: () => null };
});
jest.mock('../scene-wheel', () => {
  mockLoaded.push('wheel');
  return { WheelScene: () => null };
});
jest.mock('../scene-coaster', () => {
  mockLoaded.push('coaster');
  return { CoasterScene: () => null };
});
jest.mock('../scene-space', () => {
  mockLoaded.push('space');
  return { SpaceScene: () => null };
});
jest.mock('../scene-plane', () => {
  mockLoaded.push('plane');
  return { PlaneScene: () => null };
});

/** 시험마다 새로 불러요 (한 시험이 불러 둔 것이 다음 시험에 남지 않게) */
function load() {
  let s!: typeof import('../session-scene');
  jest.isolateModules(() => {
    s = require('../session-scene') as typeof import('../session-scene');
  });
  return s;
}

beforeEach(() => {
  mockLoaded.length = 0;
});

it('불러와도 장면 그림은 아직 안 읽어요 · 레벨별 장면 고르기는 그대로', () => {
  const s = load();
  expect(mockLoaded).toEqual([]);
  expect(s.sessionKindOf(1, false)).toBe('balloon');
  expect(s.sessionKindOf(undefined, true)).toBe('plane');
  expect(mockLoaded).toEqual([]);
});

it('글자 색은 장면 그림 없이 정해요 — 하늘은 진도 0.72 부터 밤 (예전과 같은 기준)', () => {
  const s = load();
  expect(s.sessionLookOf('sky', 0.71).dark).toBe(false);
  expect(s.sessionLookOf('sky', 0.72).dark).toBe(true);
  expect(s.sessionLookOf('coaster', 0.8).dark).toBe(true);
  expect(s.sessionLookOf('balloon', 0.9).dark).toBe(false);
  expect(mockLoaded).toEqual([]);
});
