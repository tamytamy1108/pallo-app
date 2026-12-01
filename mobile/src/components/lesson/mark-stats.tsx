import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeUp } from '@/components/lesson/lesson-ui';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/** 밑줄 색 — 칸마다 다르게 (하늘 · 노랑 · 분홍) */
export type MarkTone = 'sky' | 'yellow' | 'pink';
const TONE: Record<MarkTone, string> = { sky: '#9DC3EE', yellow: Colors.yellow, pink: '#F28CB1' };

export type MarkStat = { key: string; value: ReactNode; label: string; tone: MarkTone; a11y?: string };

/**
 * 결과 숫자 칸 (형광펜 밑줄): 칸 · 별 없이 큰 숫자 아래 굵은 색 밑줄 + 작은 이름.
 * 축하 화면 보상 줄과 같은 모양 — 단계 안 결과 화면(타임어택 · 스피킹 퀴즈 · Word Bank)이 같이 써요.
 */
export function MarkStats({ items, delay = 450 }: { items: MarkStat[]; delay?: number }) {
  return (
    <View style={styles.row}>
      {items.map((it, i) => (
        <FadeUp key={it.key} delay={delay + i * 120} style={styles.item}>
          <View accessible accessibilityLabel={it.a11y ?? it.label}>
            <View style={[styles.mark, { backgroundColor: TONE[it.tone] }]} />
            <PText style={styles.num}>{it.value}</PText>
          </View>
          <PText style={styles.label} color={Colors.inkSub}>
            {it.label}
          </PText>
        </FadeUp>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', flexWrap: 'wrap', gap: 28, paddingTop: 6 },
  item: { alignItems: 'center', gap: 4 },
  mark: { position: 'absolute', left: -5, right: -5, bottom: 4, height: 14, borderRadius: 4 },
  num: { fontFamily: Font.display, fontSize: 28, lineHeight: 36, fontVariant: ['tabular-nums'] },
  label: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
});
