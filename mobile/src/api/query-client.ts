/**
 * 앱 하나에 하나뿐인 QueryClient (서버 데이터 캐시). 로그아웃하면 api/session.tsx 가 비워요.
 */
import { focusManager, QueryClient, type Query } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { isApiError } from './errors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 30초 안에 다시 열면 받아 둔 값을 그대로 써요
      staleTime: 30_000,
      // 4xx(잘못된 요청 · 권한 · 없음)는 다시 해도 같아서 한 번만, 그 밖(인터넷 · 서버)은 한 번 더 시도
      retry: (count, error) => !(isApiError(error) && error.status >= 400 && error.status < 500) && count < 1,
    },
    mutations: { retry: false },
  },
});

// 폰에서 앱으로 돌아오면(백그라운드 → 앞) 오래된 데이터를 다시 받아요. 웹은 Query 가 창 포커스를 알아서 봐요
if (Platform.OS !== 'web') {
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (s) => setFocused(s === 'active'));
    return () => sub.remove();
  });
}

/**
 * 낙관 반영 전에 멈출 쿼리 고르기 — 이미 받은 것만. 처음 받는 중인 쿼리를 멈추면 (v5) 받기 전 상태로 멈춘 채
 * 다시 받지 않아서 그 화면이 회색 칸 · 불러오는 중에 갇혀요 (2026-12-09 리뷰).
 * 예) await queryClient.cancelQueries({ queryKey, ...loadedOnly })
 */
export const loadedOnly = { predicate: (q: Query) => q.state.data !== undefined };
