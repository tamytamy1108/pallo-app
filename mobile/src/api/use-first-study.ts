import { useQuery } from '@tanstack/react-query';

import type { MeFirstStudy, MeResponse } from './me';
import { meQuery } from './queries';

/**
 * 첫 스터디 — 받아 둔 /me 의 firstStudy 그대로 (서버 판정 · 단일 출처). 아직 한 번도 출석하지 않은 멤버면 처음 올 회차, 아니면 null.
 * /me 를 받는 건 로그인 상태(api/session)가 해요 — 여기서는 보내지 않아요. QR 출석에 성공하면 /me 를 다시 받아서(api/use-today-courses useCheckIn)
 * 첫 출석이었으면 null 로 바뀌어요. 서버가 아직 firstStudy 를 안 주면(옛 서버) null.
 */
export function useFirstStudy(): MeFirstStudy | null {
  const { data } = useQuery({ ...meQuery(), enabled: false, select: selectFirstStudy });
  return data ?? null;
}

const selectFirstStudy = (me: MeResponse) => me.firstStudy ?? null;
