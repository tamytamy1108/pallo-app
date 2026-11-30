import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { at, DressedHero, Glow, HERO, INK, Layer, LINE, mixPalettes, rng, Twinkle, useClock, useFrame, useSceneSound, type SceneBox, type SceneProgress } from './kit';

/** 우주 하늘 (위 · 가운데 · 아래): 과마다 남색 → 보라 성운 → 청록 은하 → 자홍 성운 */
const SPACE_SKY = [
  ['#110E24', '#272150', '#3B3561'],
  ['#1C0B33', '#3E1A66', '#5E2E80'],
  ['#04172A', '#0C3A58', '#1D5F74'],
  ['#24071F', '#55124A', '#8A2C5E'],
];

const LIFT = Easing.bezierFn(0.45, 0, 0.3, 1);
const OUT = Easing.bezierFn(0.16, 1, 0.3, 1);
/** 팔로로 그림(몸 520 × 332)에서 두 발끝 자리 (폭 · 높이 비율) — 불꽃이 여기서 나와요 */
const FEET = [
  { x: 0.3, y: 0.88, tilt: 16 },
  { x: 0.66, y: 0.84, tilt: -16 },
];
/** 발사 시계(2.4초) 안에서: 0 ~ 30% 덜덜 · 30% 쿵 웅크렸다 · 그 뒤 슝 */
const SHAKE = 0.3;
/** 행성 길 (무대 좌표 · 2차 곡선): 왼쪽 아래 첫 행성 → 오른쪽 큰 행성 */
const ROUTE = { x0: 28, y0: 296, cx: 170, cy: 218, x1: 318, y1: 258 };
const PLANET_C = ['#F28CB1', '#8FA6DC', '#5CBF8A', '#C9A8F0', '#FFB36B'];
const POP = Easing.bezierFn(0.3, 1.6, 0.5, 1);

/**
 * 우주 (Lv.4 회차 완료): 밤하늘 · 성운 · 달 · 고리 행성 · 별똥별.
 * 팔로로가 두 발에서 불꽃을 뿜으며 덜덜 떨다가 슝 날아올라 둥실 떠 있어요 (시안 F). 발사대엔 연기 뭉치가 퍼지고, 날아오르면 별이 아래로 흘러가요.
 * 진도: 점선 길 위에 이 레벨의 과만큼 행성이 있고, 끝낸 과의 행성마다 작은 깃발이 꽂혀요 (이번 과 깃발은 톡 꽂혀요). 마지막 과는 큰 행성에 닿아요.
 * short: 발사를 짧게 (0.9초).
 */
export function SpaceScene({ box, prog }: { box: SceneBox; prog: SceneProgress }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const launch = useClock(prog.short ? 900 : 2400, { delay: prog.short ? 0 : 200, loop: false });
  const hover = useClock(2600, { delay: prog.short ? 1000 : 2600, rest: 0 });
  const plant = useClock(520, { delay: prog.short ? 500 : 2300, loop: false });
  const flick = useClock(170, { rest: 0.5 });
  const rush = useClock(1100, { rest: 0 });
  const tw = useClock(2400, { rest: 0 });
  const shoot = useClock(5200, { rest: 0.9 });
  const float = useClock(6000, { rest: 0 });
  // 덜덜 떨다 '슝' 발사
  useSceneSound([['launch', prog.short ? 0 : 200]]);

  const padY = Y(366);
  const sky = useMemo(() => mixPalettes(prog.p, [0, 0.33, 0.66, 1], SPACE_SKY), [prog.p]);
  const heroW = S(120);
  const heroH = heroW * HERO.coral.ratio;
  const hoverTop = Y(110);
  // 처음엔 발끝이 발사대 위에 (발끝 = 그림 높이의 88%)
  const drop = padY - (hoverTop + heroH * 0.88) - S(2);
  const stars = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 52 }, () => ({ x: r() * w, y: r() * h * 0.82, s: r() < 0.25 ? 1.8 : 1, o: 0.4 + r() * 0.55 }));
  }, [w, h]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="spaceBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={sky[0]} />
            <Stop offset="0.6" stopColor={sky[1]} />
            <Stop offset="1" stopColor={sky[2]} />
          </LinearGradient>
          <RadialGradient id="nebPink" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#F28CB1" stopOpacity={0.28} />
            <Stop offset="1" stopColor="#F28CB1" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="nebBlue" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#7FA7E8" stopOpacity={0.24} />
            <Stop offset="1" stopColor="#7FA7E8" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0.45" stopColor="#FBF6EA" stopOpacity={0.22} />
            <Stop offset="1" stopColor="#FBF6EA" stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="moonFace" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFFBEF" />
            <Stop offset="1" stopColor="#E7DCC4" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#spaceBg)" />
        <Ellipse cx={w * 0.2} cy={Y(120)} rx={S(170)} ry={S(110)} fill="url(#nebPink)" />
        <Ellipse cx={w * 0.85} cy={Y(260)} rx={S(160)} ry={S(120)} fill="url(#nebBlue)" />
        {stars.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#FFFFFF" opacity={s.o} />
        ))}
        {/* 달 (번진 빛 · 분화구) */}
        <Circle cx={X(312)} cy={Y(34)} r={S(56)} fill="url(#moonGlow)" />
        <Circle cx={X(312)} cy={Y(34)} r={S(30)} fill="url(#moonFace)" stroke={INK} strokeWidth={LINE} />
        <Circle cx={X(302)} cy={Y(24)} r={S(7)} fill={INK} opacity={0.1} />
        <Circle cx={X(322)} cy={Y(44)} r={S(5)} fill={INK} opacity={0.1} />
        <Circle cx={X(318)} cy={Y(20)} r={S(3)} fill={INK} opacity={0.1} />
        {/* 발사대가 있는 작은 별 땅 */}
        <Path d={`M-10 ${padY + S(24)} Q${w / 2} ${padY - S(20)} ${w + 10} ${padY + S(24)} V${h + 4} H-10 Z`} fill="#5B4F92" stroke={INK} strokeWidth={LINE} />
        <Ellipse cx={X(70)} cy={padY + S(30)} rx={S(16)} ry={S(5)} fill={INK} opacity={0.22} />
        <Ellipse cx={X(300)} cy={padY + S(40)} rx={S(12)} ry={S(4)} fill={INK} opacity={0.22} />
        <Ellipse cx={X(250)} cy={padY + S(70)} rx={S(20)} ry={S(6)} fill={INK} opacity={0.18} />
        <Rect x={X(180) - S(40)} y={padY - S(3)} width={S(80)} height={S(10)} rx={S(4)} fill="#8FA6DC" stroke={INK} strokeWidth={LINE} />
      </Svg>

      {[
        [30, 10, 0],
        [128, 30, 0.35],
        [250, 96, 0.7],
        [20, 236, 0.2],
        [344, 200, 0.55],
        [96, 300, 0.85],
      ].map(([x, y, ph]) => (
        <Twinkle key={`${x}-${y}`} t={tw} phase={ph} x={X(x)} y={Y(y)} size={S(ph > 0.5 ? 9 : 12)} color={ph > 0.6 ? Colors.yellow : '#FFFFFF'} />
      ))}
      <ShootingStar t={shoot} phase={0} x={X(330)} y={Y(-10)} len={S(150)} />
      <ShootingStar t={shoot} phase={0.5} x={X(220)} y={Y(140)} len={S(110)} />

      <Planet t={float} x={X(46)} y={Y(150)} r={S(20)} />
      <Route prog={prog} plant={plant} X={X} Y={Y} S={S} />

      {[
        [40, 0],
        [92, 0.4],
        [140, 0.75],
        [236, 0.2],
        [282, 0.55],
        [326, 0.9],
        [190, 0.62],
      ].map(([x, ph]) => (
        <Rush key={x} t={rush} gate={launch} phase={ph} x={X(x)} top={Y(-20)} dist={S(320)} len={S(18)} />
      ))}

      {[
        [-46, 30, 0],
        [-24, 40, 0.04],
        [0, 46, 0.02],
        [26, 38, 0.06],
        [48, 30, 0.03],
        [-6, 34, 0.09],
      ].map(([dx, s, d]) => (
        <Puff key={dx} t={launch} delay={d} x={X(180)} y={padY} dx={S(dx)} size={S(s)} />
      ))}

      <Jetter launch={launch} hover={hover} flick={flick} left={X(180) - heroW / 2} top={hoverTop} w={heroW} h={heroH} k={F.k} drop={drop} prog={prog} />
    </View>
  );
}

/** 별똥별: 꼬리를 끌며 왼쪽 아래로 휙 (한 바퀴의 앞 22% 동안만) */
function ShootingStar({ t, phase, x, y, len }: { t: SharedValue<number>; phase: number; x: number; y: number; len: number }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    const q = Math.min(1, p / 0.22);
    return { opacity: p > 0.22 ? 0 : kf(q, [0, 15, 70, 100], [0, 1, 1, 0]), transform: [{ translateX: -len * 1.6 * q }, { translateY: len * 0.8 * q }, { rotate: '-26.5deg' }] };
  });
  return (
    <Layer style={[at(x, y, len, 6), styles.leftOrigin, a]}>
      <Svg width={len} height={6}>
        <Defs>
          <LinearGradient id="shootTail" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={1.5} width={len} height={3} rx={1.5} fill="url(#shootTail)" />
        <Circle cx={3} cy={3} r={3} fill="#FFFFFF" />
      </Svg>
    </Layer>
  );
}

/** 고리 행성: 고리 뒤쪽 → 행성 → 고리 앞쪽 순서로 그려 고리가 행성을 감싸요. 아주 천천히 둥실 */
function Planet({ t, x, y, r }: { t: SharedValue<number>; x: number; y: number; r: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.sin(t.get() * Math.PI * 2) * r * 0.25 }] }));
  const s = r * 4;
  const c = s / 2;
  return (
    <Layer style={[at(x - c, y - c, s, s), a]}>
      <Svg width={s} height={s}>
        <Defs>
          <ClipPath id="planetBody">
            <Circle cx={c} cy={c} r={r} />
          </ClipPath>
        </Defs>
        <G transform={`rotate(-18 ${c} ${c})`}>
          <Path d={`M${c - r * 1.75} ${c} A${r * 1.75} ${r * 0.5} 0 0 1 ${c + r * 1.75} ${c}`} fill="none" stroke={INK} strokeWidth={r * 0.32} />
          <Path d={`M${c - r * 1.75} ${c} A${r * 1.75} ${r * 0.5} 0 0 1 ${c + r * 1.75} ${c}`} fill="none" stroke={Colors.yellow} strokeWidth={r * 0.16} />
        </G>
        <Circle cx={c} cy={c} r={r} fill="#F28CB1" />
        <G clipPath="url(#planetBody)">
          <Rect x={c - r} y={c - r * 0.45} width={r * 2} height={r * 0.28} fill="#FFFFFF" opacity={0.35} />
          <Rect x={c - r} y={c + r * 0.2} width={r * 2} height={r * 0.22} fill="#D0798E" />
          <Circle cx={c + r * 0.55} cy={c + r * 0.4} r={r} fill={INK} opacity={0.16} />
        </G>
        <Circle cx={c} cy={c} r={r} fill="none" stroke={INK} strokeWidth={LINE} />
        <G transform={`rotate(-18 ${c} ${c})`}>
          <Path d={`M${c - r * 1.75} ${c} A${r * 1.75} ${r * 0.5} 0 0 0 ${c + r * 1.75} ${c}`} fill="none" stroke={INK} strokeWidth={r * 0.32} />
          <Path d={`M${c - r * 1.75} ${c} A${r * 1.75} ${r * 0.5} 0 0 0 ${c + r * 1.75} ${c}`} fill="none" stroke={Colors.yellow} strokeWidth={r * 0.16} />
        </G>
      </Svg>
    </Layer>
  );
}

/** 2차 곡선 위 한 점 (u 0 ~ 1 · 무대 좌표) */
const routeAt = (u: number) => {
  const v = 1 - u;
  return { x: v * v * ROUTE.x0 + 2 * v * u * ROUTE.cx + u * u * ROUTE.x1, y: v * v * ROUTE.y0 + 2 * v * u * ROUTE.cy + u * u * ROUTE.y1 };
};

/**
 * 행성 길: 점선(지나온 길은 노랑 · 남은 길은 옅게) + 과마다 행성 하나 (마지막은 큰 행성).
 * 끝낸 과의 행성은 색이 들고 깃발이 꽂혀 있어요. 이번 과 깃발은 plant 시계에 맞춰 톡 솟아요.
 */
function Route({ prog, plant, X, Y, S }: { prog: SceneProgress; plant: SharedValue<number>; X: (x: number) => number; Y: (y: number) => number; S: (n: number) => number }) {
  const { i, n } = prog;
  const art = useMemo(() => {
    const at1 = (j: number) => (n > 1 ? j / (n - 1) : 1);
    const reach = at1(i - 1);
    const dots = Array.from({ length: 30 }, (_, d) => {
      const u = d / 29;
      const q = routeAt(u);
      return { x: X(q.x), y: Y(q.y), on: u <= reach + 0.001 };
    });
    const small = S(n > 10 ? 5.5 : n > 5 ? 7 : 9);
    const planets = Array.from({ length: n }, (_, j) => {
      const q = routeAt(at1(j));
      const big = j === n - 1;
      return { x: X(q.x), y: Y(q.y), r: big ? S(20) : small, big, done: j < i, now: j === i - 1, c: big ? '#FFB36B' : PLANET_C[j % PLANET_C.length] };
    });
    return { dots, planets };
  }, [i, n, X, Y, S]);
  return (
    <>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
        {art.dots.map((d, k) => (
          <Circle key={k} cx={d.x} cy={d.y} r={S(d.on ? 1.8 : 1.4)} fill={d.on ? Colors.yellow : '#FFFFFF'} opacity={d.on ? 0.9 : 0.28} />
        ))}
        {art.planets.map((pl, k) => (
          <G key={k} opacity={pl.done ? 1 : 0.5}>
            {pl.big && pl.done ? <Circle cx={pl.x} cy={pl.y} r={pl.r * 1.7} fill={Colors.yellow} opacity={0.14} /> : null}
            <Circle cx={pl.x} cy={pl.y} r={pl.r} fill={pl.done ? pl.c : '#4A4380'} stroke={INK} strokeWidth={pl.big ? LINE : 1.8} />
            {pl.big ? <Rect x={pl.x - pl.r * 0.86} y={pl.y + pl.r * 0.12} width={pl.r * 1.72} height={pl.r * 0.26} fill={INK} opacity={0.14} /> : null}
            <Circle cx={pl.x - pl.r * 0.35} cy={pl.y - pl.r * 0.35} r={pl.r * 0.25} fill="#FFFFFF" opacity={pl.done ? 0.45 : 0.15} />
            {pl.done && !pl.now ? <Flag x={pl.x} y={pl.y - pl.r + 1} s={S(pl.big ? 1.3 : 1)} /> : null}
          </G>
        ))}
      </Svg>
      {art.planets
        .filter((pl) => pl.now)
        .map((pl) => (
          <PlantFlag key="now" t={plant} x={pl.x} y={pl.y - pl.r + 1} s={S(pl.big ? 1.3 : 1)} />
        ))}
    </>
  );
}

/** 작은 깃발 (기둥 + 노란 삼각기) · 아래 끝이 (x, y) */
function Flag({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <G>
      <Line x1={x} y1={y} x2={x} y2={y - 16 * s} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
      <Path d={`M${x} ${y - 16 * s} L${x + 11 * s} ${y - 12.5 * s} L${x} ${y - 9 * s} Z`} fill={Colors.yellow} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
    </G>
  );
}

/** 이번 과 깃발: 행성 위로 톡 솟아 꽂혀요 */
function PlantFlag({ t, x, y, s }: { t: SharedValue<number>; x: number; y: number; s: number }) {
  const fw = 14 * s;
  const fh = 18 * s;
  const a = useAnimatedStyle(() => ({ opacity: Math.min(1, t.get() * 3), transform: [{ scaleY: POP(t.get()) }] }));
  return (
    <Layer style={[at(x - 2, y - fh, fw, fh), styles.bottomLeftOrigin, a]}>
      <Svg width={fw} height={fh}>
        <Flag x={2} y={fh} s={s} />
      </Svg>
    </Layer>
  );
}

/** 날아오르면 별 줄기가 아래로 휙휙 (발사 전엔 안 보여요) */
function Rush({ t, gate, phase, x, top, dist, len }: { t: SharedValue<number>; gate: SharedValue<number>; phase: number; x: number; top: number; dist: number; len: number }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    const on = kf(gate.get(), [35, 50], [0, 1]);
    return { opacity: on * kf(p, [0, 20, 100], [0, 0.75, 0]), transform: [{ translateY: top + dist * p }] };
  });
  return <Layer style={[at(x, 0, 2, len), styles.rush, a]} />;
}

/** 연기 뭉치: 발사 순간 발사대에서 몽글 퍼지며 옆으로 흩어져 사라져요 (한 번) */
function Puff({ t, delay, x, y, dx, size }: { t: SharedValue<number>; delay: number; x: number; y: number; dx: number; size: number }) {
  const a = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (t.get() - (SHAKE - 0.06) - delay) / 0.62));
    const e = OUT(p);
    return {
      opacity: p <= 0 || p >= 1 ? 0 : kf(p, [0, 12, 60, 100], [0, 1, 0.9, 0]),
      transform: [{ translateX: dx * (0.3 + e) }, { translateY: -size * 0.5 * e }, { scale: 0.3 + 1.1 * e }],
    };
  });
  return (
    <Layer style={[at(x - size / 2, y - size * 0.75, size, size), a]}>
      <Svg width={size} height={size} viewBox="-2 -2 44 44">
        <Defs>
          <LinearGradient id="puffShade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.35" stopColor="#FBF6EA" />
            <Stop offset="1" stopColor="#D6CCE8" />
          </LinearGradient>
        </Defs>
        <Circle cx={20} cy={20} r={19} fill="url(#puffShade)" stroke={INK} strokeWidth={(LINE * 44) / size} />
      </Svg>
    </Layer>
  );
}

/**
 * 발 불꽃 팔로로: 덜덜 → 쿵 웅크림 → 슝 (2.4초) → 둥실.
 * 두 발끝에서 불꽃이 다리 방향으로 뿜어져요 (떨 때 작게 · 발사 순간 크게 · 떠 있을 땐 보통, 두 불꽃이 엇갈려 깜빡).
 * 불꽃 빛이 몸 아래쪽을 따뜻하게 비추고, 슝 오를 땐 몸이 위로 늘어났다 돌아와요.
 */
function Jetter({ launch, hover, flick, left, top, w, h, k, drop, prog }: { launch: SharedValue<number>; hover: SharedValue<number>; flick: SharedValue<number>; left: number; top: number; w: number; h: number; k: number; drop: number; prog: SceneProgress }) {
  const go = useAnimatedStyle(() => {
    const p = launch.get();
    const jit = kf(p, [0, 4, 8, 12, 16, 20, 24, 28, 30], [0, -2, 2, -2, 2, -2, 1.5, -1, 0]) * k;
    const lift = p <= SHAKE ? 0 : LIFT((p - SHAKE) / (1 - SHAKE));
    const sq = kf(p, [0, 24, 30, 38, 55, 70], [1, 1, 0.86, 1.1, 0.97, 1]);
    return { transform: [{ translateX: jit }, { translateY: drop * (1 - lift) }, { scaleY: sq }, { scaleX: 2 - sq }] };
  });
  const bob = useAnimatedStyle(() => {
    const c = 0.5 - 0.5 * Math.cos(hover.get() * Math.PI * 2);
    return { transform: [{ translateY: -10 * k * c }, { rotate: `${Math.sin(hover.get() * Math.PI * 2) * 3}deg` }] };
  });
  const glow = useAnimatedStyle(() => {
    const thrust = kf(launch.get(), [0, 28, 34, 70, 100], [0.45, 0.6, 1.35, 1.1, 0.9]);
    return { opacity: 0.45 + 0.4 * thrust * (0.85 + 0.15 * Math.sin(flick.get() * Math.PI)), transform: [{ scale: 0.8 + 0.3 * thrust }] };
  });
  const fw = w * 0.2;
  const fh = w * 0.46;
  return (
    <Layer style={[at(left, top, w, h), styles.bottomOrigin, go]}>
      <Layer style={[StyleSheet.absoluteFill, styles.bottomOrigin, bob]}>
        {/* 불꽃 빛 (발밑 · 몸 아래쪽을 따뜻하게) */}
        <Layer style={[at(w * 0.08, h * 0.45, w * 0.84, h * 0.9), glow]}>
          <Glow w={w * 0.84} h={h * 0.9} color="#FFB36B" opacity={0.6} />
        </Layer>
        {FEET.map((f, i) => (
          <FootFlame key={i} launch={launch} flick={flick} phase={i * 0.5} x={w * f.x} y={h * f.y} fw={fw} fh={fh} tilt={f.tilt} />
        ))}
        <DressedHero hero="coral" w={w} prog={prog} popDelay={prog.short ? 1000 : 2700} />
      </Layer>
    </Layer>
  );
}

/** 발 불꽃 하나: 바깥 주황 + 안 노랑 + 흰 심지. 발끝(위 가운데)을 축으로 다리 방향으로 기울고 깜빡여요 */
function FootFlame({ launch, flick, phase, x, y, fw, fh, tilt }: { launch: SharedValue<number>; flick: SharedValue<number>; phase: number; x: number; y: number; fw: number; fh: number; tilt: number }) {
  const a = useAnimatedStyle(() => {
    const thrust = kf(launch.get(), [0, 28, 34, 70, 100], [0.45, 0.6, 1.35, 1.1, 0.9]);
    const f = Math.abs(Math.sin((flick.get() + phase) * Math.PI));
    return { transform: [{ rotate: `${tilt}deg` }, { scaleY: thrust * (0.84 + 0.24 * f) }, { scaleX: 1 - 0.1 * f }] };
  });
  return (
    <Layer style={[at(x - fw / 2, y - fh * 0.12, fw, fh), styles.topOrigin, a]}>
      <Svg width={fw} height={fh} viewBox="0 0 24 56">
        <Path d="M3 2 L21 2 C23 18 20 34 12 54 C4 34 1 18 3 2 Z" fill="#FF7A59" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d="M7 3 L17 3 C18 14 16 25 12 38 C8 25 6 14 7 3 Z" fill={Colors.yellow} />
        <Path d="M10 3 L14 3 C14.5 9 13.5 14 12 21 C10.5 14 9.5 9 10 3 Z" fill="#FFFFFF" />
      </Svg>
    </Layer>
  );
}

const styles = StyleSheet.create({
  leftOrigin: { transformOrigin: '0% 50%' },
  topOrigin: { transformOrigin: '50% 0%' },
  bottomOrigin: { transformOrigin: '50% 100%' },
  bottomLeftOrigin: { transformOrigin: '0% 100%' },
  rush: { borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.8)' },
});
