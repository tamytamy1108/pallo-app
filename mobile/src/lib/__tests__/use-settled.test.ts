import { act, renderHook } from '@testing-library/react-native';

import { useSettled } from '@/lib/use-settled';

describe('useSettled (카드 만들기 디자인 칸 글자 · 2026-12-09)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('치는 동안엔 앞 값 · 멈추고 ms 뒤에 새 값', async () => {
    const { result, rerender } = await renderHook(({ v }: { v: string }) => useSettled(v, 300), { initialProps: { v: 'EAT' } });
    expect(result.current).toBe('EAT');
    await rerender({ v: 'W' });
    await act(async () => jest.advanceTimersByTime(200));
    await rerender({ v: 'WA' });
    await act(async () => jest.advanceTimersByTime(200));
    // 200ms 마다 쳐서 아직 300ms 를 못 쉬었어요
    expect(result.current).toBe('EAT');
    await act(async () => jest.advanceTimersByTime(300));
    expect(result.current).toBe('WA');
  });

  it('같은 값으로 돌아오면 바꾸지 않아요', async () => {
    const { result, rerender } = await renderHook(({ v }: { v: string }) => useSettled(v, 300), { initialProps: { v: 'EAT' } });
    await rerender({ v: 'EA' });
    await rerender({ v: 'EAT' });
    await act(async () => jest.advanceTimersByTime(400));
    expect(result.current).toBe('EAT');
  });
});
