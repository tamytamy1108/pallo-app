/**
 * 차단 (api/blocks.ts) — 설정 › 차단한 멤버 목록과 [차단하기] · [차단 해제].
 * 글 · 댓글 · 인증 · 동아리 게시판 · 채팅 · 팔로우 추천은 서버가 차단을 빼고 주니까, 차단 · 해제가 끝나면 받아 둔 목록을 모두 다시 받아요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { fetchBlocks, setBlocked, type BlockPage } from './blocks';
import { queryClient as appQueryClient } from './query-client';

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
 * 차단(on=true) · 해제(on=false) — mutate({ code, name, on, reason }). 성공하면 받아 둔 쿼리를 모두 다시 받아요:
 * 차단은 글 · 댓글 · 인증 · 게시판 · 채팅 · 추천 · 프로필 여러 곳에 걸쳐 있고, 자주 누르는 버튼이 아니라서요.
 * 오류 토스트는 부르는 쪽이 띄워요 (시트마다 문구 · 되돌리기가 달라서).
 */
export function useBlockMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, name, on, reason }: BlockVars) => setBlocked({ code, name }, on, reason),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** 지금 받아 둔 차단 이름 (훅 밖 — 가짜 서버 계산 · 화면을 열 때 한 번 고르기). 아직 안 받았으면 빈 목록 */
export function getBlockedNamesSnapshot(): string[] {
  return appQueryClient.getQueryData<BlockPage>(blockKeys.all)?.items.map((m) => m.displayName) ?? [];
}
