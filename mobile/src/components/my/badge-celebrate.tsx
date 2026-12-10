import { router } from '@/lib/router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBadgeColorIndex, useMyBadges } from '@/api/use-badges';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { Badge } from '@/data/my';
import { haptic, sfx } from '@/lib/feedback';
import { usePopups } from '@/state/popup-engine';

import { BadgeShine } from './badge-shine';
import { badgeBg } from './my-blocks';

/*
 * 새 배지 축하 시트 — 서버가 준 '안 본 배지'(GET /me/popups 의 BADGE)를 팝업 엔진이 하나씩 띄워요.
 * 언제 띄울지 · 차례 · 두 번 안 띄우기 · 본 것으로 남기기(띄우는 순간 POST /me/popups/dismiss)는 엔진이 해요.
 * 여러 개면 하나씩 — [좋아요] 로 닫으면 다음 배지가 또 팡파레와 함께 올라와요.
 * [배지 보기] 를 누르면 줄에 남은 배지는 띄우지 않고 치우고(엔진이 본 것으로 남겨요), 닫힌 뒤 배지 모두 보기로 가요 (거기서 다 보여요).
 */

/** 배지 한 장 (엔진이 그려요 · 스토리도 이걸 써요). done: 다 닫힌 뒤 */
export function BadgePopup({ payload: badge, done }: { payload: Badge; done: () => void }) {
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
    if (toAll) popups.drop('badge');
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
