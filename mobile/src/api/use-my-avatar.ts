/**
 * 내 캐릭터 동기화 — GET /me/avatar 를 받아 state/avatar 에 넣어요(저장한 모습 · 가진 것).
 * 로그인 · 가입을 마친 뒤 루트 레이아웃(MyAvatarSync)이 부르고, 앱으로 돌아올 때 다시 받아요.
 * 꾸미기 화면은 열 때마다 새로 받아 저장한 모습을 맞춰 둬요 (useFreshMyAvatar). 가진 것은 카탈로그(api/use-avatar-catalog)가 맞춰요.
 * 홈 맵 · 마이 · 프로필 · 꾸미기는 state/avatar 를 그대로 읽어요. 저장(POST) 응답도 같은 곳에 넣어요(api/avatar.ts).
 */
import { useMutation, useQuery, useQueryClient, type UseMutationOptions } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { Avatar } from '@/data/my';

import { applyServer, saveAvatar, type PurchaseResult } from './avatar';
import { myAvatarQuery, queryKeys } from './queries';
import type { MySparks } from './sparks';

function useApplyMyAvatar(refetchOnMount: boolean | 'always') {
  const q = useQuery({ ...myAvatarQuery(), refetchOnMount });
  const { data } = q;
  useEffect(() => {
    if (data) applyServer(data);
  }, [data]);
  return q;
}

export function useSyncMyAvatar() {
  useApplyMyAvatar(true);
}

/**
 * 꾸미기 화면용 — 화면을 처음 그릴 때 늘 다시 받아 저장한 모습을 서버 값으로 맞춰요 (다른 기기에서 바꾼 모습).
 * 돌려주는 값 = 이번에 연 뒤 받기를 마쳤는지 (실패해도 true)
 */
export function useFreshMyAvatar(): boolean {
  const q = useApplyMyAvatar('always');
  return q.isFetchedAfterMount || q.isError;
}

/** 루트 레이아웃에 두는 빈 칸 — 화면 없이 내 캐릭터만 맞춰요 */
export function MyAvatarSync() {
  useSyncMyAvatar();
  return null;
}

type SaveVars = { look: Avatar; expectedCost: number };

/**
 * POST /me/avatar — 저장하기 (살 게 있으면 스파크를 빼고). 남은 잔액을 스파크 쿼리에 바로 넣고, 스파크 · 마이 집계를 다시 받아요.
 * 산 것이 가진 것(카탈로그 owned)이 되도록 카탈로그도 다시 받아요
 */
export function useSaveAvatar(opts: Pick<UseMutationOptions<PurchaseResult, Error, SaveVars>, 'onSuccess' | 'onError'> = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ look, expectedCost }: SaveVars) => saveAvatar(look, expectedCost),
    ...opts,
    onSuccess: (...args) => {
      const [r] = args;
      queryClient.setQueryData<MySparks>(queryKeys.mySparks, (old) => (old ? { ...old, balance: r.sparks } : old));
      void queryClient.invalidateQueries({ queryKey: queryKeys.mySparks });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myPage });
      void queryClient.invalidateQueries({ queryKey: queryKeys.assetCatalog });
      return opts.onSuccess?.(...args);
    },
  });
}
