/**
 * 장소 검색 훅 (api/places.ts · 서버가 카카오 로컬 검색을 대신 불러요) — 번개 열기 · 이벤트 제안의 장소 칸.
 * 검색어는 '찾기'를 눌렀을 때만 바뀌어요 (글자마다 부르지 않게). 빈 검색어면 받지 않아요.
 * 같은 검색어는 5분 동안 받아 둔 값을 그대로 · 더 보기는 다음 쪽(fetchNextPage).
 */
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchPlaces } from './places';
import { queryKeys } from './queries';

const PLACES_STALE_MS = 5 * 60_000;

export function usePlaceSearch(query: string) {
  const q = query.trim();
  const res = useInfiniteQuery({
    queryKey: queryKeys.places(q),
    queryFn: ({ pageParam, signal }) => fetchPlaces(q, pageParam, { signal }),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.last ? undefined : all.length + 1),
    enabled: q.length > 0,
    staleTime: PLACES_STALE_MS,
  });
  // 쪽이 겹쳐 같은 장소가 두 번 오면 한 번만
  const places = useMemo(() => {
    const seen = new Set<string>();
    return (res.data?.pages ?? []).flatMap((p) => p.places).filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  }, [res.data]);
  return { ...res, places };
}
