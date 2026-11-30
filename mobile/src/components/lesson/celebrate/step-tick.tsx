import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { LayerModal } from '@/components/ui/sheet-stack';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';

type Cell = 'done' | 'now' | 'todo' | 'skip';
type Where = { groups: { label: string; cells: Cell[] }[]; label: string };

/** 단계 완료 알림이 떠 있는 시간 — 그 뒤 다음 단계로 넘어가요 (화면을 누르면 바로) */
const STAY_MS = 1400;

/**
 * 단계 완료 (가벼운 버전): 화면 전체 축하 없이, 위에 진도 칸 줄이 내려와 방금 끝낸 칸이 '톡' 채워지고 다음 단계로 넘어가요.
 * 구역 끝 · 회차 끝은 Celebrate 의 장면이 맡아요.
 */
export function StepTick({ title, points, where, onNext }: { title: string; points: number; where?: Where; onNext: () => void }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const went = useRef(false);
  const nextRef = useRef(onNext);
  useEffect(() => {
    nextRef.current = onNext;
  }, [onNext]);
  const go = () => {
    if (went.current) return;
    went.current = true;
    nextRef.current();
  };

  const drop = useSharedValue(still ? 1 : 0);
  const fill = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    sfx('tick-hi');
    haptic('select');
    if (!still) {
      drop.set(withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }));
      fill.set(withDelay(280, withSequence(withTiming(1.25, { duration: 160 }), withSpring(1, { damping: 9, stiffness: 260 }))));
    }
    const t = setTimeout(() => {
      if (went.current) return;
      went.current = true;
      nextRef.current();
    }, STAY_MS);
    return () => clearTimeout(t);
  }, [still, drop, fill]);

  const cardStyle = useAnimatedStyle(() => ({ opacity: drop.get(), transform: [{ translateY: (1 - drop.get()) * -24 }] }));
  const nowStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, fill.get()), transform: [{ scaleY: fill.get() }] }));

  return (
    <LayerModal visible transparent animationType="none" onRequestClose={go} statusBarTranslucent>
      <Pressable style={styles.fill} onPress={go} accessibilityRole="button" accessibilityLabel={`${title} 다음 단계로`}>
        <Animated.View style={[styles.card, { marginTop: insets.top + 10 }, cardStyle]}>
          {where ? (
            <View style={styles.row}>
              {where.groups.map((g) => (
                <View key={g.label} style={[styles.group, { flex: g.cells.length }]}>
                  <PText style={styles.name} color="rgba(30,26,43,0.55)" numberOfLines={1}>
                    {g.label}
                  </PText>
                  <View style={styles.cells}>
                    {g.cells.map((c, i) => (
                      <View key={i} style={[styles.cell, c === 'done' && styles.done, c === 'skip' && styles.skip]}>
                        {c === 'now' ? <Animated.View style={[styles.now, nowStyle]} /> : null}
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <View style={styles.line}>
            <PText style={styles.title} color={Colors.ink} numberOfLines={1} accessibilityRole="header">
              {title}
            </PText>
            {points ? (
              <View>
                <View style={styles.mark} />
                <PText style={styles.ptsText} color={Colors.ink}>
                  +{points}P
                </PText>
              </View>
            ) : null}
          </View>
        </Animated.View>
      </Pressable>
    </LayerModal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { marginHorizontal: 14, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12, gap: 8, borderRadius: 20, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.white },
  row: { flexDirection: 'row', gap: 6 },
  group: { minWidth: 0, gap: 3 },
  name: { fontFamily: Font.body800, fontSize: 10, lineHeight: 13, textAlign: 'center' },
  cells: { flexDirection: 'row', gap: 2 },
  cell: { flex: 1, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: 'rgba(30,26,43,0.3)', backgroundColor: Colors.white, overflow: 'hidden' },
  done: { backgroundColor: 'rgba(30,26,43,0.38)' },
  skip: { backgroundColor: 'rgba(30,26,43,0.18)' },
  now: { ...StyleSheet.absoluteFill, backgroundColor: Colors.yellow, borderRadius: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontFamily: Font.body900, fontSize: 17, lineHeight: 23, letterSpacing: -0.4 },
  mark: { position: 'absolute', left: -3, right: -3, bottom: 2, height: 9, borderRadius: 3, backgroundColor: Colors.yellow },
  ptsText: { fontFamily: Font.display, fontSize: 13, lineHeight: 18 },
});
