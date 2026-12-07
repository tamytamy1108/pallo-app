import { router, useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBadgeColorIndex, useMarkBadgesSeen, useMyBadges, useUnseenBadges } from '@/api/use-badges';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { Badge } from '@/data/my';
import { haptic, sfx } from '@/lib/feedback';
import { useFirstGuideDue } from '@/state/first-guide';
import { useMemberGuideOnScreen } from '@/state/member-guide';
import { useRejectionPopupOpen } from '@/components/home/link-rejected-popup';

import { BadgeShine } from './badge-shine';
import { badgeBg } from './my-blocks';

/**
 * 새 배지 축하 시트 — 서버가 준 '안 본 배지'(GET /me/badges/unseen)가 있으면 탭 화면 위에 띄워요.
 * 앱을 열 때 · 앞으로 돌아올 때 · 배지 푸시가 왔을 때 다시 물어요 (푸시는 꺼 두었을 수 있어서 이 시트가 확실한 길이에요).
 * 탭 화면을 보고 있을 때만 띄워요 — 레슨 · 글쓰기처럼 위에 겹친 화면 도중이면 그 화면을 닫고 탭으로 돌아왔을 때 떠요.
 * 여러 개를 한 번에 받으면 하나씩 따로 띄워요 — [좋아요] 로 닫으면 다음 배지가 또 팡파레와 함께 올라와요.
 * 닫을 때마다 그 배지만 본 것으로 보내요 — 그 사이 새로 받은 배지는 다음에 또 떠요.
 * [배지 보기] 를 누르면 남은 배지도 본 것으로 보내고, 닫힌 뒤 배지 모두 보기로 가요 (거기서 다 보여요).
 * 본 것으로 보내기가 실패해도 이번에는 다시 띄우지 않고, 다음에 앱을 열 때 다시 떠요.
 */
export function BadgeCelebrateHost() {
  const unseen = useUnseenBadges(true);
  const markSeen = useMarkBadgesSeen();
  const [shown, setShown] = useState<Badge | null>(null);
  // 다음에 띄울 배지들 — 지금 시트가 다 닫히면 하나씩 꺼내요
  const [queue, setQueue] = useState<Badge[]>([]);
  const onTab = (useSegments() as string[]).includes('(tabs)');
  // 처음 사용 가이드가 떠 있는 동안은 줄만 세워 두고, 끝나면 띄워요
  const guideDue = useFirstGuideDue();
  // 연동 승인 · 반려 팝업이 떠 있으면 닫힐 때까지 기다려요 (가이드가 끝나며 함께 풀려도 겹치지 않게)
  // 멤버 가이드가 화면에 떠 있으면 (탭 어디서든) 닫힐 때까지
  const memberGuide = useMemberGuideOnScreen();
  const rejectionOpen = useRejectionPopupOpen();
  const linkPopup = memberGuide || rejectionOpen;
  // 이번에 띄웠거나 줄 세운 코드 — 본 것으로 보내기 전에 다시 받아도 같은 배지를 또 띄우지 않게
  const handled = useRef(new Set<string>());
  // [배지 보기] — 시트가 다 닫힌 뒤 옮겨요
  const goAll = useRef(false);
  // 시트가 닫히는 중 — 다 내려간 뒤에 다음 배지를 올려요
  const [closing, setClosing] = useState(false);

  // 새로 받은 배지를 줄 끝에 세워요
  useEffect(() => {
    if (!unseen.data) return;
    const fresh = unseen.data.filter((b) => !handled.current.has(b.code));
    if (!fresh.length) return;
    fresh.forEach((b) => handled.current.add(b.code));
    setQueue((q) => [...q, ...fresh]);
  }, [unseen.data]);

  // 배지 색은 배지 모두 보기 칸과 같게 — 전체 목록 순서로 정해져서, 목록을 받은 뒤에 띄워요 (못 받으면 노랑)
  const all = useMyBadges(!!shown || queue.length > 0);
  const badgeColor = useBadgeColorIndex(!!shown || queue.length > 0);

  // 탭 화면이고 아무 시트도 없으면 줄 맨 앞 배지를 띄워요 (그리는 중에 바로 — 효과에서 상태를 바꾸면 한 번 더 그려져요)
  if (!shown && !closing && onTab && !guideDue && !linkPopup && queue.length && !all.isPending) {
    const [next, ...rest] = queue;
    setQueue(rest);
    setShown(next);
  }
  // 배지가 올라올 때마다 팡파레 · 진동
  useEffect(() => {
    if (!shown) return;
    sfx('fanfare');
    haptic('success');
  }, [shown]);

  const close = () => {
    if (!shown) return;
    const codes = [shown.code];
    // [배지 보기] — 남은 배지는 모두 보기에서 보니 따로 띄우지 않아요
    if (goAll.current) {
      codes.push(...queue.map((b) => b.code));
      setQueue([]);
    }
    markSeen.mutate(codes);
    setClosing(true);
    setShown(null);
  };

  return (
    <Sheet
      open={!!shown}
      onClose={close}
      onClosed={() => {
        setClosing(false);
        if (goAll.current) router.push('/me/badges');
        goAll.current = false;
      }}
      title="새 배지를 받았어요"
      label="새 배지"
      footer={
        <>
          <Button
            label="배지 보기"
            variant="secondary"
            wide
            onPress={() => {
              goAll.current = true;
              close();
            }}
          />
          <Button label="좋아요" wide onPress={close} />
        </>
      }>
      <View style={styles.list}>
        {(shown ? [shown] : []).map((b) => (
          <View key={b.code} style={styles.row} accessible accessibilityLabel={`${b.name} 배지 · ${b.desc}`}>
            {/* 칸 · 상세와 같은 배지 그림에 광 (톡 튀어나온 뒤 빛줄기가 지나가요) */}
            <BadgeShine b={b} bg={badgeBg(badgeColor(b, 0))} size={128} iconSize={54} />
            <PText style={styles.name}>{b.name}</PText>
            <PText style={styles.desc}>{b.desc}</PText>
          </View>
        ))}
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
