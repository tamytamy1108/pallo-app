import { useState } from 'react';

import { apiErrorMessage } from '@/api/errors';
import { useDeleteEventReview, useEditEventReview, useEventReviews, useToggleEventReviewLike, useWriteEventReview } from '@/api/use-event-extras';
import { CommentsSheet, type Comment } from '@/components/common/comments-sheet';
import { showToast } from '@/components/ui/toast';
import { giveTalkSpark } from '@/lib/talk-spark';

/**
 * 지난 이벤트 후기 창 — 목록은 서버에서, 남기기 · 답글 · 고치기 · 지우기 · 하트를 서버로 (api/use-event-extras).
 * canWrite = 주최 · 참여 신청한 멤버일 때(지난 이벤트에서만 열려요). 아니면 읽기 · 하트만 돼요 (서버도 403 으로 막아요).
 * 번개 후기 창(meet/detail/hangout-reviews-sheet)과 같은 모양이에요.
 */
export function EventReviewsSheet({ open, eventId, canWrite, onClose }: { open: boolean; eventId: string; canWrite: boolean; onClose: () => void }) {
  const { comments } = useEventReviews(eventId, open);
  const write = useWriteEventReview(eventId);
  const edit = useEditEventReview(eventId);
  const del = useDeleteEventReview(eventId);
  const like = useToggleEventReviewLike(eventId);
  // 창이 먼저 바꿔 보인 목록 — 서버 목록이 새로 오면 그걸로 바꿔요. 못 쓰는 사람은 창이 먼저 바꾸지 않아요
  const [local, setLocal] = useState<{ base: Comment[]; list: Comment[] } | null>(null);
  const list = local && local.base === comments ? local.list : comments;
  const fail = (e: unknown) => showToast(apiErrorMessage(e));
  const blocked = () => showToast('함께한 멤버만 후기를 남길 수 있어요');
  return (
    <CommentsSheet
      open={open}
      onClose={onClose}
      title="후기"
      comments={list}
      empty={['아직 후기가 없어요', canWrite ? '첫 후기를 남겨 보세요.' : '함께한 멤버가 남긴 후기가 여기 보여요.']}
      placeholder={canWrite ? '함께한 이벤트 후기를 남겨 주세요' : '함께한 멤버만 후기를 남길 수 있어요'}
      onChange={(next) => {
        if (canWrite) setLocal({ base: comments, list: next });
      }}
      onSend={(t) => (canWrite ? write.mutate({ content: t }, { onError: fail, onSuccess: (r) => void giveTalkSpark(r) }) : blocked())}
      onReply={(parentId, t) => (canWrite ? write.mutate({ content: t, parentId }, { onError: fail, onSuccess: (r) => void giveTalkSpark(r) }) : blocked())}
      onEdit={(reviewId, t) => edit.mutate({ reviewId, content: t }, { onError: fail })}
      onDelete={(reviewId) => del.mutate(reviewId, { onError: fail })}
      onLike={(reviewId) => like.mutate(reviewId, { onError: fail })}
    />
  );
}
