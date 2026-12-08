import { useState } from 'react';
import { joinDots } from '@/lib/join-dots';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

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
 * 연 힌트는 답한 뒤에도 그대로 둬요 — 접히면 보기가 움직여서 (답한 뒤에도 버튼은 그 자리).
 * 일본어 상황 맵 · 교재에서 요미가나가 빠진 곳의 읽기 · 뜻 · 핵심 낱말 · 문법 · 첫 마디를 차례로 보여 줘요.
 */
/**
 * 힌트 칸 위 간격 — 어느 화면이든 위 칸(문제 · 말풍선 · 문장)에서 14 (BODY_GAP · 사용자 요청 2026-12-06 '간격 통일').
 * 화면마다 이미 둔 간격(above: 부모 gap · 위 칸 marginBottom)을 넘겨 주면 모자란 만큼만 더해요.
 */
export const HINT_TOP = 14;
/** 힌트 칸 아래 → 보기 · 카드: 28 (ASK_GAP · 질문 아래 보기 간격과 같아요) + 엄지 여백. below = 화면이 이미 둔 간격 */
export const HINT_BELOW = 28;

export function useHintSteps(hints: HintStep[] | undefined, onCardsLayout?: (e: LayoutChangeEvent) => void, above = 0, below = HINT_BELOW) {
  const [open, setOpen] = useState(0);
  const list = hints ?? [];
  if (!list.length) return { has: false, bulb: null, cards: null };
  const all = open >= list.length;
  const next = list[open];
  const bulb = (
    <View style={styles.bulbRow}>
      <BulbButton on={open > 0} n={all ? undefined : list.length - open} label={all ? '힌트 접기' : joinDots(`힌트 ${open + 1}/${list.length}`, next?.k)} onPress={() => setOpen(all ? 0 : open + 1)} />
    </View>
  );
  const cards = open ? (
    <View style={[styles.cards, { marginTop: Math.max(0, HINT_TOP - above), marginBottom: Math.max(0, HINT_BELOW - below) }]} onLayout={onCardsLayout}>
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
  // 칸 안 글자는 다른 힌트 칸과 같게: 이름표 = 예시 답 이름표(answer-task exK), 본문 = 고르기 힌트(pick-task hintText)
  kind: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15, color: Colors.ink },
  text: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 21 },
});
