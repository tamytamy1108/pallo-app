import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BulbButton } from '@/components/lesson/lesson-ui';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/** 힌트 한 칸: k = 종류 (읽기 · 뜻 · 낱말 · 문법 · 첫 마디), text = 보여 줄 말 (요미가나 '漢字《かんじ》' 그대로 써도 돼요) */
export type HintStep = { k: string; text: string };

/** 힌트 칸 바탕 (고르기 문제 힌트와 같은 연노랑) */
const HINT_BG = '#FFF4B8';

/**
 * 여러 가지 힌트를 하나씩 (전구를 누를 때마다 다음 힌트가 열려요 · 다 열면 한 번 더 눌러 접어요).
 * 일본어 상황 맵 · 교재에서 요미가나가 빠진 곳의 읽기 · 뜻 · 핵심 낱말 · 문법 · 첫 마디를 차례로 보여 줘요.
 */
export function HintSteps({ hints }: { hints: HintStep[] }) {
  const [open, setOpen] = useState(0);
  if (!hints.length) return null;
  const all = open >= hints.length;
  const next = hints[open];
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <BulbButton on={open > 0} n={all ? undefined : hints.length - open} label={all ? '힌트 접기' : `힌트 ${open + 1}/${hints.length} · ${next?.k ?? ''}`} onPress={() => setOpen(all ? 0 : open + 1)} />
        <PText style={styles.label} color={Colors.inkSub}>
          {all ? '힌트 접기' : open === 0 ? `힌트 · ${next?.k ?? ''}` : `다음 힌트 · ${next?.k ?? ''}`}
        </PText>
      </View>
      {hints.slice(0, open).map((h, i) => (
        <View key={`${h.k}-${i}`} style={styles.card}>
          <PText style={styles.kind}>{h.k}</PText>
          <PText style={styles.text}>{h.text}</PText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
  card: { gap: 2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: HINT_BG },
  kind: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.purple },
  text: { fontFamily: Font.body700, fontSize: 14, lineHeight: 22 },
});
