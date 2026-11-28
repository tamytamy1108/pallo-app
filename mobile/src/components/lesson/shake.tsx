import { useEffect, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

/** 틀린 보기: 좌우로 부르르 (모든 레벨 고르기 · 단어 카드 흔들림과 같은 움직임) */
export function Shake({ on, children }: { on: boolean; children: ReactNode }) {
  const x = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (!on || still) return;
    x.set(withSequence(withTiming(-8, { duration: 60 }), withTiming(8, { duration: 80 }), withTiming(-6, { duration: 70 }), withTiming(4, { duration: 60 }), withTiming(0, { duration: 60 })));
  }, [on, still, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}
