/**
 * 보이는 동안만 따라가는 값 (lib/held-while-hidden): 가려져 있는 동안은 마지막으로 보일 때 값 — 라이브러리 상황 맵의 첫 맵이 써요.
 * 덮인 채(퀘스트 화면이 위) 다른 맵 퀘스트를 열거나 끝내면 첫 맵이 바뀌어 가려진 3D 지도를 새로 만들다 멈췄어요 (2026-12-09 리뷰).
 */
import { renderHook } from '@testing-library/react-native';

import { useHeldWhileHidden } from '../held-while-hidden';

type Props = { v: string; shown: boolean; ready?: boolean };
const hold = (initialProps: Props) => renderHook(({ v, shown, ready }: Props) => useHeldWhileHidden(v, shown, ready), { initialProps });

it('보이는 동안은 지금 값을 따라가요', async () => {
  const { result, rerender } = await hold({ v: 'travel', shown: true });
  expect(result.current).toBe('travel');
  await rerender({ v: 'cafe', shown: true });
  expect(result.current).toBe('cafe');
});

it('가려진 동안은 마지막으로 보일 때 값 · 다시 보이면 바로 지금 값', async () => {
  const { result, rerender } = await hold({ v: 'travel', shown: true });
  await rerender({ v: 'travel', shown: false });
  await rerender({ v: 'cafe', shown: false });
  expect(result.current).toBe('travel');
  await rerender({ v: 'biz', shown: false });
  expect(result.current).toBe('travel');
  await rerender({ v: 'biz', shown: true });
  expect(result.current).toBe('biz');
});

it('재료를 받기 전에 잡은 값은 들고 있지 않아요 — 가려진 채 받는 그 순간 받은 값으로 · 그 뒤로 들고 있어요', async () => {
  const { result, rerender } = await hold({ v: 'travel', shown: false, ready: false });
  expect(result.current).toBe('travel');
  // 진도 · 맵 목록이 한 번에 와요 (값과 ready 가 같은 그림에서 바뀌어요)
  await rerender({ v: 'cafe', shown: false, ready: true });
  expect(result.current).toBe('cafe');
  await rerender({ v: 'biz', shown: false, ready: true });
  expect(result.current).toBe('cafe');
  await rerender({ v: 'biz', shown: true, ready: true });
  expect(result.current).toBe('biz');
});

it('다시 받는 동안(로그아웃 뒤)엔 따라가고, 다 받으면 그 값을 들고 있어요', async () => {
  const { result, rerender } = await hold({ v: 'travel', shown: true, ready: true });
  await rerender({ v: 'travel', shown: false, ready: true });
  await rerender({ v: 'biz', shown: false, ready: false });
  expect(result.current).toBe('biz');
  await rerender({ v: 'cafe', shown: false, ready: true });
  expect(result.current).toBe('cafe');
  await rerender({ v: 'travel', shown: false, ready: true });
  expect(result.current).toBe('cafe');
});

it('처음부터 가려져 있으면 처음 값을 들고 있어요', async () => {
  const { result, rerender } = await hold({ v: 'travel', shown: false });
  await rerender({ v: 'cafe', shown: false });
  expect(result.current).toBe('travel');
  await rerender({ v: 'cafe', shown: true });
  expect(result.current).toBe('cafe');
});
