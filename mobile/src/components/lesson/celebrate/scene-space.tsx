import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { at, HeroImg, INK, Layer, LINE, rng, Twinkle, useClock, useFrame, type SceneBox } from './kit';

const LIFT = Easing.bezierFn(0.45, 0, 0.3, 1);
const OUT = Easing.bezierFn(0.16, 1, 0.3, 1);
/** 로켓 그림 원본 (몸통 · 날개 · 분사구 · 오른쪽 옆 좌석). 로켓 몸통 가운데는 x 40 · 불꽃은 아래 따로 */
const RW = 80;
const RH = 152;
/** 옆 좌석까지 넣은 그림 폭 */
const ART_W = 128;
/** 옆 좌석: 몸통 오른쪽 옆에 붙은 노란 발판 (윗면 y 82). 팔로로는 몸통에서 떨어져 그 위에 앉아요 */
const SEAT_TOP = 82;
const RIDER_X = 68;
const RIDER_W = 52;
/** 발사 시계(2.4초) 안에서: 0 ~ 30% 덜덜 · 30% 쿵 웅크렸다 · 그 뒤 슝 */
const SHAKE = 0.3;

/**
 * 우주 (Lv.4 회차 완료): 밤하늘 · 성운 · 달 · 고리 행성 · 별똥별.
 * 팔로로가 로켓을 꼭 안고 덜덜 떨다가 불꽃을 뿜으며 슝 날아올라 둥실 떠 있어요. 발사대엔 연기 뭉치가 퍼지고, 날아오르면 별이 아래로 흘러가요.
 */
export function SpaceScene({ box }: { box: SceneBox }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const launch = useClock(2400, { delay: 200, loop: false });
  const hover = useClock(2600, { delay: 2600, rest: 0 });
  const flick = useClock(170, { rest: 0.5 });
  const rush = useClock(1100, { rest: 0 });
  const tw = useClock(2400, { rest: 0 });
  const shoot = useClock(5200, { rest: 0.9 });
  const float = useClock(6000, { rest: 0 });

  const padY = Y(366);
  const rk = S(98) / RW;
  const rocketH = RH * rk;
  const hoverTop = Y(54);
  const drop = padY - (hoverTop + rocketH);
  const stars = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 52 }, () => ({ x: r() * w, y: r() * h * 0.82, s: r() < 0.25 ? 1.8 : 1, o: 0.4 + r() * 0.55 }));
  }, [w, h]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="spaceBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#110E24" />
            <Stop offset="0.6" stopColor="#272150" />
            <Stop offset="1" stopColor="#3B3561" />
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

      <Rocket launch={launch} hover={hover} flick={flick} left={X(180) - 40 * rk} top={hoverTop} rk={rk} drop={drop} />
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

/** 로켓 + 팔로로: 덜덜 → 쿵 웅크림 → 슝 (2.4초) → 둥실. 불꽃은 깜빡깜빡, 발사 때 크게 */
function Rocket({ launch, hover, flick, left, top, rk, drop }: { launch: SharedValue<number>; hover: SharedValue<number>; flick: SharedValue<number>; left: number; top: number; rk: number; drop: number }) {
  const W = ART_W * rk;
  const H = RH * rk;
  const cx = 40 * rk;
  const go = useAnimatedStyle(() => {
    const p = launch.get();
    const jit = kf(p, [0, 4, 8, 12, 16, 20, 24, 28, 30], [0, -2, 2, -2, 2, -2, 1.5, -1, 0]) * rk;
    const lift = p <= SHAKE ? 0 : LIFT((p - SHAKE) / (1 - SHAKE));
    const sq = kf(p, [0, 24, 30, 38, 46], [1, 1, 0.9, 1.06, 1]);
    return { transform: [{ translateX: jit }, { translateY: drop * (1 - lift) }, { scaleY: sq }, { scaleX: 2 - sq }] };
  });
  const bob = useAnimatedStyle(() => {
    const c = 0.5 - 0.5 * Math.cos(hover.get() * Math.PI * 2);
    return { transform: [{ translateY: -10 * rk * c }, { rotate: `${Math.sin(hover.get() * Math.PI * 2) * 1.6}deg` }] };
  });
  // 불꽃 세기: 떨 때 작게 · 발사 순간 크게 · 떠 있을 땐 보통
  const outer = useAnimatedStyle(() => {
    const thrust = kf(launch.get(), [0, 28, 34, 70, 100], [0.45, 0.6, 1.35, 1.1, 0.9]);
    const f = Math.sin(flick.get() * Math.PI);
    return { transform: [{ scaleY: thrust * (0.86 + 0.2 * f) }, { scaleX: 1 - 0.08 * f }] };
  });
  const inner = useAnimatedStyle(() => {
    const thrust = kf(launch.get(), [0, 28, 34, 70, 100], [0.45, 0.6, 1.35, 1.1, 0.9]);
    const f = Math.cos(flick.get() * Math.PI);
    return { transform: [{ scaleY: thrust * (0.9 + 0.18 * Math.abs(f)) }] };
  });
  const art = useMemo(() => <RocketArt w={W} h={H} />, [W, H]);
  const fw = 34 * rk;
  const fh = 60 * rk;
  const heroW = RIDER_W * rk;
  return (
    <Layer style={[at(left, top, W, H), { transformOrigin: [cx, H, 0] }, go]}>
      <Layer style={[StyleSheet.absoluteFill, bob]}>
        <Layer style={[at(cx - fw / 2, H - 4 * rk, fw, fh), styles.topOrigin, outer]}>
          <Svg width={fw} height={fh} viewBox="0 0 34 60">
            <Defs>
              <RadialGradient id="flameGlow" cx="50%" cy="35%" r="60%">
                <Stop offset="0" stopColor="#FFE200" stopOpacity={0.6} />
                <Stop offset="1" stopColor="#FF7A59" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={17} cy={24} rx={17} ry={26} fill="url(#flameGlow)" />
            <Path d="M5 2 L29 2 C31 18 28 36 17 58 C6 36 3 18 5 2 Z" fill="#FF7A59" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
          </Svg>
        </Layer>
        <Layer style={[at(cx - (fw * 0.56) / 2, H - 2 * rk, fw * 0.56, fh * 0.66), styles.topOrigin, inner]}>
          <Svg width={fw * 0.56} height={fh * 0.66} viewBox="0 0 19 40">
            <Path d="M2 1 L17 1 C18 12 16 24 9.5 39 C3 24 1 12 2 1 Z" fill={Colors.yellow} />
            <Path d="M6 1 L13 1 C13.5 8 12.5 14 9.5 22 C6.5 14 5.5 8 6 1 Z" fill="#FFFFFF" />
          </Svg>
        </Layer>
        {art}
        {/* 팔로로는 옆 좌석 위에 (몸통 · 창문 · 날개를 가리지 않아요 · 몸통 선에서 4 이상 떨어져요) */}
        <HeroImg hero="coral" w={heroW} style={at(RIDER_X * rk, (SEAT_TOP - 1) * rk - heroW * (332 / 520))} />
      </Layer>
    </Layer>
  );
}

function RocketArt({ w, h }: { w: number; h: number }) {
  const body = 'M40 4 C58 22 64 54 62 92 L60.5 128 Q60 134 54 134 L26 134 Q20 134 19.5 128 L18 92 C16 54 22 22 40 4 Z';
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${ART_W} ${RH}`}>
      <Defs>
        <LinearGradient id="rocketBody" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#E9E2F3" />
          <Stop offset="0.35" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#CFC4E2" />
        </LinearGradient>
        <ClipPath id="rocketClip">
          <Path d={body} />
        </ClipPath>
      </Defs>
      {/* 옆 좌석 받침대 (몸통 → 발판 아래 · 날개 뒤로) */}
      <Path d="M61 106 L98 89" stroke={INK} strokeWidth={5} strokeLinecap="round" />
      <Path d="M61 106 L98 89" stroke="#8FA6DC" strokeWidth={2} strokeLinecap="round" />
      {/* 날개 (뒤 두 장) */}
      <Path d="M21 96 L5 128 Q3 135 10 135 L22 130 Z" fill={Colors.purple} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
      <Path d="M59 96 L75 128 Q77 135 70 135 L58 130 Z" fill={Colors.purple} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
      {/* 분사구 */}
      <Path d="M28 133 L52 133 L55 146 Q55 148 53 148 L27 148 Q25 148 25 146 Z" fill="#6A5AA6" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
      {/* 몸통 + 코 + 띠 */}
      <Path d={body} fill="url(#rocketBody)" />
      <G clipPath="url(#rocketClip)">
        <Rect x={0} y={0} width={RW} height={36} fill="#FF7A59" />
        <Path d="M0 36 Q40 42 80 36" fill="none" stroke={INK} strokeWidth={2.2} />
        <Rect x={0} y={118} width={RW} height={20} fill="#FF7A59" />
        <Path d="M0 118 Q40 123 80 118" fill="none" stroke={INK} strokeWidth={2.2} />
        <Path d="M28 14 C25 26 24 40 24 54" fill="none" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" opacity={0.7} />
      </G>
      <Path d={body} fill="none" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
      {/* 창문 */}
      <Circle cx={40} cy={58} r={11.5} fill={Colors.cream} stroke={INK} strokeWidth={LINE} />
      <Circle cx={40} cy={58} r={7.5} fill="#8FA6DC" stroke={INK} strokeWidth={1.8} />
      <Path d="M35.5 55 Q37 52 40 51.5" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
      {/* 옆 좌석 발판 (몸통 옆에 붙어요) */}
      <Path d={`M58 ${SEAT_TOP} H122 Q125 ${SEAT_TOP} 125 ${SEAT_TOP + 3} V${SEAT_TOP + 5} Q125 ${SEAT_TOP + 8} 122 ${SEAT_TOP + 8} H60 Z`} fill={Colors.yellow} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
      <Path d={`M66 ${SEAT_TOP + 5.5} H119`} stroke="#C9A800" strokeWidth={1.6} strokeLinecap="round" />
      {/* 가운데 날개 (앞) */}
      <Path d="M40 112 L44.5 140 L35.5 140 Z" fill={Colors.purple} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  leftOrigin: { transformOrigin: '0% 50%' },
  topOrigin: { transformOrigin: '50% 0%' },
  rush: { borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.8)' },
});
