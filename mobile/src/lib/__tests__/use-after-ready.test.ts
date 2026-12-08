/**
 * useAfterReady — 홈 라운지 미리보기를 상황 맵 뒤로 미루는 데 써요 (2026-12-09 · 홈 첫 화면).
 */
import { act, renderHook } from '@testing-library/react-native';

import { useAfterReady } from '../use-after-ready';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('처음부터 준비돼 있으면 바로 true (가짜 서버 홈은 전처럼 라운지가 바로 보여요)', async () => {
  const { result } = await renderHook(() => useAfterReady(true, 400, 3000));
  expect(result.current).toBe(true);
});

it('준비되면 afterMs 뒤에 true', async () => {
  const { result, rerender } = await renderHook(({ ready }: { ready: boolean }) => useAfterReady(ready, 400, 3000), { initialProps: { ready: false } });
  await act(() => jest.advanceTimersByTime(1000));
  expect(result.current).toBe(false);
  await rerender({ ready: true });
  await act(() => jest.advanceTimersByTime(399));
  expect(result.current).toBe(false);
  await act(() => jest.advanceTimersByTime(1));
  expect(result.current).toBe(true);
});

it('끝내 준비되지 않아도 lateMs 뒤엔 true (진도를 못 받아도 라운지가 영영 비지 않게)', async () => {
  const { result } = await renderHook(() => useAfterReady(false, 400, 3000));
  await act(() => jest.advanceTimersByTime(2999));
  expect(result.current).toBe(false);
  await act(() => jest.advanceTimersByTime(1));
  expect(result.current).toBe(true);
});

it('늦게(lateMs 직전) 준비돼도 그때부터 afterMs 뒤에 true (지도를 다 그릴 틈은 늘 둬요)', async () => {
  const { result, rerender } = await renderHook(({ ready }: { ready: boolean }) => useAfterReady(ready, 400, 3000), { initialProps: { ready: false } });
  await act(() => jest.advanceTimersByTime(2900));
  await rerender({ ready: true });
  await act(() => jest.advanceTimersByTime(399));
  expect(result.current).toBe(false);
  await act(() => jest.advanceTimersByTime(1));
  expect(result.current).toBe(true);
});
