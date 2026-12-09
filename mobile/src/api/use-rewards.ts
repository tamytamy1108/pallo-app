/**
 * 내 보상 아이템 장부 — 내 리워드 보상 칸 · 받은 창(RewardHost) · 꾸미기(?try= · 잠긴 칸) · 시즌 아이템 시트가 같이 써요.
 * 실서버: GET /me/rewards (api/rewards) — 규칙 · 진행 · 받음 · 본 것 모두 서버 값. 받은 창은 알림 팝업(GET /me/popups)이 띄우고 본 것으로 남겨요.
 * 가짜 서버: 기기 값(state/rewards · data/rewards) 그대로.
 * 화면은 이 모양만 봐요(어디서 왔는지 몰라도 돼요).
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { REWARDS, type RewardRule } from '@/data/rewards';
import { useRewards as useDeviceRewards } from '@/state/rewards';

import { apiConfig } from './config';
import { myRewardsQuery } from './queries';
import { toRewardRule, type MyReward } from './rewards';

export type RewardBook = {
  /** 보여 줄 보상 (콘솔 순서) */
  rules: RewardRule[];
  byId: Record<string, RewardRule>;
  /** 보상마다 지금까지 센 수 */
  progress: Record<string, number>;
  /** 받은 때 (ms) */
  got: Record<string, number>;
  /** 아이템 키로 그 아이템을 주는 보상 */
  ofItem: (key: string) => RewardRule | undefined;
};

function bookOf(rules: RewardRule[], progress: Record<string, number>, got: Record<string, number>): RewardBook {
  return { rules, byId: Object.fromEntries(rules.map((r) => [r.id, r])), progress, got, ofItem: (key) => rules.find((r) => r.items.includes(key)) };
}

/** 서버 응답 → 장부 */
export function serverBook(rows: readonly MyReward[]): RewardBook {
  const progress: Record<string, number> = {};
  const got: Record<string, number> = {};
  for (const r of rows) {
    progress[r.code] = r.progress;
    if (r.grantedAt) got[r.code] = Date.parse(r.grantedAt);
  }
  return bookOf(rows.map(toRewardRule), progress, got);
}

export function useRewardBook(): RewardBook {
  const server = useQuery({ ...myRewardsQuery(), enabled: !apiConfig.useMock });
  const device = useDeviceRewards();
  return useMemo(() => {
    if (!apiConfig.useMock) return serverBook(server.data ?? []);
    return bookOf(REWARDS, device.progress, device.got);
  }, [server.data, device]);
}
