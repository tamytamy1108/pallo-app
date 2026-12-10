/**
 * 지도 위에 RN 으로 그리는 것들 — 3D 지도(world-gl)와 사진 지도(world-photo)가 같이 써요:
 * 이름표 · 내 캐릭터(팔로로) · 착지 터짐 · 착지 반짝.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type DerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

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
 * 착지 반짝 — 반짝 후광 (사용자 2026-12-11 시안 B · "조금 더 터지는 느낌"): 정류장 · 섬을 눌러, 또는 다음 장면으로 뛰어 팔로로가 내려앉으면
 * - 몸 가운데 뒤에서 흰 빛이 팡 → 맑고 따뜻한 후광이 빠르게 커졌다 스러져요 (흰 → 노랑 → 투명 그라데이션이라 초록 바탕에서도 탁하지 않아요)
 * - 네 갈래 반짝이 일곱 개가 가운데에서 위쪽 둘레로 톡톡 튀어나가며 (조금 크게 → 제 크기) 반짝하고 사라져요
 * 모두 팔로로 뒤에 그려요 — 팔로로가 늘 맨 앞. 0.7초 · UI 스레드에서만 움직여요 (누르기 · 불러오기를 막지 않아요)
 * (전: 빛줄기 아홉 개 위쪽 반원 2026-12-10 · 발밑 고리 · 먼지는 해 보고 뺐어요)
 */
export const BLINK_MS = 700;
/** 네 갈래 별 (반지름 1 · 가운데 0,0) — 갈래 사이는 가늘게 */
const STAR4 = (() => {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const an = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? 1 : 0.13;
    return `${(Math.cos(an) * r).toFixed(3)} ${(Math.sin(an) * r).toFixed(3)}`;
  });
  return `M${pts.join(' L')} Z`;
})();
/** 반짝이 자리: 몸 가운데에서 [가로 × 키, 세로 × 키, 크기 × 키, 뜨는 때(0~1)] — 위쪽 둘레에만 */
const SPARKS: [number, number, number, number][] = [
  [-0.85, -0.24, 0.21, 0],
  [0.8, -0.33, 0.17, 0.04],
  [-0.36, -0.68, 0.14, 0.08],
  [0.4, -0.72, 0.23, 0.02],
  [0, -0.58, 0.12, 0.12],
  [-1.02, -0.62, 0.11, 0.15],
  [1.06, -0.05, 0.12, 0.16],
];
export function StarBlink({ rider, h }: { rider: DerivedValue<number[]>; h: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: BLINK_MS, easing: Easing.linear }));
  }, [t]);
  // 빛 가운데: 몸 가운데 뒤 (머리 위면 너무 높았어요 · 사용자 2026-12-10)
  const cy = -h * 0.54;
  const halo = h * 1.6;
  // 첫 빛: 0.2초 안에 팡 커지며 사라져요
  const flash = useAnimatedStyle(() => {
    const k = Math.min(1, t.get() / 0.28);
    return { opacity: 1 - k, transform: [{ translateY: cy }, { scale: (0.4 + k * 1.2) * (h / 60) }] };
  });
  // 후광: 빠르게 커졌다(0.15초) 천천히 스러져요
  const haloStyle = useAnimatedStyle(() => {
    const k = t.get();
    const up = Math.min(1, k / 0.18);
    const op = k >= 1 ? 0 : k < 0.18 ? up : Math.max(0, (1 - k) / 0.82);
    return { opacity: op, transform: [{ translateY: cy }, { scale: 0.35 + 0.65 * (1 - Math.pow(1 - up, 3)) }] };
  });
  // 자리: 팔로로를 따라가요 (줌이 아직 끝나지 않았으면 화면 속 자리가 움직여요)
  const at = useAnimatedStyle(() => {
    const r = rider.get();
    return r.length < 2 ? { opacity: 0 } : { opacity: 1, transform: [{ translateX: r[0] }, { translateY: r[1] }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.burst, styles.atZero, at]}>
      <Animated.View style={[styles.glowAt, { width: halo, height: halo, marginLeft: -halo / 2, marginTop: -halo / 2 }, haloStyle]}>
        <Svg width={halo} height={halo} viewBox="-1 -1 2 2">
          <Defs>
            <RadialGradient id="blinkHalo" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={Colors.white} stopOpacity={0.95} />
              <Stop offset="0.45" stopColor={Colors.yellow} stopOpacity={0.38} />
              <Stop offset="1" stopColor={Colors.yellow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={0} cy={0} r={1} fill="url(#blinkHalo)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.flash, flash]} />
      {SPARKS.map(([dx, dy, r, from], i) => (
        <Sparkle key={i} id={`blinkSpark${i}`} t={t} cy={cy} x={dx * h} y={dy * h} size={r * h} from={from} />
      ))}
    </Animated.View>
  );
}
/** 반짝이 하나: 제 때(from)에 가운데에서 제 자리로 튀어나가며 톡 (조금 크게 → 제 크기) 뒤 작아지며 사라져요 · 흰 네 갈래 + 가운데 작은 노랑 (45° 돌림) + 둘레 빛 */
function Sparkle({ id, t, cy, x, y, size, from }: { id: string; t: SharedValue<number>; cy: number; x: number; y: number; size: number; from: number }) {
  const box = size * 2.6;
  const style = useAnimatedStyle(() => {
    const k = Math.min(1, Math.max(0, (t.get() - from) / (1 - from)));
    const go = 1 - Math.pow(1 - Math.min(1, k / 0.35), 3); // 0.35 안에 제 자리로
    // 튀어나올 때 1.35배 → 1 → 끝에서 0
    const pop = k < 0.35 ? 1.35 * go : k < 0.55 ? 1.35 - 0.35 * ((k - 0.35) / 0.2) : Math.max(0, (1 - k) / 0.45);
    return { opacity: k <= 0 || k >= 1 ? 0 : Math.min(1, pop * 1.4), transform: [{ translateX: x * go }, { translateY: cy + y * go }, { rotate: `${k * 40}deg` }, { scale: Math.max(0.01, pop) }] };
  });
  return (
    <Animated.View style={[styles.glowAt, { width: box, height: box, marginLeft: -box / 2, marginTop: -box / 2 }, style]}>
      <Svg width={box} height={box} viewBox="-1.3 -1.3 2.6 2.6">
        <Defs>
          <RadialGradient id={id} cx="0" cy="0" r="1.3" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={Colors.white} stopOpacity={0.85} />
            <Stop offset="1" stopColor={Colors.yellow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={0} cy={0} r={1.3} fill={`url(#${id})`} />
        <Path d={STAR4} fill={Colors.white} />
        <Path d={STAR4} fill={Colors.yellow} transform="rotate(45) scale(0.45)" />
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
  atZero: { left: 0, top: 0 },
  ring: { position: 'absolute', width: 70, height: 70, marginLeft: -35, marginTop: -35, left: 0, top: 0, borderRadius: 35, borderWidth: 3, borderColor: Colors.yellow },
  spark: { position: 'absolute', left: -9, top: -9 },
  glowAt: { position: 'absolute', left: 0, top: 0 },
  flash: { position: 'absolute', width: 30, height: 30, marginLeft: -15, marginTop: -15, left: 0, top: 0, borderRadius: 15, backgroundColor: Colors.white, shadowColor: Colors.yellow, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  rider: { position: 'absolute', left: 0, top: 0, width: RIDER_W, height: RIDER_H, transformOrigin: 'bottom' },
  riderImg: { width: RIDER_W, height: RIDER_H },
});
