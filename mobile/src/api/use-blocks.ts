/**
 * 차단 (api/blocks.ts) — 설정 › 차단한 멤버 목록과 [차단하기] · [차단 해제].
 * 글 · 댓글 · 인증 · 동아리 게시판 · 채팅 · 팔로우 추천은 서버가 차단을 빼고 주니까, 차단 · 해제가 끝나면 그 목록들을 다시 받아요.
 */
import { useMutation, useQuery, useQueryClient, type Query } from '@tanstack/react-query';

import { fetchBlocks, setBlocked, type BlockPage } from './blocks';
import { queryClient as appQueryClient, loadedOnly } from './query-client';

/** 설정에서 한 번에 받는 줄 수 (차단은 많지 않아요 — 넘으면 앞 50명만) */
const BLOCK_PAGE = 50;

export const blockKeys = { all: ['blocks'] as const };

/** 내가 차단한 멤버 (앞 50명) + 전체 수 */
export function useBlockList(enabled = true) {
  return useQuery({
    queryKey: blockKeys.all,
    queryFn: ({ signal }) => fetchBlocks({ limit: BLOCK_PAGE }, { signal }),
    enabled,
  });
}

/** 차단한 멤버 이름 — 기기 예시 글(라운지 · 스토리 · 챌린지 예시)을 거를 때만 써요. 서버 글은 서버가 이미 뺐어요 */
export function useBlockedNames(): string[] {
  const q = useBlockList();
  return q.data?.items.map((m) => m.displayName) ?? [];
}

type BlockVars = { code: string; name: string; on: boolean; reason?: string | null };

/**
 * 서버가 차단한 · 나를 차단한 사람을 빼고 주는 목록의 키 앞부분 — 커뮤니티 글 · 댓글 · 좋아요한 사람, 챌린지 · 인증 · 댓글,
 * 번개 · 동아리(라운지 · 상세 · 게시판 · 채팅), 이벤트 참여자, 라운지 미리보기 · 새 글 수, 프로필 · 참여 중 · 팔로우 · 추천, 랭킹, 차단 목록,
 * 내 것 가운데 남이 일으킨 것(알림함 · 번개 참여 신청 · 내 모임 · 마이 숫자 — 팔로잉 · 팔로워 · 참여 중).
 * 예전엔 받아 둔 쿼리를 통째로(invalidateQueries()) 다시 받아서 진도 · 교재 · 맵까지 한꺼번에 다시 받았어요.
 */
const BLOCK_AFFECTED = new Set(['blocks', 'community', 'challenges', 'meet-lounge', 'hangouts', 'clubs', 'events', 'lounge', 'members', 'follows', 'follow-recommendations', 'ranking']);
const BLOCK_AFFECTED_ME = new Set(['notifications', 'hangout-join-requests', 'meets', 'mypage']);
const blockAffected = ({ queryKey: [root, sub] }: Query) =>
  typeof root === 'string' && (BLOCK_AFFECTED.has(root) || (root === 'me' && typeof sub === 'string' && BLOCK_AFFECTED_ME.has(sub)));

/**
 * 차단(on=true) · 해제(on=false) — mutate({ code, name, on, reason }).
 * 해제는 설정 › 차단한 멤버 줄을 바로 빼고 수를 줄여요 (실패하면 되돌려요). 끝나면 차단이 걸리는 목록만 다시 받아요.
 * 오류 토스트는 부르는 쪽이 띄워요 (시트마다 문구 · 되돌리기가 달라서).
 */
export function useBlockMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, name, on, reason }: BlockVars) => setBlocked({ code, name }, on, reason),
    onMutate: async ({ code, on }: BlockVars) => {
      if (on) return { prev: undefined };
      await queryClient.cancelQueries({ queryKey: blockKeys.all, ...loadedOnly });
      const prev = queryClient.getQueryData<BlockPage>(blockKeys.all);
      if (prev?.items.some((m) => m.code === code)) {
        queryClient.setQueryData<BlockPage>(blockKeys.all, { ...prev, items: prev.items.filter((m) => m.code !== code), total: Math.max(0, prev.total - 1) });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(blockKeys.all, ctx.prev);
    },
    onSettled: () => queryClient.invalidateQueries({ predicate: blockAffected }),
  });
}

/** 지금 받아 둔 차단 이름 (훅 밖 — 가짜 서버 계산 · 화면을 열 때 한 번 고르기). 아직 안 받았으면 빈 목록 */
export function getBlockedNamesSnapshot(): string[] {
  return appQueryClient.getQueryData<BlockPage>(blockKeys.all)?.items.map((m) => m.displayName) ?? [];
}
