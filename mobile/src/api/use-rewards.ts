/**
 * 내 보상 아이템 장부 — 내 리워드 보상 칸 · 받은 창(RewardHost) · 꾸미기(?try= · 잠긴 칸) · 시즌 아이템 시트가 같이 써요.
 * 실서버: GET /me/rewards (api/rewards) — 규칙 · 진행 · 받음 · 본 것 모두 서버 값. 받은 창을 닫으면 POST /me/rewards/seen.
 * 가짜 서버: 기기 값(state/rewards · data/rewards) 그대로.
 * 화면은 이 모양만 봐요(어디서 왔는지 몰라도 돼요).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { REWARDS, type RewardRule } from '@/data/rewards';
import { markRewardSeen as markDeviceSeen, useRewards as useDeviceRewards } from '@/state/rewards';

import { apiConfig } from './config';
import { myRewardsQuery, queryKeys } from './queries';
import { postRewardsSeen, toRewardRule, type MyReward } from './rewards';
import { loadedOnly } from './query-client';

export type RewardBook = {
  /** 보여 줄 보상 (콘솔 순서) */
  rules: RewardRule[];
  byId: Record<string, RewardRule>;
  /** 보상마다 지금까지 센 수 */
  progress: Record<string, number>;
  /** 받은 때 (ms) */
  got: Record<string, number>;
  /** 받은 창을 아직 안 본 보상 하나 */
  unseen: string | null;
  /** 아이템 키로 그 아이템을 주는 보상 */
  ofItem: (key: string) => RewardRule | undefined;
};

function bookOf(rules: RewardRule[], progress: Record<string, number>, got: Record<string, number>, unseen: string | null): RewardBook {
  return { rules, byId: Object.fromEntries(rules.map((r) => [r.id, r])), progress, got, unseen, ofItem: (key) => rules.find((r) => r.items.includes(key)) };
}

/** 서버 응답 → 장부 */
export function serverBook(rows: readonly MyReward[]): RewardBook {
  const progress: Record<string, number> = {};
  const got: Record<string, number> = {};
  let unseen: string | null = null;
  for (const r of rows) {
    progress[r.code] = r.progress;
    if (r.grantedAt) {
      got[r.code] = Date.parse(r.grantedAt);
      if (!r.seen && !unseen) unseen = r.code;
    }
  }
  return bookOf(rows.map(toRewardRule), progress, got, unseen);
}

export function useRewardBook(): RewardBook {
  const server = useQuery({ ...myRewardsQuery(), enabled: !apiConfig.useMock });
  const device = useDeviceRewards();
  return useMemo(() => {
    if (!apiConfig.useMock) return serverBook(server.data ?? []);
    const rules = REWARDS;
    const unseen = Object.keys(device.got).find((id) => !device.seen[id]) ?? null;
    return bookOf(rules, device.progress, device.got, unseen);
  }, [server.data, device]);
}

/** 받은 창을 닫으면: 본 것으로 (실서버는 화면이 바로 안 다시 띄우게 캐시부터 바꿔요) */
export function useMarkRewardSeen() {
  const queryClient = useQueryClient();
  const m = useMutation({
    mutationFn: (code: string) => postRewardsSeen([code]),
    onMutate: async (code: string) => {
      // 받는 중인 장부가 본 것을 다시 안 본 것으로 덮지 않게 먼저 멈춰요
      await queryClient.cancelQueries({ queryKey: queryKeys.myRewards, ...loadedOnly });
      const prev = queryClient.getQueryData<MyReward[]>(queryKeys.myRewards);
      queryClient.setQueryData<MyReward[]>(queryKeys.myRewards, (rows) => rows?.map((r) => (r.code === code ? { ...r, seen: true } : r)));
      return { prev };
    },
    // 못 보냈으면 되돌려요 — 다음에 받은 창이 다시 떠서 다시 보내요
    onError: (_e, _code, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKeys.myRewards, ctx.prev);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.myRewards }),
  });
  return (code: string) => {
    if (apiConfig.useMock) markDeviceSeen(code);
    else m.mutate(code);
  };
}
