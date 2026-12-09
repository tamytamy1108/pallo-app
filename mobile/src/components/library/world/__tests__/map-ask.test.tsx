/**
 * 왼쪽 아래 이름 알약 요청 (map-glass useMapAsk · 3D world-view · 2D world-flat 이 같이 써요 · 리뷰 2026-12-09):
 * 누를 때마다 한 번만, 이 지도가 생긴 뒤 누른 것만 · 지도가 안 그려졌으면 그려진 뒤에.
 * 전엔 요청이 남아서 지도를 스크롤로 다시 보거나 탭을 오갈 때마다 닫은 카드가 또 열렸어요.
 */
import { act, renderHook } from '@testing-library/react-native';

import { askFocus, mapGlass, useMapAsk } from '../map-glass';

let now = 1_000;
beforeEach(() => {
  // 알약 요청은 누른 시각(at)으로 구분해요 — 테스트에선 시각이 늘 달라지게
  jest.spyOn(Date, 'now').mockImplementation(() => (now += 10));
  mapGlass.set((s) => ({ ...s, ask: null }));
});
afterEach(() => jest.restoreAllMocks());

it('안 그려진 동안 누른 알약은 그려진 뒤 한 번 열어요 · 다시 보이거나 탭을 오가도 또 열지 않아요', async () => {
  const open = jest.fn();
  const { rerender } = await renderHook(({ ready }: { ready: boolean }) => useMapAsk('travel', ready, open), { initialProps: { ready: false } });
  await act(async () => askFocus('travel', 3));
  expect(open).not.toHaveBeenCalled();
  await rerender({ ready: true });
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith(3);
  await rerender({ ready: false });
  await rerender({ ready: true });
  expect(open).toHaveBeenCalledTimes(1);
});

it('여는 함수가 그릴 때마다 새로 와도(화면에 바로 쓴 함수) 한 요청은 한 번만 열어요', async () => {
  const open = jest.fn();
  const { rerender } = await renderHook(({ k }: { k: number }) => useMapAsk('travel', true, (no) => open(no, k)), { initialProps: { k: 0 } });
  await act(async () => askFocus('travel', 6));
  await rerender({ k: 1 });
  await rerender({ k: 2 });
  expect(open.mock.calls).toEqual([[6, 0]]);
});

it('지금은 못 연다고(false) 하면 요청을 남겨 두었다가 열 수 있을 때 한 번 열어요', async () => {
  const open = jest.fn();
  const { rerender } = await renderHook(({ can }: { can: boolean }) => useMapAsk('travel', true, (no) => (can ? open(no) : false)), { initialProps: { can: false } });
  await act(async () => askFocus('travel', 7));
  expect(open).not.toHaveBeenCalled();
  await rerender({ can: true });
  await rerender({ can: true });
  expect(open.mock.calls).toEqual([[7]]);
});

it('누를 때마다 한 번씩 · 이 지도가 생기기 전에 누른 알약 · 다른 지도 알약은 열지 않아요', async () => {
  askFocus('travel', 2);
  const open = jest.fn();
  await renderHook(() => useMapAsk('travel', true, open));
  expect(open).not.toHaveBeenCalled();
  await act(async () => askFocus('biz', 4));
  expect(open).not.toHaveBeenCalled();
  await act(async () => askFocus('travel', 5));
  await act(async () => askFocus('travel', 5));
  expect(open.mock.calls).toEqual([[5], [5]]);
});
