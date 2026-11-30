/**
 * 회원 탈퇴 훅 (탈퇴 화면). 서버 탈퇴(6 DELETE /me)가 성공해야 이 기기에 남긴 내 기록(진도 · 포인트 · 꾸미기 · 설정 …)도 지워요.
 * 실패하면 기기 기록은 그대로 두고 에러만 돌려줘요 (화면이 알려요).
 * 로그인 토큰은 여기서 지우지 않아요 — 끝 화면의 [처음으로] 가 logout() 으로 지우면 로그인 상태(api/session.tsx)가 첫 화면으로 보내요.
 */
import { useMutation } from '@tanstack/react-query';

import { clearSavedData } from '@/lib/store';

import { deleteAccount } from './me';

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (reasons: string[]) => deleteAccount(reasons),
    onSuccess: () => clearSavedData(),
  });
}
