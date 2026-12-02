import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { css } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';

import { NEWYEAR } from '@/constants/season';
import { useStill } from '@/lib/motion';

import { StarShape, Twinkle } from './christmas';
import { useDecoOnScreen } from './deco-on-screen';

/*
 * 새해 스터디 맵 장식 (1월 1일 ~ 31일 · 크리스마스 맵과 같은 종이 컷아웃 결).
 * 남색 새벽 하늘 → 반짝이는 별 · 터지는 불꽃 · 떨어지는 반짝이 종이 · 복주머니 → 아래 종이 산 너머로 떠오르는 첫 해(해맞이)는 맵 내용 뒤에,
 * 색동 삼각 깃발은 카드 맨 위 내용 앞에 깔려요.
 */

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const PW = { stroke: NEWYEAR.paper, strokeWidth: 1.6, strokeLinejoin: 'round' as const };
/** 색동 (빨강 · 노랑 · 초록 · 파랑 · 분홍 · 흰색) */
const SAEKDONG = ['#E5414B', '#FFD23F', '#3FA65A', '#5B8FE0', '#F7A9C0', '#FFFDF7'];

/* ───────── 떨어지는 모양 ───────── */

type Shape = { kind: 'confetti'; c: string } | { kind: 'streamer'; c: string } | { kind: 'pouch'; c: string } | { kind: 'star'; c: string };

// 반짝이 종이가 가장 많고, 복주머니는 가끔
const SHAPES: Shape[] = [
  { kind: 'confetti', c: '#FFD23F' },
  { kind: 'confetti', c: '#F7A9C0' },
  { kind: 'confetti', c: '#8FD3F5' },
  { kind: 'confetti', c: '#7ED6A8' },
  { kind: 'confetti', c: '#FFFDF7' },
  { kind: 'streamer', c: '#FFD23F' },
  { kind: 'streamer', c: '#F7A9C0' },
  { kind: 'streamer', c: '#8FD3F5' },
  { kind: 'pouch', c: '#E5414B' },
  { kind: 'pouch', c: '#5B8FE0' },
  { kind: 'pouch', c: '#F06AA0' },
  { kind: 'star', c: '#FFD23F' },
  { kind: 'star', c: '#FFF3C4' },
];

function PaperShape({ shape, size }: { shape: Shape; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {shape.kind === 'confetti' && <Rect x={7} y={4} width={10} height={16} rx={1.6} fill={shape.c} {...PW} />}
      {shape.kind === 'streamer' && (
        <>
          <Path d="M5 3 C13 5 3 10 11 12 C19 14 9 19 17 21" fill="none" stroke={NEWYEAR.paper} strokeWidth={5.2} strokeLinecap="round" />
          <Path d="M5 3 C13 5 3 10 11 12 C19 14 9 19 17 21" fill="none" stroke={shape.c} strokeWidth={3} strokeLinecap="round" />
        </>
      )}
      {shape.kind === 'pouch' && (
        // 복주머니: 주머니 · 금색 끈 · 매듭 · 복(福) 대신 금색 동그라미 무늬
        <>
          <Path d="M8 7.5 C3 10 3 21 12 21.5 C21 21 21 10 16 7.5 Z" fill={shape.c} {...PW} />
          <Path d="M7.2 5 L9 7.8 L15 7.8 L16.8 5 C14 6.2 10 6.2 7.2 5 Z" fill={shape.c} {...PW} />
          <Path d="M8 8.2 Q12 10 16 8.2" fill="none" stroke={NEWYEAR.gold} strokeWidth={1.8} strokeLinecap="round" />
          <Circle cx={12} cy={15} r={3.2} fill="none" stroke={NEWYEAR.gold} strokeWidth={1.6} />
          <Circle cx={12} cy={9.4} r={1.3} fill={NEWYEAR.gold} />
        </>
      )}
      {shape.kind === 'star' && <Path d="M12 1.8l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 16.9l-6 3.3 1.3-6.7-5-4.7 6.8-.8z" fill={shape.c} {...PW} />}
    </Svg>
  );
}

/* ───────── 바탕: 남색 새벽 하늘 + 별 점 ───────── */

function NewYearBackground({ width, height }: { width: number; height: number }) {
  // 웹에서는 크기를 직접 줘야 바탕이 카드 전체에 깔려요
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id="nyGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={NEWYEAR.top} />
          <Stop offset="0.55" stopColor={NEWYEAR.mid} />
          <Stop offset="1" stopColor={NEWYEAR.bottom} />
        </LinearGradient>
        <Pattern id="nyDotsBig" width={28} height={28} patternUnits="userSpaceOnUse">
          <Circle cx={14} cy={14} r={1.3} fill="#fff" fillOpacity={0.18} />
        </Pattern>
        <Pattern id="nyDotsSmall" x={7} y={10} width={14} height={14} patternUnits="userSpaceOnUse">
          <Circle cx={7} cy={7} r={1} fill="#fff" fillOpacity={0.08} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#nyGrad)" />
      <Rect width="100%" height="100%" fill="url(#nyDotsBig)" />
      <Rect width="100%" height="100%" fill="url(#nyDotsSmall)" />
    </Svg>
  );
}

/* ───────── 움직임 ───────── */

type Falling = { shape: Shape; left: number; size: number; dur: number; phase: number; spin: number; spinDelay: number };
type Burst = { x: number; y: number; size: number; c: string; dur: number; delay: number };
type Star = { x: number; y: number; size: number; dur: number; delay: number; gold: boolean };

// 반짝이 종이는 빙글빙글 뒤집히며 흔들려요
const flutterKf = css.keyframes({
  from: { transform: [{ translateX: -14 }, { rotate: '-50deg' }, { scaleX: 1 }] },
  to: { transform: [{ translateX: 14 }, { rotate: '60deg' }, { scaleX: 0.35 }] },
});

/** 위에서 아래로 떨어지며 팔랑여요 (크리스마스 FallingPiece 와 같은 CSS 애니메이션 · 처음엔 중간부터) */
function FallingPiece({ p, height }: { p: Falling; height: number }) {
  const fall = useMemo(() => css.keyframes({ from: { transform: [{ translateY: -60 }] }, to: { transform: [{ translateY: height + 60 }] } }), [height]);
  const fallAnim = {
    animationName: fall,
    animationDuration: `${Math.round(p.dur)}ms`,
    animationDelay: `-${Math.round(p.dur * p.phase)}ms`,
    animationIterationCount: 'infinite' as const,
    animationTimingFunction: 'linear' as const,
  };
  const flutter = {
    animationName: flutterKf,
    animationDuration: `${Math.round(p.spin)}ms`,
    animationDelay: `${Math.round(p.spinDelay)}ms`,
    animationIterationCount: 'infinite' as const,
    animationDirection: 'alternate' as const,
    animationTimingFunction: 'ease-in-out' as const,
  };
  return (
    <Animated.View style={[styles.piece, { left: `${p.left}%`, width: p.size, height: p.size }, fallAnim]}>
      <Animated.View style={flutter}>
        <PaperShape shape={p.shape} size={p.size} />
      </Animated.View>
    </Animated.View>
  );
}

// 불꽃: 작게 시작해 퍼지며 밝아졌다가 사라져요
const burstKf = css.keyframes({
  '0%': { opacity: 0, transform: [{ scale: 0.25 }] },
  '18%': { opacity: 1, transform: [{ scale: 0.9 }] },
  '55%': { opacity: 0.85, transform: [{ scale: 1.05 }] },
  '80%, 100%': { opacity: 0, transform: [{ scale: 1.15 }] },
});

const RAYS = 12;

function BurstShape({ size, c }: { size: number; c: string }) {
  const r0 = 3.2;
  const r1 = 10;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G stroke={c} strokeWidth={1.6} strokeLinecap="round">
        {Array.from({ length: RAYS }, (_, k) => {
          const a = (k / RAYS) * Math.PI * 2;
          const x0 = 12 + Math.cos(a) * r0;
          const y0 = 12 + Math.sin(a) * r0;
          const x1 = 12 + Math.cos(a) * r1;
          const y1 = 12 + Math.sin(a) * r1;
          return <Path key={k} d={`M${x0.toFixed(2)} ${y0.toFixed(2)} L${x1.toFixed(2)} ${y1.toFixed(2)}`} />;
        })}
      </G>
      {Array.from({ length: RAYS }, (_, k) => {
        const a = ((k + 0.5) / RAYS) * Math.PI * 2;
        return <Circle key={k} cx={12 + Math.cos(a) * 7} cy={12 + Math.sin(a) * 7} r={0.9} fill={NEWYEAR.cream} />;
      })}
    </Svg>
  );
}

/** 하늘 위쪽에서 군데군데 터지는 불꽃 (움직임 줄이기면 안 보여요) */
function Firework({ b }: { b: Burst }) {
  const anim = {
    animationName: burstKf,
    animationDuration: `${Math.round(b.dur)}ms`,
    animationDelay: `${Math.round(b.delay)}ms`,
    animationIterationCount: 'infinite' as const,
    animationTimingFunction: 'ease-out' as const,
    opacity: 0,
  };
  return (
    <Animated.View style={[{ position: 'absolute', left: `${b.x}%`, top: `${b.y}%`, width: b.size, height: b.size }, anim]}>
      <BurstShape size={b.size} c={b.c} />
    </Animated.View>
  );
}

/* ───────── 아래: 종이 산 너머 첫 해 (해맞이) ───────── */

function SunriseHills() {
  return (
    <View style={styles.hills} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 370 140" preserveAspectRatio="xMidYMax slice">
        <Defs>
          <RadialGradient id="nyGlow" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor="#FFC27A" stopOpacity={0.75} />
            <Stop offset="1" stopColor="#FFC27A" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {/* 해 빛무리 · 해 */}
        <Circle cx={185} cy={96} r={110} fill="url(#nyGlow)" />
        <Circle cx={185} cy={96} r={52} fill={NEWYEAR.sun} stroke={NEWYEAR.paper} strokeWidth={2.2} />
        <Path d="M154 82 Q185 72 216 82" fill="none" stroke="#FFD9B0" strokeWidth={3} strokeLinecap="round" opacity={0.8} />
        {/* 뒷산 · 앞산 (종이 컷아웃) */}
        <Path d="M0 92 L48 54 L86 80 L132 44 L176 86 L214 60 L256 88 L300 50 L340 76 L370 62 V140 H0 Z" fill="#4C4F95" stroke={NEWYEAR.paper} strokeWidth={2} strokeLinejoin="round" />
        <Path d="M40 60 L48 54 L56 60 M124 50 L132 44 L140 50 M292 56 L300 50 L308 56" fill="none" stroke={NEWYEAR.paper} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M0 112 Q50 92 104 106 T214 102 T300 100 T370 106 V140 H0 Z" fill="#2E3272" stroke={NEWYEAR.paper} strokeWidth={2} />
        <Path d="M0 126 Q70 114 140 124 T280 120 T370 124 V140 H0 Z" fill="#242859" />
      </Svg>
    </View>
  );
}

/* ───────── 카드에 까는 두 겹 ───────── */

const BURST_COLORS = ['#FFD23F', '#F7A9C0', '#8FD3F5', '#7ED6A8', '#FF8A4C'];

/** 맵 내용 뒤: 바탕 · 별 · 불꽃 · 떨어지는 반짝이 종이 · 해맞이 산 */
export function NewYearBackLayer() {
  // 움직임 줄이기 · 다른 화면 · 카드가 스크롤로 화면 밖이면 멈춰요
  const onScreen = useDecoOnScreen();
  const still = useStill() || !onScreen;
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [pieces] = useState<Falling[]>(() =>
    Array.from({ length: 28 }, () => {
      const dur = rnd(11000, 17000);
      return { shape: SHAPES[Math.floor(Math.random() * SHAPES.length)], left: rnd(2, 92), size: Math.round(rnd(16, 26)), dur, phase: Math.random(), spin: rnd(900, 1800), spinDelay: rnd(0, 1200) };
    }),
  );
  const [bursts] = useState<Burst[]>(() =>
    Array.from({ length: 6 }, (_, k) => ({ x: rnd(4, 80), y: rnd(3, 55), size: Math.round(rnd(40, 64)), c: BURST_COLORS[k % BURST_COLORS.length], dur: rnd(2800, 4200), delay: rnd(0, 3000) })),
  );
  const [stars] = useState<Star[]>(() =>
    Array.from({ length: 16 }, (_, k) => ({ x: rnd(3, 94), y: rnd(2, 80), size: Math.round(rnd(7, 13)), dur: rnd(1600, 3000), delay: rnd(0, 3000), gold: k % 3 === 0 })),
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e: LayoutChangeEvent) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      {width > 0 && <NewYearBackground width={width} height={height} />}
      {stars.map((s, k) => (
        <Twinkle key={k} dur={s.dur} delay={s.delay} low={0.25} still={still} style={{ position: 'absolute', left: `${s.x}%`, top: `${s.y}%` }}>
          <StarShape size={s.size} color={s.gold ? NEWYEAR.gold : '#FFF3C4'} />
        </Twinkle>
      ))}
      <SunriseHills />
      {/* 움직임 줄이기를 켠 사람에게는 불꽃 · 떨어지는 장식을 안 보여 줘요 */}
      {!still && bursts.map((b, k) => <Firework key={k} b={b} />)}
      {height > 0 && !still && pieces.map((p, k) => <FallingPiece key={k} p={p} height={height} />)}
    </View>
  );
}

const FLAGS = 12;
const FLAG_W = 18;
const FLAG_H = 22;
const BUNTING_H = 40;

// 깃발이 바람에 살랑 (줄에 매달린 위쪽 가운데를 축으로)
const swingKf = css.keyframes({ from: { transform: [{ rotate: '-7deg' }] }, to: { transform: [{ rotate: '7deg' }] } });

/** 카드 맨 위 색동 삼각 깃발 (살랑여요) */
export function NewYearBunting() {
  // 움직임 줄이기 · 다른 화면 · 카드가 스크롤로 화면 밖이면 멈춰요
  const onScreen = useDecoOnScreen();
  const still = useStill() || !onScreen;
  const [width, setWidth] = useState(0);
  const sx = width / 100;
  const sy = BUNTING_H / 30;
  let cord = 'M0 4';
  for (let k = 0; k < FLAGS; k++) {
    const x1 = ((k + 1) * 100) / FLAGS;
    const xm = ((k + 0.5) * 100) / FLAGS;
    cord += ` Q${xm.toFixed(2)} 14 ${x1.toFixed(2)} 4`;
  }
  return (
    <View style={styles.bunting} pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <>
          <Svg width={width} height={BUNTING_H} viewBox="0 0 100 30" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
            <Path d={cord} fill="none" stroke={NEWYEAR.cream} strokeWidth={1.1} vectorEffect="non-scaling-stroke" />
          </Svg>
          {Array.from({ length: FLAGS }, (_, k) => {
            const fx = ((k + 0.5) * 100) / FLAGS;
            const swing = still
              ? null
              : {
                  animationName: swingKf,
                  animationDuration: '1800ms',
                  animationDelay: `${(k * 230) % 1800}ms`,
                  animationIterationCount: 'infinite' as const,
                  animationDirection: 'alternate' as const,
                  animationTimingFunction: 'ease-in-out' as const,
                };
            return (
              <Animated.View
                key={k}
                style={[{ position: 'absolute', left: fx * sx - FLAG_W / 2, top: 8.5 * sy, width: FLAG_W, height: FLAG_H, transformOrigin: '50% 0%' }, swing]}>
                <Svg width={FLAG_W} height={FLAG_H} viewBox={`0 0 ${FLAG_W} ${FLAG_H}`}>
                  <Path d={`M1 1 H${FLAG_W - 1} L${FLAG_W / 2} ${FLAG_H - 1} Z`} fill={SAEKDONG[k % SAEKDONG.length]} stroke={NEWYEAR.paper} strokeWidth={1.2} strokeLinejoin="round" />
                </Svg>
              </Animated.View>
            );
          })}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', top: 0 },
  hills: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 140 },
  bunting: { position: 'absolute', left: 0, right: 0, top: -4, height: BUNTING_H },
});
