import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { type LayoutChangeEvent, type ScrollViewInstance, StyleSheet, View } from 'react-native';

import { AccountPage } from '@/components/account/parts';
import { PartHead, PointSummary, RewardSection, SparkPart, SummaryRow } from '@/components/rewards/parts';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { isRewardTab, useRewardsOverview, type RewardTab } from '@/state/rewards-overview';

/**
 * 내 리워드 (마이 › 내 활동 '내 리워드' · 마이 스파크 칸 · 꾸미기 스파크 칸 · 잠긴 시즌 아이템 · 랭킹 내 순위 · 보상 알림).
 * 맨 위 요약 세 칸(스파크 · 이번 주 포인트 · 진행 중 보상) → 스파크 → 포인트 → 보상(진행 중 · 받은 보상 · 지난 보상).
 * ?tab=sparks|points|rewards 면 그 칸까지 내려가요. 값은 state/rewards-overview (진행 수 일부는 아직 샘플 — 훅 주석).
 */
export default function RewardsScreen() {
  const { sparks, points, rewards } = useRewardsOverview();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const scroll = useRef<ScrollViewInstance>(null);
  const ys = useRef<Partial<Record<RewardTab, number>>>({});
  // 주소의 ?tab= 은 그 칸 자리를 잰 뒤 한 번만 내려가요
  const [pending, setPending] = useState<RewardTab | null>(isRewardTab(tab) ? tab : null);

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
      <PText style={styles.intro}>스파크 · 포인트 · 보상을 한 곳에서 봐요.</PText>
      <SummaryRow sparks={sparks.balance} points={points.points} openCount={rewards.open.length} onPick={jump} />

      <View onLayout={(e) => measure('sparks', e)}>
        <SparkPart s={sparks} />
      </View>
      <View onLayout={(e) => measure('points', e)}>
        <PointSummary p={points} />
      </View>
      <View onLayout={(e) => measure('rewards', e)} style={styles.part}>
        <PartHead title="보상" />
        <PText style={styles.intro}>조건을 채우면 아이템이 자동으로 들어와요.</PText>
        {rewards.total === 0 ? (
          <RewardSection title="진행 중" list={[]} empty="지금 받을 수 있는 보상이 없어요" />
        ) : (
          <>
            <RewardSection title="진행 중" list={rewards.open} empty="지금 진행 중인 보상이 없어요" />
            <RewardSection title="받은 보상" list={rewards.got} empty="아직 받은 보상이 없어요" />
            {/* 지난 보상은 있을 때만 */}
            {rewards.ended.length > 0 ? <RewardSection title="지난 보상" list={rewards.ended} empty="" /> : null}
          </>
        )}
      </View>
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  part: { gap: 10 },
  intro: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub, marginHorizontal: 2 },
});
