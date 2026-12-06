/**
 * 이달의 소통 스파크 — 댓글 · 모임 후기 · 고마워요처럼 따로 알림이 없는 곳에서 불러요.
 * 가짜 서버: 앱 장부(state/sparks sparkMonthTalk)가 줘요 — 이번 달 처음이면 +30, 아니면 0.
 * 실서버: 앱은 주지 않고 응답에 실려 온 sparks 를 알리고 잔액만 다시 받아요 (백엔드 '이달의 소통' 규칙 · 응답에 sparks 가 없으면 0).
 */
import { apiConfig } from '@/api/config';
import { refreshAfterServerReward, type ServerReward } from '@/api/server-rewards';
import { showToast } from '@/components/ui/toast';
import { sparkMonthTalk, sparkNote } from '@/state/sparks';

/** 받은 이달의 소통 스파크 (토스트 없이) — 실서버면 잔액도 다시 받아요 */
export function talkSparkOf(res?: ServerReward | null): number {
  if (!apiConfig.useMock) {
    const got = res?.sparks ?? 0;
    refreshAfterServerReward({ sparks: got });
    return got;
  }
  return sparkMonthTalk();
}

/** 받았으면 토스트 '이달의 소통 · 스파크 +30' (이미 받은 달이면 조용히 0) */
export function giveTalkSpark(res?: ServerReward | null): number {
  const got = talkSparkOf(res);
  // [보기] 없이 — 댓글 · 후기 창이 열린 채라 누르면 창 뒤에서 리워드 화면이 열렸어요 (마지막 점검 2026-12-07)
  if (got > 0) showToast('이달의 소통' + sparkNote(got));
  return got;
}
