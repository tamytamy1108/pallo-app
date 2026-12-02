import { useIsFocused } from 'expo-router';
import { type ReactNode, useEffect } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, Easing } from 'react-native-reanimated';

import { APPEAR, appearStyle, type AppearKind } from '@/lib/motion';

/**
 * 처음 나타날 때 한 번 움직여요 (프로토타입 .rise · shIn · shUp · tkRise · reactHop · reactWord).
 * 움직임 줄이기를 켠 사람에게는 바로 보여요.
 */
export function Appear({
  kind,
  delay = 0,
  style,
  onLayout,
  everyFocus = false,
  children,
}: {
  kind: AppearKind;
  /** 탭 화면: 그 탭으로 돌아올 때마다 다시 움직여요 (탭은 한 번 만든 뒤 그대로 남아서, 처음에만 움직였어요 · 사용자 요청 2026-12-03) */
  everyFocus?: boolean;
  delay?: number;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  const k = APPEAR[kind];
  const p = useSharedValue(still ? 1 : 0);
  const focused = useIsFocused();
  const run = everyFocus ? focused : true;
  useEffect(() => {
    if (still || !run) return;
    p.set(0);
    p.set(withDelay(delay, withTiming(1, { duration: k.duration, easing: Easing.linear })));
  }, [delay, k.duration, still, p, run]);
  const anim = useAnimatedStyle(() => appearStyle(k, p.get()));
  return (
    <Animated.View onLayout={onLayout} style={[style, 'origin' in k && k.origin === 'bottom' ? { transformOrigin: 'center bottom' } : null, anim]}>
      {children}
    </Animated.View>
  );
}
