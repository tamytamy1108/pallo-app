import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';

/**
 * 회색 자리 표시 칸 (스켈레톤) — 목록을 처음 받는 동안 내용 모양만 먼저 깔아 둬요.
 * 빙글빙글 대신 쓰면 화면 높이가 그대로라 아래가 쑥 올라왔다 내려가지 않고, 다른 분류 목록을 잘못 보여 주지도 않아요 (2026-12-07 사용자 결정).
 * 숨 쉬듯 살짝 밝아졌다 어두워져요 — 움직임 줄이기를 켜면 멈춰 있어요.
 */
export function SkeletonGroup({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const still = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    o.set(withRepeat(withTiming(0.55, { duration: 700, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(o);
  }, [still, o]);
  const pulse = useAnimatedStyle(() => ({ opacity: o.get() }));
  return (
    <Animated.View testID={testID} accessibilityLabel="불러오는 중" style={[pulse, style]}>
      {children}
    </Animated.View>
  );
}

/** 회색 칸 하나 (모양 · 크기는 style 로) */
export function Bone({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.bone, style]} />;
}

const styles = StyleSheet.create({
  bone: { backgroundColor: Colors.line, borderRadius: 8 },
});
