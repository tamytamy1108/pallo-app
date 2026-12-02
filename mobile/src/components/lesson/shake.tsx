import { useEffect, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

/** 틀린 답 움직임 하나: 좌우로 부르르 (모든 코너 · 모든 레벨이 같은 박자예요) */
export const shakeSeq = () => {
  'worklet';
  return withSequence(withTiming(-8, { duration: 60 }), withTiming(8, { duration: 80 }), withTiming(-6, { duration: 70 }), withTiming(4, { duration: 60 }), withTiming(0, { duration: 60 }));
};

/** trigger가 바뀔 때마다(0 · false 빼고) 흔들리는 translateX 값 — 다른 transform과 섞어 쓸 때 */
export function useShakeX(trigger: number | boolean) {
  const x = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (!trigger || still) return;
    x.set(shakeSeq());
  }, [trigger, still, x]);
  return x;
}

/** trigger가 바뀔 때마다 흔들리는 스타일 */
export function useShake(trigger: number | boolean) {
  const x = useShakeX(trigger);
  return useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
}

/** 틀린 보기: 좌우로 부르르 */
export function Shake({ on, children }: { on: boolean; children: ReactNode }) {
  const st = useShake(on);
  return <Animated.View style={st}>{children}</Animated.View>;
}
