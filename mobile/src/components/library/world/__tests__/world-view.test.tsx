/**
 * 3D 지도 칸 (world-view · 리뷰 2026-12-09): 지도가 그려져 있을 때만 끌기 · 누르기 · 이름 알약을 받아요.
 * 안드로이드는 앱이 내려가면 그리기 판이 사라져서, 다시 붙여 그릴 때까지는 안 그려진 걸로 봐요 —
 * 돌아올 때 이 지도가 맨 앞이 아니면 다시 붙이기를 미뤄서, 전엔 그동안 그려진 걸로 남아 죽은 판 위에서 카드가 열리고 지도가 돌았어요.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Platform, StyleSheet, type AppStateStatus } from 'react-native';

import { askFocus, mapGlass } from '../map-glass';
import type { Host } from '../stage';
import type { WorldSC } from '../scenes';
import { WorldView } from '../world-view';

type FakeStage = Record<'focusNo' | 'tap' | 'drag' | 'release' | 'draw' | 'rebind' | 'hop', jest.Mock> & { host: Host };
const mockStages: FakeStage[] = [];
/** 이 화면이 보이는지 (퀘스트 화면이 위에 열리면 false) */
let mockFocused = true;
/** 그리기 판이 늦게 와요 (판을 붙여도 판을 넘기지 않아요 → world-view 가 판을 새로 만들어 다시) */
let mockGlHold = false;
/** 붙은 판마다 판 넘기기 (옛 판이 한 번 더 넘기는 경우를 흉내 내요) */
const mockCreates: ((gl: object) => void)[] = [];
// 지도 만들기 대신: 그리면(draw · rebind) 첫 프레임을 알려요 (host.onFrame → world-view 가 '그려졌어요')
jest.mock('../scenes', () => ({
  mountWorld: (host: Host) => {
    const frame = () => host.onFrame?.([], [], false);
    const s = {
      host,
      prepSteps: () => [],
      draw: jest.fn(frame),
      rebind: jest.fn(frame),
      focusNo: jest.fn(),
      tap: jest.fn(),
      drag: jest.fn(),
      release: jest.fn(),
      wake: jest.fn(),
      reset: jest.fn(),
      replay: jest.fn(),
      dispose: jest.fn(),
      park: jest.fn(),
      resume: jest.fn(() => 0),
      hop: jest.fn(() => 0),
      dive: jest.fn(),
    };
    mockStages.push(s);
    return s;
  },
}));
// 그리기 판: 붙으면 한 번 판을 넘겨요 (진짜 판처럼 — 판을 새로 만들면 key 가 바뀌어 다시 붙어요)
jest.mock('../safe-gl-view', () => {
  const { useEffect, useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    SafeGLView: ({ onContextCreate }: { onContextCreate: (gl: object) => void }) => {
      const made = useRef(onContextCreate);
      useEffect(() => {
        mockCreates.push(made.current);
        if (!mockGlHold) made.current({});
      }, []);
      return null;
    },
  };
});
/** true 면 사진 지도 (폰 · 웹 기본) — 아니면 개발용 3D (?map=3d) */
let mockPhoto = false;
/** 3D 지도(world-gl · three.js · scenes.js)를 불러왔나요 */
let mockGlLoaded = false;
jest.mock('../world-gl', () => {
  mockGlLoaded = true;
  return jest.requireActual('../world-gl');
});
jest.mock('../world-support', () => ({ canTryWorld3D: () => true, devCapture: () => false, devCaptureStatus: () => null, liteWorld: () => false, photoWorld: () => mockPhoto }));
jest.mock('../world-photo', () => {
  const { Text: RNText } = jest.requireActual<typeof import('react-native')>('react-native');
  return { WorldPhoto: () => <RNText testID="photo-map">photo</RNText>, hasPhotoMap: () => mockPhoto };
});
jest.mock('../world-flat', () => ({ WorldFlat: () => null }));
jest.mock('../focus-card', () => ({ FocusCard: () => null }));
jest.mock('../world-labels', () => ({ BOX: 240, HERE_H: 20, LabelBody: () => null }));
jest.mock('@/components/character/my-character', () => ({ MyCharacter: () => null }));
jest.mock('@/components/ui/start-burst', () => ({ diveInto: jest.fn() }));
jest.mock('@/lib/feedback', () => ({ haptic: jest.fn(), sfx: jest.fn(), warmSfx: jest.fn() }));
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: () => null, Path: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const sv = (v: unknown) => ({ value: v, set(n: unknown) { this.value = n; }, get() { return this.value; } });
  return {
    __esModule: true,
    default: { View },
    Easing: { out: () => () => 0, quad: () => 0, ease: () => 0 },
    useSharedValue: (v: unknown) => jest.requireActual<typeof import('react')>('react').useState(() => sv(v))[0],
    useAnimatedStyle: (f: () => object) => f(),
    useReducedMotion: () => true,
    withSequence: (...v: unknown[]) => v[v.length - 1],
    withSpring: (v: unknown) => v,
    withTiming: (v: unknown) => v,
  };
});

const SC = [['입국 심사', 'Immigration', 'cur']] as unknown as WorldSC;
let appState: ((s: AppStateStatus) => void) | null = null;
let now = 1_000;
beforeEach(() => {
  jest.useFakeTimers();
  mockPhoto = false;
  mockStages.length = 0;
  mockFocused = true;
  mockGlHold = false;
  mockCreates.length = 0;
  appState = null;
  mapGlass.set((s) => ({ ...s, ask: null }));
  jest.spyOn(Date, 'now').mockImplementation(() => (now += 10));
  // jest 의 AppState 대역은 currentState 가 함수예요 → 앱이 켜져 있는 것으로
  (AppState as { currentState: unknown }).currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, cb) => {
    appState = cb as (s: AppStateStatus) => void;
    return { remove: () => {} };
  });
});
const appStateWas = AppState.currentState;
afterEach(() => {
  (AppState as { currentState: unknown }).currentState = appStateWas;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const tick = (ms = 50) => act(async () => jest.advanceTimersByTime(ms));
/**
 * 지도 칸 크기를 주면 판이 붙고 지도를 만들어요 (만들기는 다음 차례 · 그리기는 그다음 프레임).
 * 테스트마다 지도 이름을 달리 해요 — 다 그린 지도는 닫힐 때 내려놓았다가(park) 같은 이름이 오면 붙이기만 해요
 */
type Hop = { from: number; to: number; at: number } | null;
async function mount(id: string) {
  // 그려졌어요 · 다시 안 그려진 걸로 (library-world 가 도는 표시를 켜고 꺼요)
  const drawnSpy = jest.fn();
  const view = (active: boolean, hop: Hop = null) => <WorldView id={id} sc={SC} onOpen={() => {}} visible active={active} hop={hop} onHop={() => {}} onDrawn={drawnSpy} onUndrawn={() => {}} />;
  const r = await render(view(true));
  await act(async () => fireEvent(screen.getByTestId('world-3d'), 'layout', { nativeEvent: { layout: { width: 390, height: 448 } } }));
  return { show: (active: boolean, hop: Hop = null) => r.rerender(view(active, hop)), ask: (no: number) => act(async () => askFocus(id, no)), drawnSpy };
}
/** 지도를 만들었지만 아직 첫 그림 전 (만들기는 화면이 한 번 그려진 뒤 · 첫 그림은 그다음 프레임) */
async function builtNotDrawn() {
  for (let k = 0; k < 64 && !mockStages.length; k++) await act(async () => jest.advanceTimersByTime(1));
}
/** 손가락으로 한 번 톡 (움직임 없이) */
const touch = { nativeEvent: { locationX: 120, locationY: 80, pageX: 120, pageY: 80, timestamp: 1 }, touchHistory: { numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: 1, touchBank: [{ touchActive: true, startPageX: 120, startPageY: 80, startTimeStamp: 1, currentPageX: 120, currentPageY: 80, currentTimeStamp: 1, previousPageX: 120, previousPageY: 80, previousTimeStamp: 1 }] } };
const tapMap = () =>
  act(async () => {
    const pan = screen.getByTestId('world-pan');
    fireEvent(pan, 'responderGrant', touch);
    fireEvent(pan, 'responderRelease', touch);
  });

it('찍어 둔 사진이 있는 맵은 사진 지도 — 3D 장면을 만들지 않아요', async () => {
  mockPhoto = true;
  await render(<WorldView id="travel" sc={SC} onOpen={() => {}} />);
  expect(screen.getByTestId('photo-map')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(2000));
  expect(mockStages).toHaveLength(0);
});

it('사진 지도만 쓰면 3D 지도 코드(three.js · 장면)를 불러오지도 않아요 — ?map=3d 일 때만', () => {
  jest.isolateModules(() => {
    mockGlLoaded = false;
    const { WorldView: View } = require('../world-view') as typeof import('../world-view');
    mockPhoto = true;
    View({ id: 'travel', sc: SC, onOpen: () => {} });
    expect(mockGlLoaded).toBe(false);
    mockPhoto = false;
    View({ id: 'travel', sc: SC, onOpen: () => {} });
    expect(mockGlLoaded).toBe(true);
  });
});

it('그려지기 전엔 누르기 · 알약을 받지 않고, 그려지면 기다리던 알약을 한 번 열어요', async () => {
  const { ask } = await mount('wv-first');
  await builtNotDrawn();
  const s = mockStages[0];
  expect(s).toBeDefined();
  expect(s.draw).not.toHaveBeenCalled();
  await tapMap();
  await ask(2);
  expect(s.tap).not.toHaveBeenCalled();
  expect(s.focusNo).not.toHaveBeenCalled();
  await tick();
  expect(s.draw).toHaveBeenCalled();
  expect(s.focusNo.mock.calls).toEqual([[2]]);
  await tapMap();
  expect(s.tap).toHaveBeenCalledWith(120, 80);
});

/** 끌기 (움직임 40px) */
const dragMap = () =>
  act(async () => {
    const pan = screen.getByTestId('world-pan');
    const at = (x: number) => ({ ...touch, nativeEvent: { ...touch.nativeEvent, pageX: x }, touchHistory: { ...touch.touchHistory, touchBank: [{ ...touch.touchHistory.touchBank[0], currentPageX: x, currentTimeStamp: 2, previousPageX: 120 }] } });
    fireEvent(pan, 'responderGrant', touch);
    fireEvent(pan, 'responderMove', at(160));
    fireEvent(pan, 'responderRelease', at(160));
  });
const labelsShown = () => StyleSheet.flatten(screen.getByTestId('world-labels').props.style).opacity !== 0;

it('안드로이드: 앱이 내려가도 이름표 · 팔로로는 그대로 (권한 창 · 공유 창 뒤 지도) · 맨 앞이 아닌 채 돌아오면 판을 다시 붙여 그릴 때까지 누르기 · 끌기 · 알약을 미뤄요', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const { show, ask } = await mount('wv-android-back');
  await tick();
  const s = mockStages[0];
  expect(s.draw).toHaveBeenCalled();
  await act(async () => appState?.('background'));
  expect(labelsShown()).toBe(true);
  // 돌아올 때 이 지도는 맨 앞이 아니에요 (다른 지도를 미리 만드는 중) → 판을 다시 붙이지 않아요 (사라진 판 그대로)
  await show(false);
  await act(async () => appState?.('active'));
  await tapMap();
  await dragMap();
  await ask(3);
  expect(s.tap).not.toHaveBeenCalled();
  expect(s.drag).not.toHaveBeenCalled();
  expect(s.focusNo).not.toHaveBeenCalled();
  await show(true);
  await tick();
  // 맨 앞이 되면 판을 새로 붙여(rebind) 그리고, 알약은 그 뒤에 한 번 — 전엔 다시 붙이기 전(죽은 판)에 열었어요
  expect(s.rebind).toHaveBeenCalledTimes(1);
  expect(s.focusNo.mock.calls).toEqual([[3]]);
  expect(s.focusNo.mock.invocationCallOrder[0]).toBeGreaterThan(s.rebind.mock.invocationCallOrder[0]);
  await tapMap();
  await dragMap();
  expect(s.tap).toHaveBeenCalledTimes(1);
  expect(s.drag).toHaveBeenCalled();
});

it('안드로이드: 만드는 중에 앱이 내려가고 맨 앞이 아닌 채 돌아와 그 사이 다 그려져도, 판을 다시 붙여 그리기 전엔 누르기 · 알약을 미뤄요', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const { show, ask } = await mount('wv-android-building');
  await builtNotDrawn();
  const s = mockStages[0];
  expect(s.draw).not.toHaveBeenCalled();
  await act(async () => appState?.('background'));
  await show(false);
  await act(async () => appState?.('active'));
  await tick();
  // 준비가 끝나 첫 그림을 그렸지만 판은 사라진 그대로예요
  expect(s.draw).toHaveBeenCalled();
  await tapMap();
  await ask(5);
  expect(s.tap).not.toHaveBeenCalled();
  expect(s.focusNo).not.toHaveBeenCalled();
  await show(true);
  await tick();
  expect(s.rebind).toHaveBeenCalledTimes(1);
  expect(s.focusNo.mock.calls).toEqual([[5]]);
  expect(s.focusNo.mock.invocationCallOrder[0]).toBeGreaterThan(s.rebind.mock.invocationCallOrder[0]);
});

it('안드로이드: 퀘스트 중에 앱이 내려갔다 돌아와 다음 장면 점프가 오면, 판을 다시 붙여 그린 뒤에 한 번 뛰어요 (판이 늦게 와도)', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const { show } = await mount('wv-android-hop');
  await tick();
  const s = mockStages[0];
  // 퀘스트 화면이 위에 열린 채 폰을 잠갔다 켜요 (지도는 안 보여서 판을 다시 붙이지 않아요)
  mockFocused = false;
  await show(true);
  await act(async () => appState?.('background'));
  await act(async () => appState?.('active'));
  // 퀘스트를 끝내고 돌아와요 → 다음 장면 점프 · 새 판은 늦게 와요
  mockGlHold = true;
  mockFocused = true;
  await show(true, { from: 1, to: 2, at: 77 });
  await tick(400);
  expect(s.rebind).not.toHaveBeenCalled();
  expect(s.hop).not.toHaveBeenCalled();
  // 판을 새로 만들어 다시 붙이면 (world-view 가 판을 기다리다 다시 만들어요) 그린 뒤에 한 번
  mockGlHold = false;
  for (let k = 0; k < 40; k++) await tick(50);
  expect(s.rebind).toHaveBeenCalledTimes(1);
  expect(s.hop).toHaveBeenCalledTimes(1);
  expect(s.hop.mock.invocationCallOrder[0]).toBeGreaterThan(s.rebind.mock.invocationCallOrder[0]);
});

it('안드로이드: 판을 다시 붙이는 그 순간 옛 판이 한 번 더 그려도(그려짐이 끊기지 않음) 점프 · 도는 표시 끄기를 다시 해요', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const { show, drawnSpy } = await mount('wv-android-race');
  await tick();
  const s = mockStages[0];
  expect(drawnSpy).toHaveBeenCalledTimes(1);
  await act(async () => appState?.('background'));
  // 점프가 왔지만 판이 사라져서 미뤄요
  await show(true, { from: 1, to: 2, at: 88 });
  await tick(400);
  expect(s.hop).not.toHaveBeenCalled();
  // 앱으로 돌아와 판을 다시 붙이는 그 순간, 새 판은 늦고 옛 판이 한 번 더 그려요 → drawn 끄기 · 켜기가 한 번에 묶여요
  mockGlHold = true;
  const old = mockCreates[mockCreates.length - 1];
  await act(async () => {
    appState?.('active');
    old({});
  });
  await tick(400);
  expect(s.rebind).toHaveBeenCalledTimes(1);
  expect(s.hop).toHaveBeenCalledTimes(1);
  expect(drawnSpy).toHaveBeenCalledTimes(2);
});
