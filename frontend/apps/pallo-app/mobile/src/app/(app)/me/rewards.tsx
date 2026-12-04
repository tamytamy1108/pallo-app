import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { type LayoutChangeEvent, type ScrollViewInstance, StyleSheet, View } from 'react-native';

import { AccountPage } from '@/components/account/parts';
import { RewardDetailSheet } from '@/components/rewards/detail-sheet';
import { PointPart, RewardPart, SparkPart, SummaryRow } from '@/components/rewards/parts';
import { isRewardTab, useRewardsOverview, type RewardTab } from '@/state/rewards-overview';

/**
 * 내 리워드 (마이 › 내 활동 '내 리워드' · 마이 스파크 칸 · 꾸미기 스파크 칸 · 잠긴 시즌 아이템 · 랭킹 내 순위 · 보상 알림).
 * 시안 'A · 지갑' (2026-12-04): 맨 위 세 칸(스파크 · 이번 주 · 보상 n/전체 받음) → 보상 카드 가로 줄(진행 중 → 받음 → 기간 끝남)
 * → 스파크 모으기 → 이번 주 포인트.
 * 보상 카드를 누르면 자세히 보기 창(components/rewards/detail-sheet) · 스파크 줄 · 포인트 칩을 누르면 모으러 가는 곳으로.
 * ?tab=sparks|points|rewards 면 그 칸까지 내려가요. 값은 state/rewards-overview (진행 수 일부는 아직 샘플 — 훅 주석).
 */
export default function RewardsScreen() {
  const { sparks, points, rewards, stickers } = useRewardsOverview();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const scroll = useRef<ScrollViewInstance>(null);
  const ys = useRef<Partial<Record<RewardTab, number>>>({});
  // 주소의 ?tab= 은 그 칸 자리를 잰 뒤 한 번만 내려가요
  const [pending, setPending] = useState<RewardTab | null>(isRewardTab(tab) ? tab : null);
  // 자세히 보기 창에 띄운 보상 (값은 훅이 늘 새로 만들어요)
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = stickers.find((k) => k.s.rule.id === openId) ?? null;

  const jump = (t: RewardTab) => {
    const y = ys.current[t];
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  };
  const measure = (t: RewardTab, e: LayoutChangeEvent) => {
    ys.current[t] = e.nativeEvent.layout.y;
    if (pending === t) {
      setPending(null);
      setTimeout(() => jump(t), 80);
    }
  };

  return (
    <AccountPage title="내 리워드" bodyStyle={styles.body} scrollRef={scroll}>
      <SummaryRow sparks={sparks.balance} points={points.points} rank={points.rank} got={rewards.got.length} total={rewards.total} onPick={jump} />

      <View onLayout={(e) => measure('rewards', e)}>
        <RewardPart stickers={stickers} got={rewards.got.length} total={rewards.total} onOpen={setOpenId} />
      </View>
      <View onLayout={(e) => measure('sparks', e)}>
        <SparkPart s={sparks} />
      </View>
      <View onLayout={(e) => measure('points', e)}>
        <PointPart p={points} />
      </View>
      <RewardDetailSheet sticker={opened} onClose={() => setOpenId(null)} />
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  body: { gap: 28 },
});
