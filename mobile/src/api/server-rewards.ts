/**
 * 서버가 준 보상 (실서버만) — 단계 끝내기 · 출석 같은 원래 API 의 응답에 실려 와요 (백엔드 RewardService).
 * 앱은 주거나 셈하지 않고, 받은 숫자를 토스트로 알린 뒤 잔액(GET /me/sparks · 마이) · 랭킹을 다시 받아요.
 * 가짜 서버는 기기 장부(state/ledger)가 그대로 줘요 — 여기를 부르지 않아요.
 */
import { showToast } from '@/components/ui/toast';

import { queryKeys } from './queries';
import { queryClient } from './query-client';

export type ServerReward = { points?: number; sparks?: number };

/** 토스트 글: '+5P · 스파크 +10' (받은 쪽만) · 아무것도 없으면 '' */
export function rewardToastText(r: ServerReward, opts: { points?: boolean } = {}) {
  const parts: string[] = [];
  if ((opts.points ?? true) && (r.points ?? 0) > 0) parts.push(`+${r.points}P`);
  if ((r.sparks ?? 0) > 0) parts.push(`스파크 +${r.sparks}`);
  return parts.join(' · ');
}

/**
 * 받은 게 있으면 알리고 잔액 · 랭킹을 다시 받아요.
 * opts.points=false: 포인트는 화면이 이미 보여 줘요 (출석 완료 시트) — 토스트엔 스파크만
 */
export function announceServerReward(r: ServerReward, opts: { points?: boolean } = {}) {
  if (!(r.points ?? 0) && !(r.sparks ?? 0)) return;
  const text = rewardToastText(r, opts);
  if (text) showToast(text);
  refreshAfterServerReward(r);
}

/**
 * 받은 게 있으면 잔액 · 랭킹만 다시 받아요 (토스트 없이) — 화면이 자기 토스트에 받은 스파크를 붙여 알릴 때
 * (글쓰기 '게시판에 올렸어요 · 스파크 +20' 처럼 — 토스트는 한 번에 하나라 따로 띄우면 덮여요)
 */
export function refreshAfterServerReward(r: ServerReward) {
  if ((r.sparks ?? 0) > 0) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.mySparks });
    void queryClient.invalidateQueries({ queryKey: queryKeys.myPage });
  }
  if ((r.points ?? 0) > 0) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.ranking });
    void queryClient.invalidateQueries({ queryKey: queryKeys.myPage });
  }
}
