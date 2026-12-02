/**
 * 팔로우 (api/follows.ts) — 팔로잉 · 팔로워 목록을 시트 줄 모양으로 바꾸고, [팔로우] 버튼을 낙관적으로 바꿔요.
 * 누르면 버튼 · 숫자가 바로 바뀌고, 서버가 실패하면 되돌린 뒤 오류 토스트를 띄워요. 끝나면 프로필 · 마이 · 목록을 다시 받아요.
 */
import { infiniteQueryOptions, useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';

import { showToast } from '@/components/ui/toast';
import { avFresh, type Avatar } from '@/data/my';

import { fromLook } from './avatar';
import type { Page } from './client';
import { apiErrorMessage } from './errors';
import { fetchFollowList, fetchFollowRecommendations, setFollowing, type FollowMember, type FollowRecommendation, type FollowSide } from './follows';
import type { MemberProfile } from './member-profile';
import type { MyPage } from './my-page';
import { queryKeys } from './queries';

/** 한 번에 받는 줄 수 — 끝까지 내리면 다음 쪽 */
const FOLLOW_PAGE = 20;

export const followKeys = {
  all: ['follows'] as const,
  /** owner null = 내 목록 */
  list: (owner: string | null, side: FollowSide) => ['follows', owner ?? 'me', side] as const,
  /** 추천은 목록(무한 쪽)과 모양이 달라 'follows' 밖에 둬요 — 팔로우할 때 목록 줄 고치기가 건드리지 않게 */
  recommendations: ['follow-recommendations'] as const,
};

/** 추천 카드 수 */
const RECOMMEND_LIMIT = 6;

/** 시트 한 줄 */
export type FollowRowView = {
  code: string;
  name: string;
  /** 아직 캐릭터를 안 고른 사람은 기본 모습 */
  av: Avatar;
  /** 연동된 지점 — 없으면 빈 글자 */
  branch: string;
  on: boolean;
  me: boolean;
};

export function toFollowRow(m: FollowMember): FollowRowView {
  return { code: m.code, name: m.displayName, av: m.avatar ? fromLook(m.avatar) : avFresh(), branch: m.branchName ?? '', on: m.viewerFollowing, me: m.me };
}

/** 팔로잉 · 팔로워 목록 쿼리 (서버 모양 그대로) — 화면 밖에서 미리 받을 때 (홈 '함께 가자' 띄울지) */
export function followListQuery(owner: string | null, side: FollowSide) {
  return infiniteQueryOptions({
    queryKey: followKeys.list(owner, side),
    queryFn: ({ pageParam, signal }) => fetchFollowList({ owner, side, cursor: pageParam, limit: FOLLOW_PAGE }, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** 팔로잉 · 팔로워 목록 — owner null 이면 내 목록. fetchNextPage 로 다음 쪽 */
export function useFollowList(owner: string | null, side: FollowSide, enabled = true) {
  return useInfiniteQuery({
    ...followListQuery(owner, side),
    enabled,
    select: (data) => data.pages.flatMap((p) => p.items).map(toFollowRow),
  });
}

/** 추천 한 줄 — 목록 줄 + 이유('○○님이 팔로우 중') */
export type FollowRecommendationView = FollowRowView & { via: string | null };

/**
 * 팔로우 추천 (프로필 '이런 멤버도 있어요') — 서버가 임의로 골라서 열 때마다 바뀌어요. 팔로우하면 그 줄의 on 만 바꾸고
 * 다시 받지 않아요 (카드가 뒤섞이지 않게) — 다음에 열 때 새로 받아요.
 * TODO(고도화) 추천 기준이 임시예요 (내 팔로잉의 팔로잉에서 무작위) — api/follows fetchFollowRecommendations 참고.
 */
export function useFollowRecommendations(enabled: boolean) {
  return useQuery({
    queryKey: followKeys.recommendations,
    queryFn: ({ signal }) => fetchFollowRecommendations(RECOMMEND_LIMIT, { signal }),
    enabled,
    // 화면을 새로 열 때만 새로 받아요 (열려 있는 동안은 그대로)
    staleTime: Infinity,
    refetchOnMount: 'always',
    select: (d): FollowRecommendationView[] => d.items.map((r) => ({ ...toFollowRow(r.member), via: r.viaDisplayName })),
  });
}

type FollowVars = { code: string; on: boolean };

/**
 * [팔로우] · [팔로잉] 버튼 — mutate({ code, on }). 프로필 캐시(버튼 · 팔로워 수)와 열려 있는 목록 줄을 먼저 바꾸고,
 * 실패하면 되돌려요. invalidate 는 여기서 (프로필 · 마이 숫자 · 목록).
 */
export function useFollowMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, on }: FollowVars) => setFollowing(code, on),
    onMutate: async ({ code, on }: FollowVars) => {
      const profileKey = queryKeys.memberProfile(code);
      await Promise.all([queryClient.cancelQueries({ queryKey: profileKey }), queryClient.cancelQueries({ queryKey: followKeys.all })]);
      const profile = queryClient.getQueryData<MemberProfile>(profileKey);
      const lists = queryClient.getQueriesData<InfiniteData<Page<FollowMember>>>({ queryKey: followKeys.all });
      const myPage = queryClient.getQueryData<MyPage>(queryKeys.myPage);
      const was = profile?.follow.viewerFollowing ?? lists.flatMap(([, d]) => d?.pages ?? []).flatMap((p) => p.items).find((m) => m.code === code)?.viewerFollowing;
      const delta = was === undefined || was === on ? 0 : on ? 1 : -1;
      if (profile) {
        queryClient.setQueryData<MemberProfile>(profileKey, { ...profile, follow: { ...profile.follow, viewerFollowing: on, followers: Math.max(0, profile.follow.followers + delta) } });
      }
      if (myPage && delta) {
        queryClient.setQueryData<MyPage>(queryKeys.myPage, { ...myPage, follow: { ...myPage.follow, following: Math.max(0, myPage.follow.following + delta) } });
      }
      for (const [key, d] of lists) {
        if (!d) continue;
        queryClient.setQueryData<InfiniteData<Page<FollowMember>>>(key, {
          ...d,
          pages: d.pages.map((p) => ({ ...p, items: p.items.map((m) => (m.code === code ? { ...m, viewerFollowing: on } : m)) })),
        });
      }
      const recs = queryClient.getQueryData<{ items: FollowRecommendation[] }>(followKeys.recommendations);
      if (recs) {
        queryClient.setQueryData(followKeys.recommendations, {
          items: recs.items.map((r) => (r.member.code === code ? { ...r, member: { ...r.member, viewerFollowing: on } } : r)),
        });
      }
      return { profile, lists, myPage, recs };
    },
    onError: (e, { code }, ctx) => {
      if (ctx?.profile) queryClient.setQueryData(queryKeys.memberProfile(code), ctx.profile);
      if (ctx?.myPage) queryClient.setQueryData(queryKeys.myPage, ctx.myPage);
      for (const [key, d] of ctx?.lists ?? []) queryClient.setQueryData(key, d);
      if (ctx?.recs) queryClient.setQueryData(followKeys.recommendations, ctx.recs);
      showToast(apiErrorMessage(e));
    },
    onSettled: () => {
      // 남의 프로필(팔로워 수) · 내 프로필(팔로잉 수)이 다 ['members', code, 'profile'] 아래예요
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myPage });
      void queryClient.invalidateQueries({ queryKey: followKeys.all });
    },
  });
}
