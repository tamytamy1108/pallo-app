/**
 * 상황 맵 탭 · 홈 상황 맵 카드가 처음 펼치는 맵 (recentSitMap): 가장 최근에 퀘스트를 한 맵.
 * 열기만 한 퀘스트(lastQuest)도 치고, 다른 계정이 남긴 중급 · 고급 키는 빼요 — 마이 '이어서 공부하기'가 여는 맵과 같아요 (2026-12-09).
 */
import { renderHook } from '@testing-library/react-native';

import { recentSitMap, useSitStart } from '@/components/library/library-state';
import type { LastQuest } from '@/state/progress';

const maps = [{ id: 'travel' }, { id: 'biz' }, { id: 'cafe' }];
/** 2026-12-09 10시 m분 */
const at = (m: number) => new Date(2026, 11, 9, 10, m).getTime();

describe('상황 맵 첫 맵', () => {
  it('끝낸 퀘스트 단계가 가장 늦은 맵', () => {
    expect(recentSitMap(maps, { 'travel:1:mis': at(1), 'biz:2:flow': at(3) })?.id).toBe('biz');
  });

  it('열기만 한 퀘스트가 더 늦으면 그 맵 · 그 뒤에 다른 맵을 끝냈으면 그 맵', () => {
    expect(recentSitMap(maps, { 'biz:2:flow': at(3) }, { map: 'cafe', at: at(5) })?.id).toBe('cafe');
    expect(recentSitMap(maps, { 'biz:2:flow': at(6) }, { map: 'cafe', at: at(5) })?.id).toBe('biz');
  });

  it('이 목록(지금 언어)에 없는 맵 · 중급 · 고급(@) 키 · 도장 · 과 키는 빼요', () => {
    const done = { 'biz:1:mis': at(1), 'cafe:1:mis@2': at(9), 'scene:travel-1': at(9), '1:1:pat': at(9) };
    expect(recentSitMap(maps, done, { map: 'ja-cafe', at: at(8) })?.id).toBe('biz');
  });

  it('퀘스트를 한 적이 없으면 첫 맵', () => {
    expect(recentSitMap(maps, {})?.id).toBe('travel');
    expect(recentSitMap([], {})).toBeUndefined();
  });
});

describe('useSitStart — 라이브러리가 보일 때만 첫 맵을 바꿔요', () => {
  type Props = { list: { id: string }[]; done: Record<string, number>; opened: LastQuest | null; shown: boolean; ready?: boolean };
  const start = (initialProps: Props) =>
    renderHook(({ list, done, opened, shown, ready = true }: Props) => useSitStart(list, done, opened, shown, ready), { initialProps });

  it('가려진 채 먼저 그려 둘 때: 진도를 받는 그 순간 받은 진도의 맵 · 그 뒤 가려진 동안은 그대로', async () => {
    const { result, rerender } = await start({ list: maps, done: {}, opened: null, shown: false, ready: false });
    expect(result.current?.id).toBe('travel');
    // 진도와 '받았어요'가 같은 그림에서 와요
    await rerender({ list: maps, done: { 'cafe:1:mis': at(5) }, opened: null, shown: false, ready: true });
    expect(result.current?.id).toBe('cafe');
    await rerender({ list: maps, done: { 'cafe:1:mis': at(5), 'biz:1:mis': at(9) }, opened: null, shown: false, ready: true });
    expect(result.current?.id).toBe('cafe');
  });
  const jaMaps = [{ id: 'ja-travel' }, { id: 'ja-cafe' }];

  it('가려진 동안 다른 맵 퀘스트를 열거나 끝내도 그대로 · 다시 보이면 그 맵', async () => {
    const { result, rerender } = await start({ list: maps, done: { 'biz:1:mis': at(1) }, opened: null, shown: true });
    expect(result.current?.id).toBe('biz');
    await rerender({ list: maps, done: { 'biz:1:mis': at(1) }, opened: null, shown: false });
    await rerender({ list: maps, done: { 'biz:1:mis': at(1), 'cafe:1:mis': at(5) }, opened: { map: 'travel', at: at(7) }, shown: false });
    expect(result.current?.id).toBe('biz');
    await rerender({ list: maps, done: { 'biz:1:mis': at(1), 'cafe:1:mis': at(5) }, opened: { map: 'travel', at: at(7) }, shown: true });
    expect(result.current?.id).toBe('travel');
  });

  it('가려진 동안 언어가 바뀌어 들고 있던 맵이 목록에 없으면 지금 목록의 첫 맵', async () => {
    const { result, rerender } = await start({ list: maps, done: { 'biz:1:mis': at(1) }, opened: null, shown: true });
    await rerender({ list: maps, done: { 'biz:1:mis': at(1) }, opened: null, shown: false });
    await rerender({ list: jaMaps, done: { 'biz:1:mis': at(1), 'ja-cafe:1:mis': at(3) }, opened: null, shown: false });
    expect(result.current?.id).toBe('ja-cafe');
  });
});
