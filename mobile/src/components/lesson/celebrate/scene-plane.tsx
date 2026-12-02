import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { at, buildTrack, HeroImg, HERO, INK, Layer, LINE, trackAt, turnAt, Twinkle, useClock, useFrame, type SceneBox, type Track } from './kit';

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** 공중제비 두 번 (시안 좌표 320 × 360 → 무대 좌표로 늘려 써요) */
const FLIGHT_D = 'M -30 300 C 40 300 90 285 118 230 C 146 175 150 112 108 108 C 66 104 70 178 130 184 C 190 190 226 120 262 138 C 298 156 286 222 246 220 C 206 218 214 150 360 112';
const GLIDE = Easing.bezierFn(0.45, 0.1, 0.55, 0.9);
/** 한 바퀴 4.6초: 앞 80% 날고 · 88%부터 자국이 스르르 지워져요 */
const FLY = 0.8;
const DOT_GAP = 11;
/** 연필 하트 (가운데 위 오목한 점이 0,0 · 너비 약 16) */
const HEART = 'M0 0 c-6 -8 -16 -2 -8 8 l8 8 l8 -8 c8 -10 -2 -16 -8 -8 Z';
/** 연필 별 (가운데가 0,0 · 지름 약 20 · 다섯 꼭짓점) */
const STAR5 = 'M0 -10 L2.9 -3.1 L9.5 -3.1 L4.2 1.2 L6.2 8.1 L0 4 L-6.2 8.1 L-4.2 1.2 L-9.5 -3.1 L-2.9 -3.1 Z';

/**
 * 종이비행기 (장면 연습 완료): 모눈 공책 배경. 팔로로를 태운 종이비행기가 공중제비를 두 번 돌며 점선 비행 자국을 그려요. 별이 반짝.
 */
export function PlaneScene({ box }: { box: SceneBox }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const track = useMemo(() => buildTrack(FLIGHT_D, (p) => [X(p[0] * 1.125), Y((p[1] - 100) * 1.3 + 58)], 240), [X, Y]);
  // 움직임 줄이기: 두 번째 공중제비를 막 끝낸 자리에 멈춘 장면
  const fly = useClock(4600, { delay: 300, rest: 0.5 });
  const tw = useClock(1800, { rest: 0 });
  const grid = S(22);

  const paper = useMemo(() => {
    let d = '';
    for (let x = grid; x < w; x += grid) d += `M${x.toFixed(1)} 0 V${h} `;
    for (let y = grid; y < h; y += grid) d += `M0 ${y.toFixed(1)} H${w} `;
    return d;
  }, [w, h, grid]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.paper]} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Path d={paper} stroke="rgba(143,166,220,0.3)" strokeWidth={1.3} />
        <Path d={`M${S(34)} 0 V${h}`} stroke="#F28CB1" strokeWidth={2} opacity={0.6} />
        {/* 연필 낙서 (옅은 보라 하트) — 왼쪽 아래 꼬불 선은 뭔지 알 수 없어서 뺐어요 (2026-12-03) */}
        <Path
          d={`M${X(318)} ${Y(318)} c${S(-6)} ${S(-8)} ${S(-16)} ${S(-2)} ${S(-8)} ${S(8)} l${S(8)} ${S(8)} l${S(8)} ${S(-8)} c${S(8)} ${S(-10)} ${S(-2)} ${S(-16)} ${S(-8)} ${S(-8)} Z`}
          fill="none"
          stroke={Colors.purple}
          strokeWidth={1.8}
          strokeLinejoin="round"
          opacity={0.4}
        />
        {/* 풋풋한 연필 꾸밈 (사용자 요청 2026-12-03): 기존 하트와 같은 옅은 보라 연필 — 작은 하트 하나 · 별 둘. 기울이지 않아요 */}
        {(
          [
            [HEART, 214, 326, 0.6],
            [STAR5, 120, 322, 0.75],
            [STAR5, 340, 268, 0.6],
          ] as const
        ).map(([d, x, y, k], i) => (
          <G key={i} transform={`translate(${X(x)} ${Y(y)}) scale(${S(k)})`}>
            <Path d={d} fill="none" stroke={Colors.purple} strokeWidth={1.8 / k} strokeLinejoin="round" opacity={0.4} />
          </G>
        ))}
      </Svg>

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

/** 점선 자국: 비행기가 지나간 곳까지만 점을 찍어요 (점 자리는 미리 계산 · d 만 바꿔요) */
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
  const props = useAnimatedProps(() => {
    const p = GLIDE(Math.min(1, t.get() / FLY));
    const n = Math.floor(p * (xs.length - 1));
    let d = 'M-10 -10';
    for (let i = 0; i <= n; i++) d += `M${xs[i]} ${ys[i]}l0.01 0`;
    return { d };
  });
  const fade = useAnimatedStyle(() => ({ opacity: kf(t.get(), [0, 88, 100], [1, 1, 0]) }));
  return (
    <Layer style={[StyleSheet.absoluteFill, fade]}>
      <Svg width={w} height={h}>
        <AnimatedPath animatedProps={props} fill="none" stroke={Colors.purple} strokeWidth={3.2} strokeLinecap="round" />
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
  paper: { backgroundColor: '#E8EEFA' },
});
