/**
 * 이달의 소통 스파크 — 댓글 · 모임 후기 · 고마워요처럼 따로 알림이 없는 곳에서 불러요.
 * 이번 달 처음이면 받고 토스트 '이달의 소통 · 스파크 +30' [보기], 이미 받았으면 조용히 0.
 * (글 · 가입 인사는 원래 토스트 꼬리에 sparkNote 로 붙여요)
 */
import { showToast } from '@/components/ui/toast';
import { seeSparks } from '@/lib/see';
import { sparkMonthTalk, sparkNote } from '@/state/sparks';

export function giveTalkSpark(): number {
  const got = sparkMonthTalk();
  if (got > 0) showToast('이달의 소통' + sparkNote(got), seeSparks(got));
  return got;
}
