/**
 * 장소 검색 API — 백엔드 `MobilePlaceSearchV2Controller` (`GET /app/api/v2/places?query=&page=`).
 * 서버가 카카오 로컬 키워드 검색을 대신 불러요 (REST 키는 서버만 가져요). 15개씩 · page 1~45 · 카카오 실패는 503.
 * address 는 도로명 주소(없으면 지번) — 번개 · 이벤트 제안의 placeAddress 로 그대로 보내요 (서버가 여기서 지역을 뽑아요).
 * 가짜 서버는 앱에 든 샘플 장소(data/events PLACE_SPOTS)에서 이름 · 주소로 찾아요.
 */
import { PLACE_SPOTS } from '@/data/events';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 백엔드 PlaceSearchResponse.Place */
export type PlaceHit = { id: string; name: string; address: string; category: string | null; latitude: number; longitude: number };
/** 백엔드 PlaceSearchResponse — last 면 다음 쪽 없음 */
export type PlaceSearchPage = { places: PlaceHit[]; last: boolean };

/** 검색어 최대 길이 (서버와 같게) */
export const PLACE_QUERY_MAX = 100;

export function fetchPlaces(query: string, page: number, { signal }: Opts = {}): Promise<PlaceSearchPage> {
  if (apiConfig.useMock) return mock('places', () => mockPlaces(query));
  return http.get('/places', { query: { query, page }, signal });
}

/** 가짜 서버: 샘플 장소에서 이름 · 주소에 검색어가 든 곳 (한 쪽으로 끝) */
function mockPlaces(query: string): PlaceSearchPage {
  const q = query.trim();
  const places = Object.values(PLACE_SPOTS)
    .flat()
    .filter(([name, , addr]) => name.includes(q) || addr.includes(q))
    .map(([name, , addr, x, y], i) => ({ id: `mock-${i}-${name}`, name, address: addr, category: null, latitude: 37.5 + y / 10000, longitude: 127 + x / 10000 }));
  return { places, last: true };
}
