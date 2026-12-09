/**
 * 알림 팝업 — `GET /app/api/v2/me/popups` · `POST /me/popups/dismiss` (백엔드 MobileMyPopupV2Controller).
 * 앱이 알아서 띄우는 팝업(연동 반려 · 보상 · 배지 · 공지)을 서버가 종류별로 판정해 차례대로 줘요. id · 숨김 기본값도 서버가 정해요.
 * 앱 팝업 엔진은 받은 대로 하나씩 띄우고, hide FOREVER 는 띄우는 순간 dismiss 를 보내요 (종류별 확인 · 본 것으로는 서버가 골라 해요).
 * '오늘은 그만 보기'는 기기에만 적어요 (서버에 안 보내요).
 *
 * 가짜 서버는 종류별 가짜 값(연동 요약 · 기기 보상 · 시작 공지 — 안 본 배지는 없음)을 모아 같은 모양으로 줘요 (각 가짜 값이 지연 · 실패를 흉내 내요).
 */
import type { LaunchPopup } from '@/data/home';
import { REWARD } from '@/data/rewards';
import { getRewards, markRewardSeen } from '@/state/rewards';

import type { MyBadge } from './badges';
import { mockAcknowledgeLinkRequest } from './branch-link';
import { fetchBranchSummary, type RejectedLink } from './branch-summary';
import { http } from './client';
import { apiConfig } from './config';
import { fetchLaunchPopups } from './home';

type Opts = { signal?: AbortSignal };

export type MyPopupType = 'LINK_REJECTED' | 'REWARD' | 'BADGE' | 'NOTICE';
/** 띄운 뒤 기본 숨김 — FOREVER: 다시 안 띄움(띄우는 순간 서버에도) · SESSION: 이번 실행 동안만 */
export type MyPopupHide = 'FOREVER' | 'SESSION';

/** 팝업 한 장 — 종류에 맞는 칸 하나만 채워져요 (보상은 코드 · 나머지 내용은 내 리워드 장부에서) */
export type MyPopup = {
  id: string;
  type: MyPopupType;
  hide: MyPopupHide;
  rejectedLink: RejectedLink | null;
  reward: { code: string } | null;
  badge: MyBadge | null;
  notices: LaunchPopup[] | null;
};

const base = { rejectedLink: null, reward: null, badge: null, notices: null };

/** 가짜 서버 — 종류별 가짜 값을 같은 차례 · 모양으로 */
async function mockPopups(): Promise<MyPopup[]> {
  const [summary, notices] = await Promise.all([fetchBranchSummary(), fetchLaunchPopups()]);
  // 가짜 서버엔 안 본 배지가 없어요 (예시 배지는 모두 이미 본 것)
  const badges: MyBadge[] = [];
  const { got, seen } = getRewards();
  const rewards = Object.keys(got).filter((id) => REWARD[id] && !seen[id]);
  return [
    ...summary.rejectedLinks.map((l): MyPopup => ({ ...base, id: `linkRejected:${l.id}`, type: 'LINK_REJECTED', hide: 'FOREVER', rejectedLink: l })),
    ...rewards.map((code): MyPopup => ({ ...base, id: `reward:${code}`, type: 'REWARD', hide: 'FOREVER', reward: { code } })),
    ...badges.map((b): MyPopup => ({ ...base, id: `badge:${b.code}`, type: 'BADGE', hide: 'FOREVER', badge: b })),
    ...(notices.length ? [{ ...base, id: `notice:${notices.map((n) => n.id).join(',')}`, type: 'NOTICE' as const, hide: 'SESSION' as const, notices }] : []),
  ];
}

/** GET /me/popups — 지금 띄울 알림 팝업, 띄우는 차례대로 */
export function fetchMyPopups({ signal }: Opts = {}): Promise<MyPopup[]> {
  if (apiConfig.useMock) return mockPopups();
  return http.get('/me/popups', { signal });
}

/** POST /me/popups/dismiss — 띄운 팝업을 다시 안 띄우게 (여러 번 보내도 같아요) */
export function dismissMyPopup(type: MyPopupType, id: string): Promise<void> {
  if (apiConfig.useMock) {
    const key = id.slice(id.indexOf(':') + 1);
    if (type === 'LINK_REJECTED') return mockAcknowledgeLinkRequest(key);
    if (type === 'REWARD') markRewardSeen(key);
    return Promise.resolve();
  }
  return http.post<void>('/me/popups/dismiss', { type, id });
}
