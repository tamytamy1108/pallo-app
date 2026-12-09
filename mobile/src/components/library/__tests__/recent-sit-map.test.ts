/**
 * 상황 맵 탭 · 홈 상황 맵 카드가 처음 펼치는 맵 (recentSitMap): 가장 최근에 퀘스트를 한 맵.
 * 열기만 한 퀘스트(lastQuest)도 치고, 다른 계정이 남긴 중급 · 고급 키는 빼요 — 마이 '이어서 공부하기'가 여는 맵과 같아요 (2026-12-09).
 */
import { recentSitMap } from '@/components/library/library-state';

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
