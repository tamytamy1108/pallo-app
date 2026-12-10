/**
 * 스파크 받은 기록 창 (내 리워드 › 스파크 모으기 줄을 누르면 · 사용자 요청 2026-12-05).
 * 위: 방법 이름 · 지금까지 받은 횟수와 합 → 받은 날마다 한 줄(날짜 · +스파크) → 아래 [모으러 가기] (그 방법을 하러 가는 화면).
 * 값은 state/rewards-overview sparkOverview 의 history · goLabel · href.
 */
import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { runAfterSheetClose, Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import type { SparkWay } from '@/state/rewards-overview';

import { SparkIcon } from '@/components/my/icons';

const DAY = ['일', '월', '화', '수', '목', '금', '토'];
const dayOf = (at: number) => {
  const d = new Date(at);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAY[d.getDay()]})`;
};

export function SparkLogSheet({ way, onClose }: { way: SparkWay | null; onClose: () => void }) {
  // 닫히는 동안에도 마지막 줄을 그대로 그려요
  const [last, setLast] = useState<SparkWay | null>(way);
  if (way && way.key !== last?.key) setLast(way);
  const w = way ?? last;
  if (!w) return null;
  const total = w.history.reduce((n, h) => n + h.amount, 0);

  const go = () => {
    sfx('tap');
    runAfterSheetClose(() => router.push(w.href as Href));
    onClose();
  };

  return (
    <Sheet
      open={!!way}
      onClose={onClose}
      title={w.label}
      label={`${w.label} 스파크 기록`}
      footer={<Button label={w.goLabel} wide onPress={go} />}>
      <View style={styles.sum} accessible accessibilityLabel={w.history.length ? `지금까지 ${w.history.length}번 · 모두 스파크 ${total}` : '아직 받은 기록이 없어요'}>
        <PText style={styles.sumT}>{w.history.length ? `지금까지 ${w.history.length}번 받았어요` : '아직 받은 기록이 없어요'}</PText>
        <View style={styles.sumN}>
          <PText style={styles.sumNT}>{`+${total.toLocaleString()}`}</PText>
          <SparkIcon size={16} />
        </View>
      </View>
      {w.history.length ? (
        <View style={styles.list}>
          {w.history.map((h, i) => (
            <View key={`${h.at}-${i}`} style={[styles.row, i > 0 && styles.rowLine]}>
              <PText style={styles.day}>{dayOf(h.at)}</PText>
              <PText style={styles.amt}>{`+${h.amount}`}</PText>
              <SparkIcon size={13} />
            </View>
          ))}
        </View>
      ) : (
        <PText style={styles.empty} color={Colors.inkSub}>
          {w.status}
        </PText>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sum: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, backgroundColor: Colors.white },
  sumT: { flexShrink: 1, fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
  sumN: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sumNT: { fontFamily: Font.display, fontSize: 18, lineHeight: 24 },
  list: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 16, backgroundColor: Colors.white, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 11, paddingHorizontal: 14 },
  rowLine: { borderTopWidth: 1, borderColor: Colors.line },
  day: { flex: 1, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19 },
  amt: { fontFamily: Font.display, fontSize: 13, lineHeight: 18 },
  empty: { textAlign: 'center', fontFamily: Font.body700, fontSize: 13, lineHeight: 19, paddingVertical: 8 },
});
