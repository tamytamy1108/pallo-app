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
 * 여러 가지 힌트를 하나씩 — 전구를 누를 때마다 다음 힌트가 열려요 (다 열면 한 번 더 눌러 접어요).
 * 다른 문제와 같은 자리: 전구는 아래쪽 오른편(bulb · 아래 고정 칸 위), 힌트 글은 문제 칸 안(cards).
 * 일본어 상황 맵 · 교재에서 요미가나가 빠진 곳의 읽기 · 뜻 · 핵심 낱말 · 문법 · 첫 마디를 차례로 보여 줘요.
 */
export function useHintSteps(hints: HintStep[] | undefined) {
  const [open, setOpen] = useState(0);
  const list = hints ?? [];
  if (!list.length) return { has: false, bulb: null, cards: null };
  const all = open >= list.length;
  const next = list[open];
  const bulb = (
    <View style={styles.bulbRow}>
      <BulbButton on={open > 0} n={all ? undefined : list.length - open} label={all ? '힌트 접기' : `힌트 ${open + 1}/${list.length} · ${next?.k ?? ''}`} onPress={() => setOpen(all ? 0 : open + 1)} />
    </View>
  );
  const cards = open ? (
    <View style={styles.cards}>
      {list.slice(0, open).map((h, i) => (
        <View key={`${h.k}-${i}`} style={styles.card}>
          <PText style={styles.kind}>{h.k}</PText>
          <PText style={styles.text}>{h.text}</PText>
        </View>
      ))}
    </View>
  ) : null;
  return { has: true, bulb, cards };
}

const styles = StyleSheet.create({
  // 다른 레벨 전구와 같은 자리: 아래쪽 오른편
  bulbRow: { alignItems: 'flex-end', marginBottom: 10 },
  cards: { gap: 8 },
  card: { gap: 2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: HINT_BG },
  kind: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.purple },
  text: { fontFamily: Font.body700, fontSize: 14, lineHeight: 22 },
});
