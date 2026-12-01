import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { Cumulus, CUMULUS_RATIO, TONE, type CloudTone } from './cumulus';
import { at, buildTrack, HeroImg, HERO, INK, Layer, LINE, trackAt, turnAt, Twinkle, useClock, useFrame, type SceneBox, type Track } from './kit';

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** 공중제비 두 번 (시안 좌표 320 × 360 → 무대 좌표로 늘려 써요) */
const FLIGHT_D = 'M -30 300 C 40 300 90 285 118 230 C 146 175 150 112 108 108 C 66 104 70 178 130 184 C 190 190 226 120 262 138 C 298 156 286 222 246 220 C 206 218 214 150 360 112';
const GLIDE = Easing.bezierFn(0.45, 0.1, 0.55, 0.9);
/** 한 바퀴 4.6초: 앞 80% 날고 · 88%부터 자국이 스르르 지워져요 */
const FLY = 0.8;
const DOT_GAP = 11;

/** 뭉게구름 자리 (무대 좌표 x · y · 폭 · 모양 seed · 겹): 먼 구름은 작고 옅게, 가까운 구름은 크고 잉크 윤곽 */
const CLOUDS: readonly (readonly [number, number, number, number, 'far' | 'mid' | 'near'])[] = [
  [150, -6, 58, 11, 'far'],
  [292, 112, 52, 23, 'far'],
  [-8, 92, 64, 5, 'far'],
  [-44, 214, 112, 31, 'mid'],
  [268, 222, 104, 17, 'mid'],
  [-60, 318, 150, 42, 'near'],
  [262, 326, 128, 8, 'near'],
];
/** 바다 위 작은 돛단배 (무대 x · 수평선 아래 깊이 · 크기) */
const BOATS = [
  [70, 72, 1.1],
  [172, 56, 1.2],
  [40, 124, 1.7],
] as const;

/**
 * 종이비행기 (장면 연습 완료): 맑은 낮 하늘 높이. 아래로 멀리 바닷가 마을 · 등대 · 돛단배가 안개 속에 보이고, 겹겹이 뭉게구름이 천천히 흘러요.
 * 팔로로를 태운 종이비행기가 공중제비를 두 번 돌며 하얀 비행운을 그려요. 해가 빛나고 새가 지나가고 별이 반짝.
 */
export function PlaneScene({ box }: { box: SceneBox }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const track = useMemo(() => buildTrack(FLIGHT_D, (p) => [X(p[0] * 1.125), Y((p[1] - 100) * 1.3 + 58)], 240), [X, Y]);
  // 움직임 줄이기: 두 번째 공중제비를 막 끝낸 자리에 멈춘 장면
  const fly = useClock(4600, { delay: 300, rest: 0.5 });
  const tw = useClock(1800, { rest: 0 });
  const drift = useClock(16000, { rest: 0 });
  const birds = useClock(12000, { rest: 0.35 });
  const flap = useClock(520, { rest: 0 });

  const sunX = X(58);
  const sunY = Y(34);
  const horizon = Y(352);

  return (
    <View style={[StyleSheet.absoluteFill, styles.sky]} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="plnSky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#8DB9F1" />
            <Stop offset="0.38" stopColor="#B9D6F7" />
            <Stop offset="0.66" stopColor="#E3ECFB" />
            <Stop offset="1" stopColor="#FBEFE9" />
          </LinearGradient>
          <RadialGradient id="plnSunGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF6B8" stopOpacity={0.95} />
            <Stop offset="0.35" stopColor="#FFF1B0" stopOpacity={0.45} />
            <Stop offset="1" stopColor="#FFF1B0" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#plnSky)" />
        {/* 햇살: 해에서 퍼지는 옅은 빛줄기 */}
        {[-20, 8, 36, 64, 92, 120].map((deg) => (
          <Path key={deg} d={`M${sunX} ${sunY - S(3)} L${sunX + S(200)} ${sunY - S(11)} L${sunX + S(200)} ${sunY + S(11)} L${sunX} ${sunY + S(3)} Z`} fill="#FFFFFF" opacity={0.1} transform={`rotate(${deg} ${sunX} ${sunY})`} />
        ))}
        <Rect x={sunX - S(100)} y={sunY - S(100)} width={S(200)} height={S(200)} fill="url(#plnSunGlow)" />
        <Circle cx={sunX} cy={sunY} r={S(34)} fill="#FFFFFF" opacity={0.3} />
        <Circle cx={sunX} cy={sunY} r={S(24)} fill={Colors.yellow} stroke={INK} strokeWidth={LINE} />
        <Circle cx={sunX + S(2)} cy={sunY + S(2)} r={S(17)} fill="#FFF07A" opacity={0.75} />
        <Circle cx={sunX - S(8)} cy={sunY - S(8)} r={S(4.5)} fill="#FFFFFF" opacity={0.6} />
        {/* 높은 하늘 새털구름 (옅은 줄) */}
        <Rect x={w - S(150)} y={Y(18)} width={S(130)} height={S(7)} rx={S(3.5)} fill="#FFFFFF" opacity={0.45} />
        <Rect x={w - S(110)} y={Y(32)} width={S(90)} height={S(5)} rx={S(2.5)} fill="#FFFFFF" opacity={0.35} />
        <Rect x={S(-10)} y={Y(176)} width={S(120)} height={S(6)} rx={S(3)} fill="#FFFFFF" opacity={0.35} />
      </Svg>

      <Coast w={w} h={h} top={horizon} k={F.k} />

      {CLOUDS.map(([x, y, cw, seed, layer], j) => (
        <DriftCloud key={seed} t={drift} phase={j / CLOUDS.length} left={X(x)} top={Y(y)} cw={S(cw)} seed={seed} tone={TONE[layer]} amp={S(layer === 'near' ? 14 : layer === 'mid' ? 9 : 5)} />
      ))}

      <Bird t={birds} flap={flap} phase={0} y={Y(96)} w={w} size={S(20)} />
      <Bird t={birds} flap={flap} phase={0.05} y={Y(112)} w={w} size={S(15)} />
      <Bird t={birds} flap={flap} phase={0.09} y={Y(86)} w={w} size={S(13)} />

      {[
        [100, 200, 0],
        [214, 160, 0.33],
        [312, 112, 0.6],
        [44, 140, 0.18],
        [262, 272, 0.5],
      ].map(([x, y, ph]) => (
        <Twinkle key={`${x}-${y}`} t={tw} phase={ph} x={X(x)} y={Y(y)} size={S(15)} line={INK} />
      ))}

      <Trail t={fly} track={track} w={w} h={h} />
      <Plane t={fly} track={track} k={F.k} />
    </View>
  );
}

/** 뭉게구름 하나: 제자리에서 천천히 좌우로 흘러요 (겹마다 흔들림 폭이 달라 깊이가 느껴져요) */
function DriftCloud({ t, phase, left, top, cw, seed, tone, amp }: { t: SharedValue<number>; phase: number; left: number; top: number; cw: number; seed: number; tone: CloudTone; amp: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: Math.sin((t.get() + phase) * Math.PI * 2) * amp }] }));
  return (
    <Layer style={[at(left, top, cw, cw * CUMULUS_RATIO), a]}>
      <Cumulus w={cw} seed={seed} tone={tone} />
    </Layer>
  );
}

/** 새 한 마리: 오른쪽 → 왼쪽으로 날며 날개를 파닥 */
function Bird({ t, flap, phase, y, w, size }: { t: SharedValue<number>; flap: SharedValue<number>; phase: number; y: number; w: number; size: number }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    return { transform: [{ translateX: w + size - (w + size * 3) * p }, { translateY: Math.sin(p * Math.PI * 3) * size * 0.3 }] };
  });
  const f = useAnimatedStyle(() => ({ transform: [{ scaleY: 0.45 + 0.55 * Math.abs(Math.sin((flap.get() + phase * 3) * Math.PI)) }] }));
  return (
    <Layer style={[at(0, y, size, size * 0.5), a]}>
      <Layer style={[StyleSheet.absoluteFill, f]}>
        <Svg width={size} height={size * 0.5} viewBox="0 0 22 11">
          <Path d="M1.5 3 Q6 10 11 4.5 Q16 10 20.5 3" fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Layer>
    </Layer>
  );
}

/**
 * 저 아래 멀리 보이는 바닷가 (수평선 top 아래 · 화면 끝까지): 먼 산 → 바다 → 오른쪽 곶 마을 · 등대 · 돛단배.
 * 멀리 있어 선은 얇고 색은 옅게, 수평선엔 하얀 안개를 덮어요.
 */
function Coast({ w, h, top, k }: { w: number; h: number; top: number; k: number }) {
  const s = (n: number) => n * k;
  const g = top;
  const far = '#93A3D3';
  const thin = 1.3;
  // 바닷가 (오른쪽 땅): 수평선 곶에서 아래(가까운 쪽)로 갈수록 넓어져요
  const coastD = `M${w * 0.5} ${g + s(3)} C${w * 0.6} ${g} ${w * 0.68} ${g + s(8)} ${w * 0.66} ${g + s(24)} C${w * 0.64} ${g + s(40)} ${w * 0.54} ${g + s(50)} ${w * 0.56} ${g + s(78)} C${w * 0.58} ${g + s(110)} ${w * 0.48} ${g + s(150)} ${w * 0.42} ${g + s(196)} C${w * 0.37} ${g + s(236)} ${w * 0.35} ${g + s(262)} ${w * 0.34} ${h + 8}`;
  const landD = `${coastD} H${w + 4} V${g + s(3)} Z`;
  // 밭 한 칸 (기울어진 네모 · 옅은 선)
  const field = (x: number, y: number, fw: number, fh: number, c: string) => (
    <Path key={`f${x}${y}`} d={`M${x + s(6)} ${y} H${x + fw + s(6)} L${x + fw} ${y + fh} H${x} Z`} fill={c} stroke="#7FBF95" strokeWidth={1.2} strokeLinejoin="round" />
  );
  // 작은 집 (멀리 · 지붕 색 · 얇은 잉크 선)
  const house = (x: number, base: number, bw: number, roof: string) => (
    <G key={`h${x}`}>
      <Rect x={x} y={base - bw * 0.7} width={bw} height={bw * 0.7} fill="#FFF8E6" stroke={INK} strokeWidth={1.1} />
      <Path d={`M${x - s(1.5)} ${base - bw * 0.7} L${x + bw / 2} ${base - bw * 1.2} L${x + bw + s(1.5)} ${base - bw * 0.7} Z`} fill={roof} stroke={INK} strokeWidth={1.1} strokeLinejoin="round" />
      <Rect x={x + bw * 0.3} y={base - bw * 0.48} width={bw * 0.24} height={bw * 0.24} fill="#BFE4EC" />
    </G>
  );
  const tree = (x: number, base: number, r: number) => (
    <G key={`t${x}${base}`}>
      <Rect x={x - s(1)} y={base - r * 1.2} width={s(2)} height={r * 1.2} fill="#B9773F" />
      <Circle cx={x} cy={base - r * 1.5} r={r} fill="#6CC596" stroke={INK} strokeWidth={1.1} />
      <Circle cx={x - r * 0.3} cy={base - r * 1.8} r={r * 0.3} fill="#FFFFFF" opacity={0.4} />
    </G>
  );
  const boat = (x: number, y: number, z: number) => (
    <G key={`bt${x}`}>
      <Path d={`M${x - s(5) * z} ${y + s(4) * z} q${s(8) * z} ${s(2) * z} ${s(16) * z} 0`} fill="none" stroke="#FFFFFF" strokeWidth={s(1.4)} strokeLinecap="round" opacity={0.8} />
      <Path d={`M${x - s(6) * z} ${y} h${s(13) * z} l${-s(2) * z} ${s(3) * z} h${-s(9) * z} Z`} fill="#F28CB1" stroke={INK} strokeWidth={1} strokeLinejoin="round" />
      <Path d={`M${x} ${y - s(0.5)} V${y - s(11) * z} L${x + s(6) * z} ${y - s(1) * z} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={1} strokeLinejoin="round" />
    </G>
  );
  const ripple = (x: number, y: number, len: number) => <Path key={`r${x}${y}`} d={`M${x} ${y} h${len}`} stroke="#FFFFFF" strokeWidth={s(1.6)} strokeLinecap="round" opacity={0.65} />;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id="plnSea" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#B9DDF4" />
            <Stop offset="1" stopColor="#8EC3EA" />
          </LinearGradient>
          <LinearGradient id="plnLand" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#CBEBD3" />
            <Stop offset="1" stopColor="#A4DDB6" />
          </LinearGradient>
          <LinearGradient id="plnHaze" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0.6} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {/* 아주 먼 산 (옅은 보랏빛 · 얇은 선) */}
        <Path d={`M-4 ${g + s(2)} L${w * 0.08} ${g - s(14)} L${w * 0.16} ${g - s(6)} L${w * 0.26} ${g - s(22)} L${w * 0.38} ${g - s(4)} L${w * 0.46} ${g - s(12)} L${w * 0.56} ${g + s(2)} Z`} fill="#CBD2EE" stroke={far} strokeWidth={thin} strokeLinejoin="round" />
        <Path d={`M${w * 0.52} ${g + s(2)} L${w * 0.66} ${g - s(18)} L${w * 0.74} ${g - s(10)} L${w * 0.86} ${g - s(28)} L${w + 4} ${g - s(6)} V${g + s(2)} Z`} fill="#C2CAEB" stroke={far} strokeWidth={thin} strokeLinejoin="round" />
        {/* 산꼭대기 눈 */}
        <Path d={`M${w * 0.86 - s(7)} ${g - s(19)} L${w * 0.86} ${g - s(28)} L${w * 0.86 + s(8)} ${g - s(19)} L${w * 0.86 + s(3)} ${g - s(21)} L${w * 0.86 - s(2)} ${g - s(18)} Z`} fill="#FFFFFF" stroke={far} strokeWidth={1} strokeLinejoin="round" />
        <Path d={`M${w * 0.26 - s(6)} ${g - s(14)} L${w * 0.26} ${g - s(22)} L${w * 0.26 + s(6)} ${g - s(14)} L${w * 0.26 + s(2)} ${g - s(16)} Z`} fill="#FFFFFF" stroke={far} strokeWidth={1} strokeLinejoin="round" />
        {/* 바다 */}
        <Rect x={-4} y={g} width={w + 8} height={h - g + 4} fill="url(#plnSea)" stroke={INK} strokeWidth={1.6} />
        {[
          [0.06, 12, 22],
          [0.32, 26, 16],
          [0.12, 60, 28],
          [0.38, 78, 20],
          [0.22, 102, 34],
          [0.04, 160, 26],
          [0.26, 186, 30],
          [0.1, 228, 40],
          [0.2, 262, 26],
        ].map(([fx, dy, len]) => ripple(w * fx, g + s(dy), s(len)))}
        {/* 먼 바다 작은 섬 */}
        <Path d={`M${w * 0.28} ${g + s(32)} C${w * 0.31} ${g + s(22)} ${w * 0.4} ${g + s(20)} ${w * 0.45} ${g + s(32)} Z`} fill="#B5E3C2" stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
        <Path d={`M${w * 0.27} ${g + s(35)} h${w * 0.19}`} stroke="#FFFFFF" strokeWidth={s(1.6)} strokeLinecap="round" opacity={0.8} />
        {tree(w * 0.35, g + s(26), s(3.5))}
        {tree(w * 0.39, g + s(27), s(2.8))}
        {BOATS.map(([x, dy, z]) => boat(X0(x, w), g + s(dy), z))}
        {/* 바닷가: 모래 띠 (잉크 테 → 모래) → 땅 · 물가 흰 물결 */}
        <Path d={coastD} fill="none" stroke="#FFFFFF" strokeWidth={s(16)} strokeLinecap="round" opacity={0.55} />
        <Path d={coastD} fill="none" stroke={INK} strokeWidth={s(9) + 3} strokeLinecap="round" />
        <Path d={coastD} fill="none" stroke="#F6E7C1" strokeWidth={s(9)} strokeLinecap="round" />
        <Path d={landD} fill="url(#plnLand)" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" transform={`translate(${s(5)} 0)`} />
        {/* 밭 조각 (가까울수록 커요) */}
        {field(w * 0.74, g + s(50), s(34), s(14), '#D9F0B8')}
        {field(w * 0.86, g + s(48), s(40), s(16), '#F5E7A8')}
        {field(w * 0.66, g + s(118), s(46), s(22), '#F5E7A8')}
        {field(w * 0.84, g + s(112), s(60), s(26), '#C6E9C0')}
        {field(w * 0.58, g + s(196), s(56), s(30), '#C6E9C0')}
        {field(w * 0.78, g + s(190), s(90), s(34), '#F7DCC8')}
        {/* 마을로 가는 길 */}
        <Path d={`M${w * 0.72} ${h + 8} C${w * 0.7} ${g + s(200)} ${w * 0.82} ${g + s(150)} ${w * 0.78} ${g + s(96)} C${w * 0.76} ${g + s(70)} ${w * 0.8} ${g + s(50)} ${w * 0.8} ${g + s(30)}`} fill="none" stroke={INK} strokeWidth={s(7) + 2.4} strokeLinecap="round" opacity={0.85} />
        <Path d={`M${w * 0.72} ${h + 8} C${w * 0.7} ${g + s(200)} ${w * 0.82} ${g + s(150)} ${w * 0.78} ${g + s(96)} C${w * 0.76} ${g + s(70)} ${w * 0.8} ${g + s(50)} ${w * 0.8} ${g + s(30)}`} fill="none" stroke="#FBF1D6" strokeWidth={s(7)} strokeLinecap="round" />
        {/* 등대 (곶 끝) */}
        <G>
          <Path d={`M${w * 0.6} ${g + s(8)} l${s(2)} ${-s(20)} h${s(6)} l${s(2)} ${s(20)} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
          <Path d={`M${w * 0.6 + s(1.1)} ${g - s(2)} h${s(7.8)} l${s(0.4)} ${s(4)} h${-s(8.6)} Z`} fill="#FF7A59" />
          <Path d={`M${w * 0.6 + s(1.6)} ${g - s(8)} h${s(6.8)} l${s(0.3)} ${s(3)} h${-s(7.4)} Z`} fill="#FF7A59" />
          <Rect x={w * 0.6 + s(2.5)} y={g - s(17)} width={s(5)} height={s(5)} fill={Colors.yellow} stroke={INK} strokeWidth={1.1} />
          <Path d={`M${w * 0.6 + s(1.5)} ${g - s(17)} L${w * 0.6 + s(5)} ${g - s(22)} L${w * 0.6 + s(8.5)} ${g - s(17)} Z`} fill="#FF7A59" stroke={INK} strokeWidth={1.1} strokeLinejoin="round" />
        </G>
        {/* 마을 (멀리 작게 → 가까이 크게) */}
        {house(w * 0.71, g + s(18), s(10), '#F28CB1')}
        {house(w * 0.84, g + s(12), s(9), '#8FA6DC')}
        {house(w * 0.92, g + s(20), s(11), '#FF7A59')}
        {house(w * 0.66, g + s(92), s(15), '#FFB36B')}
        {house(w * 0.86, g + s(90), s(16), '#B7A6DA')}
        {house(w * 0.9, g + s(170), s(20), '#F28CB1')}
        {tree(w * 0.75, g + s(30), s(4))}
        {tree(w * 0.97, g + s(34), s(4.5))}
        {tree(w * 0.62, g + s(70), s(5))}
        {tree(w * 0.95, g + s(100), s(6))}
        {tree(w * 0.6, g + s(160), s(7))}
        {tree(w * 0.66, g + s(170), s(6))}
        {tree(w * 0.52, g + s(250), s(8))}
        {/* 수평선 안개 (멀수록 흐려 보이게) */}
        <Rect x={-4} y={g - s(40)} width={w + 8} height={s(64)} fill="url(#plnHaze)" />
      </Svg>
    </View>
  );
}

/** 무대 x(0~360) → 화면 x (바다는 화면 왼쪽 반에만 있어요) */
const X0 = (x: number, w: number) => (x / 360) * w;

/** 비행운: 비행기가 지나간 곳까지만 하얀 구름 점을 찍어요 (점 자리는 미리 계산 · d 만 바꿔요). 바깥 옅은 라벤더 테 + 흰 점 */
function Trail({ t, track, w, h }: { t: SharedValue<number>; track: Track; w: number; h: number }) {
  const dots = useMemo(() => {
    const n = Math.max(2, Math.floor(track.len / DOT_GAP));
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < n; i++) {
      const q = trackAt(track.x, track.y, track.a, i / (n - 1));
      xs.push(Math.round(q.x * 10) / 10);
      ys.push(Math.round(q.y * 10) / 10);
    }
    return { xs, ys };
  }, [track]);
  const { xs, ys } = dots;
  // 같은 점을 두 번 그려요 (테 → 흰 점) — 각 Path 가 제 animatedProps 를 가져야 해서 둘로 나눠요
  const dotsD = (p: number) => {
    'worklet';
    const n = Math.floor(GLIDE(Math.min(1, p / FLY)) * (xs.length - 1));
    let d = 'M-10 -10';
    for (let i = 0; i <= n; i++) d += `M${xs[i]} ${ys[i]}l0.01 0`;
    return d;
  };
  const props = useAnimatedProps(() => ({ d: dotsD(t.get()) }));
  const rim = useAnimatedProps(() => ({ d: dotsD(t.get()) }));
  const fade = useAnimatedStyle(() => ({ opacity: kf(t.get(), [0, 88, 100], [1, 1, 0]) }));
  return (
    <Layer style={[StyleSheet.absoluteFill, fade]}>
      <Svg width={w} height={h}>
        <AnimatedPath animatedProps={rim} fill="none" stroke="#A9B6E6" strokeWidth={9} strokeLinecap="round" opacity={0.75} />
        <AnimatedPath animatedProps={props} fill="none" stroke="#FFFFFF" strokeWidth={6.4} strokeLinecap="round" />
      </Svg>
    </Layer>
  );
}

/**
 * 종이비행기 + 팔로로 한 덩어리: 길 위 점에 비행기 가운데를 대고, 둘이 같이 진행 방향으로 기울어요 (공중제비에선 같이 거꾸로).
 * 비행기 그림 viewBox 80 × 30. 먼 쪽 날개 → 팔로로 → 가까운 쪽 날개 순서로 그려, 팔로로가 날개 사이에 앉아 아랫몸이 앞 날개 뒤로 들어가요.
 * 팔로로는 공중제비에서 꺾이는 반대쪽으로 몸이 쏠려요.
 * (웹에서 Svg 의 style 위치가 안 먹어서, 그림 · 팔로로 모두 View 로 자리를 잡아요)
 */
const PW = 80;
const PH = 30;
const SEAT_X = 40;
/** 가까운 날개 윗선 높이 (x 에서) */
const wingTop = (x: number) => 9 + ((x - 2) / 78) * 4;
/** 팔로로 아랫몸이 앞 날개 뒤로 들어가는 깊이 */
const TUCK = 5;

function Plane({ t, track, k }: { t: SharedValue<number>; track: Track; k: number }) {
  const pw = PW * k;
  const ph = PH * k;
  const riderW = 46 * k;
  const riderH = riderW * HERO.upright.ratio;
  const seatY = (wingTop(SEAT_X) + TUCK) * k;
  const gw = pw;
  const gh = riderH + (ph - seatY);
  const planeTop = gh - ph;
  // 길 위 점 = 비행기 몸통 가운데
  const ox = SEAT_X * k;
  const oy = planeTop + 15 * k;
  const xs = track.x;
  const ys = track.y;
  const as = track.a;
  const a = useAnimatedStyle(() => {
    const q = trackAt(xs, ys, as, GLIDE(Math.min(1, t.get() / FLY)));
    return { opacity: t.get() > FLY + 0.02 ? 0 : 1, transform: [{ translateX: q.x - ox }, { translateY: q.y - oy }, { rotate: `${q.a}rad` }] };
  });
  const riderA = useAnimatedStyle(() => {
    const turn = (turnAt(as, GLIDE(Math.min(1, t.get() / FLY))) * 180) / Math.PI;
    return { transform: [{ rotate: `${Math.max(-12, Math.min(12, -turn * 1.4))}deg` }] };
  });
  const art = (part: 'back' | 'front') => (
    <View style={at(0, planeTop, pw, ph)} pointerEvents="none">
      <Svg width={pw} height={ph} viewBox={`0 0 ${PW} ${PH}`}>
        {part === 'back' ? (
          // 먼 쪽 날개 (팔로로 뒤 · 살짝 위로 보여요)
          <Path d="M10 4 L80 13 L40 12 Z" fill="#EEF2FB" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        ) : (
          <>
            <Path d="M2 9 L80 13 L32 16 Z" fill="#FFFFFF" />
            <Path d="M32 16 L80 13 L24 28 Z" fill="#DCE3F4" />
            {/* 팔로로가 앉은 자리 그림자 */}
            <Ellipse cx={SEAT_X} cy={wingTop(SEAT_X) + 2.6} rx={17} ry={1.8} fill={INK} opacity={0.13} />
            <Path d="M2 9 L80 13 L24 28 L32 16 Z" fill="none" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
            <Path d="M32 16 L80 13" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
  return (
    <Layer style={[at(0, 0, gw, gh), { transformOrigin: [ox, oy, 0] }, a]}>
      {art('back')}
      <Layer style={[at(ox - riderW / 2, planeTop + seatY - riderH, riderW, riderH), styles.bottomOrigin, riderA]}>
        <HeroImg hero="upright" w={riderW} />
      </Layer>
      {art('front')}
    </Layer>
  );
}

const styles = StyleSheet.create({
  bottomOrigin: { transformOrigin: '50% 100%' },
  sky: { backgroundColor: '#E3ECFB' },
});
