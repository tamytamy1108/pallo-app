import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming, Easing } from 'react-native-reanimated';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

const PINK_INK = '#C2416B';
const fmtS = (n: number) => `${Math.floor(Math.max(n, 0) / 60)}:${String(Math.max(n, 0) % 60).padStart(2, '0')}`;

/**
 * 제한 시간 막대 — 모든 문제 시계가 짝 맞추기와 같은 모양이에요: 왼쪽 큰 숫자 '0:10' · 오른쪽 분홍 가로 막대 · 아래 작은 이름.
 * 1초마다 줄어들고, 3초 남으면 숫자가 분홍으로 바뀌며 흔들려요. 레벨 0~4 모든 문제 시계가 이 막대를 써요.
 */
export function TimeBar({ left, total, label }: { left: number; total: number; label?: string; color?: string }) {
  const still = useReducedMotion();
  const ratio = Math.max(0, Math.min(1, Math.max(0, left) / Math.max(1, total)));
  const w = useSharedValue(ratio * 100);
  const shake = useSharedValue(0);
  const low = left <= 3 && total > 3;
  useEffect(() => {
    w.set(still ? ratio * 100 : withTiming(ratio * 100, { duration: 1000, easing: Easing.linear }));
  }, [ratio, still, w]);
  useEffect(() => {
    if (!low || still) return;
    shake.set(withSequence(withTiming(-4, { duration: 80 }), withTiming(4, { duration: 80 }), withTiming(-3, { duration: 80 }), withTiming(0, { duration: 80 })));
  }, [low, left, still, shake]);
  const fill = useAnimatedStyle(() => ({ width: `${w.get()}%` }));
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));
  return (
    <View style={styles.wrap} accessibilityRole="timer" accessibilityLabel={`${label ?? '남은 시간'} ${fmtS(left)}`}>
      <View style={styles.row}>
        <Animated.View style={move}>
          <PText style={styles.t} color={low ? PINK_INK : Colors.ink}>
            {fmtS(left)}
          </PText>
        </Animated.View>
        <View style={styles.bar}>
          <Animated.View style={[styles.fill, fill]} />
        </View>
      </View>
      {label ? (
        <PText style={styles.l} color={Colors.inkSub}>
          {label}
        </PText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: 4, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  t: { fontFamily: Font.display, fontSize: 24, lineHeight: 30, minWidth: 72, fontVariant: ['tabular-nums'] },
  bar: { flex: 1, height: 16, borderRadius: 8, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#F1EBDC', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.rosePink, borderRightWidth: 2, borderColor: Colors.ink },
  l: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17 },
});
