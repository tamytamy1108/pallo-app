import { Image } from 'expo-image';
import { prefetchImages } from '@/lib/prefetch-images';
import { useEffect, useId, useMemo, type ComponentProps, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, RadialGradient, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { sfx, warmSfx, type Sfx } from '@/lib/feedback';
import { kf } from '@/lib/motion';

const BURST_OUT = Easing.bezierFn(0.16, 1, 0.3, 1);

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
  // 같은 속눈썹 보라 팔로로 · 흰 스티커 테두리 없이 (장면 안에 탈 때)
  lashBody: { src: require('@/assets/characters/av/body-purple-lash.png'), ratio: 332 / 520 },
  // 캐릭터 고르기 화면의 몸 색 그림 (520 × 332)
  pink: { src: require('@/assets/characters/av/body-pink.png'), ratio: 332 / 520 },
  // 꾸미기 몸 그림 노랑 (하늘 비행 팔로로 — 기울여서 날아요 · 꾸미기 소품이 딱 맞게)
  yellowBody: { src: require('@/assets/characters/av/body-yellow.png'), ratio: 332 / 520 },
  green: { src: require('@/assets/characters/av/body-green.png'), ratio: 332 / 520 },
  coral: { src: require('@/assets/characters/av/body-coral.png'), ratio: 332 / 520 },
} as const;
export type HeroKey = keyof typeof HERO;

/** 팔로로 한 장 (폭 w · 높이는 그림 비율대로) */
export function HeroImg({ hero, w, style, onLoad }: { hero: HeroKey; w: number; style?: StyleProp<ViewStyle>; onLoad?: () => void }) {
  const H = HERO[hero];
  return (
    <View pointerEvents="none" style={[{ width: w, height: w * H.ratio }, style]}>
      <Image source={H.src} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} cachePolicy="memory-disk" accessible={false} accessibilityIgnoresInvertColors onLoad={onLoad} onError={onLoad} />
    </View>
  );
}

/**
 * 시계: delay 뒤 0 → 1 을 ms 동안 (loop 면 계속 되풀이). 곡선은 쓰는 쪽에서 구간마다 걸어요 (선형 시계 · kfc).
 * 움직임 줄이기: 처음부터 rest 값에 멈춰 있어요 (마지막 장면).
 */
/** times: 되풀이 횟수 (없으면 끝없이) — 끝나면 1 에 멈춰요 */
export function useClock(ms: number, { delay = 0, loop = true, rest = 1, times }: { delay?: number; loop?: boolean; rest?: number; times?: number } = {}) {
  const still = useReducedMotion();
  const t = useSharedValue(still ? rest : 0);
  useEffect(() => {
    if (still) {
      t.set(rest);
      return;
    }
    const run = withTiming(1, { duration: ms, easing: Easing.linear });
    t.set(withDelay(delay, loop ? withRepeat(run, times ?? -1, false) : run));
    return () => cancelAnimation(t);
  }, [ms, delay, loop, rest, still, t, times]);
  return t;
}

/** 위치 · 크기를 한 번에 (absolute) */
export const at = (left: number, top: number, width?: number, height?: number): ViewStyle => ({ position: 'absolute', left, top, width, height });

const isWeb = Platform.OS === 'web';
/** 웹: 움직이는 칸을 따로 겹(합성 레이어)으로 — 매 프레임 SVG(깃발 줄 · 불꽃 · 차)를 다시 그리지 않아서 끊김이 줄어요 (2026-12-02) */
const WEB_LAYER = { willChange: 'transform, opacity' } as unknown as ViewStyle;
/** 움직이는 칸 하나 (pointerEvents 없이 · 스크린 리더가 읽지 않게) */
export function Layer({ style, children }: { style?: ComponentProps<typeof Animated.View>['style']; children?: ReactNode }) {
  return (
    <Animated.View pointerEvents="none" style={isWeb ? [WEB_LAYER, style] : style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children}
    </Animated.View>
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

/* ---------- 레벨 진도 (회차 완료 장면이 과마다 조금씩 달라져요) ---------- */

/**
 * 회차 완료 장면이 받는 진도: 이 레벨에서 i 번째 과 / 전체 n · p = (i − 1) / (n − 1) (0 ~ 1 · 과가 하나면 0).
 * short: 중간 과(5의 배수 · 마지막 과가 아닌 과)는 들어오는 움직임을 짧게, 색종이 · 불꽃 없이 (약 1.5초 안에 자리 잡아요).
 */
/** tod: 하루 시간 (0 아침 · 0.35 한낮 · 0.68 노을 · 1 밤) — 있으면 하늘색은 진도 대신 이걸로 (구역 완료: 예습 아침 · 본학습 낮 · 복습 노을) */
/** sky: 하늘색만 따로 정할 때 (하늘이 바뀌는 앞부분 예시 · 없으면 tod) */
export type SceneProgress = { i: number; n: number; p: number; short: boolean; tod?: number; sky?: number };

/** 큰 장면을 보여 줄 과: 5의 배수 과 · 레벨 마지막 과 */
export const isMilestone = (i: number, n: number) => i % 5 === 0 || i === n;

export function progressOf(i: number, n: number): SceneProgress {
  const total = Math.max(1, n);
  const no = Math.min(Math.max(1, i), total);
  return { i: no, n: total, p: total > 1 ? (no - 1) / (total - 1) : 0, short: !isMilestone(no, total) };
}

/**
 * 여정 구간 (0 ~ 4): 레벨을 다섯 구간으로 나눠 과마다 앞으로 가요. 마지막 과만 4 (도착).
 * 예: 20과 → 1~5과 0 · 6~10과 1 · 11~15과 2 · 16~19과 3 · 20과 4
 */
export const legOf = ({ i, n }: SceneProgress) => (i >= n ? 4 : Math.min(3, Math.floor(((i - 1) / Math.max(1, n - 1)) * 4)));

/* ---------- 5과마다 받는 팔로로 꾸미기 (꾸미기 화면의 소품 그림 그대로) ---------- */

let heroP: Promise<unknown> | null = null;
/**
 * 축하 장면의 팔로로 · 소품 그림을 미리 읽어요 (앱을 켤 때 한 번 · 장면이 열릴 때 기다려요).
 * 배경은 그림이 아니라 바로 그려지는데 팔로로는 PNG 라 늦게 떠서 — 다 읽은 뒤에 장면을 그리면 처음부터 같이 보여요 (사용자 요청 2026-12-01)
 */
export const preloadSceneHeroes = () => (heroP ??= prefetchImages([...Object.values(HERO).map((h) => h.src), ...OUTFIT.map((id) => OUTFIT_ART[id].src)]));

/** 받는 순서: 5과 스카프 → 10과 망토 → 15과 날개 → 마지막 과 왕관 */
export const OUTFIT = ['a-scarf', 'a-cape', 'a-wings', 'h-crown'] as const;
/**
 * 소품 그림 · 자리(몸 상자 520 × 332 비율 [x, y, 폭, 높이]) — 장면 그림이라 이 화면이 가져요(꾸미기 상점 아이템 · 서버 카탈로그와 따로).
 * 그림은 꾸미기 원본(scripts/av-art)에서 뜬 같은 모양이에요.
 */
const OUTFIT_ART: Record<(typeof OUTFIT)[number], { src: number; r: readonly [number, number, number, number] }> = {
  'a-scarf': { src: require('@/assets/images/lesson/outfit/a-scarf.png'), r: [0.3433, 0.3396, 0.3872, 0.4639] },
  'a-cape': { src: require('@/assets/images/lesson/outfit/a-cape.png'), r: [0.1295, -0.008, 0.8949, 0.9799] },
  'a-wings': { src: require('@/assets/images/lesson/outfit/a-wings.png'), r: [-0.0628, -0.2149, 1.2795, 0.4337] },
  'h-crown': { src: require('@/assets/images/lesson/outfit/h-crown.png'), r: [0.3872, -0.243, 0.3795, 0.3474] },
};
/** 몸 뒤에 그리는 소품 */
const OUTFIT_BACK = new Set<string>(['a-cape', 'a-wings']);

/** 지금까지 받은 소품 수: 5과마다 하나 · 마지막 과는 왕관까지 모두 */
export const outfitCountOf = ({ i, n }: SceneProgress) => (n <= 1 ? 0 : i >= n ? OUTFIT.length : Math.min(OUTFIT.length, Math.floor(i / 5)));
/** 이번 과에 새로 받았나요 (5의 배수 · 마지막 과) */
export const outfitNewOf = (prog: SceneProgress) => !prog.short && outfitCountOf(prog) > 0;

const POP_IN = Easing.bezierFn(0.3, 1.7, 0.5, 1);

/** 소품 한 장: 꾸미기 자리(몸 상자 비율)대로 놓아요. fresh 면 delay 뒤에 톡 커지며 나타나요 */
function OutfitPiece({ id, w, h, fresh, delay }: { id: (typeof OUTFIT)[number]; w: number; h: number; fresh: boolean; delay: number }) {
  const still = useReducedMotion();
  const p = useSharedValue(fresh && !still ? 0 : 1);
  useEffect(() => {
    if (fresh && !still) p.set(withDelay(delay, withTiming(1, { duration: 520, easing: Easing.linear })));
  }, [fresh, still, delay, p]);
  const a = useAnimatedStyle(() => ({ opacity: Math.min(1, p.get() * 4), transform: [{ scale: POP_IN(p.get()) }] }));
  const { src, r } = OUTFIT_ART[id];
  const [x, y, rw, rh] = r;
  return (
    <Layer style={[at(x * w, y * h, rw * w, rh * h), a]}>
      <Image source={src} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} cachePolicy="memory-disk" accessible={false} />
    </Layer>
  );
}

/**
 * 꾸민 팔로로: 몸 그림(520 × 332 꾸미기 몸) + 받은 소품. 망토 · 날개는 몸 뒤, 스카프 · 왕관은 앞.
 * 이번 과에 새로 받은 소품은 popDelay 뒤에 톡 나타나며 '반짝' 소리가 나요.
 */
/** onLoad: 팔로로 그림이 다 떴을 때 (불꽃처럼 그림보다 먼저 그려지는 것을 맞춰 보여 주려고) */
export function DressedHero({ hero, w, prog, popDelay = 1400, style, onLoad }: { hero: HeroKey; w: number; prog: SceneProgress; popDelay?: number; style?: StyleProp<ViewStyle>; onLoad?: () => void }) {
  const h = w * HERO[hero].ratio;
  const count = outfitCountOf(prog);
  const fresh = outfitNewOf(prog);
  const items = OUTFIT.slice(0, count);
  useSceneSound(fresh ? [['sparkle', popDelay + 60]] : []);
  const piece = (id: (typeof OUTFIT)[number], k: number) => <OutfitPiece key={id} id={id} w={w} h={h} fresh={fresh && k === count - 1} delay={popDelay} />;
  return (
    <View pointerEvents="none" style={[{ width: w, height: h }, style]}>
      {items.map((id, k) => (OUTFIT_BACK.has(id) ? piece(id, k) : null))}
      <HeroImg hero={hero} w={w} onLoad={onLoad} />
      {items.map((id, k) => (OUTFIT_BACK.has(id) ? null : piece(id, k)))}
    </View>
  );
}

/** 장면 효과음: 장면이 뜰 때 [소리, ms] 를 그 시간에 울려요 (화면을 닫으면 취소) */
export function useSceneSound(cues: readonly (readonly [Sfx, number])[]) {
  const key = cues.map(([s, t]) => `${s}@${t}`).join(',');
  useEffect(() => {
    if (!key) return;
    // 장면 소리(휙 · 화르륵 · 점수 줄 마림바 …)는 첫 화면 뒤 맨 나중에 미리 만들어요 → 앱을 켜자마자 이 장면이면 아직일 수 있어서 지금 만들어 둬요 (제때 나게)
    warmSfx(key.split(',').map((c) => c.split('@')[0] as Sfx));
    const timers = key.split(',').map((c) => {
      const [s, t] = c.split('@');
      return setTimeout(() => sfx(s as Sfx), Number(t));
    });
    return () => timers.forEach(clearTimeout);
  }, [key]);
}

/** 진도를 모를 때 (장면 연습 · 예전 결과): 마지막 과처럼 큰 장면 */
export const FULL_SHOW: SceneProgress = { i: 1, n: 1, p: 0, short: false };

/** 색 두 개 사이 (#RRGGBB) */
export function mixHex(a: string, b: string, t: number) {
  const ch = (c: string, k: number) => parseInt(c.slice(1 + k * 2, 3 + k * 2), 16);
  const v = [0, 1, 2].map((k) => Math.round(ch(a, k) + (ch(b, k) - ch(a, k)) * t));
  return `#${v.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

/** 진도 p 에서 색 여러 벌 사이 (at: 각 벌의 자리 0 ~ 1 · 오름차순) */
export function mixPalettes(p: number, at: number[], palettes: string[][]) {
  const j = Math.max(0, at.findIndex((x, k) => p <= x && k > 0) - 1);
  const lo = palettes[j] ?? palettes[0];
  const hi = palettes[j + 1] ?? lo;
  const span = (at[j + 1] ?? at[j]) - at[j] || 1;
  const t = Math.min(1, Math.max(0, (p - at[j]) / span));
  return lo.map((c, k) => mixHex(c, hi[k] ?? c, t));
}

/** 불꽃 하나: 빛 한 점이 솟아오르다 → 열두 갈래로 퍼지며 사라져요 (관람차 · 롤러코스터 마지막 과) */
export function Firework({ t, phase, x, y, size, rise, color }: { t: SharedValue<number>; phase: number; x: number; y: number; size: number; rise: number; color: string }) {
  const shot = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    return { opacity: kf(p, [0, 4, 24, 26], [0, 1, 1, 0]), transform: [{ translateY: rise * (1 - BURST_OUT(Math.min(1, p / 0.25))) }] };
  });
  const burst = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    const b = Math.min(1, Math.max(0, (p - 0.25) / 0.4));
    return { opacity: p < 0.25 ? 0 : kf(b, [0, 10, 60, 100], [0, 1, 0.8, 0]), transform: [{ scale: 0.25 + 0.75 * BURST_OUT(b) }] };
  });
  const rays = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const r0 = i % 2 ? 0.42 : 0.3;
        const r1 = i % 2 ? 0.82 : 1;
        return { x1: Math.cos(a) * r0, y1: Math.sin(a) * r0, x2: Math.cos(a) * r1, y2: Math.sin(a) * r1, dx: Math.cos(a) * (r1 + 0.13), dy: Math.sin(a) * (r1 + 0.13) };
      }),
    [],
  );
  const half = size;
  return (
    <>
      <Layer style={[at(x - 2.5, y - 2.5, 5, 5), kitStyles.shot, { backgroundColor: color }, shot]} />
      <Layer style={[at(x - half, y - half, half * 2, half * 2), burst]}>
        <Svg width={half * 2} height={half * 2} viewBox="-1.25 -1.25 2.5 2.5">
          <Circle cx={0} cy={0} r={0.16} fill={color} opacity={0.9} />
          {rays.map((r, i) => (
            <G key={i}>
              <Line x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={color} strokeWidth={0.09} strokeLinecap="round" />
              <Circle cx={r.dx} cy={r.dy} r={0.055} fill="#FFFFFF" />
            </G>
          ))}
        </Svg>
      </Layer>
    </>
  );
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

const kitStyles = StyleSheet.create({
  shot: { borderRadius: 3 },
});
