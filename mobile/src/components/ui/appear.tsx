import { useIsFocused } from 'expo-router';
import { type ReactNode, useEffect } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, Easing } from 'react-native-reanimated';

import { APPEAR, appearStyle, type AppearKind } from '@/lib/motion';

/**
 * 처음 나타날 때 한 번 움직여요 (프로토타입 .rise · shIn · shUp · tkRise · reactHop · reactWord).
 * 움직임 줄이기를 켠 사람에게는 바로 보여요.
 */
export function Appear(props: Omit<Parameters<typeof AppearBody>[0], 'run'> & { everyFocus?: boolean }) {
  const { everyFocus = false, ...rest } = props;
  return everyFocus ? <FocusAppear {...rest} /> : <AppearBody {...rest} run />;
}

/** 탭 화면: 그 탭으로 돌아올 때마다 다시 움직여요 (탭은 한 번 만든 뒤 그대로 남아서, 처음에만 움직였어요 · 사용자 요청 2026-12-03).
 * 포커스 훅은 이쪽에서만 — 화면 밖(뿌리의 토스트 등)에서 Appear 를 써도 깨지지 않게 */
function FocusAppear(props: Omit<Parameters<typeof AppearBody>[0], 'run'>) {
  const focused = useIsFocused();
  return <AppearBody {...props} run={focused} />;
}

function AppearBody({
  kind,
  delay = 0,
  style,
  onLayout,
  run,
  children,
}: {
  kind: AppearKind;
  /** false 면 기다려요 (보이지 않는 탭) · true 가 될 때마다 처음부터 다시 */
  run: boolean;
  delay?: number;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  const k = APPEAR[kind];
  const p = useSharedValue(still ? 1 : 0);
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
