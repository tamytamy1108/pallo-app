import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { MeResponse } from './me';
import { meQuery, queryKeys } from './queries';
import { completeTutorial, TUTORIAL_FIELD, type MeTutorials, type TutorialKind } from './tutorials';

const NONE: MeTutorials = { firstGuide: false, memberGuide: false };

/**
 * 지금 띄울 튜토리얼 — 받아 둔 /me 그대로 (서버 판정 · 단일 출처). /me 를 받는 건 로그인 상태(api/session)가 해요 — 여기서는 보내지 않아요.
 * 연동 승인 · 가입 끝내기 뒤에 /me 를 다시 받으면(푸시 · 앱으로 돌아옴 · 켜기) 바뀐 값이 저절로 들어와요.
 * 서버가 아직 tutorials 를 안 주면(옛 서버) 아무것도 띄우지 않아요.
 */
export function useTutorialsDue(): MeTutorials {
  const { data } = useQuery({ ...meQuery(), enabled: false, select: selectTutorials });
  return data ?? NONE;
}

const selectTutorials = (me: MeResponse) => me.tutorials ?? NONE;

/**
 * 튜토리얼 끝내기 — 받아 둔 /me 의 그 칸을 바로 false 로 바꿔서 다시 받기 전에 또 뜨지 않게 해요.
 * 끝나면(성공 · 실패 모두) /me 를 다시 받아 서버 값에 맞춰요 — 끝내기 전에 출발한 /me 가 옛 값(true)으로 덮었어도 바로잡히고,
 * 실패했으면 다시 true 가 되어 다음에 홈에 오면 또 떠요.
 */
export function useCompleteTutorial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (kind: TutorialKind) => completeTutorial(kind),
    onMutate: async (kind) => {
      // 이미 보내 둔 /me 가 끝내기 전 값(true)으로 돌아와 덮지 않게
      await queryClient.cancelQueries({ queryKey: meQuery().queryKey, exact: true });
      queryClient.setQueryData(meQuery().queryKey, (old) =>
        old?.tutorials ? { ...old, tutorials: { ...old.tutorials, [TUTORIAL_FIELD[kind]]: false } } : old,
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.me, exact: true }),
  });
}
