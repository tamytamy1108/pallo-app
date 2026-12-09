/**
 * 알림 팝업 원천 하나 — GET /me/popups 를 팝업 엔진 요청으로 바꾸고, 엔진이 '평생 숨김'을 남길 때 서버로 보내요.
 * 무엇을 띄울지 · 차례 · id · 기본 숨김은 서버가 정해요. 앱이 모르는 종류(새 서버 · 옛 앱)는 건너뛰어요.
 *
 * 다시 받는 때 (사용자 결정 2026-12-09):
 * - 앱을 켤 때 · 앱이 앞으로 돌아올 때 (Query 기본 · query-client focusManager)
 * - 푸시가 왔을 때 (api/push-refresh — 키가 ['me'] 아래라 /me 를 다시 받는 푸시도 같이)
 * - 탭을 옮길 때 — 같은 탭 안에서 화면이 쌓이거나 돌아올 때는 안 받아요 (components/popups/popup-host)
 * 정해진 간격으로 계속 묻지(폴링) 않아요.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { PopupKind, PopupRequest } from '@/state/popup-engine';

import { dismissMyPopup, type MyPopup, type MyPopupType } from './my-popups';
import { myPopupsQuery, queryKeys } from './queries';
import { queryClient } from './query-client';
import { toBadge } from './use-badges';

const KIND_OF: Record<MyPopupType, PopupKind> = { LINK_REJECTED: 'linkRejected', REWARD: 'reward', BADGE: 'badge', NOTICE: 'notice' };
const TYPE_OF = Object.fromEntries(Object.entries(KIND_OF).map(([t, k]) => [k, t])) as Record<PopupKind, MyPopupType>;

/** 서버 팝업 한 장 → 엔진 요청 (모르는 종류 · 칸이 빈 것은 null) */
export function toPopupRequest(p: MyPopup): PopupRequest | null {
  const hide = p.hide === 'SESSION' ? 'session' : 'forever';
  switch (p.type) {
    case 'LINK_REJECTED':
      return p.rejectedLink ? { id: p.id, kind: 'linkRejected', payload: p.rejectedLink, hide } : null;
    case 'REWARD':
      return p.reward ? { id: p.id, kind: 'reward', payload: p.reward.code, hide } : null;
    case 'BADGE':
      return p.badge ? { id: p.id, kind: 'badge', payload: toBadge(p.badge), hide } : null;
    case 'NOTICE':
      return p.notices?.length ? { id: p.id, kind: 'notice', payload: p.notices, hide } : null;
    default:
      return null;
  }
}

const selectRequests = (rows: MyPopup[]) => rows.map(toPopupRequest).filter((r): r is PopupRequest => r !== null);

/** 지금 띄울 알림 팝업 — 엔진 요청 모양으로 (받기 전 · 실패면 undefined) */
export function useMyPopupRequests(): PopupRequest[] | undefined {
  return useQuery({ ...myPopupsQuery(), select: selectRequests }).data;
}

/** 다시 안 띄우기가 바꾸는 다른 화면 값 — 반려(홈 연동 표시) · 보상(내 리워드 '봄') · 배지(배지 칸) */
const CHANGED: Record<PopupKind, readonly (readonly unknown[])[]> = {
  linkRejected: [queryKeys.branchSummary],
  reward: [queryKeys.myRewards],
  badge: [queryKeys.badgesAll, queryKeys.myPage],
  notice: [],
};

/**
 * 엔진이 '평생 숨김'을 남길 때 — POST /me/popups/dismiss. 실패해도 기기엔 숨김으로 남아 다시 안 뜨고,
 * 다음에 서버가 또 주면 엔진이 다시 보내요 (그래서 경고만 남겨요).
 */
export function persistPopupDismiss(r: PopupRequest) {
  dismissMyPopup(TYPE_OF[r.kind], r.id)
    .then(() => CHANGED[r.kind].forEach((queryKey) => void queryClient.invalidateQueries({ queryKey })))
    .catch((e: unknown) => console.warn('[popups] 다시 안 띄우기 저장 실패', r.id, e));
}

/** 알림 팝업 원천을 다시 받게 해요 (지금 지켜보는 쿼리는 바로 받아요) */
export function useRefreshPopupSources() {
  const queryClient = useQueryClient();
  return useCallback(() => void queryClient.invalidateQueries({ queryKey: queryKeys.myPopups }), [queryClient]);
}
