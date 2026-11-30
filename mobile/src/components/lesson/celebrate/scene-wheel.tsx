import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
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

/** 불 켜진 곤돌라 수: 과마다 하나씩 더 (큰 곤돌라는 늘 켜져 있어요 · 마지막 과는 모두) */
export const litCarsOf = (i: number, n: number) => (i >= n ? N : Math.min(N, Math.max(1, Math.round((i / n) * N))));

/**
 * 관람차 (Lv.2 회차 완료): 보라 → 분홍 밤하늘에 별이 깜빡이고 불꽃이 피어올라요.
 * 관람차가 천천히 돌고 곤돌라는 늘 수평으로 매달려 살랑, 팔로로는 큰 곤돌라에 타 있어요. 바닥엔 번갈아 깜빡이는 줄 전구.
 * 진도: 과마다 곤돌라가 하나씩 더 불이 켜지고 (마지막 과는 모두), 불꽃은 큰 장면(5의 배수 · 마지막 과)에서만.
 */
export function WheelScene({ box, prog }: { box: SceneBox; prog: SceneProgress }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const turn = useClock(TURN_MS, { rest: 0 });
  const tw = useClock(2400, { rest: 0 });
  const fw = useClock(3400, { rest: 0.4 });
  const blink = useClock(1000, { rest: 0 });

  const cx = X(180);
  const cy = Y(162);
  const R = S(122);
  const groundTop = Y(352);
  const lit = litCarsOf(prog.i, prog.n);
  const sky = useMemo(() => mixPalettes(prog.p, [0, 0.33, 0.66, 1], WHEEL_SKY), [prog.p]);
  const leg = legOf(prog);
  // 불이 켜질 때 '띵'
  useSceneSound([['chime', prog.short ? 150 : 500]]);
  const stars = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: 38 }, () => ({ x: r() * w, y: r() * groundTop * 0.85, s: r() < 0.3 ? 1.8 : 1.1, o: 0.45 + r() * 0.5 }));
  }, [w, groundTop]);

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
          <RadialGradient id="wheelGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFD6E6" stopOpacity={0.4} />
            <Stop offset="0.6" stopColor="#F28CB1" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#F28CB1" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#nightBg)" />
        {stars.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#FFFFFF" opacity={s.o} />
        ))}
        <Circle cx={cx} cy={cy} r={R * 1.5} fill="url(#wheelGlow)" />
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

      {prog.short ? null : [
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
      <Wheel t={turn} cx={cx} cy={cy} R={R} k={F.k} bulbs={Math.min(prog.n, 24)} litBulbs={Math.min(prog.i, 24)} />
      {Array.from({ length: N }, (_, i) => (
        <Gondola key={i} t={turn} i={i} on={i < lit} cx={cx} cy={cy} R={R} k={F.k} prog={prog} />
      ))}

      <Ground t={blink} w={w} top={groundTop} height={h - groundTop} k={F.k} />
    </View>
  );
}

/**
 * 놀이공원 (관람차 뒤 양옆): 구간마다 하나씩 더 — 1 회전목마(왼쪽) · 2 성(오른쪽) · 3 자이로드롭(왼쪽 뒤) · 4 성에 깃발 불빛.
 */
function Park({ leg, w, ground, k }: { leg: number; w: number; ground: number; k: number }) {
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
}

function Legs({ cx, cy, ground, k, w }: { cx: number; cy: number; ground: number; k: number; w: number }) {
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
}

/**
 * 바퀴. 테 안쪽 전구는 이 레벨의 과 수만큼 (최대 24) — 끝낸 과마다 하나씩 노랗게 켜지고, 남은 과는 꺼진 회색 전구예요.
 */
function Wheel({ t, cx, cy, R, k, bulbs, litBulbs }: { t: SharedValue<number>; cx: number; cy: number; R: number; k: number; bulbs: number; litBulbs: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${wheelDeg(t.get())}deg` }] }));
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
        <Circle cx={c} cy={c} r={16 * k} fill={Colors.yellow} stroke={INK} strokeWidth={LINE} />
        <Circle cx={c} cy={c} r={6.5 * k} fill="#F28CB1" stroke={INK} strokeWidth={2} />
      </Svg>
    );
  }, [R, c, k, size, bulbs, litBulbs]);
  return <Layer style={[at(cx - c, cy - c, size, size), a]}>{art}</Layer>;
}

/**
 * 곤돌라 하나: 바퀴 테의 고리에 매달려 늘 수평 · 살짝 흔들려요. 0번이 팔로로가 탄 큰 곤돌라.
 * 큰 곤돌라는 뒤(고리 · 지붕 · 기둥 · 불 켜진 안쪽) → 팔로로 → 앞판 순서로 그려 팔로로가 안에 앉아 있어요.
 * 팔로로는 곤돌라가 흔들리면 반대로 살짝 기울어 균형을 잡고, 신나서 살짝 들썩여요.
 * on: 불 켜진 곤돌라 (뒤에 따뜻한 빛 · 안쪽이 환하게) · 꺼진 곤돌라는 흐리게.
 */
function Gondola({ t, i, on, cx, cy, R, k, prog }: { t: SharedValue<number>; i: number; on: boolean; cx: number; cy: number; R: number; k: number; prog: SceneProgress }) {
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
    const deg = base + wheelDeg(t.get());
    const rad = (deg * Math.PI) / 180;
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
}

function Cabin({ w, h, k, color, lit, front, part }: { w: number; h: number; k: number; color: string; lit: boolean; front: number; part: 'all' | 'back' | 'front' }) {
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
}

/** 바닥: 어두운 땅 · 천막 두 채 · 줄 전구 (짝수 · 홀수 전구가 번갈아 깜빡) */
function Ground({ t, w, top, height, k }: { t: SharedValue<number>; w: number; top: number; height: number; k: number }) {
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
      </G>
    );
  };
  return (
    <>
      <Svg width={w} height={60 * k} style={at(0, top - 44 * k)} pointerEvents="none">
        <G transform={`translate(0 ${16 * k})`}>
          {tent(-14 * k, 64 * k, '#6A5AA6')}
          {tent(w - 56 * k, 70 * k, '#8B4F87')}
        </G>
      </Svg>
      <View style={[at(0, top, w, height), styles.ground]} />
      <Svg width={w} height={44 * k} style={at(0, top - 24 * k)} pointerEvents="none">
        <Path d={wire.d} fill="none" stroke={INK} strokeWidth={1.8} />
      </Svg>
      <Layer style={[at(0, top - 24 * k), even]}>{bulbs(0)}</Layer>
      <Layer style={[at(0, top - 24 * k), odd]}>{bulbs(1)}</Layer>
    </>
  );
}

const styles = StyleSheet.create({
  topOrigin: { transformOrigin: '50% 0%' },
  bottomOrigin: { transformOrigin: '50% 100%' },
  off: { opacity: 0.3 },
  ground: { backgroundColor: '#2A2442', borderTopWidth: LINE, borderTopColor: INK },
});
