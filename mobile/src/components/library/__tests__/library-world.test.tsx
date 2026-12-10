import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { LibraryWorld, type LibWorld } from '@/components/library/library-world';
import type { WorldCtl } from '@/components/library/world/world-view';

// 3D 지도 대신: 그렸는지 · 다시 돌았는지를 테스트가 다뤄요
type Fake = { id: string; active: boolean; drawn: boolean; gone: boolean; replays: number[]; draw: () => void };
const fakes: Fake[] = [];
jest.mock('@/components/library/world/world-view', () => {
  const { useEffect, useRef } = jest.requireActual<typeof import('react')>('react');
  return {
    WorldView: ({ id, active = true, onDrawn, ctlRef }: { id: string; active?: boolean; onDrawn?: () => void; ctlRef?: { current: WorldCtl | null } }) => {
      const me = useRef<Fake | null>(null);
      if (!me.current) {
        me.current = { id, active, drawn: false, gone: false, replays: [], draw: () => {} };
        fakes.push(me.current);
      }
      me.current.active = active;
      useEffect(() => {
        const f = me.current!;
        f.draw = () => {
          f.drawn = true;
          onDrawn?.();
        };
        if (ctlRef) ctlRef.current = { ready: () => f.drawn, replay: (d) => f.replays.push(d) };
      });
      // 치워졌는지 (보이던 지도가 사라지면 빈 판이 보여요)
      useEffect(
        () => () => {
          me.current!.gone = true;
        },
        [],
      );
      return null;
    },
  };
});
// 움직임은 바로 끝 값으로 (테스트는 언제 무엇을 하는지만 봐요)
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const sv = (v: unknown) => ({ value: v, set(n: unknown) { this.value = n; }, get() { return this.value; } });
  return {
    __esModule: true,
    default: { View },
    Easing: { out: () => () => 0, ease: () => 0 },
    useSharedValue: (v: unknown) => jest.requireActual<typeof import('react')>('react').useState(() => sv(v))[0],
    useAnimatedStyle: (f: () => object) => f(),
    useReducedMotion: () => false,
    withTiming: (v: unknown) => v,
    withDelay: (_: number, v: unknown) => v,
  };
});
let mockLite = false;
let mockWeb = true;
jest.mock('@/components/library/world/world-support', () => ({ liteWorld: () => mockLite, warmAllInBackground: () => mockWeb }));
// 배경 음악은 lib/__tests__/bgm 이 봐요
const mockBgm = jest.fn();
jest.mock('@/lib/bgm', () => ({ playMapBgm: (id: string | null) => mockBgm(id) }));
// 지도 칸은 라이브러리 화면 안에서만 미리 만들어요 (테스트엔 길 안내가 없어서 늘 보고 있는 것으로)
/** 라이브러리 화면이 보이는지 (다른 탭 · 퀘스트 화면이 위에 열리면 false) */
let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@/components/ui/raised', () => ({ Raised: ({ children }: { children: ReactNode }) => children }));
// 왼쪽 아래 퀘스트 이름 알약이 누르는 버튼이 됐어요 (2026-12-07) — 소리 · 진동 없이 children 만
jest.mock('@/components/ui/pressable', () => ({ Pressable: ({ children }: { children: ReactNode }) => children }));
// 지금 퀘스트 이름표 (왼쪽 아래) 글자 — 글꼴 불러오기 없이
jest.mock('@/components/ui/text', () => ({ PText: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));
// 새 지도를 기다리는 동안 회색 칸 (2026-12-10 · 전엔 도는 표시) — 보이는지만 봐요
jest.mock('@/components/ui/skeleton', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SkeletonGroup: ({ testID }: { testID?: string }) => createElement(View, { testID }), Bone: () => null };
});

const W = (slot: string, order: number): LibWorld => ({ slot, id: slot, sc: [['a', 'b', 'open']], order });
const study = W('study', -1);
const travel = W('travel', 0);
const biz = W('biz', 1);
const cafe = W('cafe', 2);
const of = (id: string) => fakes.filter((f) => f.id === id);
const tick = (ms: number) => act(async () => {
  jest.advanceTimersByTime(ms);
});
const draw = (id: string) => act(async () => of(id).at(-1)!.draw());

beforeEach(() => {
  mockFocused = true;
  fakes.length = 0;
  mockLite = false;
  mockWeb = true;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe('라이브러리 지도 바꾸기', () => {
  it('보고 있는 동안(웹)은 지금 지도가 그려진 뒤 다음에 누를 것 같은 한 장만 미리 만들어요', async () => {
    await render(<LibraryWorld world={study} warm={[travel, biz]} onOpen={() => {}} />);
    expect(fakes.map((f) => f.id)).toEqual(['study']);
    await draw('study');
    await tick(1000);
    expect(fakes.map((f) => f.id)).toEqual(['study', 'travel']);
    expect(of('travel')[0].active).toBe(false);
    await draw('travel');
    await tick(5000);
    // 나머지(biz)는 줄줄이 만들지 않아요 — 1초마다 지도가 멈칫했어요 (2026-12-03)
    expect(fakes.map((f) => f.id)).toEqual(['study', 'travel']);
  });

  it('다른 지도를 만드는 동안만 보이는 지도를 멈추고, 그 사이에는 움직여요', async () => {
    await render(<LibraryWorld world={study} warm={[travel, biz]} onOpen={() => {}} />);
    expect(of('study')[0].active).toBe(true); // 만드는 중 (아직 그리기 전)
    await draw('study');
    await tick(1000);
    expect(of('study')[0].active).toBe(false); // travel 을 만드는 중
    await draw('travel');
    expect(of('study')[0].active).toBe(true); // 다 만들면 다시 움직여요
    expect(of('travel')[0].active).toBe(false);
  });

  it('미리 만든 지도로 바꾸면 새로 만들지 않고 바로 돌며 들어와요', async () => {
    const r = await render(<LibraryWorld world={study} warm={[travel]} onOpen={() => {}} />);
    await draw('study');
    await tick(1000);
    await draw('travel');
    await r.rerender(<LibraryWorld world={travel} warm={[study]} onOpen={() => {}} />);
    expect(of('travel')).toHaveLength(1);
    expect(of('travel')[0].active).toBe(true);
    expect(of('travel')[0].replays).toEqual([1]); // 스터디 맵(-1) → 상황 맵(0): 시계 방향
    expect(of('study')[0].active).toBe(false); // 새 지도가 돌며 들어오는 동안 앞 지도는 그리기를 멈춰요
    await tick(400);
    expect(of('study')).toHaveLength(1); // 앞 지도는 숨겨 두기만 (다시 돌아가면 바로)
  });

  it('폰은 지도가 화면에 보이는 동안 미리 만들지 않고, 지도가 화면 밖으로 가면 만들어요 (보는 지도가 멈칫거리지 않게)', async () => {
    mockWeb = false;
    const r = await render(<LibraryWorld world={study} warm={[travel]} onOpen={() => {}} visible />);
    await draw('study');
    await tick(5000);
    expect(fakes.map((f) => f.id)).toEqual(['study']);
    expect(of('study')[0].active).toBe(true);
    await r.rerender(<LibraryWorld world={study} warm={[travel]} onOpen={() => {}} visible={false} />);
    await tick(3000);
    expect(fakes.map((f) => f.id)).toEqual(['study', 'travel']);
  });

  it('메모리가 적은 폰도 보고 있는 동안은 다음에 갈 지도 한 장만 미리 만들어요', async () => {
    mockLite = true;
    await render(<LibraryWorld world={study} warm={[travel, biz, cafe]} onOpen={() => {}} />);
    await draw('study');
    await tick(1000);
    await draw('travel');
    await tick(1000);
    await tick(3000);
    expect(fakes.map((f) => f.id)).toEqual(['study', 'travel']); // 가벼운 폰도 보고 있는 동안은 한 장만
  });

  it('왼쪽 맵으로 가면 반대로 돌아요', async () => {
    const r = await render(<LibraryWorld world={biz} warm={[travel]} onOpen={() => {}} />);
    await draw('biz');
    await tick(1000);
    await draw('travel');
    await r.rerender(<LibraryWorld world={travel} warm={[biz]} onOpen={() => {}} />);
    expect(of('travel')[0].replays).toEqual([-1]);
  });

  it('아직 안 만든 지도: 늦게 그려져도 사진판 없이 앞 지도에 도는 표시를 띄워 기다렸다가 돌며 들어와요', async () => {
    const r = await render(<LibraryWorld world={travel} onOpen={() => {}} />);
    expect(r.queryByTestId('map-wait')).not.toBeNull(); // 처음 지도도 그려질 때까지 도는 표시
    await draw('travel');
    expect(r.queryByTestId('map-wait')).toBeNull();
    await r.rerender(<LibraryWorld world={biz} onOpen={() => {}} />);
    expect(of('biz')).toHaveLength(0); // 탭 · 칩이 먼저 바뀌어 보이게, 새 지도는 두 프레임 뒤에 만들어요
    await tick(50);
    expect(of('biz')[0].replays).toEqual([]);
    await draw('biz');
    expect(of('biz')[0].replays).toEqual([1]); // 그려지자마자 맵 누를 때처럼 돌며 들어와요

    await r.rerender(<LibraryWorld world={cafe} onOpen={() => {}} />);
    await tick(50);
    await tick(5000); // 오래 걸려도
    expect(r.queryByTestId('map-wait')).not.toBeNull(); // 앞 지도 위에 도는 표시로 기다려요 (사진판이 뜨지 않아요)
    expect(of('cafe')[0].replays).toEqual([]);
    await draw('cafe');
    expect(of('cafe')[0].replays).toEqual([1]); // 그려지는 순간 돌며 들어와요
    expect(r.queryByTestId('map-wait')).toBeNull();
  });

  it('맵을 바꿨을 때 새 지도가 금방 뜨면 회색 칸 없이 앞 지도 · 알약이 그대로 (깜빡임 없음)', async () => {
    const r = await render(<LibraryWorld world={travel} onOpen={() => {}} />);
    await draw('travel');
    await r.rerender(<LibraryWorld world={biz} onOpen={() => {}} />);
    await tick(50);
    expect(r.queryByTestId('map-wait')).toBeNull();
    await draw('biz');
    expect(r.queryByTestId('map-wait')).toBeNull();
    await tick(1000);
    expect(r.queryByTestId('map-wait')).toBeNull();
  });

  it('늦던 맵에서 떠났다가 다시 와도 0.3초는 앞 지도를 그대로 두고 기다려요 (회색 칸이 바로 뜨지 않게)', async () => {
    const r = await render(<LibraryWorld world={travel} onOpen={() => {}} />);
    await draw('travel');
    await r.rerender(<LibraryWorld world={biz} onOpen={() => {}} />);
    await tick(400);
    expect(r.queryByTestId('map-wait')).not.toBeNull(); // biz 가 늦어요
    await r.rerender(<LibraryWorld world={travel} onOpen={() => {}} />);
    await tick(50);
    await r.rerender(<LibraryWorld world={biz} onOpen={() => {}} />);
    await tick(50);
    expect(r.queryByTestId('map-wait')).toBeNull(); // 다시 세요
    await tick(400);
    expect(r.queryByTestId('map-wait')).not.toBeNull();
  });

  it('치웠다가 다시 만든 지도(영어 → 일본어 → 영어)도 그려질 때까지 도는 표시를 띄워요', async () => {
    const en: LibWorld = { slot: 'study', id: 'study2', sc: [['a', 'b', 'open']], order: -1 };
    const ja: LibWorld = { slot: 'study', id: 'japan', sc: [['a', 'b', 'open']], order: -1 };
    const r = await render(<LibraryWorld world={en} onOpen={() => {}} />);
    await draw('study2');
    await r.rerender(<LibraryWorld world={ja} onOpen={() => {}} />);
    await tick(50);
    await draw('japan');
    await tick(1000); // 다 떠서 같은 자리의 영어 지도는 치워요
    expect(of('study2')[0].gone).toBe(true);
    await r.rerender(<LibraryWorld world={en} onOpen={() => {}} />);
    await tick(50);
    expect(of('study2')).toHaveLength(2); // 새로 만들어요
    await tick(400);
    expect(r.queryByTestId('map-wait')).not.toBeNull(); // 전에 그렸던 지도라도 다시 만드는 동안(금방 안 뜨면) 회색 칸
    await draw('study2');
    expect(r.queryByTestId('map-wait')).toBeNull();
  });

  it('빠르게 두 번 바꿔도(앞 지도가 아직 안 그려짐) 보이던 지도는 그대로 아래에 남아요', async () => {
    const r = await render(<LibraryWorld world={travel} onOpen={() => {}} />);
    await draw('travel');
    await r.rerender(<LibraryWorld world={biz} onOpen={() => {}} />);
    await tick(50); // biz 를 만드는 중 (안 보여요)
    await r.rerender(<LibraryWorld world={cafe} onOpen={() => {}} />);
    await tick(50);
    expect(of('travel')[0].gone).toBe(false); // 보이던 travel 을 치우지 않아요 (빈 판이 안 보이게)
    expect(of('travel')[0].active).toBe(true); // 새 지도가 들어올 때까지 계속 그려요
    await tick(400);
    expect(r.queryByTestId('map-wait')).not.toBeNull();
    await draw('cafe');
    expect(of('cafe')[0].replays).toEqual([1]);
  });

  it('다음 퀘스트 점프로 안 만든 지도에 오면 그려질 때까지 기다렸다가 돌지 않고 바로 떠요', async () => {
    const r = await render(<LibraryWorld world={travel} onOpen={() => {}} />);
    await draw('travel');
    await r.rerender(<LibraryWorld world={biz} hop={{ from: 1, to: 2, at: 1 }} onHop={() => {}} onOpen={() => {}} />);
    await tick(400);
    expect(r.queryByTestId('map-wait')).not.toBeNull();
    await draw('biz');
    expect(of('biz')[0].replays).toEqual([]); // 점프하러 온 지도는 돌지 않아요
    expect(r.queryByTestId('map-wait')).toBeNull();
  });

  it('바꾼 직후 화면이 한 번 더 그려져도(같은 지도 · 새 객체) 새 지도가 올라와요', async () => {
    const r = await render(<LibraryWorld world={study} onOpen={() => {}} />);
    await draw('study');
    await r.rerender(<LibraryWorld world={W('travel', 0)} onOpen={() => {}} />);
    // 두 프레임이 지나기 전에 화면이 다시 그려져요 (NEW 끄기 · 스크롤 등) — 내용은 같고 객체만 새것
    await r.rerender(<LibraryWorld world={W('travel', 0)} onOpen={() => {}} />);
    await tick(50);
    expect(of('travel')).toHaveLength(1);
    await draw('travel');
    expect(of('travel')[0].replays).toEqual([1]); // 안 만든 지도도 금방 그려지면 돌며 들어와요
  });
});

it('라이브러리를 보는 동안 고른 맵의 배경 음악 · 맵을 바꾸면 그 맵 곡 · 화면을 떠나면 꺼요', async () => {
  mockBgm.mockClear();
  const r = await render(<LibraryWorld world={study} warm={[travel]} onOpen={() => {}} />);
  expect(mockBgm).toHaveBeenLastCalledWith(study.id);
  await r.rerender(<LibraryWorld world={travel} warm={[study]} onOpen={() => {}} />);
  expect(mockBgm).toHaveBeenLastCalledWith(travel.id);
  // 다른 탭 · 퀘스트 화면으로 가면 꺼지고, 돌아오면 다시
  mockFocused = false;
  await r.rerender(<LibraryWorld world={travel} warm={[study]} onOpen={() => {}} />);
  expect(mockBgm).toHaveBeenLastCalledWith(null);
  mockFocused = true;
  await r.rerender(<LibraryWorld world={travel} warm={[study]} onOpen={() => {}} />);
  expect(mockBgm).toHaveBeenLastCalledWith(travel.id);
  await r.unmount();
  expect(mockBgm).toHaveBeenLastCalledWith(null);
});
