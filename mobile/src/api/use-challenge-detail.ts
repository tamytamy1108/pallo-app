/**
 * 챌린지 상세 화면 데이터 (api/challenges.ts).
 * - 첫머리(챌린지 정보 · 내 진행 · 최근 인증 2개)는 BFF 한 번 — useChallengeDetail
 * - 인증 탭 · 순위 탭은 그 탭을 열 때만 받아요(enabled) — useChallengeFeed · useChallengeRanking
 * 순위는 오래 캐시해요(queries.ts challengeRankingQuery). 참여 · 찜 mutation 은 use-challenge-lounge 에 있어요(같은 캐시를 고쳐요).
 * 오늘 인증(useVerifyChallenge)은 사진을 먼저 올린 뒤 글을 보내고, 상세 · 피드 · 순위 · 라운지 카드를 다시 받아요.
 * 인증 좋아요(useLikeChallengeVerification) · 댓글 창(useChallengeVerificationComments · useChallengeVerificationCommentActions)도 여기.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import {
  addChallengeVerificationComment,
  CHALLENGE_FEED_PAGE_SIZE,
  createChallengeVerification,
  deleteChallengeVerificationComment,
  editChallengeVerificationComment,
  fetchChallengeVerificationComments,
  fetchChallengeVerifications,
  setChallengeVerificationLiked,
  toggleChallengeVerificationCommentLike,
  uploadChallengePhoto,
  type ChallengeDetail,
  type ChallengeDetailScreen,
  type ChallengeVerificationPost,
} from './challenges';
import type { CommunityCommentList } from './community';
import { challengeDetailQuery, challengeRankingQuery, queryKeys } from './queries';
import { toSheetComments } from './use-community';
import { loadedOnly } from './query-client';

export function useChallengeDetail(id: string) {
  return useQuery(challengeDetailQuery(id));
}

/** 인증 탭 — 최신순, 아래로 내리면 다음 쪽(fetchNextPage). open 이 false 면 받지 않아요 */
export function useChallengeFeed(id: string, open: boolean) {
  const q = useInfiniteQuery({
    queryKey: queryKeys.challengeVerifications(id),
    queryFn: ({ pageParam, signal }) => fetchChallengeVerifications(id, pageParam, { signal }),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.length < CHALLENGE_FEED_PAGE_SIZE ? undefined : all.length + 1),
    enabled: open,
  });
  const posts = useMemo(() => (q.data?.pages ?? []).flat(), [q.data]);
  return { ...q, posts };
}

/** 순위 탭 — open 이 false 면 받지 않아요. 10분 안에 다시 열면 서버를 부르지 않아요 */
export function useChallengeRanking(id: string, open: boolean) {
  return useQuery({ ...challengeRankingQuery(id), enabled: open });
}

/**
 * 상세 아래 고정 버튼이 할 일 — 뷰어 관계(viewerRole) · 기간(progress) · 오늘 인증 여부로 정해요.
 * invite: 내가 연 시작 전 챌린지 · join: 참여(승인 없이 바로) · blocked: 내보내진 사람 ·
 * waiting: 시작 전 참여 확정 · verify/verified: 오늘 인증 / 인증함 · ended: 끝난 챌린지
 */
export type DetailCta = 'invite' | 'join' | 'blocked' | 'waiting' | 'verify' | 'verified' | 'ended';

export function detailCtaOf(c: ChallengeDetail): DetailCta {
  const joined = c.viewerRole === 'HOST' || c.viewerRole === 'MEMBER';
  if (c.progress === 'ENDED') return 'ended';
  if (c.viewerRole === 'KICKED') return 'blocked';
  if (!joined) return 'join';
  if (c.progress === 'UPCOMING') return c.viewerRole === 'HOST' ? 'invite' : 'waiting';
  return c.myProgress?.verifiedToday ? 'verified' : 'verify';
}

/** 오늘 인증 올리기 — photos 는 기기 uri (서버에 올려 path 로 바꿔 보내요) */
export function useVerifyChallenge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, content, photos }: { id: string; content: string; photos: string[] }) => {
      const imagePaths = await Promise.all(photos.map(uploadChallengePhoto));
      return createChallengeVerification(id, { content: content.trim() || null, imagePaths });
    },
    // 상세(내 진행 · 최근 인증) · 인증 탭 · 순위(오래 캐시하지만 내 인증이면 바뀌니까) · 라운지 카드 '오늘 인증' 을 다시 받아요
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.challengesAll }),
  });
}

/* ───────── 인증 좋아요 · 댓글 ───────── */

/** 캐시에 든 인증 글(인증 탭 쪽들 · 상세 최근 인증)을 한 번에 고쳐요 */
function patchCachedVerification(queryClient: QueryClient, id: string, postId: number, fn: (v: ChallengeVerificationPost) => ChallengeVerificationPost) {
  const one = (v: ChallengeVerificationPost) => (v.id === postId ? fn(v) : v);
  queryClient.setQueryData<InfiniteData<ChallengeVerificationPost[]>>(queryKeys.challengeVerifications(id), (d) => (d ? { ...d, pages: d.pages.map((pg) => pg.map(one)) } : d));
  queryClient.setQueryData<ChallengeDetailScreen>(queryKeys.challengeDetail(id), (d) => (d ? { ...d, recentVerifications: d.recentVerifications.map(one) } : d));
}

/**
 * 인증 좋아요 켜기 · 끄기 — 먼저 켜 보이고, 서버가 준 수로 맞춰요. 실패하면 누르기 전으로 되돌려요
 * (예전엔 인증 탭 · 상세를 통째로 다시 받아서 하트 하나 실패에 목록이 깜빡였어요)
 */
export function useLikeChallengeVerification(id: string) {
  const queryClient = useQueryClient();
  const feedKey = queryKeys.challengeVerifications(id);
  const detailKey = queryKeys.challengeDetail(id);
  return useMutation({
    mutationFn: ({ postId, on }: { postId: number; on: boolean }) => setChallengeVerificationLiked(id, postId, on),
    onMutate: async ({ postId, on }) => {
      // 받는 중인 목록이 늦게 와서 누른 하트를 덮지 않게 — 이미 받은 것만 멈춰요 (처음 받는 중인 인증 탭은 그대로 — query-client loadedOnly)
      await Promise.all([queryClient.cancelQueries({ queryKey: feedKey, ...loadedOnly }), queryClient.cancelQueries({ queryKey: detailKey, ...loadedOnly })]);
      const feed = queryClient.getQueryData<InfiniteData<ChallengeVerificationPost[]>>(feedKey);
      const detail = queryClient.getQueryData<ChallengeDetailScreen>(detailKey);
      patchCachedVerification(queryClient, id, postId, (v) => (v.viewerLiked === on ? v : { ...v, viewerLiked: on, likeCount: Math.max(0, v.likeCount + (on ? 1 : -1)) }));
      return { feed, detail };
    },
    onSuccess: (post) => patchCachedVerification(queryClient, id, post.id, (v) => ({ ...v, likeCount: post.likeCount, viewerLiked: post.viewerLiked })),
    onError: (_e, _v, ctx) => {
      if (ctx?.feed) queryClient.setQueryData(feedKey, ctx.feed);
      if (ctx?.detail) queryClient.setQueryData(detailKey, ctx.detail);
    },
  });
}

/** 인증 댓글 창 목록 — 창을 열었을 때만 받아요 */
export function useChallengeVerificationComments(id: string, postId: number | null) {
  const q = useQuery({
    queryKey: queryKeys.challengeVerificationComments(id, postId ?? 0),
    queryFn: ({ signal }) => fetchChallengeVerificationComments(id, postId as number, { signal }),
    enabled: postId != null,
  });
  const comments = useMemo(() => toSheetComments(q.data?.rows ?? []), [q.data]);
  return { q, comments };
}

/** 댓글 창 목록과 인증 글의 댓글 수(인증 탭 · 최근 인증)를 다시 받아요 */
const refreshComments = (queryClient: QueryClient, id: string, postId: number) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.challengeVerificationComments(id, postId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.challengeVerifications(id) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.challengeDetail(id) }),
  ]);

/** 인증 댓글 · 답글 · 고치기 · 지우기 · 댓글 하트 — 창이 먼저 바꿔 보이고, 끝나면 서버 목록으로 맞춰요 */
export function useChallengeVerificationCommentActions(id: string, postId: number | null) {
  const queryClient = useQueryClient();
  const pid = postId ?? 0;
  const add = useMutation({
    mutationFn: ({ content, parentId }: { content: string; parentId?: string | null }) => addChallengeVerificationComment(id, pid, content, parentId ?? null),
    onSettled: () => refreshComments(queryClient, id, pid),
  });
  const edit = useMutation({
    mutationFn: ({ commentId, content }: { commentId: string; content: string }) => editChallengeVerificationComment(id, pid, commentId, content),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.challengeVerificationComments(id, pid) }),
  });
  const remove = useMutation({
    mutationFn: (commentId: string) => deleteChallengeVerificationComment(id, pid, commentId),
    onSettled: () => refreshComments(queryClient, id, pid),
  });
  const like = useMutation({
    mutationFn: (commentId: string) => toggleChallengeVerificationCommentLike(id, pid, commentId),
    onSuccess: (c) =>
      queryClient.setQueryData<CommunityCommentList>(queryKeys.challengeVerificationComments(id, pid), (data) =>
        data
          ? {
              ...data,
              rows: data.rows.map((t) => ({
                comment: t.comment.id === c.id ? { ...t.comment, likeCount: c.likeCount, viewerLiked: c.viewerLiked } : t.comment,
                replies: t.replies.map((r) => (r.id === c.id ? { ...r, likeCount: c.likeCount, viewerLiked: c.viewerLiked } : r)),
              })),
            }
          : data,
      ),
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.challengeVerificationComments(id, pid) }),
  });
  return { add, edit, remove, like };
}
