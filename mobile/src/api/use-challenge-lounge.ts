/**
 * 라운지 '챌린지' 탭 데이터 (api/challenges.ts). 섹션 나누기 · 정렬 · 숫자는 서버가 정해서, 여기서는 받은 그대로 넘겨요.
 * 칩 '전체' · '참여 중' 은 같은 응답을 나눠 보여 주는 것이라 다시 받지 않아요 — 분류 칩만 category 를 바꿔 새로 받아요.
 * 참여 · 찜 뒤에는 챌린지 목록(모든 분류) · 상세 · 마이 › 찜한 챌린지 · 마이 탭 개수를 다시 받아요(찜 하트는 라운지 · 상세 캐시를 바로 고쳐요).
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

import {
  createChallenge,
  joinChallenge,
  setChallengeSaved,
  uploadChallengeCover,
  type ChallengeCreateBody,
  type ChallengeDetailScreen,
  type ChallengeLounge,
  type ChallengeSummary,
} from './challenges';
import { challengeCategoriesQuery, challengeLoungeQuery, queryKeys } from './queries';
import { loadedOnly } from './query-client';

/** category: 분류 코드 (CHALLENGE_CATEGORY 마스터데이터) · null 이면 전 분류 */
export function useChallengeLounge(category: string | null) {
  return useQuery(challengeLoungeQuery(category));
}

/**
 * 분류 칩 목록을 미리 받아 둬요 — 챌린지 탭이 다 그려지고 쉬는 틈(1초 뒤)에 한 번. 칩을 누르면 기다림 없이 바로 바뀌어요.
 * 이미 받아 둔(30초 안) 분류는 다시 받지 않아요 (prefetchQuery 가 staleTime 을 지켜요) · 2026-12-07 사용자 결정 (당근 · 토스처럼)
 */
export function usePrefetchChallengeCategories(codes: string[] | undefined) {
  const queryClient = useQueryClient();
  const key = (codes ?? []).join(',');
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => key.split(',').forEach((c) => void queryClient.prefetchQuery(challengeLoungeQuery(c))), PREFETCH_AFTER_MS);
    return () => clearTimeout(t);
  }, [key, queryClient]);
}

/** 화면이 다 그려진 뒤 미리 받기를 시작하는 때 — 처음 그리는 일과 겹치지 않게 */
export const PREFETCH_AFTER_MS = 1000;

/**
 * 챌린지 목록을 서버에서 다시 받게 하는 함수 — 관리자 승인 · 반려처럼 서버에서 바뀐 걸 알림으로 보고 들어올 때 (라운지 ?tab=chal).
 * 라운지 탭 화면은 한 번 그려진 채 남아서, 이걸 부르지 않으면 처음 받은 목록이 그대로예요.
 */
export function useRefreshChallenges() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.challengesAll });
  }, [queryClient]);
}

/** 분류 칩 (마스터데이터 code · 이름, 콘솔 정렬 순서) */
export function useChallengeCategories() {
  return useQuery(challengeCategoriesQuery());
}

const refetchAfterChange = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.challengesAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.savedChallenges }),
    queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
  ]);

/** 받아 둔 라운지 목록(모든 분류) 안의 같은 챌린지 카드를 한 번에 고쳐요 — 같은 챌린지가 핫 · 진행 중에 함께 있을 수 있어요 */
function patchCachedCard(queryClient: QueryClient, id: string, fn: (c: ChallengeSummary) => ChallengeSummary) {
  queryClient.setQueriesData<ChallengeLounge>({ queryKey: queryKeys.challengeLoungeAll }, (old) => {
    if (!old) return old;
    const map = (L: ChallengeSummary[]) => L.map((c) => (c.id === id ? fn(c) : c));
    return { ...old, hot: map(old.hot), running: map(old.running), joined: map(old.joined), upcoming: map(old.upcoming) };
  });
}

/** 참여하기 · 도전 신청 — 승인 없이 바로 참여(MEMBER)해요 */
export function useJoinChallenge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => joinChallenge(id),
    // 섹션이 바뀌니(진행 중 → 참여 중) 서버 목록을 다시 받아요
    onSettled: () => refetchAfterChange(queryClient),
  });
}

/** 찜 · 찜 취소 — 하트는 누르자마자 바뀌고, 실패하면 누르기 전으로 되돌려요 */
export function useSetChallengeSaved() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => setChallengeSaved(id, on),
    onMutate: async ({ id, on }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: queryKeys.challengeLoungeAll, ...loadedOnly }),
        queryClient.cancelQueries({ queryKey: queryKeys.challengeDetail(id), ...loadedOnly }),
      ]);
      const lounges = queryClient.getQueriesData<ChallengeLounge>({ queryKey: queryKeys.challengeLoungeAll });
      const detail = queryClient.getQueryData<ChallengeDetailScreen>(queryKeys.challengeDetail(id));
      patchCachedCard(queryClient, id, (c) => ({ ...c, saved: on }));
      // 상세 화면의 하트도 같은 값으로
      queryClient.setQueryData<ChallengeDetailScreen>(queryKeys.challengeDetail(id), (old) => (old ? { ...old, challenge: { ...old.challenge, saved: on } } : old));
      return { lounges, detail };
    },
    // 누르기 전으로 되돌려요 (예전엔 챌린지 목록 · 상세를 모두 다시 받았어요)
    onError: (_e, { id }, ctx) => {
      for (const [k, d] of ctx?.lounges ?? []) queryClient.setQueryData(k, d);
      if (ctx?.detail) queryClient.setQueryData(queryKeys.challengeDetail(id), ctx.detail);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.savedChallenges }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      ]),
  });
}

/**
 * 챌린지 열기(개설 신청) — cover 는 기기 uri(있으면 먼저 올려 서버 path 로 바꿔 보내요). 승인 대기로 만들어져 라운지에는
 * 승인 뒤에 보이지만, 목록 · 마이 숫자가 맞도록 챌린지 캐시를 다시 받아요.
 */
export function useCreateChallenge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, cover }: { body: Omit<ChallengeCreateBody, 'imagePath'>; cover: string | null }) => {
      const imagePath = cover ? await uploadChallengeCover(cover) : null;
      return createChallenge({ ...body, imagePath });
    },
    onSuccess: () => refetchAfterChange(queryClient),
  });
}
