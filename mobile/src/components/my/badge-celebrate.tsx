import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBadgeColorIndex, useMarkBadgesSeen, useMyBadges, useUnseenBadges } from '@/api/use-badges';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { Badge } from '@/data/my';
import { haptic, sfx } from '@/lib/feedback';
import { prefetchImages } from '@/lib/prefetch-images';
import { usePopups } from '@/state/popup-engine';

import { BadgeShine } from './badge-shine';
import { badgeBg } from './my-blocks';

/**
 * 새 배지 축하 시트 — 서버가 준 '안 본 배지'(GET /me/badges/unseen)를 팝업 엔진(state/popup-engine)에 하나씩 맡겨요.
 * 언제 띄울지(탭 화면이 맨 앞 · 튜토리얼 · 다른 창이 없을 때 · 차례)와 같은 배지를 두 번 띄우지 않는 건 엔진이 해요.
 * 앱을 열 때 · 앞으로 돌아올 때 · 배지 푸시가 왔을 때 다시 받아요 (푸시는 꺼 두었을 수 있어서 이 시트가 확실한 길이에요).
 * 여러 개면 하나씩 — [좋아요] 로 닫으면 다음 배지가 또 팡파레와 함께 올라와요. 닫을 때마다 그 배지만 본 것으로 보내요.
 * [배지 보기] 를 누르면 줄에 남은 배지도 본 것으로 보내고, 닫힌 뒤 배지 모두 보기로 가요 (거기서 다 보여요).
 */
export function useBadgePopups() {
  const unseen = useUnseenBadges(true);
  const popups = usePopups();
  useEffect(() => {
    if (!unseen.data?.length) return;
    // 배지 그림을 먼저 읽어 둬요 — 시트가 올라올 때 빈 칸으로 뜨지 않게 (실패해도 그냥 띄워요)
    void prefetchImages(unseen.data.map((b) => b.imageUrl ?? undefined));
    unseen.data.forEach((b) => popups.request({ id: `badge:${b.code}`, kind: 'badge', payload: b }));
  }, [unseen.data, popups]);
}

/** 배지 한 장 (엔진이 그려요 · 스토리도 이걸 써요). done: 다 닫힌 뒤 */
export function BadgePopup({ payload: badge, done }: { payload: Badge; done: () => void }) {
  const markSeen = useMarkBadgesSeen();
  const popups = usePopups();
  const [open, setOpen] = useState(true);
  // [배지 보기] — 시트가 다 닫힌 뒤 옮겨요
  const [goAll, setGoAll] = useState(false);
  // 배지 색은 배지 모두 보기 칸과 같게 — 전체 목록 순서로 정해져서, 목록을 받은 뒤에 띄워요 (못 받으면 노랑)
  const all = useMyBadges(true);
  const badgeColor = useBadgeColorIndex(true);
  const ready = !all.isPending;

  // 배지가 올라올 때 팡파레 · 진동
  useEffect(() => {
    if (!ready) return;
    sfx('fanfare');
    haptic('success');
  }, [ready]);

  const close = (toAll: boolean) => {
    if (!open) return;
    // [배지 보기] — 남은 배지는 모두 보기에서 보니 따로 띄우지 않아요
    const rest = toAll ? popups.drop('badge').map((r) => r.payload.code) : [];
    markSeen.mutate([badge.code, ...rest]);
    setGoAll(toAll);
    setOpen(false);
  };

  return (
    <Sheet
      open={open && ready}
      onClose={() => close(false)}
      onClosed={() => {
        done();
        if (goAll) router.push('/me/badges');
      }}
      title="새 배지를 받았어요"
      label="새 배지"
      footer={
        <>
          <Button label="배지 보기" variant="secondary" wide onPress={() => close(true)} />
          <Button label="좋아요" wide onPress={() => close(false)} />
        </>
      }>
      <View style={styles.list}>
        <View style={styles.row} accessible accessibilityLabel={`${badge.name} 배지 · ${badge.desc}`}>
          {/* 칸 · 상세와 같은 배지 그림에 광 (톡 튀어나온 뒤 빛줄기가 지나가요) */}
          <BadgeShine b={badge} bg={badgeBg(badgeColor(badge, 0))} size={128} iconSize={54} />
          <PText style={styles.name}>{badge.name}</PText>
          <PText style={styles.desc}>{badge.desc}</PText>
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 18, paddingVertical: 8 },
  row: { alignItems: 'center', gap: 6 },
  name: { fontFamily: Font.display, fontSize: 18, lineHeight: 24, textAlign: 'center' },
  desc: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: Colors.inkSub, textAlign: 'center' },
});
