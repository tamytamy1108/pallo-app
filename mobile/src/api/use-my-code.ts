import { useQuery } from '@tanstack/react-query';

import { meQuery } from './queries';

/** 내 계정 코드 (GET /me — 로그인 상태가 이미 받아 둔 캐시) — 서버 목록(동아리 멤버 · 번개 참여자 …)에서 '나'를 찾을 때 써요 */
export function useMyCode(): string | null {
  return useQuery(meQuery()).data?.code ?? null;
}
