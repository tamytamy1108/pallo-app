import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';

import { at, DressedHero, Firework, HERO, INK, Layer, legOf, LINE, mixPalettes, rng, type SceneBox, type SceneProgress, Twinkle, useClock, useFrame, useSceneSound } from './kit';

/** 밤하늘 (위 → 아래 네 칸): 과마다 보랏빛 해 질 녘 → 분홍 밤 → 깊은 남색 밤 → 한밤 */
const WHEEL_SKY = [
  ['#4E4596', '#9B78C6', '#F29E9A', '#FFC48A'],
  ['#211C45', '#4C3F86', '#B676A8', '#E792B4'],
  ['#141238', '#262A6E', '#4A4A9A', '#7A6AB8'],
  ['#07061A', '#14123C', '#2A2160', '#46307C'],
];

const CREAM = Colors.cream;
const BULB = ['#FFE200', '#F28CB1', '#8FA6DC', '#5CBF8A'];
/**
 * 한 바퀴 40초. 고르게 돌지 않고, 팔로로가 탄 큰 곤돌라가 위쪽(잘 보이는 곳)을 지날 땐 천천히 · 아래쪽은 빨리 지나가요.
 * 시계 0 = 큰 곤돌라가 맨 위. 각도 = 360 × (t − 0.7 · sin(2πt) / 2π) → 맨 위에선 보통 빠르기의 30%, 맨 아래에선 170%.
 */
const TURN_MS = 40000;
const EASE_TURN = 0.7;
function wheelDeg(t: number) {
  'worklet';
  return 360 * (t - (EASE_TURN * Math.sin(2 * Math.PI * t)) / (2 * Math.PI));
}
const N = 8;

/**
 * 구역 완료 화면 (tod 있음): 팔로로의 큰 곤돌라가 구역마다 올라가요 — 예습 맨 아래(타는 곳) · 본학습 3시 쪽 · 과 완료 맨 위.
 * 이때 바퀴는 계속 돌지 않고, SWEEP 만큼 뒤에서 출발해 천천히 멈추며 큰 곤돌라를 그 자리에 세워요 (멈춘 화면 = 목표 높이).
 */
const ZONE_DEG = [180, 90, 0];
const ZONE_LIT_CARS = [2, 5, N];
const ZONE_LIT_SPOKES = [0, 4, 8];
const ZONE_GLOW = [0.55, 0.8, 1];
const SETTLE_MS = 3600;
const SWEEP = 110;
const zoneOf = (tod: number | undefined) => (tod == null ? -1 : tod < 0.2 ? 0 : tod < 0.6 ? 1 : 2);

/** 불 켜진 곤돌라 수: 과마다 하나씩 더 (큰 곤돌라는 늘 켜져 있어요 · 마지막 과는 모두) */
export const litCarsOf = (i: number, n: number) => (i >= n ? N : Math.min(N, Math.max(1, Math.round((i / n) * N))));

/**
 * 관람차 (Lv.2 회차 완료): 보라 → 분홍 밤하늘에 별이 깜빡이고 불꽃이 피어올라요.
 * 관람차가 천천히 돌고 곤돌라는 늘 수평으로 매달려 살랑, 팔로로는 큰 곤돌라에 타 있어요. 바닥엔 번갈아 깜빡이는 줄 전구.
 * 진도: 과마다 곤돌라가 하나씩 더 불이 켜지고 (마지막 과는 모두), 불꽃은 큰 장면(5의 배수 · 마지막 과)에서만.
 */
export function WheelScene({ box, prog }: { box: SceneBox; prog: SceneProgress }) {
  // 하늘이 바뀌는 동안(구역 완료 · 0.05초마다 prog.sky 만 바뀌어요) 땅 · 구름 · 주인공은 다시 그리지 않아요 (끊김 원인 · 2026-12-02)
  const heroProg = useMemo(() => ({ i: prog.i, n: prog.n, p: prog.p, short: prog.short, tod: prog.tod }), [prog.i, prog.n, prog.p, prog.short, prog.tod]);
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const turn = useClock(TURN_MS, { rest: 0 });
  const settle = useClock(SETTLE_MS, { loop: false, rest: 1 });
  const zone = zoneOf(prog.tod);
  const target = zone < 0 ? null : ZONE_DEG[zone];
  const deg = useDerivedValue(() => (target == null ? wheelDeg(turn.get()) : target - SWEEP * (1 - settle.get()) ** 3));
  const tw = useClock(2400, { rest: 0 });
  const fw = useClock(3400, { rest: 0.4 });
  const blink = useClock(1000, { rest: 0 });

  const cx = X(180);
  const cy = Y(162);
  const R = S(122);
  const groundTop = Y(352);
  const lit = zone < 0 ? litCarsOf(prog.i, prog.n) : ZONE_LIT_CARS[zone];
  const sky = useMemo(() => mixPalettes(prog.sky ?? prog.tod ?? prog.p, [0, 0.33, 0.66, 1], WHEEL_SKY), [prog.sky, prog.tod, prog.p]);
  const leg = legOf(prog);
  // 불이 켜질 때 '띵'
  useSceneSound([['chime', prog.short ? 150 : 500]]);
  const stars = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: 46 }, (_, i) => ({ x: r() * w, y: r() * groundTop * 0.8, s: r() < 0.22 ? 1.9 : r() < 0.5 ? 1.2 : 0.8, o: 0.4 + r() * 0.55, c: STAR_TINT[i % 3] }));
  }, [w, groundTop]);
  const city = useMemo(() => skylineOf(w, groundTop, F.k), [w, groundTop, F.k]);
  const mx = X(334);
  // 달: 오른쪽 위 (관람차 꼭대기보다 높이 · 사용자 요청)
  const my = Y(12);
  const cars = Array.from({ length: N }, (_, i) => <Gondola key={i} t={turn} deg={deg} i={i} on={i < lit} glow={i === 0 && zone === 2} cx={cx} cy={cy} R={R} k={F.k} prog={heroProg} />);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="nightBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={sky[0]} />
            <Stop offset="0.48" stopColor={sky[1]} />
            <Stop offset="0.8" stopColor={sky[2]} />
            <Stop offset="1" stopColor={sky[3]} />
          </LinearGradient>
          <LinearGradient id="nightHorizon" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FF9EC4" stopOpacity={0} />
            <Stop offset="0.75" stopColor="#FFB3C9" stopOpacity={0.32} />
            <Stop offset="1" stopColor="#FFD3A8" stopOpacity={0.45} />
          </LinearGradient>
          <LinearGradient id="nightBeam" x1="0" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.2} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
          <RadialGradient id="moonHalo" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF4D0" stopOpacity={0.45} />
            <Stop offset="0.45" stopColor="#FFF4D0" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#FFF4D0" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="wheelGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFD6E6" stopOpacity={0.4} />
            <Stop offset="0.6" stopColor="#F28CB1" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#F28CB1" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#nightBg)" />
        {stars.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={s.s} fill={s.c} opacity={s.o} />
        ))}
        {/* 달 + 번진 빛 */}
        <Circle cx={mx} cy={my} r={S(52)} fill="url(#moonHalo)" />
        <Circle cx={mx} cy={my} r={S(15)} fill="#FFF4D0" stroke={INK} strokeWidth={LINE} />
        <Path d={`M${mx + S(4)} ${my - S(12.5)} A${S(13)} ${S(13)} 0 0 1 ${mx + S(4)} ${my + S(12.5)} A${S(15)} ${S(15)} 0 0 0 ${mx + S(4)} ${my - S(12.5)} Z`} fill="#E9D69C" opacity={0.7} />
        <Circle cx={mx - S(5)} cy={my - S(3)} r={S(3.2)} fill="#EADBA8" />
        <Circle cx={mx + S(2)} cy={my + S(6)} r={S(2.2)} fill="#EADBA8" />
        <Circle cx={mx - S(1)} cy={my - S(9)} r={S(1.5)} fill="#EADBA8" />
        {/* 길게 깔린 밤 구름 */}
        <Rect x={-S(30)} y={Y(118)} width={S(130)} height={S(8)} rx={S(4)} fill="#E8D8FF" opacity={0.16} />
        <Rect x={S(10)} y={Y(132)} width={S(80)} height={S(6)} rx={S(3)} fill="#E8D8FF" opacity={0.12} />
        <Rect x={w - S(120)} y={Y(214)} width={S(150)} height={S(8)} rx={S(4)} fill="#E8D8FF" opacity={0.14} />
        {/* 놀이공원 서치라이트 두 줄기 */}
        <Path d={`M${X(6)} ${groundTop} L${X(96)} ${Y(-40)} L${X(132)} ${Y(-30)} L${X(14)} ${groundTop} Z`} fill="url(#nightBeam)" />
        <Path d={`M${X(354)} ${groundTop} L${X(250)} ${Y(-40)} L${X(214)} ${Y(-30)} L${X(346)} ${groundTop} Z`} fill="url(#nightBeam)" />
        {/* 지평선 위 분홍 노을빛 (멀수록 흐려 보이게) */}
        <Rect x={0} y={groundTop - S(150)} width={w} height={S(150)} fill="url(#nightHorizon)" />
        {/* 먼 도시: 뒤 겹(흐린 보라) · 앞 겹(불 켜진 창문) */}
        <Path d={city.far} fill="#6B5BA8" opacity={0.55} />
        <Path d={city.near} fill="#40367A" stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
        <Path d={city.wins} fill="#FFE9A8" opacity={0.85} />
        <Path d={city.dark} fill="#30296A" />
        {city.beacons.map((b) => (
          <G key={b.x}>
            <Circle cx={b.x} cy={b.y} r={S(4.5)} fill="#FF7A8A" opacity={0.3} />
            <Circle cx={b.x} cy={b.y} r={S(1.8)} fill="#FF7A8A" />
          </G>
        ))}
        {/* 숲 띠 (도시 앞) */}
        <Path d={city.trees} fill="#2B2452" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
        <Rect x={0} y={groundTop - S(30)} width={w} height={S(30)} fill="url(#nightHorizon)" opacity={0.5} />
        <Circle cx={cx} cy={cy} r={R * (zone === 2 ? 1.65 : 1.5)} fill="url(#wheelGlow)" opacity={zone < 0 ? 1 : ZONE_GLOW[zone]} />
      </Svg>

      {[
        [24, 36, 0],
        [330, 70, 0.3],
        [70, 250, 0.55],
        [300, 230, 0.8],
        [190, -6, 0.15],
        [12, 160, 0.7],
        [348, 160, 0.45],
        [260, 10, 0.9],
      ].map(([x, y, ph]) => (
        <Twinkle key={`${x}-${y}`} t={tw} phase={ph} x={X(x)} y={Y(y)} size={S(ph > 0.5 ? 10 : 13)} color="#FFFFFF" />
      ))}

      {/* 불꽃: 큰 장면 · 과를 다 끝낸 화면(밤 · tod 0.9)에서 — 구역 완료(본학습 등)와 확실히 달라 보이게 */}
      {prog.short && (prog.tod ?? 0) < 0.85 ? null : [
        { x: 44, y: 40, c: '#FFE200', s: 44, ph: 0 },
        { x: 318, y: 24, c: '#F28CB1', s: 50, ph: 0.28 },
        { x: 306, y: 170, c: '#8FA6DC', s: 36, ph: 0.52 },
        { x: 52, y: 178, c: '#5CBF8A', s: 32, ph: 0.76 },
      ].map((f) => (
        <Firework key={f.x} t={fw} phase={f.ph} x={X(f.x)} y={Y(f.y)} size={S(f.s)} rise={S(110)} color={f.c} />
      ))}

      {/* 놀이공원이 과마다 지어져요 (회전목마 → 성 → 자이로드롭) */}
      <Park leg={leg} w={w} ground={groundTop} k={F.k} />
      {/* 다리 (돌지 않아요) */}
      <Legs cx={cx} cy={cy} ground={groundTop} k={F.k} w={w} />
      {/* 바퀴 (테 · 바큇살 · 전구 · 가운데 축) */}
      <Wheel deg={deg} cx={cx} cy={cy} R={R} k={F.k} bulbs={Math.min(prog.n, 24)} litBulbs={Math.min(prog.i, 24)} litSpokes={zone < 0 ? 0 : ZONE_LIT_SPOKES[zone]} />
      {zone === 0 ? null : cars}

      <Ground t={blink} w={w} top={groundTop} height={h - groundTop} k={F.k} cx={cx} />
      {/* 예습: 큰 곤돌라가 타는 곳 발판에 내려앉아 있어요 (발판 · 난간 · 매표소) — 곤돌라를 땅 앞에 그려 바닥이 발판 위에 놓이게 */}
      {zone === 0 ? (
        <>
          <Station cx={cx} ground={groundTop} k={F.k} w={w} />
          {cars}
        </>
      ) : null}
      {/* 과 완료: 꼭대기 큰 곤돌라 둘레에 반짝 */}
      {zone === 2
        ? [
            [128, 44, 0.1],
            [232, 50, 0.6],
            [140, 112, 0.35],
            [222, 116, 0.85],
          ].map(([x, y, ph]) => <Twinkle key={`top${x}`} t={tw} phase={ph} x={X(x)} y={Y(y)} size={S(12)} color={Colors.yellow} line={INK} />)
        : null}
    </View>
  );
}

const STAR_TINT = ['#FFFFFF', '#FFF3C4', '#DCD4FF'];
const rectD = (x: number, y: number, rw: number, rh: number) => `M${x.toFixed(1)} ${y.toFixed(1)}h${rw.toFixed(1)}v${rh.toFixed(1)}h${(-rw).toFixed(1)}Z`;

/**
 * 먼 도시 실루엣 (땅 선 위): 뒤 겹 · 앞 겹 건물 + 앞 겹 창문(켜진 · 꺼진) + 높은 건물 꼭대기 빨간 등 + 둥근 숲 띠.
 * 한 겹을 Path 하나로 묶어 그려요 (요소 수를 줄여요).
 */
function skylineOf(w: number, g: number, k: number) {
  const r = rng(11);
  let far = '';
  for (let x = -6 * k; x < w; ) {
    const bw = (16 + r() * 22) * k;
    const bh = (44 + r() * 56) * k;
    far += rectD(x, g - bh, bw, bh + 2);
    x += bw - 2 * k;
  }
  let near = '';
  let wins = '';
  let dark = '';
  const beacons: { x: number; y: number }[] = [];
  for (let x = -4 * k; x < w; ) {
    const bw = (20 + r() * 20) * k;
    const bh = (22 + r() * 30) * k;
    const top = g - bh;
    if (r() < 0.3) {
      // 뾰족 지붕
      near += `M${x.toFixed(1)} ${top.toFixed(1)}L${(x + bw / 2).toFixed(1)} ${(top - 10 * k).toFixed(1)}L${(x + bw).toFixed(1)} ${top.toFixed(1)}V${g + 2}H${x.toFixed(1)}Z`;
    } else {
      near += rectD(x, top, bw, bh + 2);
      if (bh > 44 * k) beacons.push({ x: x + bw / 2, y: top - 5 * k });
    }
    for (let wy = top + 6 * k; wy < g - 6 * k; wy += 9 * k) {
      for (let wx = x + 5 * k; wx < x + bw - 6 * k; wx += 7 * k) {
        if (r() < 0.3) wins += rectD(wx, wy, 3 * k, 4 * k);
        else dark += rectD(wx, wy, 3 * k, 4 * k);
      }
    }
    x += bw + (r() < 0.35 ? 4 * k : 0);
  }
  let trees = `M-4 ${g + 2}`;
  for (let x = -4; x < w + 4; ) {
    const tr = (10 + r() * 8) * k;
    trees += `L${x.toFixed(1)} ${g.toFixed(1)}A${tr.toFixed(1)} ${(tr * 1.15).toFixed(1)} 0 0 1 ${(x + tr * 1.6).toFixed(1)} ${g.toFixed(1)}`;
    x += tr * 1.6;
  }
  trees += `L${w + 4} ${g + 2}Z`;
  return { far, near, wins, dark, beacons, trees };
}

/**
 * 놀이공원 (관람차 뒤 양옆): 구간마다 하나씩 더 — 1 회전목마(왼쪽) · 2 성(오른쪽) · 3 자이로드롭(왼쪽 뒤) · 4 성에 깃발 불빛.
 */
const Park = memo(function Park({ leg, w, ground, k }: { leg: number; w: number; ground: number; k: number }) {
  if (leg < 1) return null;
  const s = (n: number) => n * k;
  const g = ground + 2;
  const cx = s(52);
  const tx = s(30);
  const kx = w - s(82);
  return (
    <Svg width={w} height={g + 2} style={at(0, 0)} pointerEvents="none">
      {leg >= 3 ? (
        <G>
          {/* 자이로드롭: 높은 기둥 + 링 */}
          <Rect x={tx - s(5)} y={g - s(170)} width={s(10)} height={s(170)} fill={CREAM} stroke={INK} strokeWidth={2} />
          <Rect x={tx - s(14)} y={g - s(120)} width={s(28)} height={s(12)} rx={s(4)} fill="#F28CB1" stroke={INK} strokeWidth={2} />
          <Circle cx={tx} cy={g - s(174)} r={s(6)} fill={Colors.yellow} stroke={INK} strokeWidth={1.8} />
        </G>
      ) : null}
      {/* 회전목마: 줄무늬 지붕 + 기둥 */}
      <Path d={`M${cx - s(40)} ${g - s(56)} L${cx} ${g - s(82)} L${cx + s(40)} ${g - s(56)} Z`} fill="#F28CB1" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
      <Path d={`M${cx} ${g - s(82)} L${cx - s(14)} ${g - s(56)} M${cx} ${g - s(82)} L${cx + s(14)} ${g - s(56)}`} stroke="#FFFFFF" strokeWidth={s(5)} opacity={0.5} />
      <Rect x={cx - s(38)} y={g - s(56)} width={s(76)} height={s(7)} fill={Colors.yellow} stroke={INK} strokeWidth={2} />
      {[-26, -9, 9, 26].map((dx) => (
        <Line key={dx} x1={cx + s(dx)} y1={g - s(49)} x2={cx + s(dx)} y2={g - s(6)} stroke={CREAM} strokeWidth={s(3)} />
      ))}
      <Rect x={cx - s(40)} y={g - s(8)} width={s(80)} height={s(8)} rx={s(3)} fill="#8FA6DC" stroke={INK} strokeWidth={2} />
      {leg >= 2 ? (
        <G>
          {/* 성: 탑 둘 + 가운데 문 */}
          {[0, 46].map((dx) => (
            <G key={dx}>
              <Rect x={kx + s(dx)} y={g - s(86)} width={s(26)} height={s(86)} fill="#C9B8EC" stroke={INK} strokeWidth={2} />
              <Path d={`M${kx + s(dx) - s(4)} ${g - s(86)} L${kx + s(dx + 13)} ${g - s(116)} L${kx + s(dx + 30)} ${g - s(86)} Z`} fill="#8B4F87" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
              <Rect x={kx + s(dx + 9)} y={g - s(66)} width={s(8)} height={s(12)} rx={s(4)} fill={leg >= 4 ? Colors.yellow : '#3A3360'} stroke={INK} strokeWidth={1.4} />
              {leg >= 4 ? (
                <Path d={`M${kx + s(dx + 13)} ${g - s(116)} V${g - s(132)} l${s(12)} ${s(4)} l${-s(12)} ${s(4)}`} fill={Colors.yellow} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
              ) : null}
            </G>
          ))}
          <Rect x={kx + s(22)} y={g - s(60)} width={s(28)} height={s(60)} fill="#B7A6DA" stroke={INK} strokeWidth={2} />
          <Path d={`M${kx + s(28)} ${g} V${g - s(18)} a${s(8)} ${s(8)} 0 0 1 ${s(16)} 0 V${g}`} fill="#3A3360" stroke={INK} strokeWidth={1.6} />
        </G>
      ) : null}
    </Svg>
  );
});

const Legs = memo(function Legs({ cx, cy, ground, k, w }: { cx: number; cy: number; ground: number; k: number; w: number }) {
  const spread = 92 * k;
  const leg = (x: number) => {
    // 축에서 땅까지 두께 있는 기둥 (크림 + 잉크 테두리)
    const dx = x - cx;
    const len = Math.hypot(dx, ground - cy);
    const nx = ((ground - cy) / len) * 4.5 * k;
    const ny = (-dx / len) * 4.5 * k;
    return `M${cx + nx} ${cy + ny} L${x + nx} ${ground + 2} L${x - nx} ${ground + 2} L${cx - nx} ${cy - ny} Z`;
  };
  const midY = cy + (ground - cy) * 0.62;
  const mid = (midY - cy) / (ground - cy);
  return (
    <Svg width={w} height={ground + 4} style={at(0, 0)} pointerEvents="none">
      <Path d={leg(cx - spread)} fill={CREAM} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
      <Path d={leg(cx + spread)} fill={CREAM} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
      <Rect x={cx - spread * mid} y={midY - 3 * k} width={spread * mid * 2} height={6 * k} rx={3 * k} fill={CREAM} stroke={INK} strokeWidth={2} />
      <Rect x={cx - spread - 18 * k} y={ground - 8 * k} width={(spread + 18 * k) * 2} height={12 * k} rx={5 * k} fill="#6A5AA6" stroke={INK} strokeWidth={LINE} />
    </Svg>
  );
});

/**
 * 바퀴. 테 안쪽 전구는 이 레벨의 과 수만큼 (최대 24) — 끝낸 과마다 하나씩 노랗게 켜지고, 남은 과는 꺼진 회색 전구예요.
 */
const Wheel = memo(function Wheel({ deg, cx, cy, R, k, bulbs, litBulbs, litSpokes }: { deg: SharedValue<number>; cx: number; cy: number; R: number; k: number; bulbs: number; litBulbs: number; litSpokes: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${deg.get()}deg` }] }));
  const size = R * 2 + 24 * k;
  const c = size / 2;
  const art = useMemo(() => {
    const ri = R * 0.8;
    const spokes = Array.from({ length: 16 }, (_, i) => {
      const an = (i / 16) * Math.PI * 2;
      return { x: c + Math.sin(an) * R, y: c - Math.cos(an) * R };
    });
    // 바깥 테와 안 테 사이 지그재그 (트러스)
    let truss = '';
    for (let i = 0; i <= 32; i++) {
      const an = (i / 32) * Math.PI * 2;
      const r = i % 2 ? ri : R;
      truss += `${i ? 'L' : 'M'}${(c + Math.sin(an) * r).toFixed(1)} ${(c - Math.cos(an) * r).toFixed(1)} `;
    }
    return (
      <Svg width={size} height={size}>
        {spokes.map((p, i) => (
          <Line key={i} x1={c} y1={c} x2={p.x} y2={p.y} stroke={CREAM} strokeWidth={2.2 * k} opacity={0.92} />
        ))}
        <Path d={truss} fill="none" stroke={CREAM} strokeWidth={1.6 * k} opacity={0.7} strokeLinejoin="round" />
        <Circle cx={c} cy={c} r={ri} fill="none" stroke={INK} strokeWidth={5 * k} />
        <Circle cx={c} cy={c} r={ri} fill="none" stroke={CREAM} strokeWidth={2 * k} />
        <Circle cx={c} cy={c} r={R} fill="none" stroke={INK} strokeWidth={9 * k} />
        <Circle cx={c} cy={c} r={R} fill="none" stroke={CREAM} strokeWidth={4.5 * k} />
        {Array.from({ length: bulbs }, (_, i) => {
          const an = (i / bulbs) * Math.PI * 2;
          const x = c + Math.sin(an) * R * 0.9;
          const y = c - Math.cos(an) * R * 0.9;
          const on = i < litBulbs;
          return (
            <G key={`b${i}`}>
              {on ? <Circle cx={x} cy={y} r={8 * k} fill="#FFE200" opacity={0.35} /> : null}
              <Circle cx={x} cy={y} r={(on ? 4.4 : 3.2) * k} fill={on ? '#FFE200' : '#4A4370'} stroke={INK} strokeWidth={1.2 * k} />
            </G>
          );
        })}
        {/* 바큇살 줄 전구: 구역마다 더 많은 살에 켜져요 (본학습 4줄 · 과 완료 8줄) */}
        {Array.from({ length: litSpokes }, (_, j) => {
          const s = litSpokes >= 8 ? j : j * 2;
          const an = (s / 8) * Math.PI * 2;
          return [0.32, 0.48, 0.64].map((u, q) => {
            const x = c + Math.sin(an) * R * u;
            const y = c - Math.cos(an) * R * u;
            const col = BULB[(s + q) % 4];
            return (
              <G key={`s${s}-${q}`}>
                <Circle cx={x} cy={y} r={6 * k} fill={col} opacity={0.35} />
                <Circle cx={x} cy={y} r={2.8 * k} fill={col} stroke={INK} strokeWidth={1} />
              </G>
            );
          });
        })}
        <Circle cx={c} cy={c} r={16 * k} fill={Colors.yellow} stroke={INK} strokeWidth={LINE} />
        <Circle cx={c} cy={c} r={6.5 * k} fill="#F28CB1" stroke={INK} strokeWidth={2} />
      </Svg>
    );
  }, [R, c, k, size, bulbs, litBulbs, litSpokes]);
  return <Layer style={[at(cx - c, cy - c, size, size), a]}>{art}</Layer>;
});

/**
 * 곤돌라 하나: 바퀴 테의 고리에 매달려 늘 수평 · 살짝 흔들려요. 0번이 팔로로가 탄 큰 곤돌라.
 * 큰 곤돌라는 뒤(고리 · 지붕 · 기둥 · 불 켜진 안쪽) → 팔로로 → 앞판 순서로 그려 팔로로가 안에 앉아 있어요.
 * 팔로로는 곤돌라가 흔들리면 반대로 살짝 기울어 균형을 잡고, 신나서 살짝 들썩여요.
 * on: 불 켜진 곤돌라 (뒤에 따뜻한 빛 · 안쪽이 환하게) · 꺼진 곤돌라는 흐리게.
 */
const Gondola = memo(function Gondola({ t, deg, i, on, glow, cx, cy, R, k, prog }: { t: SharedValue<number>; deg: SharedValue<number>; i: number; on: boolean; glow: boolean; cx: number; cy: number; R: number; k: number; prog: SceneProgress }) {
  const big = i === 0;
  // 큰 곤돌라: 팔로로(폭 64)가 기둥 사이에 7 이상 띄워 앉고, 앞판은 몸 아래 1/4 만 가려요
  const gw = (big ? 92 : 40) * k;
  const gh = (big ? 86 : 42) * k;
  const front = (big ? 22 : 13) * k;
  const color = BULB[i % 4];
  const base = (i / N) * 360;
  const swingOf = (v: number) => {
    'worklet';
    return Math.sin(v * Math.PI * 2 * 9 + i) * 3.5;
  };
  const a = useAnimatedStyle(() => {
    const rad = ((base + deg.get()) * Math.PI) / 180;
    return { transform: [{ translateX: cx + Math.sin(rad) * R - gw / 2 }, { translateY: cy - Math.cos(rad) * R - 3 * k }, { rotate: `${swingOf(t.get())}deg` }] };
  });
  const riderW = 64 * k;
  const riderH = riderW * HERO.pink.ratio;
  const hide = riderH * 0.24;
  const riderA = useAnimatedStyle(() => {
    // 신나서 살짝 들썩 (곤돌라 안에서) + 흔들리는 반대로 기울어 균형
    const b = Math.abs(Math.sin(t.get() * Math.PI * 2 * 14));
    return { transform: [{ translateY: -2.5 * k * b }, { rotate: `${-0.7 * swingOf(t.get())}deg` }] };
  });
  return (
    <Layer style={[at(0, 0, gw, gh), styles.topOrigin, !on && styles.off, a]}>
      {glow ? (
        <Svg width={gw * 2.4} height={gh * 2.4} style={at(-gw * 0.7, -gh * 0.65)}>
          <Defs>
            <RadialGradient id="heroGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFF3C4" stopOpacity={0.75} />
              <Stop offset="0.5" stopColor="#FFE200" stopOpacity={0.22} />
              <Stop offset="1" stopColor="#FFE200" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={gw * 1.2} cy={gh * 1.2} rx={gw * 1.2} ry={gh * 1.2} fill="url(#heroGlow)" />
        </Svg>
      ) : null}
      {on && !big ? (
        <Svg width={gw * 2} height={gh * 2} style={at(-gw / 2, -gh / 2)}>
          <Defs>
            <RadialGradient id={`carGlow${i}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFE9A8" stopOpacity={0.55} />
              <Stop offset="1" stopColor="#FFE9A8" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={gw} cy={gh * 1.1} rx={gw} ry={gh * 0.9} fill={`url(#carGlow${i})`} />
        </Svg>
      ) : null}
      <Cabin w={gw} h={gh} k={k} color={color} lit={on && !big} front={front} part={big ? 'back' : 'all'} />
      {big ? (
        <>
          <Layer style={[at((gw - riderW) / 2, gh - front + hide - riderH, riderW, riderH), styles.bottomOrigin, riderA]}>
            <DressedHero hero="pink" w={riderW} prog={prog} popDelay={prog.short ? 600 : 1600} />
          </Layer>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Cabin w={gw} h={gh} k={k} color={color} lit={false} front={front} part="front" />
          </View>
        </>
      ) : null}
    </Layer>
  );
});

const Cabin = memo(function Cabin({ w, h, k, color, lit, front, part }: { w: number; h: number; k: number; color: string; lit: boolean; front: number; part: 'all' | 'back' | 'front' }) {
  const m = 3 * k;
  const roofB = 15 * k;
  const baseT = h - front;
  const post = 7 * k;
  const back = part !== 'front';
  const fore = part !== 'back';
  return (
    <Svg width={w} height={h}>
      {back ? (
        <>
          {lit ? <Rect x={post} y={roofB} width={w - post * 2} height={baseT - roofB} fill="#FFE9A8" opacity={0.75} /> : part === 'all' ? <Rect x={post} y={roofB} width={w - post * 2} height={baseT - roofB} fill="#1E1A35" opacity={0.35} /> : null}
          {part === 'back' ? (
            <>
              {/* 불 켜진 안쪽 (팔로로 뒤를 따뜻하게) */}
              <Rect x={post} y={roofB} width={w - post * 2} height={baseT - roofB + 2} fill="#FFE9A8" opacity={0.22} />
              <Ellipse cx={w / 2} cy={(roofB + baseT) / 2 + 4 * k} rx={(w - post * 2) * 0.5} ry={(baseT - roofB) * 0.55} fill="#FFF3C4" opacity={0.35} />
            </>
          ) : null}
          <Line x1={w / 2} y1={1.5 * k} x2={w / 2} y2={6 * k} stroke={INK} strokeWidth={2.2} />
          <Circle cx={w / 2} cy={2.5 * k} r={2.2 * k} fill={CREAM} stroke={INK} strokeWidth={1.5} />
          <Line x1={post} y1={roofB - 1} x2={post} y2={baseT + 1} stroke={INK} strokeWidth={4 * k} strokeLinecap="round" />
          <Line x1={post} y1={roofB - 1} x2={post} y2={baseT + 1} stroke={CREAM} strokeWidth={1.6 * k} strokeLinecap="round" />
          <Line x1={w - post} y1={roofB - 1} x2={w - post} y2={baseT + 1} stroke={INK} strokeWidth={4 * k} strokeLinecap="round" />
          <Line x1={w - post} y1={roofB - 1} x2={w - post} y2={baseT + 1} stroke={CREAM} strokeWidth={1.6 * k} strokeLinecap="round" />
          <Path d={`M${m} ${roofB} Q${m} ${6 * k} ${w / 2} ${6 * k} Q${w - m} ${6 * k} ${w - m} ${roofB} Z`} fill={color} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        </>
      ) : null}
      {fore ? (
        <>
          <Path d={`M${m + 1} ${baseT} H${w - m - 1} V${h - 7 * k} Q${w - m - 1} ${h - 2} ${w - 8 * k} ${h - 2} H${8 * k} Q${m + 1} ${h - 2} ${m + 1} ${h - 7 * k} Z`} fill={color} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <Line x1={m + 5 * k} y1={baseT + 3.5 * k} x2={w - m - 5 * k} y2={baseT + 3.5 * k} stroke="#FFFFFF" strokeWidth={1.6 * k} strokeLinecap="round" opacity={0.55} />
          {part === 'front' ? <Rect x={m + 1} y={h - 9 * k} width={w - m * 2 - 2} height={5 * k} rx={2.5 * k} fill={INK} opacity={0.12} /> : null}
        </>
      ) : null}
    </Svg>
  );
});

/**
 * 바닥: 천막 두 채 · 땅(관람차 아래 빛 웅덩이 · 타일 길 · 풀) · 덤불 · 가로등 · 줄 전구 (짝수 · 홀수 전구가 번갈아 깜빡).
 * 가로등 · 덤불은 땅 선 위로 솟아서 Svg 를 HEAD 만큼 위로 올려 그려요 (잘리지 않게).
 */
const Ground = memo(function Ground({ t, w, top, height, k, cx }: { t: SharedValue<number>; w: number; top: number; height: number; k: number; cx: number }) {
  const wire = useMemo(() => {
    const y0 = 16 * k;
    const sag = 12 * k;
    const pts = Array.from({ length: 17 }, (_, i) => {
      const u = i / 16;
      const local = (u * 2) % 1;
      return { x: u * w, y: y0 + sag * 4 * local * (1 - local) };
    });
    return { y0, sag, pts, d: `M0 ${y0} Q${w * 0.25} ${y0 + sag * 2} ${w * 0.5} ${y0} Q${w * 0.75} ${y0 + sag * 2} ${w} ${y0}` };
  }, [w, k]);
  const even = useAnimatedStyle(() => ({ opacity: t.get() < 0.5 ? 1 : 0.3 }));
  const odd = useAnimatedStyle(() => ({ opacity: t.get() < 0.5 ? 0.3 : 1 }));
  const bulbs = (par: number) => (
    <Svg width={w} height={44 * k}>
      {wire.pts
        .filter((_, i) => i % 2 === par)
        .map((p, i) => (
          <G key={i}>
            <Circle cx={p.x} cy={p.y + 6 * k} r={9 * k} fill={BULB[(i * 2 + par) % 4]} opacity={0.3} />
            <Circle cx={p.x} cy={p.y + 6 * k} r={4.2 * k} fill={BULB[(i * 2 + par) % 4]} stroke={INK} strokeWidth={1.5} />
          </G>
        ))}
    </Svg>
  );
  const tent = (x: number, tw: number, c: string) => {
    const th = tw * 0.62;
    return (
      <G key={x}>
        <Path d={`M${x} ${th} L${x + tw / 2} 0 L${x + tw} ${th} Z`} fill={c} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d={`M${x + tw / 2} 0 L${x + tw * 0.32} ${th} M${x + tw / 2} 0 L${x + tw * 0.68} ${th}`} stroke="#FFFFFF" strokeWidth={4 * k} opacity={0.35} />
        <Line x1={x + tw / 2} y1={0} x2={x + tw / 2} y2={-8 * k} stroke={INK} strokeWidth={2} />
        <Path d={`M${x + tw / 2} ${-8 * k} l${7 * k} ${2.5 * k} l${-7 * k} ${2.5 * k} Z`} fill={Colors.yellow} stroke={INK} strokeWidth={1.4} />
        {/* 불 켜진 입구 */}
        <Path d={`M${x + tw * 0.38} ${th} L${x + tw / 2} ${th * 0.45} L${x + tw * 0.62} ${th} Z`} fill="#FFD58A" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
        <Path d={`M${x + tw / 2} ${th * 0.45} L${x + tw * 0.56} ${th} H${x + tw * 0.62} Z`} fill="#F2A65E" opacity={0.6} />
      </G>
    );
  };
  const HEAD = 96 * k;
  const art = useMemo(() => {
    const s = (n: number) => n * k;
    const r = rng(23);
    const pathTop = s(70);
    const pathBot = s(70) + height * 0.22;
    const pathH = height + 2;
    const edge = (y: number) => pathTop + ((pathBot - pathTop) * y) / pathH;
    const tiles = [s(12), s(28), s(48), s(74), s(106), s(146), s(196)];
    const tufts: { x: number; y: number; z: number }[] = [];
    while (tufts.length < 34) {
      const x = r() * w;
      const y = s(10) + r() * (height - s(10));
      if (Math.abs(x - cx) < edge(y) + s(8)) continue;
      tufts.push({ x, y, z: 0.7 + r() * 0.6 });
    }
    const bush = (x: number, y: number, br: number) => (
      <G key={`b${x}`}>
        <Ellipse cx={x} cy={y + s(1)} rx={br * 1.5} ry={s(3)} fill={INK} opacity={0.3} />
        <Path d={`M${x - br * 1.4} ${y} A${br * 0.75} ${br * 0.75} 0 0 1 ${x - br * 0.5} ${y - br * 0.9} A${br} ${br} 0 0 1 ${x + br * 0.8} ${y - br * 0.6} A${br * 0.65} ${br * 0.65} 0 0 1 ${x + br * 1.4} ${y} Z`} fill="#477683" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d={`M${x - br * 0.8} ${y - br * 0.5} A${br * 0.6} ${br * 0.6} 0 0 1 ${x + br * 0.1} ${y - br * 1.05}`} fill="none" stroke="#6FA2AC" strokeWidth={s(2.4)} strokeLinecap="round" />
      </G>
    );
    const lamp = (x: number, base: number) => {
      const ph = s(74);
      const head = base - ph;
      return (
        <G key={`l${x}`}>
          <Ellipse cx={x} cy={base + s(2)} rx={s(26)} ry={s(6)} fill="url(#lampPool)" />
          <Circle cx={x} cy={head - s(4)} r={s(26)} fill="url(#lampGlow)" />
          <Rect x={x - s(2.2)} y={head + s(4)} width={s(4.4)} height={ph - s(4)} fill="#5B4E8F" stroke={INK} strokeWidth={1.6} />
          <Rect x={x - s(5)} y={base - s(8)} width={s(10)} height={s(8)} rx={s(2)} fill="#5B4E8F" stroke={INK} strokeWidth={1.6} />
          <Path d={`M${x - s(7)} ${head + s(4)} H${x + s(7)} L${x + s(5)} ${head - s(10)} H${x - s(5)} Z`} fill="#FFF0B8" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
          <Path d={`M${x - s(8)} ${head - s(10)} H${x + s(8)} L${x} ${head - s(17)} Z`} fill="#5B4E8F" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
          <Circle cx={x} cy={head - s(19)} r={s(2)} fill="#5B4E8F" stroke={INK} strokeWidth={1.4} />
          <Rect x={x - s(2)} y={head - s(7)} width={s(2)} height={s(8)} rx={s(1)} fill="#FFFFFF" opacity={0.7} />
        </G>
      );
    };
    return (
      <Svg width={w} height={height + HEAD}>
        <Defs>
          <LinearGradient id="groundFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#3D3468" />
            <Stop offset="0.5" stopColor="#2A2442" />
            <Stop offset="1" stopColor="#231E38" />
          </LinearGradient>
          <RadialGradient id="wheelPool" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFC9DE" stopOpacity={0.45} />
            <Stop offset="1" stopColor="#FFC9DE" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lampPool" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFE9A8" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#FFE9A8" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lampGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF0B8" stopOpacity={0.6} />
            <Stop offset="0.4" stopColor="#FFE9A8" stopOpacity={0.18} />
            <Stop offset="1" stopColor="#FFE9A8" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <G transform={`translate(0 ${HEAD})`}>
          <Rect x={0} y={0} width={w} height={height} fill="url(#groundFill)" />
          <Ellipse cx={cx} cy={s(8)} rx={s(170)} ry={s(34)} fill="url(#wheelPool)" />
          {/* 관람차로 이어지는 타일 길 */}
          <Path d={`M${cx - pathTop} 0 H${cx + pathTop} L${cx + pathBot} ${pathH} H${cx - pathBot} Z`} fill="#4A3F7C" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <Path d={`M${cx - pathTop + s(8)} 0 L${cx - pathBot + s(14)} ${pathH} M${cx + pathTop - s(8)} 0 L${cx + pathBot - s(14)} ${pathH}`} stroke="#5E5296" strokeWidth={s(3)} />
          {tiles.map((y) => (
            <Line key={y} x1={cx - edge(y)} y1={y} x2={cx + edge(y)} y2={y} stroke={INK} strokeWidth={1.2} opacity={0.35} />
          ))}
          <Path d={`M${cx} 0 V${pathH}`} stroke={INK} strokeWidth={1.2} opacity={0.25} />
          {tufts.map((u, i) => (
            <Path key={i} d={`M${u.x - s(3) * u.z} ${u.y} l${s(1.5) * u.z} ${-s(4) * u.z} l${s(1.5) * u.z} ${s(4) * u.z} l${s(1.5) * u.z} ${-s(5) * u.z} l${s(1.5) * u.z} ${s(5) * u.z}`} fill="none" stroke="#51478A" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          <Line x1={0} y1={0} x2={w} y2={0} stroke={INK} strokeWidth={LINE} />
          {bush(s(64), s(7), s(12))}
          {bush(s(22), s(26), s(10))}
          {bush(w - s(66), s(7), s(13))}
          {bush(w - s(20), s(28), s(10))}
          {lamp(cx - edge(s(40)) - s(14), s(40))}
          {lamp(cx + edge(s(40)) + s(14), s(40))}
        </G>
      </Svg>
    );
  }, [w, height, k, cx, HEAD]);
  return (
    <>
      <Svg width={w} height={60 * k} style={at(0, top - 44 * k)} pointerEvents="none">
        <G transform={`translate(0 ${16 * k})`}>
          {tent(-14 * k, 64 * k, '#6A5AA6')}
          {tent(w - 56 * k, 70 * k, '#8B4F87')}
        </G>
      </Svg>
      <View style={at(0, top - HEAD, w, height + HEAD)} pointerEvents="none">
        {art}
      </View>
      <Svg width={w} height={44 * k} style={at(0, top - 24 * k)} pointerEvents="none">
        <Path d={wire.d} fill="none" stroke={INK} strokeWidth={1.8} />
      </Svg>
      <Layer style={[at(0, top - 24 * k), even]}>{bulbs(0)}</Layer>
      <Layer style={[at(0, top - 24 * k), odd]}>{bulbs(1)}</Layer>
    </>
  );
});

/**
 * 타는 곳 (예습 화면): 맨 아래 선 큰 곤돌라 밑을 받치는 발판 + 양옆 난간 + 왼쪽 작은 매표소 · 줄 서는 기둥.
 * 땅 선 위로 솟는 매표소 높이(TOP)만큼 Svg 를 올려 그려요 (잘리지 않게).
 */
const Station = memo(function Station({ cx, ground, k, w }: { cx: number; ground: number; k: number; w: number }) {
  const s = (n: number) => n * k;
  const TOP = s(84);
  const g = TOP;
  const deckW = s(80);
  const bx = cx - s(146);
  const bw = s(38);
  const rail = (x0: number, x1: number) => (
    <G key={x0}>
      <Line x1={x0} y1={g - s(16)} x2={x1} y2={g - s(16)} stroke={INK} strokeWidth={s(4.2)} strokeLinecap="round" />
      <Line x1={x0} y1={g - s(16)} x2={x1} y2={g - s(16)} stroke={Colors.yellow} strokeWidth={s(1.8)} strokeLinecap="round" />
      {[x0, (x0 + x1) / 2, x1].map((x) => (
        <G key={x}>
          <Line x1={x} y1={g - s(17)} x2={x} y2={g + 1} stroke={INK} strokeWidth={s(4)} strokeLinecap="round" />
          <Line x1={x} y1={g - s(17)} x2={x} y2={g + 1} stroke={CREAM} strokeWidth={s(1.6)} strokeLinecap="round" />
        </G>
      ))}
    </G>
  );
  return (
    <Svg width={w} height={TOP + s(24)} style={at(0, ground - TOP)} pointerEvents="none">
      {/* 발판: 곤돌라 아래를 받쳐요 */}
      <Rect x={cx - deckW} y={g - s(1)} width={deckW * 2} height={s(16)} rx={s(3)} fill="#6A5AA6" stroke={INK} strokeWidth={2.2} />
      <Line x1={cx - deckW + s(4)} y1={g + s(3)} x2={cx + deckW - s(4)} y2={g + s(3)} stroke="#9C8BD6" strokeWidth={s(2)} strokeLinecap="round" />
      {[-48, -16, 16, 48].map((dx) => (
        <Line key={dx} x1={cx + s(dx)} y1={g + s(7)} x2={cx + s(dx)} y2={g + s(14)} stroke={INK} strokeWidth={1.2} opacity={0.4} />
      ))}
      {rail(cx - deckW + s(6), cx - s(54))}
      {rail(cx + s(54), cx + deckW - s(6))}
      {/* 매표소: 줄무늬 차양 · 불 켜진 창 · 노란 표 */}
      <Rect x={bx} y={g - s(44)} width={bw} height={s(46)} fill="#F28CB1" stroke={INK} strokeWidth={2} />
      <Rect x={bx + s(7)} y={g - s(34)} width={bw - s(14)} height={s(16)} rx={s(2)} fill="#FFE9A8" stroke={INK} strokeWidth={1.6} />
      <Rect x={bx - s(3)} y={g - s(19)} width={bw + s(6)} height={s(5)} fill={CREAM} stroke={INK} strokeWidth={1.6} />
      <Path d={`M${bx - s(5)} ${g - s(44)} L${bx + bw / 2} ${g - s(62)} L${bx + bw + s(5)} ${g - s(44)} Z`} fill="#8FA6DC" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
      <Path d={`M${bx - s(5)} ${g - s(44)} q${s(6)} ${s(7)} ${s(12)} 0 q${s(6)} ${s(7)} ${s(12)} 0 q${s(6)} ${s(7)} ${s(12)} 0 q${s(6)} ${s(7)} ${s(12)} 0`} fill={CREAM} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <Line x1={bx + bw / 2} y1={g - s(62)} x2={bx + bw / 2} y2={g - s(72)} stroke={INK} strokeWidth={2} />
      <Path d={`M${bx + bw / 2} ${g - s(72)} l${s(9)} ${s(3)} l${-s(9)} ${s(3)} Z`} fill={Colors.yellow} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      <Path d={`M${bx + s(12)} ${g - s(30)} h${s(14)} v${s(3)} a${s(1.6)} ${s(1.6)} 0 0 0 0 ${s(3.2)} v${s(3)} h${-s(14)} v${-s(3)} a${s(1.6)} ${s(1.6)} 0 0 0 0 ${-s(3.2)} Z`} fill={Colors.yellow} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
      {/* 줄 서는 기둥 + 늘어진 빨간 줄 (매표소 → 발판) */}
      <Path d={`M${bx + bw + s(8)} ${g - s(10)} Q${bx + bw + s(18)} ${g - s(3)} ${bx + bw + s(28)} ${g - s(10)}`} fill="none" stroke="#E0475B" strokeWidth={s(2.4)} strokeLinecap="round" />
      {[bx + bw + s(8), bx + bw + s(28)].map((x) => (
        <G key={x}>
          <Rect x={x - s(2)} y={g - s(12)} width={s(4)} height={s(13)} fill="#C9B8EC" stroke={INK} strokeWidth={1.4} />
          <Circle cx={x} cy={g - s(13)} r={s(3)} fill={Colors.yellow} stroke={INK} strokeWidth={1.4} />
          <Rect x={x - s(4.5)} y={g - s(1)} width={s(9)} height={s(3)} rx={s(1.5)} fill="#5B4E8F" stroke={INK} strokeWidth={1.2} />
        </G>
      ))}
    </Svg>
  );
});

const styles = StyleSheet.create({
  topOrigin: { transformOrigin: '50% 0%' },
  bottomOrigin: { transformOrigin: '50% 100%' },
  off: { opacity: 0.3 },
});
