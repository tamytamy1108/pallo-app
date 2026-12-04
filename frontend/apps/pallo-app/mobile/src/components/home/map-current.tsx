import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  css,
  cubicBezier,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type CSSKeyframesRule,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { AvatarChar } from '@/components/character/avatar';
import { sfx } from '@/lib/feedback';
import { useStill } from '@/lib/motion';
import { useMyAvatar } from '@/state/avatar';

/*
 * 지금 할 정류장 꾸밈 (프로토타입 .cur-fx · .node.current · #qmapInner .ride).
 * 모두 정류장 가운데(0, 0)를 기준으로 놓여요.
 *
 * 움직임은 프로토타입 @keyframes 를 그대로 옮긴 'CSS 애니메이션'으로 돌려요.
 * 웹에서는 브라우저가, 폰에서는 화면 담당 스레드가 직접 그려서 자바스크립트가 바빠도 끊기지 않아요.
 */

const ioe = 'ease-in-out' as const;
const POP = cubicBezier(0.2, 0.8, 0.3, 1);
const RISE = cubicBezier(0.15, 0.7, 0.35, 1);
const FALL = cubicBezier(0.6, 0, 0.9, 0.5);
const HOP = cubicBezier(0.3, 1.4, 0.5, 1);

const T = (y: number, r: number, sx: number, sy: number) => [{ translateY: y }, { rotate: `${r}deg` }, { scaleX: sx }, { scaleY: sy }];

/** rideJump 1.4초: 움찔 웅크렸다 → 길쭉하게 뛰어 → 꼭대기에서 잠깐 떠서 기울고 → 착지하며 납작 → 작게 한 번 더 통 */
const rideJump = css.keyframes({
  '0%, 12%': { transform: T(0, 0, 1, 1), animationTimingFunction: ioe },
  '20%': { transform: T(5, 0, 1.18, 0.8), animationTimingFunction: POP },
  '27%': { transform: T(-24, -3, 0.84, 1.2), animationTimingFunction: RISE },
  '48%': { transform: T(-72, -7, 1, 1), animationTimingFunction: ioe },
  '56%': { transform: T(-70, 5, 1, 1), animationTimingFunction: FALL },
  '74%': { transform: T(0, 0, 0.9, 1.12), animationTimingFunction: 'ease-out' },
  '78%': { transform: T(4, 0, 1.26, 0.74), animationTimingFunction: POP },
  '86%': { transform: T(-14, 0, 0.94, 1.07), animationTimingFunction: FALL },
  '92%': { transform: T(0, 0, 1.08, 0.93), animationTimingFunction: 'ease-out' },
  '100%': { transform: T(0, 0, 1, 1) },
});

const S = (sx: number, sy: number) => [{ scaleX: sx }, { scaleY: sy }];
/** rideSh: 뛰어오르면 바닥 그림자가 작고 옅어져요 */
const rideSh = css.keyframes({
  '0%, 12%': { transform: S(1, 1), opacity: 1, animationTimingFunction: ioe },
  '20%': { transform: S(1.2, 1.1), opacity: 1 },
  '27%': { transform: S(0.8, 0.8), opacity: 0.7, animationTimingFunction: RISE },
  '48%, 56%': { transform: S(0.42, 0.42), opacity: 0.3, animationTimingFunction: FALL },
  '74%': { transform: S(1, 1), opacity: 0.9 },
  '78%': { transform: S(1.3, 1.15), opacity: 1 },
  '86%': { transform: S(0.8, 0.8), opacity: 0.75, animationTimingFunction: FALL },
  '92%, 100%': { transform: S(1, 1), opacity: 1 },
});

/** nodeHop: 정류장이 말랑하게 통통 */
const nodeHop = css.keyframes({
  '0%, 100%': { transform: [{ translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }], animationTimingFunction: HOP },
  '15%': { transform: [{ translateY: 0 }, { scaleX: 1.1 }, { scaleY: 0.9 }], animationTimingFunction: HOP },
  '45%': { transform: [{ translateY: -10 }, { scaleX: 0.95 }, { scaleY: 1.06 }], animationTimingFunction: HOP },
  '70%': { transform: [{ translateY: 0 }, { scaleX: 1.06 }, { scaleY: 0.95 }], animationTimingFunction: HOP },
});

/** spotGlow: 스포트라이트가 숨 쉬듯 */
const spotGlow = css.keyframes({
  '0%, 100%': { transform: [{ scale: 0.9 }], opacity: 0.75 },
  '50%': { transform: [{ scale: 1.08 }], opacity: 1 },
});

/** raysSpin: 빛살이 천천히 한 바퀴 */
const raysSpin = css.keyframes({ from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } });

/** floorShrink: 정류장이 뜨면 바닥 그림자가 작아져요 */
const floorShrink = css.keyframes({
  '0%, 100%': { transform: [{ scale: 1 }], opacity: 1, animationTimingFunction: HOP },
  '45%': { transform: [{ scale: 0.7 }], opacity: 0.6, animationTimingFunction: HOP },
});

/** 반복 애니메이션 한 벌 (움직임 줄이기면 멈춰요) */
function loop(name: CSSKeyframesRule, duration: string, timing: 'linear' | 'ease' | 'ease-in-out' = 'linear', still = false, delay = '0ms') {
  if (still) return {};
  return { animationName: name, animationDuration: duration, animationDelay: delay, animationIterationCount: 'infinite' as const, animationTimingFunction: timing };
}

/*
 * 한 박자(1.4초) 맞추기: 정류장 통통 · 바닥 그림자 · 캐릭터 점프 · 캐릭터 그림자가 늘 같은 순간에 시작해요.
 * (프로토타입은 한 번에 그려져서 저절로 맞아요. 앱은 따로 그려지니 시계 기준으로 맞춰요)
 * 정류장이 눌렸다(15%) 튀어 오르는 반동에 맞춰 캐릭터가 웅크렸다(20%) 뛰어올라요(27%).
 */
const BEAT = 1400;
const onBeat = (lead = 0) => `-${(Date.now() + lead) % BEAT}ms`;
/** 재 보니 캐릭터가 정류장보다 40ms 늦게 웅크려서, 프로토타입처럼 정류장이 튀어 오르는 순간 웅크리게 40ms 앞당겨요 */
const RIDER_LEAD = 40;

/** 정류장 뒤: 노란 스포트라이트(숨 쉬듯) · 천천히 도는 빛살 · 바닥 그림자. chest: 열 수 있는 보상 상자 뒤 (조금 작게 · 바닥 그림자 없이 · .chest-fx) */
export function CurrentFx({ chest = false }: { chest?: boolean }) {
  const still = useStill();
  const [beat] = useState(() => onBeat());
  // repeating-conic-gradient: 30도마다 12도 폭 빛살. CSS 의 radial-gradient(circle …) 는 반지름이 상자 '모서리'까지라 66√2 ≈ 93px
  const R = 66 * Math.SQRT2;
  const wedges = Array.from({ length: 12 }, (_, i) => {
    const a0 = ((i * 30 - 90) * Math.PI) / 180;
    const a1 = ((i * 30 + 12 - 90) * Math.PI) / 180;
    return `M66 66 L${66 + R * Math.cos(a0)} ${66 + R * Math.sin(a0)} A${R} ${R} 0 0 1 ${66 + R * Math.cos(a1)} ${66 + R * Math.sin(a1)} Z`;
  });
  return (
    <View style={[styles.origin, chest && styles.chestFx]} pointerEvents="none">
      <Animated.View style={[styles.spot, loop(spotGlow, '2s', 'ease-in-out', still)]}>
        <Svg width={120} height={120}>
          {/* radial-gradient(circle, …) 는 상자 모서리까지가 100% → 반지름 60√2 */}
          <Defs>
            <RadialGradient id="curSpot" cx={60} cy={60} r={60 * Math.SQRT2} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFF7C4" />
              <Stop offset="0.45" stopColor="#FFFAE0" />
              <Stop offset="0.7" stopColor="#FFF8D0" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={120} height={120} rx={60} fill="url(#curSpot)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.rays, loop(raysSpin, '14s', 'linear', still)]}>
        <Svg width={132} height={132}>
          {/* 빛살 색(노랑 .28)에 가운데 · 바깥이 비는 둥근 가림막을 곱한 값 */}
          <Defs>
            <RadialGradient id="raysFill" cx={66} cy={66} r={R} gradientUnits="userSpaceOnUse">
              <Stop offset="0.28" stopColor="#FFE200" stopOpacity={0} />
              <Stop offset="0.38" stopColor="#FFE200" stopOpacity={0.28} />
              <Stop offset="0.55" stopColor="#FFE200" stopOpacity={0.168} />
              <Stop offset="0.7" stopColor="#FFE200" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          {wedges.map((d, i) => (
            <Path key={i} d={d} fill="url(#raysFill)" />
          ))}
        </Svg>
      </Animated.View>
      {!chest && <Animated.View style={[styles.floor, loop(floorShrink, '1.4s', 'linear', still, beat)]} />}
    </View>
  );
}

/** 지금 정류장은 말랑하게 통통 (nodeHop 1.4초 · 아래를 기준으로) */
export function NodeHop({ on, style, children }: { on: boolean; style: ViewStyle; children: ReactNode }) {
  const still = useStill();
  // 눌렀다 떼면 다시 시작하니, 그때마다 박자를 새로 맞춰요
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const beat = useMemo(() => onBeat(), [on]);
  return <Animated.View style={[style, styles.bottomOrigin, loop(nodeHop, '1.4s', 'linear', still || !on, beat)]}>{children}</Animated.View>;
}

/**
 * 캐릭터가 착지한 정류장도 같이 반동 (사용자 요청 2026-12-04): 발이 닿는 순간 납작 → 1.35배로 확 부풀어요.
 * on 이 true 로 바뀌는 순간 한 번 틀어요 (key 를 바꿔 다시 틀 수 있어요).
 */
export function LandBounce({ on, touched, arrive, style, children }: { on: boolean; touched: boolean; arrive?: SharedValue<number>; style?: ViewStyle; children: ReactNode }) {
  const reduced = useReducedMotion();
  const k = useSharedValue(0);
  /** 크게 부풀기 (0 → 1) — 캐릭터의 마지막 점프 진행(arrive 0 → 1)을 그대로 따라가요: 날아오는 만큼 같은 속도로 커져서 발이 닿는 순간 다 커져요
   *  (사용자 요청 2026-12-04 · '착지할 때까지 커지는 속도를 맞춰') */
  const grow = useSharedValue(0);
  useAnimatedReaction(
    () => arrive?.value ?? 0,
    (v) => {
      if (on && !reduced) grow.set(Math.max(grow.get(), v));
    },
    [on, reduced],
  );
  useEffect(() => {
    if (!touched || reduced) return;
    // 발이 닿는 순간 같이 납작 (캐릭터 착지 납작 LAND_MS 동안) → 캐릭터가 튀어 오를 때 펴져요
    k.set(withSequence(withTiming(1, { duration: 70, easing: Easing.out(Easing.quad) }), withDelay(LAND_MS - 140, withTiming(0, { duration: 70 }))));
    // 화면이 덮인 뒤 천천히 제 크기로 (맵에 돌아왔을 때 커진 채로 있지 않게)
    const t = setTimeout(() => grow.set(withTiming(0, { duration: 220, easing: Easing.inOut(Easing.quad) })), LAND_MS + BOUNCE[0].ms + LEAVE_MS);
    return () => clearTimeout(t);
  }, [touched, reduced, k, grow]);
  const st = useAnimatedStyle(() => {
    const g = 1 + GROW * grow.value;
    return { transform: [{ scaleX: g * (1 + 0.14 * k.value) }, { scaleY: g * (1 - 0.2 * k.value) }] };
  });
  return <Animated.View style={[style, styles.bottomOrigin, st]}>{children}</Animated.View>;
}

/*
 * 맵 위에서 뛰는 '내 캐릭터' (프로토타입 rideHTML · .ride.me.tall).
 * 마이 › 꾸미기에서 저장한 모습(AvatarChar · useMyAvatar)을 그대로 올려요. 기본 모습은 노랑 · 비니 · 나비넥타이 · 깃발 · 보라 신발.
 * 몸 상자(520×332) 폭을 58px 로 정해요 — 모자 · 깃발은 몸 상자 밖으로 나와요. 눈 깜빡임도 몸 빛깔로 그 안에서 해요.
 */
const BODY_W = 58; // .ride.me.tall: 모자처럼 위로 솟는 아이템이면 58px
const BODY_H = (332 * BODY_W) / 520;

/** 정류장 앞의 내 캐릭터: 통통 뛰어올라요 + 바닥 그림자 (rideJump · rideSh 1.4초) · 가끔 공중에서 좌우로 홱 */
export function Rider() {
  const still = useStill();
  const av = useMyAvatar();
  const [beat] = useState(() => onBeat(RIDER_LEAD));
  const [flip, setFlip] = useState(false);
  // 프로토타입과 똑같이: 점프 한 번이 끝날 때마다(animationiteration) 35% 확률로,
  // 다음 점프의 0.42초(1.4초 × 0.3 · 막 뛰어올라 공중에 있을 때) 뒤에 좌우를 홱 바꿔요
  // 한 박자에 기회가 여러 번 와서 타이머가 겹칠 수 있어요 → 모두 모아 두었다가 화면을 나가면 다 지워요
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach(clearTimeout);
      all.clear();
    };
  }, []);
  const chance = useCallback(() => {
    if (Math.random() >= 0.35) return;
    const id = setTimeout(() => {
      timers.current.delete(id);
      setFlip((f) => !f);
    }, 1400 * 0.3);
    timers.current.add(id);
  }, []);
  // 프로토타입에선 캐릭터 눈꺼풀 두 개의 깜빡임(3초)도 같은 이벤트로 올라와서, 3초마다 눈마다 한 번씩 더 기회가 있어요
  useEffect(() => {
    if (still) return;
    const t = setInterval(() => {
      chance();
      chance();
    }, 3000);
    return () => clearInterval(t);
  }, [still, chance]);
  return (
    <View style={styles.origin} pointerEvents="none">
      <Animated.View style={[styles.rideSh, loop(rideSh, '1.4s', 'ease', still, beat)]} />
      <Animated.View style={[styles.ride, { transform: [{ scaleX: flip ? -1 : 1 }] }, flipEase]}>
        <Animated.View style={[styles.body, styles.bottomOrigin, loop(rideJump, '1.4s', 'linear', still, beat)]} onCSSAnimationIteration={chance}>
          <AvatarChar av={av} width={BODY_W} blink={!still} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/*
 * 정류장을 누르면 내 캐릭터가 그 정류장까지 깡충깡충 뛰어간 뒤에 열어요 (홈 상황 맵 · 홈 스터디 맵 · 사용자 요청 2026-12-04).
 * 서 있던 캐릭터(Rider)는 잠깐 숨기고, 맵 위 한 겹(layer)에 뛰는 캐릭터를 그려요 — 둘이 동시에 보이지 않게.
 * 움직임은 화면 담당 스레드(Reanimated)에서 · 열기는 착지 뒤 타이머로. 화면을 떠나면 바로 멈추고 열지 않아요.
 * 착지한 뒤엔 화면을 떠날 때까지 그 자리에 있다가(열리는 화면 뒤로) 원래 자리(앱 진도)로 돌아와요.
 */
export type HopPoint = { x: number; y: number };
/** 정류장 하나 건너 뛰는 시간 · 여러 칸이면 다 합쳐 이만큼 안에서 (칸마다 짧아져요) */
const HOP_MS = 260;
const HOPS_MAX_MS = 900;
/** 이보다 멀면 칸마다 뛰지 않고 크게 한 번에 */
const FAR_HOPS = 5;
const FAR_MS = 620;
/** 지금 선 정류장을 누르면 제자리에서 통 */
const SAME_MS = 300;
/** 뛰기 전 웅크림 · 착지 납작 */
const CROUCH_MS = 90;
const LAND_MS = 180;
/** 착지 뒤 반동: 한 번 통 튀어 올라 공중 꼭대기에 있을 때 퀘스트가 열려요 (사용자 요청 2026-12-04 · 착지하자마자 열리면 밋밋 · 두 번은 느렸어요) */
const BOUNCE = [{ up: 40, ms: 280 }] as const;
/** 착지 납작이 끝난 뒤 반동 꼭대기까지 */
const BOUNCE_MS = BOUNCE[0].ms / 2;
/** 착지 뒤 화면이 안 넘어가면(같은 화면 시트 등) 이만큼 뒤 원래 자리로 */
const HOLD_MS = 1500;
/** 착지 뒤 화면이 넘어가는 동안 그 자리에 있는 시간 */
const LEAVE_MS = 700;
/** 착지한 정류장이 부푸는 크기 (1.35배) */
const GROW = 0.35;
/** 뛰는 높이: 제자리 · 한 칸(거리에 따라 · 최대) · 크게 한 번 */
const LIFT_SAME = 26;
const LIFT_MIN = 26;
const LIFT_MAX = 48;
const LIFT_FAR = 84;

/** 맵 정류장 from → to 를 차례로 지나는 길 (둘 다 넣어요) */
export function hopPath(nodes: HopPoint[], from: number, to: number): HopPoint[] {
  const dir = to >= from ? 1 : -1;
  const out: HopPoint[] = [];
  for (let i = from; i !== to + dir; i += dir) {
    const n = nodes[i];
    if (n) out.push({ x: n.x, y: n.y });
  }
  return out;
}

type Seg = HopPoint & { h: number };

/** 길 → 뛰는 칸들 (각 점의 h = 그 점에 닿기까지 뛰는 높이) · 한 칸 시간 */
function plan(path: HopPoint[]): { pts: Seg[]; per: number } {
  const first = path[0];
  const last = path[path.length - 1];
  if (path.length < 2) return { pts: [{ ...first, h: 0 }, { ...first, h: LIFT_SAME }], per: SAME_MS };
  const hops = path.length - 1;
  if (hops > FAR_HOPS) return { pts: [{ ...first, h: 0 }, { ...last, h: LIFT_FAR }], per: FAR_MS };
  const pts = path.map((q, i) => {
    const prev = path[i - 1];
    const dist = prev ? Math.hypot(q.x - prev.x, q.y - prev.y) : 0;
    return { ...q, h: i ? Math.min(LIFT_MAX, LIFT_MIN + dist * 0.1) : 0 };
  });
  return { pts, per: Math.min(HOP_MS, HOPS_MAX_MS / hops) };
}

/**
 * 정류장으로 뛰어가기. go(길, 착지 뒤 할 일) — 뛰는 동안 또 누르면 무시해요.
 * 움직임 줄이기면 뛰지 않고 바로 열어요. flying 동안 서 있는 Rider 는 숨겨요. layer 는 맵 안(정류장 위)에 그려요.
 */
export function useRiderHop() {
  const reduced = useReducedMotion();
  const [flying, setFlying] = useState(false);
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pts = useSharedValue<Seg[]>([]);
  const p = useSharedValue(0);
  const sq = useSharedValue(0);
  /** 착지 뒤 반동 높이 (pt · 위로) */
  const bo = useSharedValue(0);

  const clear = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  /** 뛰는 캐릭터를 치우고 서 있는 캐릭터로 (원래 자리) */
  const settle = useCallback(() => {
    clear();
    cancelAnimation(p);
    cancelAnimation(sq);
    cancelAnimation(bo);
    bo.set(0);
    busy.current = false;
    setFlying(false);
  }, [clear, p, sq, bo]);
  // 화면을 떠나면(퀘스트가 열렸거나 다른 탭) 멈추고 원래 자리로 — 뛰는 중이었으면 열지 않아요
  // 화면을 떠나면(퀘스트가 열렸거나 다른 탭): 뛰는 중이었으면 바로 멈추고 열지 않아요.
  // 이미 착지해서 퀘스트가 열리는 중이면, 넘어가는 동안(LEAVE_MS) 그 자리에 있다가 원래 자리로 — 넘어가는 화면 뒤로 캐릭터가 뚝 돌아가 보이지 않게
  useFocusEffect(
    useCallback(
      () => () => {
        if (busy.current) settle();
        else {
          clear();
          timers.current.push(setTimeout(settle, LEAVE_MS));
        }
      },
      [settle, clear],
    ),
  );
  // 사라질 때는 타이머만 지워요 (위 정리보다 뒤에 돌아요)
  useEffect(() => clear, [clear]);

  const go = useCallback(
    (path: HopPoint[], onLand: () => void, { keep = false, onTouch }: { keep?: boolean; onTouch?: () => void } = {}) => {
      if (busy.current) return;
      if (reduced || path.length === 0) {
        onLand();
        return;
      }
      const { pts: seg, per } = plan(path);
      const hops = seg.length - 1;
      const air = hops * per;
      busy.current = true;
      pts.set(seg);
      p.set(0);
      sq.set(0);
      bo.set(0);
      setFlying(true);
      sfx('hop');
      // 웅크렸다 → 칸마다 포물선(시간은 고르게 · 진짜 뛰는 것처럼) → 착지하며 납작
      p.set(withDelay(CROUCH_MS, withSequence(...seg.slice(1).map((_, i) => withTiming(i + 1, { duration: per, easing: Easing.linear })))));
      sq.set(
        withSequence(
          withTiming(1, { duration: CROUCH_MS, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 70 }),
          withDelay(Math.max(0, air - 70), withTiming(0.85, { duration: 70, easing: Easing.out(Easing.quad) })),
          withTiming(0, { duration: LAND_MS - 70, easing: Easing.out(Easing.back(2)) }),
        ),
      );
      bo.set(
        withDelay(
          CROUCH_MS + air + LAND_MS,
          withSequence(
            withTiming(BOUNCE[0].up, { duration: BOUNCE[0].ms / 2, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: BOUNCE[0].ms / 2, easing: Easing.in(Easing.quad) }),
          ),
        ),
      );
      // 발이 정류장에 닿는 순간 (정류장도 같이 눌렸다 튀어요 — LandBounce)
      if (onTouch) timers.current.push(setTimeout(onTouch, CROUCH_MS + air));
      timers.current.push(
        setTimeout(() => {
          busy.current = false;
          onLand();
          // 열린 화면 뒤에서 그 자리에 있다가 화면을 떠나면 settle · 안 떠나면 잠시 뒤 원래 자리로
          if (!keep) timers.current.push(setTimeout(settle, HOLD_MS));
        }, CROUCH_MS + air + LAND_MS + BOUNCE_MS),
      );
    },
    [reduced, p, sq, bo, pts, settle],
  );

  const layer = flying ? <FlyingRider pts={pts} p={p} sq={sq} bo={bo} /> : null;
  /** 반동 높이 — 착지한 정류장이 같은 속도로 커지게 (LandBounce lift) */
  /** 마지막 점프 진행 (0 → 1 · 발이 닿을 때 1) — 가는 정류장이 같은 속도로 커지게 (LandBounce arrive) */
  const arrive = useDerivedValue(() => {
    const n = pts.value.length - 1;
    return n < 1 ? 0 : Math.min(1, Math.max(0, p.value - (n - 1)));
  });
  return { flying, go, settle, layer, arrive };
}

/** 뛰는 캐릭터 (Rider 와 같은 모습 · 같은 자리 맞춤 · 맵 위 한 겹) */
function FlyingRider({ pts, p, sq, bo }: { pts: SharedValue<Seg[]>; p: SharedValue<number>; sq: SharedValue<number>; bo: SharedValue<number> }) {
  const av = useMyAvatar();
  // 지금 칸 · 칸 안 진행(0~1) · 뛰는 높이
  const pos = useAnimatedStyle(() => {
    const a = pts.value;
    if (a.length < 2) return {};
    const n = a.length - 1;
    const t = Math.min(Math.max(p.value, 0), n);
    const i = Math.min(Math.floor(t), n - 1);
    const f = t - i;
    return { transform: [{ translateX: a[i].x + (a[i + 1].x - a[i].x) * f }, { translateY: a[i].y + (a[i + 1].y - a[i].y) * f }] };
  });
  const body = useAnimatedStyle(() => {
    const a = pts.value;
    if (a.length < 2) return {};
    const n = a.length - 1;
    const t = Math.min(Math.max(p.value, 0), n);
    const i = Math.min(Math.floor(t), n - 1);
    const f = t - i;
    const air = 4 * f * (1 - f);
    const s = sq.value;
    return { transform: [{ translateY: -a[i + 1].h * air - bo.value }, { scaleX: 1 + 0.24 * s - 0.08 * air }, { scaleY: 1 - 0.22 * s + 0.12 * air }] };
  });
  const shadow = useAnimatedStyle(() => {
    const n = pts.value.length - 1;
    if (n < 1) return {};
    const t = Math.min(Math.max(p.value, 0), n);
    const f = t - Math.min(Math.floor(t), n - 1);
    const air = 4 * f * (1 - f);
    const up = Math.min(1, bo.value / 40);
    return { opacity: 1 - 0.65 * air - 0.4 * up, transform: [{ scale: 1 - 0.5 * air - 0.3 * up + 0.2 * sq.value }] };
  });
  return (
    <Animated.View style={[styles.origin, styles.flyLayer, pos]} pointerEvents="none">
      <Animated.View style={[styles.rideSh, shadow]} />
      <View style={styles.ride}>
        <Animated.View style={[styles.body, styles.bottomOrigin, body]}>
          <AvatarChar av={av} width={BODY_W} blink={false} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

// 좌우 반전은 .38초 동안 cubic-bezier(.4,0,.2,1) 로
const flipEase = css.create({ t: { transitionProperty: 'transform', transitionDuration: '380ms', transitionTimingFunction: cubicBezier(0.4, 0, 0.2, 1) } }).t;

const styles = StyleSheet.create({
  origin: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  // 정류장(zIndex 3) · 서 있는 캐릭터보다 위
  flyLayer: { zIndex: 6 },
  bottomOrigin: { transformOrigin: 'center bottom' },
  spot: { position: 'absolute', left: -60, top: -60, width: 120, height: 120 },
  rays: { position: 'absolute', left: -66, top: -66, width: 132, height: 132 },
  // .chest-fx: 스포트라이트 112 · 빛살 124 (정류장보다 조금 작게)
  chestFx: { transform: [{ scale: 112 / 120 }] },
  floor: { position: 'absolute', left: -35, top: 44, width: 70, height: 12, borderRadius: 35, backgroundColor: 'rgba(30, 26, 43, 0.16)' },
  // 프로토타입 .ride-sh: filter blur(1.5px) — 가장자리가 흐린 그림자
  rideSh: { position: 'absolute', left: -23, top: 13, width: 46, height: 10, borderRadius: 23, backgroundColor: 'rgba(30, 26, 43, 0.28)', filter: 'blur(1.5px)' },
  ride: { position: 'absolute', left: -BODY_W / 2, top: -20, width: BODY_W, height: BODY_H },
  body: { width: BODY_W, height: BODY_H },
});
