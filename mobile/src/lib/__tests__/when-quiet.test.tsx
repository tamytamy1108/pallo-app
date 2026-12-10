/**
 * 조용할 때 한 번 (lib/quiet useWhenQuiet · 아래 탭이 라이브러리 → 라운지를 뒤에서 미리 열 때 2026-12-10):
 * 켜진 뒤 afterMs 지나고 화면을 안 만질 때만 · 만지는 중이면 조용해질 때까지 기다렸다가 · 한 번만.
 */
import { renderHook } from '@testing-library/react-native';

import { noteTouch, useWhenQuiet } from '../quiet';

let now = 0;
beforeEach(() => {
  jest.useFakeTimers();
  now = 100_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
const wait = (ms: number) => {
  now += ms;
  jest.advanceTimersByTime(ms);
};

it('꺼져 있으면 안 열고, 켜지면 afterMs 뒤 조용할 때 한 번', async () => {
  const run = jest.fn();
  const { rerender } = await renderHook(({ on }: { on: boolean }) => useWhenQuiet(on, 2500, 1200, run), { initialProps: { on: false } });
  wait(5000);
  expect(run).not.toHaveBeenCalled();
  await rerender({ on: true });
  wait(2400);
  expect(run).not.toHaveBeenCalled();
  wait(200);
  expect(run).toHaveBeenCalledTimes(1);
});

it('만지는 중이면 조용해질 때까지 미뤄요', async () => {
  const run = jest.fn();
  await renderHook(() => useWhenQuiet(true, 1000, 1200, run));
  wait(900);
  noteTouch();
  wait(200);
  expect(run).not.toHaveBeenCalled();
  wait(1100);
  expect(run).toHaveBeenCalledTimes(1);
});
