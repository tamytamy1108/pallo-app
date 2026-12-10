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
 * 착지 반짝 (시안 B · 사용자 2026-12-10): 정류장 · 섬을 눌러 팔로로가 내려앉으면
 * - 머리 뒤: 빛이 팡 → 가는(2pt) 빛줄기 아홉 개가 팔로로 뒤에서 위쪽 반원으로만 퍼지며 끝이 반짝 (끝으로 갈수록 살짝 떨어져요)
 * - 다음 장면 점프 착지도 같은 반짝 (전엔 팔로로 앞에서 노란 고리 + 별이 터졌어요 · LandBurst 는 3D 지도에만 남아요)
 * (발밑 고리 · 먼지는 해 보고 어색해서 뺐어요 · 사용자 2026-12-10)
 * 빛줄기는 모두 팔로로 뒤에 그려요 — 팔로로가 늘 맨 앞. 0.55초 · UI 스레드에서만 움직여요 (누르기 · 불러오기를 막지 않아요)
 */
export const BLINK_MS = 550;
const RAY_COLORS = [Colors.yellow, Colors.pastelPink, Colors.sky, Colors.white];
/** 위쪽 반원에만 (왼쪽 180° → 꼭대기 270° → 오른쪽 360°) — 원으로 다 터지면 몸에 걸쳐 어수선했어요 (사용자 2026-12-10) */
const RAYS = Array.from({ length: 9 }, (_, i) => ({ a: 180 + (i / 8) * 180, c: RAY_COLORS[i % RAY_COLORS.length] }));
export function StarBlink({ rider, h }: { rider: DerivedValue<number[]>; h: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: BLINK_MS, easing: Easing.linear }));
  }, [t]);
  // 터지는 자리: 몸 가운데 뒤 (머리 위에서 터지면 너무 높았어요 · 사용자 2026-12-10)
  const cy = -h * 0.54;
  const flash = useAnimatedStyle(() => {
    const k = Math.min(1, t.get() / 0.35);
    return { opacity: 1 - k, transform: [{ translateY: cy }, { scale: (0.5 + k * 0.9) * (h / 60) }] };
  });
  // 자리: 팔로로를 따라가요 (줌이 아직 끝나지 않았으면 화면 속 자리가 움직여요)
  const at = useAnimatedStyle(() => {
    const r = rider.get();
    return r.length < 2 ? { opacity: 0 } : { opacity: 1, transform: [{ translateX: r[0] }, { translateY: r[1] }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.burst, styles.atZero, at]}>
      <Animated.View style={[styles.flash, flash]} />
      {RAYS.map((p, i) => (
        <Ray key={i} t={t} cy={cy} h={h} {...p} />
      ))}
    </Animated.View>
  );
}
/** 빛줄기 하나: 그 방향으로 돌린 판 안에서 바깥으로 밀려나며 끝에 동그란 반짝 · 몸에 가리지 않게 몸 밖까지 뻗어요 */
function Ray({ t, cy, h, a, c }: { t: SharedValue<number>; cy: number; h: number; a: number; c: string }) {
  const len = h * 0.36;
  const reach = h * 1.15;
  const style = useAnimatedStyle(() => {
    const k = t.get();
    const out = 1 - Math.pow(1 - k, 3);
    const tip = reach * out;
    const fade = k < 0.55 ? 1 : Math.max(0, (1 - k) / 0.45);
    // 끝으로 갈수록 아래로 살짝 (화면 기준이라 돌린 판 밖에서)
    return { opacity: k <= 0 || k >= 1 ? 0 : fade, transform: [{ translateY: cy + k * k * h * 0.16 }, { rotate: `${a}deg` }, { translateX: Math.max(0, tip - len) }] };
  });
  const bar = useAnimatedStyle(() => {
    const k = t.get();
    const tip = reach * (1 - Math.pow(1 - k, 3));
    // 처음엔 짧게 나와 길어져요 (너비 대신 늘이기 — 그리기 판만 움직여요)
    return { transform: [{ scaleX: Math.max(0.05, Math.min(1, tip / len)) }] };
  });
  return (
    <Animated.View style={[styles.ray, style]}>
      <Animated.View style={[styles.rayBar, { width: len, backgroundColor: c }, bar]} />
      <View style={[styles.rayTip, { backgroundColor: c }]} />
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
  flash: { position: 'absolute', width: 30, height: 30, marginLeft: -15, marginTop: -15, left: 0, top: 0, borderRadius: 15, backgroundColor: Colors.white, shadowColor: Colors.yellow, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  ray: { position: 'absolute', left: 0, top: -2, height: 4, flexDirection: 'row', alignItems: 'center', transformOrigin: 'left' },
  rayBar: { height: 2, borderRadius: 1, transformOrigin: 'right' },
  rayTip: { width: 5, height: 5, borderRadius: 3, marginLeft: -2 },
  rider: { position: 'absolute', left: 0, top: 0, width: RIDER_W, height: RIDER_H, transformOrigin: 'bottom' },
  riderImg: { width: RIDER_W, height: RIDER_H },
});
