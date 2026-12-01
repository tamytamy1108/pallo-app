/**
 * 내 스파크 (GET /me/sparks) — 마이 카드 잔액 · 꾸미기 위 잔액 · '모으는 방법' 시트가 같은 쿼리를 나눠 써요.
 * 탭 화면(마이)은 계속 켜져 있어서, 화면으로 돌아올 때 받아 둔 값이 오래됐으면 다시 받아요 (출석 · 모임 보상은 다른 화면에서 쌓여요).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { useMe } from '@/state/me';

import { apiConfig } from './config';
import { mySparksQuery, queryKeys } from './queries';

export function useMySparks() {
  const queryClient = useQueryClient();
  const q = useQuery(mySparksQuery());
  useFocusEffect(
    useCallback(() => {
      void queryClient.refetchQueries({ queryKey: queryKeys.mySparks, stale: apiConfig.useMock ? undefined : true });
    }, [queryClient]),
  );
  useMockDeviceRefetch();
  return q;
}

/** 가짜 서버만: 기기 잔액(state/me sparks)이 바뀌면 바로 다시 받아요. 진짜 서버는 스파크를 움직이는 API 의 mutation 이 무효화해요 */
function useMockDeviceRefetch() {
  const queryClient = useQueryClient();
  const sparks = useMe((s) => s.sparks);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (apiConfig.useMock) void queryClient.invalidateQueries({ queryKey: queryKeys.mySparks });
  }, [queryClient, sparks]);
}
