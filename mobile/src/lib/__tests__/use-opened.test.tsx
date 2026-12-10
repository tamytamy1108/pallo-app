/**
 * 한 번이라도 연 시트만 그려요 (lib/use-opened · 라운지 글 카드 2026-12-10): 처음 열기 전엔 시트를 아예 안 그리고,
 * 연 뒤에는 닫아도 남겨 둬서 닫히는 움직임이 그대로 나와요 (내 글 메뉴 'mine' 포함).
 */
import { renderHook } from '@testing-library/react-native';

import { useOpened } from '../use-opened';

type K = 'cmt' | 'more' | 'mine';

it('처음 열기 전엔 아무 시트도 안 그려요', async () => {
  const { result } = await renderHook(() => useOpened<K>(null));
  expect(['cmt', 'more', 'mine'].map((k) => result.current(k as K))).toEqual([false, false, false]);
});

it('연 시트만 그리고, 닫은 뒤에도 남겨 둬요 (닫히는 움직임)', async () => {
  const { result, rerender } = await renderHook(({ s }: { s: K | null }) => useOpened<K>(s), { initialProps: { s: 'mine' } });
  expect(result.current('mine')).toBe(true);
  expect(result.current('cmt')).toBe(false);
  await rerender({ s: null });
  expect(result.current('mine')).toBe(true);
  await rerender({ s: 'cmt' });
  expect(result.current('cmt')).toBe(true);
  expect(result.current('mine')).toBe(true);
  expect(result.current('more')).toBe(false);
});
