/**
 * 서버 번개 상세의 '빈자리 알림' · '후기' 훅 (api/hangout-extras.ts).
 * - 빈자리 알림: 정원이 찬 번개에서만 상태를 받아요. 켜고 끄면 받은 값으로 바로 바꿔요.
 * - 후기: 창을 열 때 받아요. 남기기 · 답글 · 고치기 · 지우기 뒤엔 다시 받고, 하트는 돌려받은 줄로 바로 바꿔요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { Comment } from '@/components/common/comments-sheet';
import { giveTalkSpark } from '@/lib/talk-spark';
import { agoLabel } from '@/lib/when';

import { liveThread } from './community';
import { loadedOnly } from './query-client';
import {
  deleteHangoutReview,
  editHangoutReview,
  fetchHangoutReviews,
  fetchVacancyAlert,
  setVacancyAlert,
  toggleHangoutReviewLike,
  writeHangoutReview,
  type HangoutReview,
  type HangoutReviewList,
  type VacancyAlert,
} from './hangout-extras';

export const hangoutExtrasKeys = {
  vacancyAlert: (id: string) => ['hangouts', id, 'vacancy-alert'] as const,
  reviews: (id: string) => ['hangouts', id, 'reviews'] as const,
};

/* ───────── 빈자리 알림 ───────── */

/** 내가 이 번개의 빈자리 알림을 켜 두었는지 — enabled = 정원이 찬 번개일 때만 */
export function useVacancyAlert(id: string, enabled: boolean) {
  const q = useQuery({
    queryKey: hangoutExtrasKeys.vacancyAlert(id),
    queryFn: ({ signal }) => fetchVacancyAlert(id, { signal }),
    enabled,
  });
  return { on: !!q.data?.on, ready: q.isSuccess };
}

/** 빈자리 알림 켜기(true) · 끄기(false) — 누르는 순간 버튼을 바꾸고, 실패하면 되돌려요 */
export function useSetVacancyAlert(id: string) {
  const queryClient = useQueryClient();
  const key = hangoutExtrasKeys.vacancyAlert(id);
  return useMutation({
    mutationFn: (on: boolean) => setVacancyAlert(id, on),
    onMutate: async (on: boolean) => {
      await queryClient.cancelQueries({ queryKey: key, ...loadedOnly });
      const before = queryClient.getQueryData<VacancyAlert>(key);
      queryClient.setQueryData<VacancyAlert>(key, { on });
      return { before };
    },
    onSuccess: (v) => queryClient.setQueryData<VacancyAlert>(key, v),
    // 켤 수 없던 경우(그새 자리가 났거나 모집이 닫힘 · 409)엔 상세도 새로 받아 버튼을 바꿔요
    onError: (_e, _v, ctx) => {
      if (ctx?.before) queryClient.setQueryData(key, ctx.before);
      return Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ['hangouts', id], exact: true })]);
    },
  });
}

/* ───────── 후기 ───────── */

/**
 * 서버 후기 → 댓글 창 모양. 창은 '다른 사람 하트 수 + 내 하트'로 세니까 내 하트를 빼서 넘겨요.
 * 지운 후기(답글이 남아 자리만 지키는 줄 — liveThread)는 안내 문구만: 내 것 · 하트로 다루지 않아요
 */
function toSheetComment(r: HangoutReview, replies: HangoutReview[] = []): Comment {
  const live = !r.isDeleted;
  return {
    id: r.id,
    author: r.authorNickname,
    authorCode: r.authorCode,
    avatar: r.authorAvatarPath,
    text: r.content,
    time: agoLabel(Date.parse(r.createdAt)),
    mine: live && r.isMine,
    likes: live ? Math.max(0, r.likeCount - (r.viewerLiked ? 1 : 0)) : 0,
    liked: live && r.viewerLiked,
    replies: replies.length ? replies.map((x) => toSheetComment(x)) : undefined,
  };
}

/** 후기 목록 — open = 후기 창이 열렸을 때만 받아요. 지운 후기는 liveThread 로 정리해요 */
export function useHangoutReviews(id: string, open: boolean) {
  const q = useQuery({
    queryKey: hangoutExtrasKeys.reviews(id),
    queryFn: ({ signal }) => fetchHangoutReviews(id, { signal }),
    enabled: open,
  });
  const comments = useMemo(
    () =>
      (q.data?.rows ?? []).flatMap((t) => {
        const thread = liveThread(t.review, t.replies);
        return thread ? [toSheetComment(thread.head, thread.replies)] : [];
      }),
    [q.data],
  );
  return { comments, isPending: open && q.isPending, isError: q.isError, refetch: () => void q.refetch() };
}

function useReviewMutation<V, R>(id: string, fn: (v: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: hangoutExtrasKeys.reviews(id) }),
  });
}

/** 후기 남기기 · 답글(parentId) */
export const useWriteHangoutReview = (id: string) =>
  useReviewMutation(id, async ({ content, parentId }: { content: string; parentId?: string | null }) => {
    const r = await writeHangoutReview(id, content, parentId ?? null);
    // 이달의 소통 스파크는 훅에서 — 부른 쪽 mutate 의 onSuccess 는 빠르게 두 번 보내면 앞의 것이 안 불려요 (점검 2026-12-07)
    giveTalkSpark();
    return r;
  });
/** 내 후기 고치기 */
export const useEditHangoutReview = (id: string) =>
  useReviewMutation(id, ({ reviewId, content }: { reviewId: string; content: string }) => editHangoutReview(id, reviewId, content));
/** 내 후기 지우기 */
export const useDeleteHangoutReview = (id: string) => useReviewMutation(id, (reviewId: string) => deleteHangoutReview(id, reviewId));

/** 후기 하트 누르기 · 취소 — 돌려받은 줄로 목록을 바로 바꿔요 */
export function useToggleHangoutReviewLike(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reviewId: string) => toggleHangoutReviewLike(id, reviewId),
    onSuccess: (r) =>
      queryClient.setQueryData<HangoutReviewList>(hangoutExtrasKeys.reviews(id), (data) =>
        data
          ? {
              ...data,
              rows: data.rows.map((t) => ({
                review: t.review.id === r.id ? r : t.review,
                replies: t.replies.map((x) => (x.id === r.id ? r : x)),
              })),
            }
          : data,
      ),
    onError: () => queryClient.invalidateQueries({ queryKey: hangoutExtrasKeys.reviews(id) }),
  });
}
