import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { OUT, POP } from '@/components/onboarding/fx-motion';
import { SparkBurst } from '@/components/onboarding/fx-spark';
import { Colors } from '@/constants/theme';
import { kf, kfc } from '@/lib/motion';

import { ContactShadow, HERO, type HeroKey } from './kit';

/**
 * 단계 완료 칸의 움직임 (닉네임 · 캐릭터 고르기 화면 무대에서 가져왔어요).
 * drop: 위에서 톡 떨어져 착지 → 통통 (지금 단계 완료 그대로)
 * pop: 아래에서 통 튀어나와(reactHop) → 숨 쉬듯 위아래 + 갸웃 (닉네임 무대 팔로로)
 * hop: 통 튀어나와 → 1.8초마다 통 뛰고 납작 착지 (캐릭터 고르기에서 색을 바꿀 때 뛰는 모양)
 * wiggle: 옆에서 미끄러져 들어와 → 2.4초마다 갸웃갸웃 (인사말 Wiggle)
 * float: 아래에서 스르르 떠올라 → 둥실둥실 크게 (Bob)
 */
export type StepMove = 'drop' | 'pop' | 'hop' | 'wiggle' | 'float';

/** 단계 완료 칸 모양: 칸 색(그 레벨 교재 색) · 글자 색 · 팔로로 · 움직임 */
export type StepLook = { bg: string; text: string; dark: boolean; hero: HeroKey; move: StepMove };

/** 레벨마다 (Lv.0 ~ Lv.4). 글자는 칸 색 위에서 읽히는 색 · 팔로로는 칸 색과 잘 구별되는 몸 색 */
const LEVEL_STEP: StepLook[] = [
  { bg: '#4A82C8', text: Colors.white, dark: true, hero: 'upright', move: 'drop' },
  { bg: '#138A9E', text: Colors.white, dark: true, hero: 'lashBody', move: 'pop' }, // 스티커 테두리 없는 몸 그림 (다른 레벨 팔로로와 같은 모양)
  { bg: '#7B7FC9', text: Colors.ink, dark: false, hero: 'pink', move: 'hop' },
  { bg: '#F4A86E', text: Colors.ink, dark: false, hero: 'green', move: 'wiggle' }, // 사용자 결정 (2026-11-29): 갈색 주황은 탁해서 밝은 살구색으로
  { bg: '#3B3561', text: Colors.white, dark: true, hero: 'coral', move: 'float' },
];
/** 장면 연습(지도)은 보라 칸 그대로 */
const SCENE_STEP: StepLook = { bg: Colors.purple, text: Colors.white, dark: true, hero: 'upright', move: 'drop' };

export function stepLookOf(lv: number | undefined, scene: boolean | undefined, color: string | undefined): StepLook {
  if (scene) return SCENE_STEP;
  const L = lv === undefined ? undefined : LEVEL_STEP[lv];
  if (L) return L;
  return { ...SCENE_STEP, bg: color ?? Colors.purple };
}

const DROP_EASE = Easing.bezierFn(0.55, 0, 0.9, 0.6);
const BOB_EASE = Easing.bezierFn(0.42, 0, 0.58, 1);
const HOP_EASE = Easing.bezierFn(0.3, 1.5, 0.5, 1);
const MOVE_ID: Record<StepMove, number> = { drop: 0, pop: 1, hop: 2, wiggle: 3, float: 4 };
/** 들어오는 데 걸리는 시간 · 그 뒤 되풀이 한 번 길이 */
const ENTER_MS: Record<StepMove, number> = { drop: 650, pop: 700, hop: 700, wiggle: 750, float: 1100 };
const LOOP_MS: Record<StepMove, number> = { drop: 1400, pop: 2600, hop: 1800, wiggle: 2400, float: 3200 };

/**
 * 단계 완료 칸의 팔로로 (발끝 기준 · burst 면 착지할 때 반짝 터져요).
 * shadow 면 칸 바닥(분홍 무대 없이)에 발밑 그림자: 가운데가 진하고 가장자리로 번지는 타원 · 팔로로가 뛰어오르면 작고 옅어지고, 착지하면 다시 커져요 (floorY = 그림자 가운데 높이).
 */
export function StepHero({ hero, move, burst = false, shadow = false, floorY, left, top, w }: { hero: HeroKey; move: StepMove; burst?: boolean; shadow?: boolean; floorY?: number; left: number; top: number; w: number }) {
  const still = useReducedMotion();
  const h = w * HERO[hero].ratio;
  const enter = useSharedValue(still ? 1 : 0);
  const loop = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    enter.set(withDelay(250, withTiming(1, { duration: ENTER_MS[move], easing: Easing.linear })));
    loop.set(withDelay(250 + ENTER_MS[move] + 200, withRepeat(withTiming(1, { duration: LOOP_MS[move], easing: Easing.linear }), -1, false)));
    return () => {
      cancelAnimation(enter);
      cancelAnimation(loop);
    };
  }, [still, move, enter, loop]);
  const id = MOVE_ID[move];
  const a = useAnimatedStyle(() => stepStyle(id, enter.get(), loop.get(), w, h));
  const sw = w * 0.72;
  const sh = Math.max(10, w * 0.12);
  const shadowA = useAnimatedStyle(() => {
    const o = stepOffset(id, enter.get(), loop.get(), w, h);
    // 얼마나 떴는지 (0 = 바닥 · 1 = 키의 절반 이상)
    const up = Math.min(1, Math.max(0, -o.y / (h * 0.5)));
    const seen = id === 0 ? Math.min(1, enter.get() * 2) : id === 3 ? 1 : Math.min(1, enter.get() * 3);
    return { opacity: seen * (1 - 0.65 * up), transform: [{ translateX: o.x }, { scaleX: 1 - 0.45 * up }, { scaleY: 1 - 0.3 * up }] };
  });
  return (
    <>
      {shadow && floorY !== undefined ? (
        <Animated.View pointerEvents="none" style={[styles.shadow, { left: left + (w - sw) / 2, top: floorY - sh / 2, width: sw, height: sh }, shadowA]}>
          <ContactShadow w={sw} h={sh} opacity={0.42} />
        </Animated.View>
      ) : null}
      <Animated.View pointerEvents="none" style={[styles.hero, { left, top, width: w, height: h }, a]}>
        <Image source={HERO[hero].src} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} accessible={false} accessibilityIgnoresInvertColors />
      </Animated.View>
      {/* 닉네임 무대에서 이름이 정해질 때 터지던 반짝 (착지 순간 한 번) */}
      {burst ? (
        <SparkBurst trigger={move} onMount delay={250 + ENTER_MS[move] * 0.6} count={7} radius={w * 0.42} size={Math.max(10, w * 0.08)} style={{ left: left + w / 2, top: top + h * 0.2 }} />
      ) : null}
    </>
  );
}

/** 움직임마다 팔로로가 옮겨 간 거리 (x · y · 위가 −) — 팔로로와 그림자가 같이 써요 */
function stepOffset(id: number, e: number, t: number, w: number, h: number) {
  'worklet';
  if (id === 0) return { x: 0, y: kfc(e, [0, 55, 75, 100], [-h * 1.6, 0, 0, 0], DROP_EASE) + kfc(t, [0, 30, 55, 70, 100], [0, -h * 0.16, 0, 0, 0], BOB_EASE) };
  if (id === 3) return { x: (1 - OUT(e)) * w * 1.1, y: 0 };
  if (id === 4) {
    const s = OUT(e);
    const c = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
    return { x: 0, y: (1 - s) * h * 0.7 - h * 0.08 * s - h * 0.14 * c };
  }
  const enterY = kfc(e, [0, 45, 70, 100], [h * 0.2, -h * 0.17, 0, 0], HOP_EASE);
  if (id === 1) return { x: 0, y: enterY - h * 0.07 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2)) };
  return { x: 0, y: enterY + kfc(t, [0, 40, 75, 100], [0, -h * 0.2, 0, 0], POP) };
}

function stepStyle(id: number, e: number, t: number, w: number, h: number) {
  'worklet';
  const o = stepOffset(id, e, t, w, h);
  if (id === 0) {
    // 위에서 톡 → 납작 착지 → 1.4초마다 통
    const sx = kfc(e, [0, 55, 68, 84, 100], [0.9, 1.16, 0.95, 1.03, 1], BOB_EASE);
    const sy = kfc(e, [0, 55, 68, 84, 100], [1.1, 0.82, 1.06, 0.98, 1], BOB_EASE);
    return {
      opacity: Math.min(1, e * 4),
      transform: [
        { translateY: o.y },
        { scaleX: sx * kfc(t, [0, 55, 62, 70, 100], [1, 1, 1.07, 1, 1], BOB_EASE) },
        { scaleY: sy * kfc(t, [0, 55, 62, 70, 100], [1, 1, 0.92, 1, 1], BOB_EASE) },
      ],
    };
  }
  if (id === 3) {
    // 오른쪽에서 미끄러져 들어와 → 갸웃갸웃 (한 바퀴 앞 30% 동안)
    const s = OUT(e);
    const p = Math.min(1, t / 0.3);
    return {
      opacity: Math.min(1, e * 3),
      transform: [
        { translateX: o.x },
        { rotate: `${12 * (1 - s) + kf(p, [0, 18, 40, 62, 82, 100], [0, -9, 7, -4, 2, 0])}deg` },
        { scale: kf(p, [0, 18, 100], [1, 1.1, 1]) },
      ],
    };
  }
  if (id === 4) {
    // 아래에서 스르르 → 둥실둥실 (바닥에서 살짝 떠 있어요)
    return {
      opacity: OUT(e),
      transform: [{ translateY: o.y }, { rotate: `${4 * Math.sin(t * Math.PI * 2)}deg` }],
    };
  }
  // pop · hop: 아래에서 통 튀어나와요 (reactHop)
  const ex = kfc(e, [0, 45, 70, 100], [0.6, 1.06, 0.97, 1], HOP_EASE);
  const ey = kfc(e, [0, 45, 70, 100], [0.6, 0.95, 1.04, 1], HOP_EASE);
  if (id === 1) {
    // 숨쉬기: 위아래 + 살짝 갸웃 (닉네임 무대 heroStyle)
    const c = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
    return {
      opacity: kf(e, [0, 30], [0, 1]),
      transform: [{ translateY: o.y }, { rotate: `${-2.5 * c}deg` }, { scaleX: ex }, { scaleY: ey }],
    };
  }
  // 통 뛰고 납작 착지 (캐릭터 고르기에서 색을 바꿀 때)
  return {
    opacity: kf(e, [0, 30], [0, 1]),
    transform: [
      { translateY: o.y },
      { scaleX: ex * kf(t, [0, 75, 86, 100], [1, 1, 1.08, 1]) },
      { scaleY: ey * kf(t, [0, 75, 86, 100], [1, 1, 0.9, 1]) },
    ],
  };
}

const styles = StyleSheet.create({
  hero: { position: 'absolute', zIndex: 2, transformOrigin: '50% 100%' },
  shadow: { position: 'absolute', zIndex: 1 },
});
