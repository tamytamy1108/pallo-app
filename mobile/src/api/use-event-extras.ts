/**
 * 이벤트 상세의 '빈자리 알림' · '후기' 훅 (api/event-extras.ts).
 * - 빈자리 알림: 정원이 찬 이벤트에서만 상태를 받아요. 켜고 끄면 받은 값으로 바로 바꿔요.
 * - 후기: 창을 열 때 받아요. 남기기 · 답글 · 고치기 · 지우기 뒤엔 다시 받고, 하트는 돌려받은 줄로 바로 바꿔요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import {
  deleteEventReview,
  editEventReview,
  fetchEventReviews,
  fetchEventVacancyAlert,
  setEventVacancyAlert,
  toggleEventReviewLike,
  writeEventReview,
  type EventReviewList,
  type EventVacancyAlert,
} from './event-extras';
import { queryKeys } from './queries';
import { toSheetComments } from './use-community';
import { loadedOnly } from './query-client';
import { giveTalkSpark } from '@/lib/talk-spark';

export const eventExtrasKeys = {
  vacancyAlert: (id: string) => ['events', id, 'vacancy-alert'] as const,
  reviews: (id: string) => ['events', id, 'reviews'] as const,
};

/* ───────── 빈자리 알림 ───────── */

/** 내가 이 이벤트의 빈자리 알림을 켜 두었는지 — enabled = 정원이 찬 이벤트일 때만 */
export function useEventVacancyAlert(id: string, enabled: boolean) {
  const q = useQuery({
    queryKey: eventExtrasKeys.vacancyAlert(id),
    queryFn: ({ signal }) => fetchEventVacancyAlert(id, { signal }),
    enabled,
  });
  return { on: !!q.data?.on, ready: q.isSuccess };
}

/** 빈자리 알림 켜기(true) · 끄기(false) — 버튼은 누르자마자 바뀌고, 실패하면 되돌려요 */
export function useSetEventVacancyAlert(id: string) {
  const queryClient = useQueryClient();
  const key = eventExtrasKeys.vacancyAlert(id);
  return useMutation({
    mutationFn: (on: boolean) => setEventVacancyAlert(id, on),
    onMutate: async (on) => {
      await queryClient.cancelQueries({ queryKey: key, ...loadedOnly });
      const prev = queryClient.getQueryData<EventVacancyAlert>(key);
      queryClient.setQueryData<EventVacancyAlert>(key, { on });
      return { prev };
    },
    onSuccess: (v) => queryClient.setQueryData<EventVacancyAlert>(key, v),
    // 켤 수 없던 경우(그새 자리가 났거나 마감 · 409)엔 상세도 새로 받아 버튼을 바꿔요
    onError: (_e, _on, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(key, ctx.prev);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: queryKeys.event(id), exact: true }),
      ]);
    },
  });
}

/* ───────── 후기 ───────── */

/** 후기 목록 — open = 후기 창이 열렸을 때만 받아요 */
export function useEventReviews(id: string, open: boolean) {
  const q = useQuery({
    queryKey: eventExtrasKeys.reviews(id),
    queryFn: ({ signal }) => fetchEventReviews(id, { signal }),
    enabled: open,
  });
  const comments = useMemo(() => toSheetComments(q.data?.rows ?? []), [q.data]);
  return { comments, isError: q.isError, isPending: q.isPending, refetch: q.refetch };
}

function useReviewMutation<V, R>(id: string, fn: (v: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: eventExtrasKeys.reviews(id) }),
  });
}

/** 후기 남기기 · 답글(parentId) */
export const useWriteEventReview = (id: string) =>
  useReviewMutation(id, async ({ content, parentId }: { content: string; parentId?: string | null }) => {
    const r = await writeEventReview(id, content, parentId ?? null);
    // 이달의 소통 스파크는 훅에서 — 부른 쪽 mutate 의 onSuccess 는 빠르게 두 번 보내면 앞의 것이 안 불려요 (점검 2026-12-07)
    giveTalkSpark();
    return r;
  });
/** 내 후기 고치기 */
export const useEditEventReview = (id: string) =>
  useReviewMutation(id, ({ reviewId, content }: { reviewId: string; content: string }) => editEventReview(id, reviewId, content));
/** 내 후기 지우기 */
export const useDeleteEventReview = (id: string) => useReviewMutation(id, (reviewId: string) => deleteEventReview(id, reviewId));

/** 후기 하트 누르기 · 취소 — 돌려받은 줄로 목록을 바로 바꿔요 */
export function useToggleEventReviewLike(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reviewId: string) => toggleEventReviewLike(id, reviewId),
    onSuccess: (r) =>
      queryClient.setQueryData<EventReviewList>(eventExtrasKeys.reviews(id), (data) =>
        data
          ? {
              ...data,
              rows: data.rows.map((t) => ({
                comment: t.comment.id === r.id ? r : t.comment,
                replies: t.replies.map((x) => (x.id === r.id ? r : x)),
              })),
            }
          : data,
      ),
    onError: () => queryClient.invalidateQueries({ queryKey: eventExtrasKeys.reviews(id) }),
  });
}
