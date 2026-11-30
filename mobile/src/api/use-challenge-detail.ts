/**
 * 챌린지 상세 화면 데이터 (api/challenges.ts).
 * - 첫머리(챌린지 정보 · 내 진행 · 최근 인증 2개)는 BFF 한 번 — useChallengeDetail
 * - 인증 탭 · 순위 탭은 그 탭을 열 때만 받아요(enabled) — useChallengeFeed · useChallengeRanking
 * 순위는 오래 캐시해요(queries.ts challengeRankingQuery). 참여 · 찜 mutation 은 use-challenge-lounge 에 있어요(같은 캐시를 고쳐요).
 * 오늘 인증(useVerifyChallenge)은 사진을 먼저 올린 뒤 글을 보내고, 상세 · 피드 · 순위 · 라운지 카드를 다시 받아요.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { CHALLENGE_FEED_PAGE_SIZE, createChallengeVerification, fetchChallengeVerifications, uploadChallengePhoto, type ChallengeDetail } from './challenges';
import { challengeDetailQuery, challengeRankingQuery, queryKeys } from './queries';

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
 * invite: 내가 연 시작 전 챌린지 · join/apply: 참여(승인제면 신청) · pending: 승인 대기 · blocked: 내보내진 사람 ·
 * waiting: 시작 전 참여 확정 · verify/verified: 오늘 인증 / 인증함 · ended: 끝난 챌린지
 */
export type DetailCta = 'invite' | 'join' | 'apply' | 'pending' | 'blocked' | 'waiting' | 'verify' | 'verified' | 'ended';

export function detailCtaOf(c: ChallengeDetail): DetailCta {
  const joined = c.viewerRole === 'HOST' || c.viewerRole === 'MEMBER';
  if (c.progress === 'ENDED') return 'ended';
  if (c.viewerRole === 'PENDING') return 'pending';
  if (c.viewerRole === 'KICKED') return 'blocked';
  if (!joined) return c.joinMode === 'APPROVAL' ? 'apply' : 'join';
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
