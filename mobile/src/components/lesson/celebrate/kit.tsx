import { Image } from 'expo-image';
import { useEffect, useId, useMemo, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

/*
 * 완료 화면 그림 부품 (회차 완료 장면 · 단계 완료 칸이 같이 써요).
 * 움직임은 모두 UI 스레드의 공유 값 하나(시계)에서 나와요. 움직임 줄이기를 켜면 시계가 마지막 장면(rest)에 멈춰요.
 */

/** 선 굵기 · 잉크 (앱 공통: 진한 남보라 테두리 2~2.5) */
export const INK = Colors.ink;
export const LINE = 2.5;

/** 팔로로 그림 (원본 폭 × 높이 비율) */
export const HERO = {
  upright: { src: require('@/assets/characters/c-upright-yellow.png'), ratio: 306 / 480 },
  tilted: { src: require('@/assets/characters/c-tilted-yellow.png'), ratio: 350 / 480 },
  // 닉네임 화면 무대의 팔로로 (속눈썹 보라 스티커)
  lash: { src: require('@/assets/characters/c-purple-lash-sticker.png'), ratio: 275 / 380 },
  // 캐릭터 고르기 화면의 몸 색 그림 (520 × 332)
  pink: { src: require('@/assets/characters/av/body-pink.png'), ratio: 332 / 520 },
  green: { src: require('@/assets/characters/av/body-green.png'), ratio: 332 / 520 },
  coral: { src: require('@/assets/characters/av/body-coral.png'), ratio: 332 / 520 },
} as const;
export type HeroKey = keyof typeof HERO;

/** 팔로로 한 장 (폭 w · 높이는 그림 비율대로) */
export function HeroImg({ hero, w, style }: { hero: HeroKey; w: number; style?: StyleProp<ViewStyle> }) {
  const H = HERO[hero];
  return (
    <View pointerEvents="none" style={[{ width: w, height: w * H.ratio }, style]}>
      <Image source={H.src} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} accessible={false} accessibilityIgnoresInvertColors />
    </View>
  );
}

/**
 * 시계: delay 뒤 0 → 1 을 ms 동안 (loop 면 계속 되풀이). 곡선은 쓰는 쪽에서 구간마다 걸어요 (선형 시계 · kfc).
 * 움직임 줄이기: 처음부터 rest 값에 멈춰 있어요 (마지막 장면).
 */
export function useClock(ms: number, { delay = 0, loop = true, rest = 1 }: { delay?: number; loop?: boolean; rest?: number } = {}) {
  const still = useReducedMotion();
  const t = useSharedValue(still ? rest : 0);
  useEffect(() => {
    if (still) {
      t.set(rest);
      return;
    }
    const run = withTiming(1, { duration: ms, easing: Easing.linear });
    t.set(withDelay(delay, loop ? withRepeat(run, -1, false) : run));
    return () => cancelAnimation(t);
  }, [ms, delay, loop, rest, still, t]);
  return t;
}

/** 위치 · 크기를 한 번에 (absolute) */
export const at = (left: number, top: number, width?: number, height?: number): ViewStyle => ({ position: 'absolute', left, top, width, height });

/** 움직이는 칸 하나 (pointerEvents 없이 · 스크린 리더가 읽지 않게) */
export function Layer({ style, children }: { style?: ComponentProps<typeof Animated.View>['style']; children?: ReactNode }) {
  return (
    <Animated.View pointerEvents="none" style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children}
    </Animated.View>
  );
}

/** 몽글몽글 구름 (봉우리 다섯 개 · 아래로 갈수록 살짝 푸른 그늘 · 봉우리 사이 옅은 주름). viewBox 120 × 64 */
const CLOUD_D =
  'M20 58 C8 58 3 50 6 43 C9 36 16 33.5 21 35 C20 24 30 16.5 41 19 C45 9 57 4 68 8 C76 2.5 90 6 93 17 C103 14.5 113 23 112 33 C118 37 118.5 52 108 56 C106 57.5 104 58 101 58 Z';
const CLOUD_FOLDS = ['M21 35 C24 37 26 40 26.5 43.5', 'M41 19 C45 22 46.5 26 46.5 30', 'M93 17 C92.5 22 90.5 25 87 27.5', 'M68 8 C66 11 65 14 65.5 17'];
export const CLOUD_RATIO = 64 / 120;

/**
 * soft: 테두리 · 주름 없는 옅은 안개 구름 — 팔로로 앞을 지나가도 검은 선이 팔로로를 자르지 않아요.
 */
export function Cloud({ w, shade = '#DCE6F8', fold = '#A9BBE0', line = INK, soft = false, style }: { w: number; shade?: string; fold?: string; line?: string; soft?: boolean; style?: StyleProp<ViewStyle> }) {
  const id = `cl${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const k = 120 / w;
  return (
    <View pointerEvents="none" style={style}>
      <Svg width={w} height={w * CLOUD_RATIO} viewBox="-2 -2 124 68">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.5" stopColor="#FFFFFF" />
            <Stop offset="1" stopColor={shade} />
          </LinearGradient>
        </Defs>
        <Path d={CLOUD_D} fill={`url(#${id})`} stroke={soft ? undefined : line} strokeWidth={soft ? 0 : LINE * k} strokeLinejoin="round" opacity={soft ? 0.82 : 1} />
        {(soft ? [] : CLOUD_FOLDS).map((d) => (
          <Path key={d} d={d} fill="none" stroke={fold} strokeWidth={1.6 * k} strokeLinecap="round" opacity={0.75} />
        ))}
      </Svg>
    </View>
  );
}

/** 반짝 별 (네 갈래). viewBox 20 × 20 */
export const SPARKLE_D = 'M10 0 C11 6 14 9 20 10 C14 11 11 14 10 20 C9 14 6 11 0 10 C6 9 9 6 10 0 Z';

/** 깜빡이는 반짝 별 하나: 시계 t 에서 phase 만큼 엇갈려 작아졌다 커져요 */
export function Twinkle({ t, phase, x, y, size, color = Colors.yellow, line }: { t: SharedValue<number>; phase: number; x: number; y: number; size: number; color?: string; line?: string }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    return { opacity: kf(p, [0, 50, 100], [1, 0.25, 1]), transform: [{ scale: kf(p, [0, 50, 100], [1, 0.55, 1]) }] };
  });
  return (
    <Layer style={[at(x - size / 2, y - size / 2, size, size), a]}>
      <Svg width={size} height={size} viewBox="-1 -1 22 22">
        <Path d={SPARKLE_D} fill={color} stroke={line} strokeWidth={line ? 1.6 : 0} strokeLinejoin="round" />
      </Svg>
    </Layer>
  );
}

/** 고정 난수 (다시 그려도 같은 별자리) */
export function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/* ---------- 길 따라 움직이기 (CSS offset-path 대신) ---------- */

type Pt = [number, number];
type Seg = [Pt, Pt, Pt, Pt];

/** 'M x y C … L …' (절대 좌표 M · L · C 만) → 3차 곡선 조각들 */
function parse(d: string): Seg[] {
  const tok = d.match(/[MLC]|-?\d*\.?\d+/g) ?? [];
  const segs: Seg[] = [];
  let cur: Pt = [0, 0];
  let cmd = 'M';
  let i = 0;
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[MLC]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') {
      cur = [num(), num()];
      cmd = 'L';
    } else if (cmd === 'L') {
      const p: Pt = [num(), num()];
      segs.push([cur, [cur[0] + (p[0] - cur[0]) / 3, cur[1] + (p[1] - cur[1]) / 3], [cur[0] + ((p[0] - cur[0]) * 2) / 3, cur[1] + ((p[1] - cur[1]) * 2) / 3], p]);
      cur = p;
    } else {
      const c1: Pt = [num(), num()];
      const c2: Pt = [num(), num()];
      const p: Pt = [num(), num()];
      segs.push([cur, c1, c2, p]);
      cur = p;
    }
  }
  return segs;
}

const bez = (s: Seg, u: number): Pt => {
  const v = 1 - u;
  const a = v * v * v;
  const b = 3 * v * v * u;
  const c = 3 * v * u * u;
  const e = u * u * u;
  return [a * s[0][0] + b * s[1][0] + c * s[2][0] + e * s[3][0], a * s[0][1] + b * s[1][1] + c * s[2][1] + e * s[3][1]];
};

/** 길: 화면 좌표의 점 n 개 (x · y · 진행 방향 각도 rad) + 그릴 d */
export type Track = { x: number[]; y: number[]; a: number[]; d: string; len: number };

/**
 * 시안 좌표의 길(d)을 화면 좌표(map)로 옮겨 고르게 n 개로 나눠요.
 * speed 를 주면 '같은 시간 간격'으로 나눠요 (예: 롤러코스터 — 높은 곳은 느리게 · 낮은 곳은 빠르게).
 */
export function buildTrack(d: string, map: (p: Pt) => Pt, n = 180, speed?: (x: number, y: number) => number): Track {
  const segs = parse(d).map((s) => s.map(map) as Seg);
  const pts: Pt[] = [];
  segs.forEach((s, si) => {
    for (let j = si === 0 ? 0 : 1; j <= 48; j++) pts.push(bez(s, j / 48));
  });
  // 누적 길이 (또는 누적 시간)
  const acc = [0];
  for (let i = 1; i < pts.length; i++) {
    const ds = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const v = speed ? Math.max(0.05, speed((pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2)) : 1;
    acc.push(acc[i - 1] + ds / v);
  }
  const total = acc[acc.length - 1];
  const x: number[] = [];
  const y: number[] = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const want = (total * i) / (n - 1);
    while (k < acc.length - 2 && acc[k + 1] < want) k++;
    const span = acc[k + 1] - acc[k] || 1;
    const r = Math.min(1, Math.max(0, (want - acc[k]) / span));
    x.push(pts[k][0] + (pts[k + 1][0] - pts[k][0]) * r);
    y.push(pts[k][1] + (pts[k + 1][1] - pts[k][1]) * r);
  }
  // 각도는 앞뒤 점으로 · 한 바퀴 돌 때 튀지 않게 이어 붙여요
  const a: number[] = [];
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(n - 1, i + 1);
    let ang = Math.atan2(y[i1] - y[i0], x[i1] - x[i0]);
    if (i > 0) {
      while (ang - a[i - 1] > Math.PI) ang -= Math.PI * 2;
      while (ang - a[i - 1] < -Math.PI) ang += Math.PI * 2;
    }
    a.push(ang);
  }
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const f = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const path = segs.length ? `M${f(segs[0][0])}${segs.map((s) => ` C${f(s[1])} ${f(s[2])} ${f(s[3])}`).join('')}` : '';
  return { x, y, a, d: path, len };
}

/** 길 위 한 점 (t 0~1) */
export function trackAt(xs: number[], ys: number[], as: number[], t: number) {
  'worklet';
  const n = xs.length - 1;
  const f = Math.min(Math.max(t, 0), 1) * n;
  const i = Math.min(Math.floor(f), n - 1);
  const r = f - i;
  return { x: xs[i] + (xs[i + 1] - xs[i]) * r, y: ys[i] + (ys[i + 1] - ys[i]) * r, a: as[i] + (as[i + 1] - as[i]) * r };
}

/* ---------- 장면 자리 ---------- */

/** 장면 크기 (화면 전체) + 글자가 없는 가운데 띠 (제목 아래 ~ 보상 줄 위) */
export type SceneBox = { w: number; h: number; top: number; bottom: number };

/**
 * 시안은 360 × 400 무대 좌표로 그려요. 가운데 띠에 맞춰 크기(k)를 정하고 띠 가운데에 놓아요.
 * X · Y: 무대 좌표 → 화면 좌표 · S: 길이
 */
export function frameOf({ w, top, bottom }: SceneBox) {
  const bh = Math.max(220, bottom - top);
  const k = Math.min(w / 360, bh / 400);
  const cx = w / 2;
  const cy = (top + bottom) / 2;
  return { k, cx, cy, X: (x: number) => cx + (x - 180) * k, Y: (y: number) => cy + (y - 200) * k, S: (n: number) => n * k };
}

/** frameOf 를 장면 크기가 바뀔 때만 다시 (X · Y 함수가 매번 새로 생기지 않게) */
export function useFrame(box: SceneBox) {
  return useMemo(() => frameOf(box), [box]);
}

/** 발밑(닿는 곳) 그림자: 가운데가 진하고 가장자리로 옅어지는 타원 */
export function ContactShadow({ w, h, color = INK, opacity = 0.28, style }: { w: number; h: number; color?: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  const id = `cs${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View pointerEvents="none" style={style}>
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="0.6" stopColor={color} stopOpacity={opacity * 0.55} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** 몸을 감싸는 은은한 빛 (장면의 빛 색 · 팔로로 뒤에 깔아 배경과 어울리게) */
export function Glow({ w, h, color, opacity = 0.5, style }: { w: number; h: number; color: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  return <ContactShadow w={w} h={h} color={color} opacity={opacity} style={style} />;
}

/** 길 위에서 방향이 얼마나 빨리 바뀌는지 (+ 위로 꺾임 · − 아래로 꺾임) — 탄 팔로로가 몸을 기울이는 데 써요 */
export function turnAt(as: number[], t: number) {
  'worklet';
  const n = as.length - 1;
  const i = Math.min(Math.max(Math.round(t * n), 1), n - 1);
  return as[i + 1] - as[i - 1];
}
