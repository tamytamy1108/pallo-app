/**
 * 급하지 않은 일 하나씩 (lib/quiet-step · 라운지 숨은 탭 미리 그리기): 앞 일 뒤 잠깐 지나고, 화면을 안 만질 때만 · 그 화면을 볼 때만.
 * 예전엔 라운지가 뜨고 2초 안에 숨은 탭을 다 그려서 누르기 · 스크롤 · 다른 탭 그리기와 겹쳤어요 (2026-12-09).
 */
import { act, renderHook } from '@testing-library/react-native';

import { useQuietStep } from '../quiet-step';

const mockQuiet = { ms: 10_000 };
jest.mock('../quiet', () => ({ quietFor: () => mockQuiet.ms }));

const OPTS = { stepMs: 1200, quietMs: 1200 };

beforeEach(() => {
  jest.useFakeTimers();
  mockQuiet.ms = 10_000;
});
afterEach(() => jest.useRealTimers());

it('앞 일 뒤 stepMs 가 지나야 해요', async () => {
  const run = jest.fn();
  await renderHook(() => useQuietStep(true, 'com', run, OPTS));
  await act(async () => jest.advanceTimersByTime(1100));
  expect(run).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(200));
  expect(run).toHaveBeenCalledWith('com');
});

it('화면을 만지는 중이면 안 만질 때까지 기다려요', async () => {
  const run = jest.fn();
  mockQuiet.ms = 100;
  await renderHook(() => useQuietStep(true, 'com', run, OPTS));
  await act(async () => jest.advanceTimersByTime(1300));
  expect(run).not.toHaveBeenCalled();
  mockQuiet.ms = 10_000;
  await act(async () => jest.advanceTimersByTime(1200));
  expect(run).toHaveBeenCalledTimes(1);
});

it('그 화면을 안 보는 동안은 쉬고, 다시 보면 이어서 · 할 일이 없으면 안 해요', async () => {
  const run = jest.fn();
  const h = await renderHook((p: { on: boolean; next?: string }) => useQuietStep(p.on, p.next, run, OPTS), { initialProps: { on: false, next: 'chal' } });
  await act(async () => jest.advanceTimersByTime(5000));
  expect(run).not.toHaveBeenCalled();
  await h.rerender({ on: true, next: 'chal' });
  await act(async () => jest.advanceTimersByTime(1300));
  expect(run).toHaveBeenCalledWith('chal');
  await h.rerender({ on: true, next: undefined });
  await act(async () => jest.advanceTimersByTime(5000));
  expect(run).toHaveBeenCalledTimes(1);
});
