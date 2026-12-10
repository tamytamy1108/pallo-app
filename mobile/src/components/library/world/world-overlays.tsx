/**
 * 지도 위에 RN 으로 그리는 것들 — 3D 지도(world-gl)와 사진 지도(world-photo)가 같이 써요:
 * 이름표 · 내 캐릭터(팔로로) · 착지 터짐 · 착지 반짝.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type DerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { MyCharacter } from '@/components/character/my-character';
import { Colors } from '@/constants/theme';

import { BOX, HERE_H, LabelBody } from './world-labels';
import type { LabelSpec } from './stage';

// 다음 장면 점프 시간 (3D 지도 · 사진 지도 같이)
/** 지도가 보인 뒤 점프를 시작하기까지 (화면 바뀜이 끝나고 지도를 한 번 보게) */
export const HOP_WAIT_MS = 250;
/** 착지 반동(눌림) 시간 — palloRun 의 slow post (착지 순간 = 점프 끝 - 이만큼) */
export const LAND_POST_MS = 220;
/** 착지 터짐을 보여 주고 정류장 안으로 들어가기까지 */
export const LAND_HOLD_MS = 330;

/** 착지 터짐: 고리 하나가 퍼지고 반짝이 10개가 사방으로 (0.6초) */
const BURST_SPARKS = Array.from({ length: 10 }, (_, i) => ({
  a: (i / 10) * Math.PI * 2 - Math.PI / 2,
  d: 46 + (i % 3) * 14,
  c: i % 3 === 0 ? Colors.white : i % 3 === 1 ? Colors.yellow : '#F28CB1',
  s: 12 + (i % 2) * 5,
}));
const SPARK_PATH = 'M0-11C1.5-3 3-1.5 11 0 3 1.5 1.5 3 0 11-1.5 3-3 1.5-11 0-3-1.5-1.5-3 0-11Z';
export function LandBurst({ x, y }: { x: number; y: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) }));
  }, [t]);
  const ring = useAnimatedStyle(() => ({ opacity: 1 - t.get(), transform: [{ scale: 0.3 + t.get() * 1.5 }] }));
  return (
    <View pointerEvents="none" style={[styles.burst, { left: x, top: y }]}>
      <Animated.View style={[styles.ring, ring]} />
      {BURST_SPARKS.map((p, i) => (
        <BurstSpark key={i} t={t} {...p} />
      ))}
    </View>
  );
}
function BurstSpark({ t, a, d, c, s }: { t: SharedValue<number>; a: number; d: number; c: string; s: number }) {
  const style = useAnimatedStyle(() => {
    const k = t.get();
    return { opacity: k < 0.75 ? 1 : (1 - k) / 0.25, transform: [{ translateX: Math.cos(a) * d * k }, { translateY: Math.sin(a) * d * k }, { scale: 0.4 + k * 0.8 }, { rotate: `${k * 90}deg` }] };
  });
  return (
    <Animated.View style={[styles.spark, style]}>
      <Svg width={s} height={s} viewBox="-12 -12 24 24">
        <Path d={SPARK_PATH} fill={c} stroke={Colors.ink} strokeWidth={1.6} />
      </Svg>
    </Animated.View>
  );
}

/**
 * 착지 반짝 (불꽃놀이처럼): 내려앉으면 팔로로 머리 위에서 작은 빛이 팡 → 별 여덟 개가 사방으로 퍼지며 살짝 떨어지고 깜빡이다 사라져요 (0.55초).
 * 정류장 · 섬을 눌러 뛰어 내려앉을 때 · UI 스레드에서만 움직여요 (사용자 2026-12-10 "불꽃놀이 별처럼")
 */
export const BLINK_MS = 550;
const FIRE_COLORS = [Colors.yellow, Colors.white, Colors.pastelPink, Colors.sky];
const FIRE_STARS = Array.from({ length: 8 }, (_, i) => ({
  a: (i / 8) * Math.PI * 2 - Math.PI / 2 + (i % 2) * 0.18,
  d: i % 2 ? 0.48 : 0.62,
  s: i % 2 ? 10 : 13,
  c: FIRE_COLORS[i % FIRE_COLORS.length],
}));
export function StarBlink({ x, y, h }: { x: number; y: number; h: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: BLINK_MS, easing: Easing.linear }));
  }, [t]);
  // 터지는 자리: 머리 위
  const cy = -h * 1.2;
  const flash = useAnimatedStyle(() => {
    const k = Math.min(1, t.get() / 0.3);
    return { opacity: 1 - k, transform: [{ translateY: cy }, { scale: 0.3 + Math.sin(k * Math.PI * 0.5) * 0.9 }] };
  });
  return (
    <View pointerEvents="none" style={[styles.burst, { left: x, top: y }]}>
      <Animated.View style={[styles.flash, flash]} />
      {FIRE_STARS.map((p, i) => (
        <FireStar key={i} t={t} cy={cy} h={h} {...p} />
      ))}
    </View>
  );
}
function FireStar({ t, cy, h, a, d, s, c }: { t: SharedValue<number>; cy: number; h: number; a: number; d: number; s: number; c: string }) {
  const style = useAnimatedStyle(() => {
    const k = t.get();
    // 빠르게 퍼졌다가 느려지고(불꽃) · 끝으로 갈수록 조금 떨어져요
    const out = 1 - Math.pow(1 - k, 3);
    const drop = k * k * h * 0.22;
    // 반쯤 지나면 깜빡이며 사라져요
    const fade = k < 0.5 ? 1 : Math.max(0, (1 - k) / 0.5) * (0.6 + 0.4 * Math.abs(Math.cos(k * Math.PI * 5)));
    return {
      opacity: k <= 0 || k >= 1 ? 0 : fade,
      transform: [{ translateX: Math.cos(a) * d * h * out }, { translateY: cy + Math.sin(a) * d * h * out + drop }, { scale: k < 0.2 ? 0.4 + k * 3 : 1 - (k - 0.2) * 0.5 }, { rotate: `${k * 60}deg` }],
    };
  });
  return (
    <Animated.View style={[styles.spark, style]}>
      <Svg width={s} height={s} viewBox="-12 -12 24 24">
        <Path d={SPARK_PATH} fill={c} stroke={Colors.ink} strokeWidth={1.6} />
      </Svg>
    </Animated.View>
  );
}

/** 이름표가 지도 테두리(2) + 틈 안쪽에 있어야 보여요 · 테두리 쪽으로 이만큼에 걸쳐 흐려져요 */
const LABEL_EDGE = 3;
const LABEL_FADE = 8;
/** 0 → 다 감춤 · 1 → 다 보임 (테두리까지 남은 거리로) */
const edgeFade = (room: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (room - LABEL_EDGE) / LABEL_FADE));
};

/** 이름표 하나: 3D 점의 화면 좌표를 따라가요.
 * 확대하면 먼 섬 · 옆 퀘스트 이름표가 지도 테두리에 걸려 잘려요 — 위 · 왼쪽 · 오른쪽 테두리에 가까워지면 서서히 감춰요 */
export function WorldLabel({ i, spec, xy, zoomed, frameW }: { i: number; spec: LabelSpec; xy: DerivedValue<number[]>; zoomed: boolean; frameW: number }) {
  const here = spec.kind === 'here';
  const labelW = useSharedValue(0);
  const pos = useAnimatedStyle(() => {
    const x = xy.value[2 * i];
    const y = xy.value[2 * i + 1];
    if (x === undefined || y === undefined) return { opacity: 0 };
    const top = here ? y - HERE_H : y;
    const half = labelW.value / 2;
    const opacity = Math.min(edgeFade(top), edgeFade(x - half), edgeFade(frameW - (x + half)));
    return { opacity, transform: [{ translateX: x - BOX / 2 }, { translateY: top }] };
  });
  return (
    <Animated.View style={[styles.labelBox, pos]}>
      <View onLayout={(e) => labelW.set(e.nativeEvent.layout.width)}>
        <LabelBody spec={spec} zoomed={zoomed} />
      </View>
    </Animated.View>
  );
}

/** 내 캐릭터 (프로토타입 .m3-me): 아래 가운데가 3D 점에 오고, 콩콩 뛸 때 눌림 · 방향 반전을 따라가요.
 * 그림은 정해진 크기(RIDER_W × RIDER_H, 프로토타입 .av-char 520:332)로 그리고 크기는 scale 로 맞춰요 */
const RIDER_H = 64;
const RIDER_W = (RIDER_H * 520) / 332;
export function RiderView({ rider }: { rider: DerivedValue<number[]> }) {
  const box = useAnimatedStyle(() => {
    const r = rider.value;
    if (r.length < 6) return { opacity: 0 };
    const [x, y, hh, fl, sx, sy] = r;
    const k = hh / RIDER_H;
    return { opacity: 1, transform: [{ translateX: x - RIDER_W / 2 }, { translateY: y - RIDER_H }, { scaleX: k * fl * sx }, { scaleY: k * sy }] };
  });
  return (
    <Animated.View style={[styles.rider, box]}>
      <MyCharacter style={styles.riderImg} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  labelBox: { position: 'absolute', left: 0, top: 0, width: BOX, alignItems: 'center' },
  burst: { position: 'absolute', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 70, height: 70, marginLeft: -35, marginTop: -35, left: 0, top: 0, borderRadius: 35, borderWidth: 3, borderColor: Colors.yellow },
  spark: { position: 'absolute', left: -9, top: -9 },
  flash: { position: 'absolute', width: 22, height: 22, marginLeft: -11, marginTop: -11, left: 0, top: 0, borderRadius: 11, backgroundColor: Colors.white },
  rider: { position: 'absolute', left: 0, top: 0, width: RIDER_W, height: RIDER_H, transformOrigin: 'bottom' },
  riderImg: { width: RIDER_W, height: RIDER_H },
});
