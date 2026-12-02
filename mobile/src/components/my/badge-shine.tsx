import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { isGrandBadge } from '@/data/badge-rules';
import type { Badge } from '@/data/my';

import { BadgeArt } from './my-blocks';

/** 시트가 다 올라온 뒤 시작해요 */
const START_MS = 320;
/** 빛줄기 한 번 지나가는 시간 */
const SWEEP_MS = 850;
/** 두 번째 빛줄기까지 쉬는 시간 */
const REST_MS = 700;

/**
 * 반짝이는 배지 (축하 시트) — 톡 튀어나온 뒤 하얀 빛줄기가 비스듬히 두 번 지나가요.
 * 빛은 배지 안에서만 보여요: 앱이 그리는 동그라미는 전체, 서버 그림은 모양 밖으로 새지 않게 안쪽 동그라미만.
 * 높은 단계 배지(트로피)는 빛줄기가 세 번 지나가요.
 * 휴대폰에서 '동작 줄이기'를 켰으면 움직이지 않고 그대로 보여 줘요.
 */
export function BadgeShine({ b, bg, size, iconSize }: { b: Badge; bg: string; size: number; iconSize: number }) {
  const still = useReducedMotion();
  const grand = isGrandBadge(b.cond);
  const pop = useSharedValue(still ? 1 : 0.55);
  const sweep = useSharedValue(0);

  useEffect(() => {
    if (still) return;
    pop.value = withDelay(START_MS - 120, withSpring(1, { damping: 9, stiffness: 180, mass: 0.8 }));
    const once = () => withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.cubic) });
    const again = () => withSequence(withTiming(0, { duration: 0 }), withDelay(REST_MS, once()));
    // 높은 단계(트로피)는 한 번 더 — 세 번 지나가요
    sweep.value = withDelay(START_MS + 200, grand ? withSequence(once(), again(), again()) : withSequence(once(), again()));
  }, [still, pop, sweep, grand]);

  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const band = size * 0.42;
  const sweepStyle = useAnimatedStyle(() => ({
    // 왼쪽 밖 → 오른쪽 밖, 지나는 동안만 보여요
    opacity: sweep.value > 0 && sweep.value < 1 ? 1 : 0,
    transform: [{ translateX: -size + sweep.value * size * 2 }, { rotate: '22deg' }],
  }));

  // 빛이 보일 동그라미 — 앱이 그리는 배지(입체 동그라미 · 트로피)는 꽉 차게, 서버 그림은 안쪽만 (모서리 투명한 곳에 빛이 뜨지 않게)
  const round = !b.imageUrl;
  const clip = round ? size : size * 0.7;

  return (
    <Animated.View style={[{ width: size, height: size }, popStyle]}>
      <BadgeArt b={b} bg={bg} size={size} iconSize={iconSize} />
      {still ? null : (
        <View pointerEvents="none" style={[styles.clip, { width: clip, height: clip, borderRadius: clip / 2, left: (size - clip) / 2, top: (size - clip) / 2 }]}>
          <Animated.View style={[styles.band, { width: band, height: clip * 1.6, left: (clip - band) / 2, top: -clip * 0.3 }, sweepStyle]}>
            <LinearGradient
              colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.85)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', overflow: 'hidden' },
  band: { position: 'absolute' },
});
