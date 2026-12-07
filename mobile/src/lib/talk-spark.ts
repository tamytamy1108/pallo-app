/**
 * 이달의 소통 스파크 — 글 · 댓글 · 후기 · 고마워요처럼 소통한 자리에서 불러요.
 * 가짜 서버: 앱 장부(state/sparks sparkMonthTalk)가 줘요 — 이번 달 처음이면 +30, 아니면 0.
 * 실서버: 앱은 아무것도 안 해요 — 서버가 커밋 뒤 주고 알림(알림함 + 푸시 SPARK)으로 알려요. 잔액은 그 푸시를 받을 때
 * 다시 받아요(api/push-refresh). 응답에 sparks 는 없어요 (백엔드 비동기 전환 2026-12-07).
 */
import { apiConfig } from '@/api/config';
import { showToast } from '@/components/ui/toast';
import { sparkMonthTalk, sparkNote } from '@/state/sparks';

/** 받은 이달의 소통 스파크 (토스트 없이) — 가짜 서버만 앱 장부로 주고, 실서버는 늘 0 */
export function talkSparkOf(): number {
  return apiConfig.useMock ? sparkMonthTalk() : 0;
}

/** 받았으면 토스트 '이달의 소통 · 스파크 +30' (이미 받은 달 · 실서버면 조용히 0) */
export function giveTalkSpark(): number {
  const got = talkSparkOf();
  // [보기] 없이 — 댓글 · 후기 창이 열린 채라 누르면 창 뒤에서 리워드 화면이 열렸어요 (마지막 점검 2026-12-07)
  if (got > 0) showToast('이달의 소통' + sparkNote(got));
  return got;
}
