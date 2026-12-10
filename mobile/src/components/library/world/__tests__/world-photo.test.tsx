/**
 * 사진 지도 (폰 상황 맵 · 2026-12-10): 사진이 뜨면 '그려졌어요' · 이름표 · 기둥을 누르면 그 정류장 카드 ·
 * 다가간 상태에서 다른 곳을 누르면 닫혀요 · 왼쪽 아래 알약 · 다음 장면 점프 뒤 그 장면을 열어요.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { askFocus, mapGlass } from '../map-glass';
import type { WorldSC } from '../scenes';
import { WorldPhoto, groundAt, hasPhotoMap } from '../world-photo';
import { Image } from 'expo-image';

import { sfx } from '@/lib/feedback';

const W = 390;
const H = 448;
/** 사진 하나 · 정류장 셋 (칸과 같은 비율이라 몫 × 칸 크기 = 화면 자리) */
jest.mock('../photo-maps', () => {
  const stop = (no: number, x: number) => ({
    no,
    world: [x * 10, 0],
    at: [x, 0.5],
    zoom: 100 + no,
    rider: { cur: [x + 0.05, 0.52], other: [x + 0.03, 0.52] },
    label: { cur: [x, 0.56], other: [x, 0.55] },
    sprite: Object.fromEntries(['done', 'cur', 'open', 'soon'].map((st) => [st, { img: 200 + no, box: [x - 0.04, 0.46, 0.08, 0.06] }])),
  });
  // 스터디 맵: 섬 그림은 열림 · 커밍순 둘 · 다가간 사진도 상태별
  const isle = (no: number, x: number) => ({ ...stop(no, x), zoom: { open: 300 + no, soon: 400 + no }, sprite: { open: { img: 500 + no, box: [x - 0.1, 0.4, 0.2, 0.2] }, soon: { img: 600 + no, box: [x - 0.1, 0.4, 0.2, 0.2] } } });
  return {
    PHOTO_ZOOM: 2.3,
    PHOTO_MAPS: {
      'test-map': { img: 1, aspect: 390 / 448, riderH: 0.08, up: 0.05, spot: [1.65, -0.8, 1.0, -0.55], stops: [stop(1, 0.2), stop(2, 0.5), stop(3, 0.8)] },
      // 웹: require 가 숫자 대신 {uri, width, height} 를 돌려줘요
      'test-web': { img: 1, aspect: 390 / 448, riderH: 0.08, up: 0.05, spot: [1.65, -0.8, 1.0, -0.55], stops: [1, 2, 3].map((no) => ({ ...stop(no, [0.2, 0.5, 0.8][no - 1]), zoom: { uri: `z${no}.webp`, width: 1050, height: 1332 } })) },
      'test-study-web': { img: 2, study: true, aspect: 390 / 448, riderH: 0.06, up: 0.05, spot: [0.75, 0.15, 0.75, 0.15], stops: [1, 2, 3].map((no) => ({ ...isle(no, [0.2, 0.5, 0.8][no - 1]), zoom: { open: { uri: `o${no}.webp` }, soon: { uri: `s${no}.webp` } } })) },
      'test-study': { img: 2, study: true, aspect: 390 / 448, riderH: 0.06, up: 0.05, spot: [0.75, 0.15, 0.75, 0.15], stops: [isle(1, 0.2), isle(2, 0.5), isle(3, 0.8)] },
    },
  };
});
// 사진: 붙으면 한 번 다 읽혔어요 (실제처럼 붙어 있는 동안 다시 알리지 않아요) · mockHoldLoad 에 든 그림은 읽힘을 붙잡아 두고 loads 로 나중에 알려요
let mockHoldLoad: string[] = [];
jest.mock('expo-image', () => {
  const { useEffect, useRef } = jest.requireActual<typeof import('react')>('react');
  const { View: RNView } = jest.requireActual<typeof import('react-native')>('react-native');
  // 그림마다 몇 번 새로 붙었는지 (다시 만들면 한 순간 비어 번쩍여요)
  const mounts: Record<string, number> = {};
  const loads: Record<string, () => void> = {};
  const Image = ({ source, onLoad }: { source: number | { uri: string }; onLoad?: () => void }) => {
    const key = typeof source === 'object' ? source.uri : String(source);
    const latest = useRef(onLoad);
    latest.current = onLoad;
    useEffect(() => {
      mounts[key] = (mounts[key] ?? 0) + 1;
      loads[key] = () => latest.current?.();
      if (!mockHoldLoad.includes(key)) latest.current?.();
    }, [key]);
    return <RNView testID={`img-${key}`} />;
  };
  return { Image: Object.assign(Image, { prefetch: jest.fn(() => Promise.resolve(true)), mounts, loads }) };
});
jest.mock('../world-overlays', () => {
  const { Text: RNText } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    HOP_WAIT_MS: 250,
    LAND_POST_MS: 220,
    LAND_HOLD_MS: 330,
    WorldLabel: ({ spec }: { spec: { text?: string; title?: string } }) => <RNText testID="label">{spec.text ?? spec.title}</RNText>,
    RiderView: ({ rider }: { rider: { value: number[] } }) => <RNText testID="rider">{rider.value.length ? 'on' : 'off'}</RNText>,
    BLINK_MS: 700,
    StarBlink: () => <RNText testID="blink">blink</RNText>,
  };
});
jest.mock('../focus-card', () => {
  const { Text: RNText } = jest.requireActual<typeof import('react-native')>('react-native');
  return { FocusCard: ({ info }: { info: { n: string; k?: string; goT?: string } | null }) => (info ? <RNText testID="card">{[info.n, info.k, info.goT].filter(Boolean).join(' · ')}</RNText> : null) };
});
const mockDive = jest.fn((cb: () => void) => cb());
/** true 면 크림색으로 들어가기를 붙잡아 둬요 (그사이 지도가 사라지는 경우) */
let mockHoldDive: (() => void) | null = null;
jest.mock('@/components/ui/start-burst', () => ({ diveInto: (cb: () => void) => (mockHoldDive === null ? mockDive(cb) : (mockHoldDive = cb)) }));
jest.mock('@/lib/feedback', () => ({ haptic: jest.fn(), sfx: jest.fn(), warmSfx: jest.fn() }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (f: (...a: unknown[]) => void, ...a: unknown[]) => f(...a) }));
let mockStill = true;
jest.mock('react-native-reanimated', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View: RNView } = jest.requireActual<typeof import('react-native')>('react-native');
  const sv = (v: unknown) => ({ value: v, set(n: unknown) { this.value = n; }, get() { return this.value; } });
  return {
    __esModule: true,
    default: { View: RNView },
    Easing: { out: () => () => 0, quad: () => 0, cubic: () => 0, linear: () => 0 },
    cancelAnimation: () => {},
    useSharedValue: (v: unknown) => React.useState(() => sv(v))[0],
    useDerivedValue: (f: () => unknown) => ({ get value() { return f(); }, get: () => f() }),
    useAnimatedStyle: (f: () => object) => f(),
    useAnimatedReaction: (read: () => unknown, then: (v: unknown, p: unknown) => void) => {
      const last = React.useRef<unknown>(undefined);
      const v = read();
      React.useEffect(() => {
        if (v !== last.current) then(v, last.current);
        last.current = v;
      });
    },
    useReducedMotion: () => mockStill,
    withDelay: (_: number, v: unknown) => v,
    withRepeat: (v: unknown) => v,
    withSequence: (...v: unknown[]) => v[v.length - 1],
    withSpring: (v: unknown) => v,
    withTiming: (v: unknown) => v,
  };
});

const SC = [
  ['공항 체크인', 'plane', 'done'],
  ['입국 심사', 'pass', 'cur'],
  ['택시 타기', 'taxi', 'open'],
] as unknown as WorldSC;

let now = 1_000;
beforeEach(() => {
  jest.useFakeTimers();
  mockStill = true;
  mockHoldLoad = [];
  mockDive.mockClear();
  mockHoldDive = null;
  mapGlass.set((s) => ({ ...s, ask: null }));
  jest.spyOn(Date, 'now').mockImplementation(() => (now += 10));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

type Hop = { from: number; to: number; at: number } | null;
async function mount(id = 'test-map') {
  const onDrawn = jest.fn();
  const onOpen = jest.fn();
  const onHop = jest.fn();
  const view = (hop: Hop = null) => <WorldPhoto id={id} sc={SC} onOpen={onOpen} visible active hop={hop} onHop={onHop} onDrawn={onDrawn} />;
  const r = await render(view());
  const layout = (width: number, height: number) => act(async () => fireEvent(screen.getByTestId('world-photo'), 'layout', { nativeEvent: { layout: { width, height } } }));
  await layout(W, H);
  return { onDrawn, onOpen, onHop, layout, unmount: () => act(async () => r.unmount()), show: (hop: Hop) => act(async () => r.rerender(view(hop))) };
}
/** 칸 안 (x, y) 를 손가락으로 한 번 톡 */
const tapAt = (x: number, y: number) =>
  act(async () => {
    const pad = screen.getByTestId('world-photo-tap');
    const e = { nativeEvent: { locationX: x, locationY: y } };
    fireEvent(pad, 'responderGrant', e);
    fireEvent(pad, 'responderRelease', e);
  });

it('찍어 둔 맵만 사진 지도예요', () => {
  expect(hasPhotoMap('test-map')).toBe(true);
  expect(hasPhotoMap('study2')).toBe(false);
});

it('사진이 뜨면 그려졌다고 알리고, 정류장마다 이름표 · 기둥 그림 · 팔로로가 있어요', async () => {
  const { onDrawn } = await mount();
  expect(onDrawn).toHaveBeenCalledTimes(1);
  expect(screen.getAllByTestId('label').map((l) => l.props.children)).toEqual(['공항 체크인', '입국 심사', '택시 타기']);
  for (const no of [1, 2, 3]) expect(screen.getByTestId(`img-${200 + no}`)).toBeTruthy();
  expect(screen.getByTestId('rider').props.children).toBe('on');
});

it('이름표를 누르면 그 정류장 카드 · 또렷한 사진, 다가간 채 빈 곳을 누르면 닫혀요', async () => {
  await mount();
  // 3번 이름표 (번호 동그라미 · 점 바로 아래)
  await tapAt(0.8 * W, 0.55 * H + 8);
  expect(screen.getByTestId('card').props.children).toBe('택시 타기');
  expect(screen.getByTestId('img-103')).toBeTruthy();
  await tapAt(20, 20);
  expect(screen.queryByTestId('card')).toBeNull();
  expect(screen.queryByTestId('img-103')).toBeNull();
});

it('조금이라도 끌었으면(스크롤) 누르기가 아니에요', async () => {
  await mount();
  await act(async () => {
    const pad = screen.getByTestId('world-photo-tap');
    fireEvent(pad, 'responderGrant', { nativeEvent: { locationX: 0.8 * W, locationY: 0.55 * H + 8 } });
    fireEvent(pad, 'responderRelease', { nativeEvent: { locationX: 0.8 * W, locationY: 0.55 * H + 40 } });
  });
  expect(screen.queryByTestId('card')).toBeNull();
});

it('왼쪽 아래 알약을 누르면 그 정류장 카드가 한 번 열려요', async () => {
  await mount();
  await act(async () => askFocus('test-map', 2));
  expect(screen.getByTestId('card').props.children).toBe('입국 심사');
});

it('다음 장면 점프: 착지 터짐 뒤 그 정류장 안으로 들어가 장면을 열어요', async () => {
  mockStill = false;
  const { onHop, show } = await mount();
  await show({ from: 2, to: 3, at: 1 });
  expect(onHop).not.toHaveBeenCalled();
  // 착지 반짝(누를 때와 같은 머리 뒤 반짝)이 한 번 떠요 — 0.55초만 보여서 조금씩 넘기며 봐요
  let sawBlink = false;
  let goneAfter = false;
  for (let ms = 0; ms < 250 + 2000; ms += 50) {
    await act(async () => jest.advanceTimersByTime(50));
    if (screen.queryByTestId('blink')) sawBlink = true;
    else if (sawBlink) goneAfter = true;
  }
  expect(sawBlink).toBe(true);
  expect(goneAfter).toBe(true); // 0.55초 뒤 사라져요 (남아 있으면 팔로로를 따라 다녀요)
  expect(mockDive).toHaveBeenCalledTimes(1);
  expect(onHop).toHaveBeenCalledWith(3);
  // 같은 점프(at 같음)는 다시 뛰지 않아요
  await show({ from: 2, to: 3, at: 1 });
  await act(async () => jest.advanceTimersByTime(3000));
  expect(onHop).toHaveBeenCalledTimes(1);
});

it('움직임 줄이기면 점프 없이 바로 장면을 열어요', async () => {
  const { onHop, show } = await mount();
  await show({ from: 2, to: 3, at: 2 });
  await act(async () => jest.advanceTimersByTime(260));
  expect(onHop).toHaveBeenCalledWith(3);
  expect(screen.queryByTestId('blink')).toBeNull();
});

it('다가간 채 다른 정류장으로 바로 옮기면 또렷한 사진도 그 정류장 것으로 바뀌어요', async () => {
  await mount();
  await tapAt(0.8 * W, 0.55 * H + 8);
  expect(screen.getByTestId('img-103')).toBeTruthy();
  await act(async () => askFocus('test-map', 1));
  await act(async () => jest.advanceTimersByTime(800));
  expect(screen.getByTestId('card').props.children).toBe('공항 체크인');
  expect(screen.getByTestId('img-101')).toBeTruthy();
  expect(screen.queryByTestId('img-103')).toBeNull();
});

it('칸 크기가 바뀌면 새 크기로 다시 그려 누르기 자리도 맞아요 (웹 창 · 화면 분할)', async () => {
  const { layout } = await mount();
  await layout(W * 2, H * 2);
  await tapAt(0.8 * W * 2, 0.55 * H * 2 + 8);
  expect(screen.getByTestId('card').props.children).toBe('택시 타기');
});

it('크림색으로 들어가는 사이 지도가 사라지면 장면을 열지 않아요', async () => {
  mockStill = false;
  mockHoldDive = () => {};
  const { onHop, show, unmount } = await mount();
  await show({ from: 2, to: 3, at: 7 });
  await act(async () => jest.advanceTimersByTime(250 + 2000));
  const enter = mockHoldDive;
  await unmount();
  enter?.();
  expect(onHop).not.toHaveBeenCalled();
});

it('늦어서 화면이 점프를 거두고 장면을 먼저 열었으면, 뒤늦게 들어가기가 끝나도 장면을 또 열지 않아요', async () => {
  mockStill = false;
  mockHoldDive = () => {};
  const { onHop, show } = await mount();
  await show({ from: 2, to: 3, at: 8 });
  await act(async () => jest.advanceTimersByTime(250 + 2000));
  const enter = mockHoldDive;
  await show(null);
  await act(async () => enter?.());
  expect(onHop).not.toHaveBeenCalled();
});

it('정류장을 눌러 뛰어 내려앉으면 별이 잠깐 반짝하고 사라져요 (움직임 줄이기면 없음)', async () => {
  mockStill = false;
  await mount();
  await tapAt(0.8 * W, 0.55 * H + 8);
  expect(screen.queryByTestId('blink')).toBeNull(); // 아직 날아가는 중
  // 2 → 3 점프는 1.1초 · 내려앉는 순간(끝 - 0.22초)에 반짝 · 0.7초 뒤 사라져요
  await act(async () => jest.advanceTimersByTime(900));
  expect(screen.getByTestId('blink')).toBeTruthy();
  expect(jest.mocked(sfx)).toHaveBeenCalledWith('twinkle'); // 별이 터지며 '차르르'
  await act(async () => jest.advanceTimersByTime(900));
  expect(screen.queryByTestId('blink')).toBeNull();
});

it('다음 장면 점프가 내려앉기 전에 다른 곳을 누르면 반짝이 아예 안 떠요', async () => {
  mockStill = false;
  const { show } = await mount();
  await show({ from: 2, to: 3, at: 3 });
  await act(async () => jest.advanceTimersByTime(400)); // 뛰는 중 (내려앉기 전)
  expect(screen.queryByTestId('blink')).toBeNull();
  await tapAt(0.2 * W, 0.3 * H);
  for (let ms = 0; ms < 2000; ms += 50) {
    await act(async () => jest.advanceTimersByTime(50));
    expect(screen.queryByTestId('blink')).toBeNull();
  }
});

it('다음 장면 점프의 반짝이 떠 있을 때 다른 곳을 누르면 바로 사라져요', async () => {
  mockStill = false;
  const { show } = await mount();
  await show({ from: 2, to: 3, at: 2 });
  for (let ms = 0; ms < 250 + 2000 && !screen.queryByTestId('blink'); ms += 50) {
    await act(async () => jest.advanceTimersByTime(50));
  }
  expect(screen.getByTestId('blink')).toBeTruthy();
  await tapAt(0.2 * W, 0.3 * H);
  expect(screen.queryByTestId('blink')).toBeNull();
});

it('반짝이 떠 있을 때 다른 곳을 누르면 앞 반짝은 바로 사라져요', async () => {
  mockStill = false;
  await mount();
  await tapAt(0.8 * W, 0.55 * H + 8);
  await act(async () => jest.advanceTimersByTime(900));
  expect(screen.getByTestId('blink')).toBeTruthy();
  await tapAt(0.2 * W, 0.3 * H);
  expect(screen.queryByTestId('blink')).toBeNull();
});

it('웹(require 가 {uri} 객체)에서도 다가가면 또렷한 사진이 떠요', async () => {
  await mount('test-web');
  await tapAt(0.8 * W, 0.55 * H + 8);
  expect(screen.getByTestId('img-z3.webp')).toBeTruthy();
});

it('움직임 줄이기면 착지 반짝이 없어요', async () => {
  await mount();
  await tapAt(0.8 * W, 0.55 * H + 8);
  await act(async () => jest.advanceTimersByTime(1500));
  expect(screen.queryByTestId('blink')).toBeNull();
});

describe('점프 중 발 자리 (groundAt)', () => {
  const J = [0.1, 0.5, 0.2, 30];
  it('웅크릴 때는 출발점 · 날 때는 둘 사이 · 끝나면 도착점', () => {
    expect(groundAt([0, 0], [100, 50], J, 0.05)).toEqual([0, 0]);
    const mid = groundAt([0, 0], [100, 50], J, 0.35);
    expect(mid[0]).toBeCloseTo(50);
    expect(mid[1]).toBeCloseTo(25);
    expect(groundAt([0, 0], [100, 50], J, 0.7)).toEqual([100, 50]);
    expect(groundAt([0, 0], [100, 50], J, 5)).toEqual([100, 50]);
  });
});

describe('스터디 맵 (섬)', () => {
  const STUDY = Object.assign(
    [
      ['Lv.0 HELLO', '3/20과', 'open'],
      ['Lv.1 EVERYDAY', '0/20과', 'cur'],
      ['Lv.2 REAL', '', 'soon'],
    ],
    { sel: 0 },
  ) as unknown as WorldSC;
  async function mountStudy(id = 'test-study') {
    const r = await render(<WorldPhoto id={id} sc={STUDY} onOpen={() => {}} visible active />);
    await act(async () => fireEvent(screen.getByTestId('world-photo'), 'layout', { nativeEvent: { layout: { width: W, height: H } } }));
    // 다시 그리기 (가짜 움직임 값은 그릴 때 읽어요)
    return () => act(async () => r.rerender(<WorldPhoto id={id} sc={STUDY} onOpen={() => {}} visible active />));
  }
  /** 그림(testID img-…)을 감싼 칸들 중 투명도를 가진 가장 가까운 칸의 투명도 */
  const opacityOf = (id: string) => {
    let n = screen.getByTestId(id).parent;
    for (; n; n = n.parent) {
      const o = (StyleSheet.flatten(n.props.style) as { opacity?: number } | undefined)?.opacity;
      if (o !== undefined) return o;
    }
    return 1;
  };
  const loads = () => (Image as unknown as { loads: Record<string, () => void> }).loads;

  it('움직임 줄이기: 다가간 섬을 알약으로 다시 불러도 또렷한 사진이 그대로 보여요', async () => {
    const redraw = await mountStudy();
    await act(async () => askFocus('test-study', 3));
    await redraw();
    expect(opacityOf('img-403')).toBeGreaterThan(0);
    await act(async () => askFocus('test-study', 3));
    await redraw();
    expect(opacityOf('img-403')).toBeGreaterThan(0);
    // 섬 그림은 또렷한 사진 아래로 걷혀요
    expect(opacityOf('img-603')).toBe(0);
  });

  it('움직임이 있어도: 앞 섬 사진을 걷고 새 섬으로 바꾼 뒤 늦게 온 앞 사진 읽힘은 버려요', async () => {
    mockStill = false;
    mockHoldLoad = ['301', '403'];
    const redraw = await mountStudy();
    await act(async () => askFocus('test-study', 1));
    await act(async () => jest.advanceTimersByTime(1000));
    await act(async () => askFocus('test-study', 3));
    // 앞 사진을 0.18초 동안 걷은 뒤 새 섬 사진으로 바꿔요
    await act(async () => jest.advanceTimersByTime(400));
    expect(screen.getByTestId('img-403')).toBeTruthy();
    await act(async () => loads()['301']?.());
    await redraw();
    expect(opacityOf('img-603')).toBe(1);
    await act(async () => loads()['403']());
    await act(async () => jest.advanceTimersByTime(1000));
    await redraw();
    expect(opacityOf('img-603')).toBe(0);
  });

  it('또렷한 사진이 다 읽히기 전에는 섬 그림을 걷지 않아요 · 늦게 온 앞 사진의 읽힘은 버려요 (번쩍)', async () => {
    mockHoldLoad = ['301', '403']; // 다가간 사진만 늦게
    const redraw = await mountStudy();
    await act(async () => askFocus('test-study', 1));
    await act(async () => askFocus('test-study', 3));
    await redraw();
    expect(opacityOf('img-403')).toBe(0);
    expect(opacityOf('img-603')).toBe(1);
    // 1번 섬 사진이 늦게 읽혔다고 알려도 3번 섬은 그대로
    await act(async () => loads()['301']?.());
    await redraw();
    expect(opacityOf('img-603')).toBe(1);
    await act(async () => loads()['403']());
    await redraw();
    expect(opacityOf('img-403')).toBeGreaterThan(0);
    expect(opacityOf('img-603')).toBe(0);
  });

  it('웹: 지도가 뜨면 다가간 사진을 미리 받아 둬요 (처음 누를 때 늦지 않게)', async () => {
    const prefetch = jest.mocked(Image.prefetch);
    prefetch.mockClear();
    await mountStudy('test-study-web');
    expect(prefetch).toHaveBeenCalledWith(['o1.webp', 's1.webp', 'o2.webp', 's2.webp', 'o3.webp', 's3.webp']);
  });

  it('웹(require 가 {uri} 객체)에서도 섬에 다가가면 그 섬 상태대로 또렷한 사진', async () => {
    await mountStudy('test-study-web');
    await tapAt(0.8 * W, 0.55 * H + 8);
    expect(screen.getByTestId('img-s3.webp')).toBeTruthy(); // 3번 섬은 커밍순
  });

  it('섬마다 레벨 이름표 · 상태 그림 (커밍순 섬은 커밍순 그림)', async () => {
    await mountStudy();
    expect(screen.getAllByTestId('label').map((l) => l.props.children)).toEqual(['Lv.0 HELLO', 'Lv.1 EVERYDAY', 'Lv.2 REAL']);
    expect(screen.getByTestId('img-501')).toBeTruthy();
    expect(screen.getByTestId('img-502')).toBeTruthy();
    expect(screen.getByTestId('img-603')).toBeTruthy();
    expect(screen.getByTestId('rider').props.children).toBe('on');
  });

  it('섬을 누르고 물러나도 섬 그림은 다시 만들지 않아요 (다시 만들면 한 순간 비어 번쩍였어요)', async () => {
    const mounts = (Image as unknown as { mounts: Record<string, number> }).mounts;
    await mountStudy();
    const before = mounts['603'];
    await tapAt(0.8 * W, 0.55 * H + 8);
    expect(screen.getByTestId('img-403')).toBeTruthy();
    await tapAt(20, 20);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByTestId('img-403')).toBeNull();
    expect(mounts['603']).toBe(before);
  });

  it('섬을 누르면 진도 · 교재 보기 카드, 다가간 사진은 그 섬 상태대로', async () => {
    await mountStudy();
    await tapAt(0.8 * W, 0.55 * H + 8);
    expect(screen.getByTestId('card').props.children).toBe('Lv.2 REAL · 교재 보기');
    expect(screen.getByTestId('img-403')).toBeTruthy();
    // 다가간 채로는 화면 자리가 달라요 — 빈 곳을 눌러 돌아온 뒤에
    await tapAt(20, 20);
    expect(screen.queryByTestId('card')).toBeNull();
    await tapAt(0.2 * W, 0.55 * H + 8);
    expect(screen.getByTestId('card').props.children).toBe('Lv.0 HELLO · 3/20과 · 교재 보기');
    expect(screen.getByTestId('img-301')).toBeTruthy();
  });
});
