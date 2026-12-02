/**
 * 시작하기 전환 (시안 A · design/start-transition-mock.mp4).
 * 단계 팝업에서 시작 버튼을 누르면:
 *   팔로가 콩 뛰고 · 버튼에서 반짝이가 팡 · 노란 버튼이 화면 가득 커져요 (팝업 창 안에서)
 *   → 다 덮으면 앱 맨 위 노란 막(StartCurtainHost)으로 넘겨주고 다음 화면으로 이동
 *   → 다음 화면이 다 들어오면 노란 막이 스르르 걷혀요.
 * 동작 줄이기가 켜져 있으면 아무 효과 없이 바로 넘어가요.
 * 팔로 이미지는 키우지 않아요 (콩 뛸 때도 원래 크기) — 흐려질 일이 없어요.
 */
import { usePathname } from 'expo-router';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Colors } from '@/constants/theme';
import { haptic } from '@/lib/feedback';
import { skipNextTransition } from '@/lib/transitions';

/** 누른 뒤 노란색이 화면을 다 덮을 때까지 (ms) */
const DUR = 640;
/** 각 효과가 DUR 안에서 움직이는 구간 (ms)
 *  팔로: 콩 뛰어올랐다가(UP) → 버튼 위로 툭 떨어지고(FALL) → 닿는 순간 찌그러짐(LAND)
 *  노란색 · 반짝이: 팔로가 버튼에 닿는 순간(LAND 시작) 빠르게 확 */
const UP = [0, 200] as const;
const FALL = [200, 380] as const;
const LAND = [380, 470] as const;
const SPARK = [380, 640] as const;
const GROW = [380, 600] as const;
const FADE = [540, 620] as const;
/** 팔로가 얼마나 높이 뛰는지 · 버튼 윗변에 발이 얼마나 걸치는지 (pt) */
const JUMP = 34;
const LAND_INTO = 8;
/** 노란 막: 다음 화면이 그려지자마자 빠르게 걷혀요 (넘김 효과는 꺼 둬서 기다릴 게 없어요 — lib/transitions skipNextTransition).
 *  화면이 안 바뀌면(오류 등) 이 시간이 지나면 그냥 걷어요. */
const CURTAIN_HOLD = 0;
const CURTAIN_FADE = 50;
const CURTAIN_MAX = 600;
/** 시작 버튼 빛 스윽: 팝업이 뜬 뒤 기다림 · 지나가는 시간 (시안 0.25초 → 0.9초) */
const SHINE_DELAY = 250;
const SHINE_DUR = 650;
/** 넘어간 뒤 효과를 처음 상태로 되돌리는 때 — 팝업 창이 닫힌 다음 */
const RESET_AFTER = 500;

type Rect = { x: number; y: number; w: number; h: number };

const seg = (ms: number, [a, b]: readonly [number, number]) => {
  'worklet';
  return Math.min(1, Math.max(0, (ms - a) / (b - a)));
};
const easeOut = (x: number) => {
  'worklet';
  return 1 - (1 - x) ** 3;
};

/* ---------- 앱 맨 위 노란 막 ---------- */

const curtainListeners = new Set<(show: boolean) => void>();
let liftCurtain = () => {};
const setCurtain = (show: boolean) => {
  curtainListeners.forEach((l) => l(show));
};

/** 원이 퍼지는 시간 (ms) · 다 덮은 뒤 넘어가요 */
const IRIS_MS = 420;
let irisFrom: (x: number, y: number, go: () => void) => void = (_x, _y, go) => go();

/**
 * 화면의 한 점(x, y · 창 기준)에서 노란 원이 화면 가득 퍼진 뒤 go — 다음 화면이 그려지면 노란 막이 걷혀요.
 * 다음 퀘스트 점프: 팔로로가 착지한 정류장 안으로 들어가는 느낌 (시작하기 버튼과 같은 노란 막 · 2026-12-03).
 * 움직임 줄이기면 바로 go.
 */
export const curtainFrom = (x: number, y: number, go: () => void) => irisFrom(x, y, go);

/**
 * 루트 레이아웃 Stack 바로 위에 하나 둬요. 팝업이 닫힌 뒤에도 노란 화면이 이어지게 해요.
 * 화면 주소가 바뀌면(= 다음 화면이 그려졌으면) 한 장면 뒤에 바로 걷혀요.
 */
export function StartCurtainHost() {
  const o = useSharedValue(0);
  const still = useReducedMotion();
  const { width: W, height: H } = useWindowDimensions();
  /** 퍼지는 원: 가운데 · 반지름 (0 = 없음) */
  const ix = useSharedValue(0);
  const iy = useSharedValue(0);
  const ir = useSharedValue(0);
  const pathname = usePathname();
  const waiting = useRef(false);
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const lift = () => {
      waiting.current = false;
      if (fallback.current) clearTimeout(fallback.current);
      o.set(withDelay(CURTAIN_HOLD, withTiming(0, { duration: CURTAIN_FADE, easing: Easing.out(Easing.quad) })));
    };
    const l = (show: boolean) => {
      if (!show) {
        waiting.current = false;
        if (fallback.current) clearTimeout(fallback.current);
        o.set(0);
        return;
      }
      o.set(1);
      waiting.current = true;
      fallback.current = setTimeout(lift, CURTAIN_MAX);
    };
    curtainListeners.add(l);
    liftCurtain = lift;
    irisFrom = (x, y, go) => {
      if (still) {
        go();
        return;
      }
      haptic('tap');
      // 가장 먼 모서리까지 덮는 반지름
      const R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 8;
      ix.set(x);
      iy.set(y);
      ir.set(0);
      ir.set(
        withTiming(R, { duration: IRIS_MS, easing: Easing.in(Easing.quad) }, (done) => {
          if (done) scheduleOnRN(cover, go);
        }),
      );
    };
    const cover = (go: () => void) => {
      l(true);
      ir.set(0);
      skipNextTransition();
      go();
    };
    return () => {
      curtainListeners.delete(l);
      if (fallback.current) clearTimeout(fallback.current);
      irisFrom = (_x, _y, go) => go();
    };
  }, [o, still, W, H, ix, iy, ir]);

  // 다음 화면으로 바뀌었어요 → 바로 걷어요
  useEffect(() => {
    if (!waiting.current) return;
    liftCurtain();
  }, [pathname]);

  const style = useAnimatedStyle(() => ({ opacity: o.get(), display: o.get() > 0 ? 'flex' : 'none' }));
  const iris = useAnimatedStyle(() => {
    const r = ir.get();
    return { display: r > 0 ? 'flex' : 'none', left: ix.get() - r, top: iy.get() - r, width: r * 2, height: r * 2, borderRadius: r };
  });
  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.iris, iris]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.curtain, style]} />
    </>
  );
}

/* ---------- 팝업 안 효과 ---------- */

/**
 * 단계 팝업에서 써요.
 * - start(버튼 감싼 View ref, 넘어가기, 팔로 감싼 View ref): 효과를 틀고, 노란색이 다 덮으면 넘어가기를 불러요.
 *   넘어가기가 false 를 돌려주면(화면 이동 없음 · 안내만) 노란 막을 바로 걷어요.
 * - layer: 팝업 창 맨 끝에 그려요 (반짝이 · 커지는 노란 버튼)
 * - cardStyle: 팝업 카드 바깥에 (끝날 때 살짝 커지며 사라짐)
 * - charStyle: 팝업 위 팔로 이미지를 감싼 Animated.View 에 (콩 뛰었다가 버튼 위로 툭)
 */
export function useStartBurst() {
  const still = useReducedMotion();
  const t = useSharedValue(0);
  const drop = useSharedValue(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const busy = useRef(false);

  const start = (target: RefObject<ViewInstance | null>, go: () => boolean | void, charRef?: RefObject<ViewInstance | null>) => {
    if (busy.current) return;
    haptic('tap');
    const node = target.current;
    if (still || !node) {
      go();
      return;
    }
    busy.current = true;
    const finish = () => {
      setCurtain(true);
      skipNextTransition();
      // 노란 막이 한 번 그려진 다음 팝업을 닫고 넘어가요 (사이에 뒤 화면이 비치지 않게)
      requestAnimationFrame(() => {
        if (go() === false) {
          setCurtain(false);
          skipNextTransition(0);
        }
        // 팝업이 다 닫힌 다음에 처음 상태로 (바로 되돌리면 닫히기 전 팝업이 노란 화면 위로 잠깐 다시 보여요)
        setTimeout(() => {
          busy.current = false;
          setRect(null);
          t.set(0);
        }, RESET_AFTER);
      });
    };
    const play = () =>
      t.set(
        withTiming(DUR, { duration: DUR, easing: Easing.linear }, (done) => {
          if (done) scheduleOnRN(finish);
        }),
      );
    node.measureInWindow((x, y, w, h) => {
      setRect({ x, y, w, h });
      t.set(0);
      const char = charRef?.current;
      if (!char) {
        drop.set(0);
        play();
        return;
      }
      // 팔로 발끝 → 버튼 윗변까지 거리
      char.measureInWindow((_cx, cy, _cw, ch) => {
        drop.set(Math.max(0, y - (cy + ch) + LAND_INTO));
        play();
      });
    });
  };

  const cardStyle = useAnimatedStyle(() => {
    const g = easeOut(seg(t.get(), GROW));
    return { opacity: 1 - seg(t.get(), FADE), transform: [{ scale: 1 + 0.06 * g }] };
  });
  const charStyle = useAnimatedStyle(() => {
    const ms = t.get();
    const up = seg(ms, UP);
    const fall = seg(ms, FALL);
    const land = seg(ms, LAND);
    // 뛰어오름(점점 느려짐) → 떨어짐(점점 빨라짐, 버튼 윗변까지)
    const y = fall > 0 ? -JUMP + (drop.get() + JUMP) * fall * fall : -JUMP * easeOut(up);
    // 처음엔 살짝 움츠렸다 쭉 · 떨어질 땐 길쭉 · 닿으면 납작했다 돌아옴
    const sq = land > 0 ? 1 - 0.2 * Math.sin(Math.PI * land) : fall > 0 ? 1 + 0.08 * fall : up > 0 ? (up < 0.3 ? 0.88 + 0.4 * up : 1) : 1;
    return { zIndex: 10, transformOrigin: '50% 100%', transform: [{ translateY: y }, { scaleX: 2 - sq }, { scaleY: sq }] };
  });

  const layer = rect ? <BurstLayer t={t} rect={rect} /> : null;
  return { start, layer, cardStyle, charStyle };
}

/**
 * 팝업이 뜨고 0.25초 뒤 시작 버튼 위로 빛이 한 번 스윽 (시안 ① · 듀오링고 '시작 +30XP' 버튼).
 * 버튼을 감싼 View 안 맨 끝에 둬요. 버튼 앞면 = 높이 60 · 테두리 2 · 알약 모양.
 * right: 버튼 오른쪽 그림자 자리(감싼 View 너비에 들어간 만큼)
 */
export function StartShine({ right = 4 }: { right?: number }) {
  const still = useReducedMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (still || !w) return;
    x.set(0);
    x.set(withDelay(SHINE_DELAY, withTiming(1, { duration: SHINE_DUR, easing: Easing.inOut(Easing.quad) })));
  }, [still, w, x]);
  const bar = useAnimatedStyle(() => ({ opacity: x.get() > 0 && x.get() < 1 ? 1 : 0, transform: [{ translateX: -60 + x.get() * (w + 120) }, { skewX: '-20deg' }] }));
  if (still) return null;
  return (
    <View pointerEvents="none" style={[styles.shineClip, { right: right + 2 }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.shineBar, bar]} />
    </View>
  );
}

/** 반짝이 10개: 버튼 가운데에서 위쪽 부채꼴로 */
const SPARKS = Array.from({ length: 10 }, (_, i) => ({
  angle: ((-90 + (i - 4.5) * 34) * Math.PI) / 180,
  dist: 90 + (i % 3) * 28,
  rot: (i * 47) % 360,
  fill: i % 2 ? Colors.white : i % 3 === 0 ? Colors.purple : Colors.yellow,
}));
const STAR = 'M0-11C1.5-3 3-1.5 11 0 3 1.5 1.5 3 0 11-1.5 3-3 1.5-11 0-3-1.5-1.5-3 0-11Z';

function BurstLayer({ t, rect }: { t: SharedValue<number>; rect: Rect }) {
  const { width: W, height: H } = useWindowDimensions();
  const grow = useAnimatedStyle(() => {
    // 팔로가 닿자마자 확 — 처음이 가장 빠르고 끝에서 부드럽게
    const g = easeOut(seg(t.get(), GROW));
    // 테두리가 화면 밖으로 나가도록 6pt 넉넉히
    return {
      opacity: g > 0 ? 1 : 0,
      left: rect.x * (1 - g) - 6 * g,
      top: rect.y * (1 - g) - 6 * g,
      width: rect.w + (W + 12 - rect.w) * g,
      height: rect.h + (H + 12 - rect.h) * g,
      borderRadius: (rect.h / 2) * (1 - g),
    };
  });
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.grow, grow]} />
      {SPARKS.map((s, i) => (
        <Spark key={i} t={t} cx={cx} cy={cy} {...s} />
      ))}
    </View>
  );
}

function Spark({ t, cx, cy, angle, dist, rot, fill }: { t: SharedValue<number>; cx: number; cy: number; angle: number; dist: number; rot: number; fill: string }) {
  const style = useAnimatedStyle(() => {
    const p = seg(t.get(), SPARK);
    const e = easeOut(p);
    const life = p > 0 && p < 1 ? (p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3) : 0;
    return {
      opacity: life,
      transform: [
        { translateX: cx - 11 + Math.cos(angle) * dist * e },
        { translateY: cy - 11 + Math.sin(angle) * dist * e + 20 * p * p },
        { rotate: `${rot + p * 120}deg` },
        { scale: 0.4 + 0.8 * Math.sin(Math.PI * Math.min(1, p * 1.3)) },
      ],
    };
  });
  return (
    <Animated.View style={[styles.spark, style]}>
      <Svg width={22} height={22} viewBox="-12 -12 24 24">
        <Path d={STAR} fill={fill} stroke={Colors.ink} strokeWidth={2} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  curtain: { backgroundColor: Colors.yellow },
  iris: { position: 'absolute', backgroundColor: Colors.yellow, borderWidth: 2.5, borderColor: Colors.ink },
  grow: { position: 'absolute', backgroundColor: Colors.yellow, borderWidth: 2.5, borderColor: Colors.ink },
  spark: { position: 'absolute', left: 0, top: 0, width: 22, height: 22 },
  shineClip: { position: 'absolute', left: 2, top: 2, height: 56, borderRadius: 28, overflow: 'hidden' },
  shineBar: { position: 'absolute', left: 0, top: -10, bottom: -10, width: 34, backgroundColor: 'rgba(255,255,255,0.75)' },
});
