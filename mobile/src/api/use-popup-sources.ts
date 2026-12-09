/**
 * 알림 팝업(연동 반려 · 시즌 보상 · 새 배지 · 공지)의 원천 쿼리를 한 곳에 — 다시 받는 때를 여기서 정해요.
 * 다시 받는 때 (사용자 결정 2026-12-09):
 * - 앱을 켤 때 · 앱이 앞으로 돌아올 때 (Query 기본 · query-client focusManager)
 * - 푸시가 왔을 때 (api/push-refresh)
 * - 탭을 옮길 때 — 같은 탭 안에서 화면이 쌓이거나 돌아올 때는 안 받아요 (components/popups/popup-host)
 * 정해진 간격으로 계속 묻지(폴링) 않아요.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { queryKeys } from './queries';

/** 팝업 원천 — 반려(연동 요약) · 보상 · 안 본 배지 · 공지 */
export const POPUP_SOURCE_KEYS = [queryKeys.branchSummary, queryKeys.myRewards, queryKeys.unseenBadges, queryKeys.popups] as const;

/** 팝업 원천을 다시 받게 해요 (지금 지켜보는 쿼리는 바로 받아요) */
export function useRefreshPopupSources() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    POPUP_SOURCE_KEYS.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
  }, [queryClient]);
}
