import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { css, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { NEWYEAR, zodiacOf } from '@/constants/season';
import { useStill } from '@/lib/motion';

import { StarShape } from './christmas';
import { useDecoOnScreen } from './deco-on-screen';

/*
 * 새해 스터디 맵 장식 (1월 1일 ~ 31일) — 밝은 파티 (시안 A 파티 컨페티 + D 팝 불꽃놀이, 사용자 결정 2026-12-02).
 * 크림 → 분홍 바탕 · 금빛 반짝이 · 알록달록 불꽃 · 아래에서 떠오르는 풍선 · 쏟아지는 색종이와 리본 →
 * 아래 분홍 언덕 위 연도 숫자 풍선 · 고깔모자 · 선물상자는 맵 내용 뒤에 깔려요.
 * 맨 위 'HAPPY NEW YEAR' 글자 깃발은 그대로 걸려 있고, 'HAPPY' · 'NEW' · 'YEAR' 단어 오너먼트가 고리에 매달린 채 살랑이며 떨어져요 (움직임 줄이기면 제자리에).
 * 다른 그림처럼 진한 테두리 선 — 밝은 바탕에서도 또렷하게.
 * 움직이는 건 수를 줄였어요: 색종이 6 · 단어 오너먼트 3 · 풍선 2 · 양. 반짝이 · 불꽃 2 · 글자 깃발은 멈춘 그림이에요 (불꽃은 터지지 않고 걸려 있어요 · 사용자 2026-12-08).
 * 홈에 끝없는 움직임이 100개쯤 돌아서 안드로이드에서 앱 전체가 느렸어요 (크리스마스 맵과 같은 기준 · 사용자 결정 2026-12-08).
 * 다른 화면 · 카드가 스크롤로 화면 밖이면 그 자리에서 멈춰요 (지웠다 다시 만들지 않아요). 움직임 줄이기면 떨어지는 것 대신 제자리 단어.
 */

/** 떨어지거나 떠오르는 것 수 (2026-12-08 줄임: 색종이 20 → 6 · 단어 6 → 3 · 풍선 6 → 2) · 불꽃 6 → 2 (멈춘 그림) */
const BITS_N = 6;
const WORDS_N = 3;
const BALLOONS_N = 2;
const BURSTS_N = 2;
/** 반짝이 · 깃발 끝 별 밝기 (반짝임 없이) */
const SPARK_OPACITY = 0.8;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const INK = { stroke: NEWYEAR.ink, strokeWidth: 1.3, strokeLinejoin: 'round' as const };
const PARTY = [NEWYEAR.red, NEWYEAR.orange, NEWYEAR.green, NEWYEAR.blue, NEWYEAR.purple];

/* ───────── 떨어지는 색종이 · 리본 ───────── */

type Bit = { kind: 'confetti'; c: string } | { kind: 'dot'; c: string } | { kind: 'streamer'; c: string } | { kind: 'star'; c: string };

const BITS: Bit[] = [
  ...PARTY.map((c) => ({ kind: 'confetti' as const, c })),
  ...PARTY.map((c) => ({ kind: 'dot' as const, c })),
  { kind: 'streamer', c: NEWYEAR.purple },
  { kind: 'streamer', c: NEWYEAR.blue },
  { kind: 'streamer', c: NEWYEAR.orange },
  { kind: 'star', c: NEWYEAR.gold },
];

function BitShape({ bit, size }: { bit: Bit; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {bit.kind === 'confetti' && <Rect x={8} y={4} width={8} height={16} rx={1.4} fill={bit.c} {...INK} />}
      {bit.kind === 'dot' && <Circle cx={12} cy={12} r={5.5} fill={bit.c} {...INK} />}
      {bit.kind === 'streamer' && (
        <>
          <Path d="M5 3 C13 5 3 10 11 12 C19 14 9 19 17 21" fill="none" stroke={NEWYEAR.ink} strokeWidth={5} strokeLinecap="round" />
          <Path d="M5 3 C13 5 3 10 11 12 C19 14 9 19 17 21" fill="none" stroke={bit.c} strokeWidth={2.6} strokeLinecap="round" />
        </>
      )}
      {bit.kind === 'star' && <Path d="M12 1.8l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 16.9l-6 3.3 1.3-6.7-5-4.7 6.8-.8z" fill={bit.c} {...INK} />}
    </Svg>
  );
}

/* ───────── 바탕: 노을 하늘 (라벤더 → 장밋빛 → 금빛) ───────── */

function PartyBackground({ width, height }: { width: number; height: number }) {
  // 웹에서는 크기를 직접 줘야 바탕이 카드 전체에 깔려요. 크기가 바뀌면 새로 그려요 — 폰은 무늬를 처음 크기로 기억해서 아래쪽이 빠졌어요 (크리스마스와 같은 고침 · 2026-12-03)
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id="nyGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={NEWYEAR.top} />
          <Stop offset="0.5" stopColor={NEWYEAR.mid} />
          <Stop offset="1" stopColor={NEWYEAR.bottom} />
        </LinearGradient>
        {/* 바탕 위 흰 물방울 점 */}
        <Pattern id="nyDots" width={24} height={24} patternUnits="userSpaceOnUse">
          <Circle cx={6} cy={6} r={2} fill="#FFFFFF" fillOpacity={0.55} />
          <Circle cx={18} cy={18} r={2} fill="#FFFFFF" fillOpacity={0.55} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#nyGrad)" />
      <Rect width="100%" height="100%" fill="url(#nyDots)" />
    </Svg>
  );
}

/* ───────── 움직임 ───────── */

type Falling = { bit: Bit; left: number; size: number; dur: number; phase: number; spin: number; spinDelay: number };
type Balloon = { c: string; left: number; size: number; dur: number; phase: number; sway: number };
type Burst = { x: number; y: number; size: number; c: string; c2: string };
type Spark = { x: number; y: number; size: number };

// 색종이는 빙글빙글 뒤집히며 흔들려요
const flutterKf = css.keyframes({
  from: { transform: [{ translateX: -12 }, { rotate: '-50deg' }, { scaleX: 1 }] },
  to: { transform: [{ translateX: 12 }, { rotate: '60deg' }, { scaleX: 0.35 }] },
});
// 풍선은 좌우로 살짝 기울며 떠올라요
const balloonSwayKf = css.keyframes({ from: { transform: [{ rotate: '-8deg' }] }, to: { transform: [{ rotate: '8deg' }] } });

const loop = (name: unknown, ms: number, delay = 0, alternate = false, ease: 'linear' | 'ease-in-out' | 'ease-out' = 'linear', paused = false) => ({
  animationName: name as ReturnType<typeof css.keyframes>,
  animationDuration: `${Math.round(ms)}ms`,
  animationDelay: `${Math.round(delay)}ms`,
  animationIterationCount: 'infinite' as const,
  animationTimingFunction: ease,
  animationPlayState: paused ? ('paused' as const) : ('running' as const),
  ...(alternate ? { animationDirection: 'alternate' as const } : null),
});

/** 위에서 아래로 떨어지며 팔랑여요 (CSS 애니메이션 · 처음엔 음수 delay 로 중간부터) */
function FallingBit({ p, height, paused }: { p: Falling; height: number; paused: boolean }) {
  const fall = useMemo(() => css.keyframes({ from: { transform: [{ translateY: -60 }] }, to: { transform: [{ translateY: height + 60 }] } }), [height]);
  return (
    <Animated.View style={[styles.piece, { left: `${p.left}%`, width: p.size, height: p.size }, loop(fall, p.dur, -p.dur * p.phase, false, 'linear', paused)]}>
      <Animated.View style={loop(flutterKf, p.spin, p.spinDelay, true, 'ease-in-out', paused)}>
        <BitShape bit={p.bit} size={p.size} />
      </Animated.View>
    </Animated.View>
  );
}

function BalloonShape({ c, size }: { c: string; size: number }) {
  const h = size * 1.9;
  return (
    <Svg width={size} height={h} viewBox="0 0 24 46">
      <Path d="M12 25 Q8 31 13 36 Q17 41 11 45" fill="none" stroke={NEWYEAR.ink} strokeWidth={1.1} />
      <Ellipse cx={12} cy={12} rx={10} ry={11.5} fill={c} {...INK} />
      <Path d="M10 23.2 L14 23.2 L12 26.4 Z" fill={c} {...INK} />
      <Ellipse cx={8.4} cy={8} rx={2.2} ry={3.2} fill="#fff" opacity={0.6} />
    </Svg>
  );
}

/** 아래에서 위로 둥실 떠올라요 */
function RisingBalloon({ b, height, paused }: { b: Balloon; height: number; paused: boolean }) {
  const rise = useMemo(() => css.keyframes({ from: { transform: [{ translateY: height + 20 }] }, to: { transform: [{ translateY: -b.size * 2.2 }] } }), [height, b.size]);
  return (
    <Animated.View style={[styles.piece, { left: `${b.left}%` }, loop(rise, b.dur, -b.dur * b.phase, false, 'linear', paused)]}>
      <Animated.View style={[{ transformOrigin: '50% 100%' }, loop(balloonSwayKf, b.sway, 0, true, 'ease-in-out', paused)]}>
        <BalloonShape c={b.c} size={b.size} />
      </Animated.View>
    </Animated.View>
  );
}

/** 불꽃 밝기 — 맵 글자 뒤에서도 읽히게 조금 비쳐요 (예전 터질 때 가장 밝던 값) */
const BURST_OPACITY = 0.75;
const RAYS = 12;

/** 두 겹 불꽃: 바깥 긴 줄 · 짧은 줄이 번갈아 (c) + 안쪽 점 고리 (c2) + 가운데 반짝 */
function BurstShape({ size, c, c2 }: { size: number; c: string; c2: string }) {
  const at = (a: number, r: number) => `${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G stroke={c} strokeWidth={1.8} strokeLinecap="round">
        {Array.from({ length: RAYS }, (_, k) => {
          const a = (k / RAYS) * Math.PI * 2;
          return <Path key={k} d={`M${at(a, 4.6)} L${at(a, k % 2 ? 8.4 : 10.6)}`} />;
        })}
      </G>
      {Array.from({ length: RAYS }, (_, k) => {
        const a = ((k + 0.5) / RAYS) * Math.PI * 2;
        return <Circle key={k} cx={12 + Math.cos(a) * 3.2} cy={12 + Math.sin(a) * 3.2} r={0.85} fill={c2} />;
      })}
      <Path d="M12 9.6 L12.7 11.3 L14.4 12 L12.7 12.7 L12 14.4 L11.3 12.7 L9.6 12 L11.3 11.3 Z" fill={NEWYEAR.gold} />
    </Svg>
  );
}

/** 걸려 있는 불꽃 (터지지 않아요 — 사용자 2026-12-08 '얘는 안떨어져도돼') */
function Firework({ b }: { b: Burst }) {
  return (
    <View style={{ position: 'absolute', left: `${b.x}%`, top: `${b.y}%`, width: b.size, height: b.size, opacity: BURST_OPACITY }}>
      <BurstShape size={b.size} c={b.c} c2={b.c2} />
    </View>
  );
}

/* ───────── 그해 띠 동물 (2027 정미년 = 붉은 양) ───────── */

// 양이 가끔 통 뛰어요
const hopKf = css.keyframes({
  '0%, 70%, 100%': { transform: [{ translateY: 0 }] },
  '78%': { transform: [{ translateY: -7 }] },
  '86%': { transform: [{ translateY: 0 }] },
  '91%': { transform: [{ translateY: -3 }] },
});

const SHEEP_FACE = '#4A4060';

/** 빨간 고깔모자 · 빨간 목도리를 한 복슬복슬 붉은 양 (붉은 양의 해) — 종이 컷아웃 · 진한 테두리 */
function Sheep({ size }: { size: number }) {
  return (
    <Svg width={size} height={size * (60 / 72)} viewBox="0 0 72 60">
      {/* 다리 */}
      <G fill={SHEEP_FACE} {...INK}>
        <Rect x={27} y={44} width={5} height={11} rx={2} />
        <Rect x={36} y={45} width={5} height={10} rx={2} />
        <Rect x={47} y={44} width={5} height={11} rx={2} />
        <Rect x={55} y={43} width={5} height={11} rx={2} />
      </G>
      {/* 복슬복슬 몸 */}
      <Path
        d="M24 38 a7 7 0 0 1 3 -12 a8 8 0 0 1 12 -6 a8 8 0 0 1 13 0 a8 8 0 0 1 11 6 a7 7 0 0 1 2 12 a7 7 0 0 1 -9 7 a8 8 0 0 1 -12 1 a8 8 0 0 1 -12 -1 a7 7 0 0 1 -8 -7 Z"
        fill={NEWYEAR.wool}
        {...INK}
        strokeWidth={1.6}
      />
      <Path d="M36 30 a3 3 0 0 1 5 -1 M48 33 a3 3 0 0 1 5 -1 M42 39 a3 3 0 0 1 5 -1" fill="none" stroke={NEWYEAR.woolCurl} strokeWidth={1.4} strokeLinecap="round" />
      {/* 귀 · 얼굴 */}
      <Ellipse cx={8} cy={30} rx={5} ry={2.6} fill={SHEEP_FACE} {...INK} transform="rotate(-25 8 30)" />
      <Ellipse cx={28} cy={28} rx={5} ry={2.6} fill={SHEEP_FACE} {...INK} transform="rotate(25 28 28)" />
      <Ellipse cx={18} cy={33} rx={9} ry={10} fill={SHEEP_FACE} {...INK} strokeWidth={1.6} />
      {/* 머리 위 털 뭉치 */}
      <Path d="M11 25 a4 4 0 0 1 5 -4 a4 4 0 0 1 7 1 a4 4 0 0 1 2 5 Z" fill={NEWYEAR.wool} {...INK} />
      {/* 눈 · 볼 · 입 */}
      <Circle cx={14.5} cy={32} r={2} fill="#fff" />
      <Circle cx={21.5} cy={32} r={2} fill="#fff" />
      <Circle cx={15} cy={32.4} r={1} fill={NEWYEAR.ink} />
      <Circle cx={22} cy={32.4} r={1} fill={NEWYEAR.ink} />
      <Circle cx={12.5} cy={36.5} r={1.8} fill="#F7A9C0" />
      <Circle cx={23.5} cy={36.5} r={1.8} fill="#F7A9C0" />
      <Path d="M16.4 37.6 Q18 39 19.6 37.6" fill="none" stroke="#fff" strokeWidth={1.1} strokeLinecap="round" />
      {/* 빨간 목도리 */}
      <Path d="M12 41.5 Q18 45 25 41 L26 44.5 Q18 48.5 11.5 45 Z" fill={NEWYEAR.red} {...INK} />
      <Path d="M22 44 L25 52 L28.5 50 L25.6 43 Z" fill={NEWYEAR.red} {...INK} />
      {/* 빨간 고깔모자 */}
      <Path d="M12 23 L24 21.5 L16 4 Z" fill={NEWYEAR.red} {...INK} strokeWidth={1.6} />
      <Path d="M14.2 16 L20.4 15.2 M13.2 19.8 L22.4 18.7" stroke={NEWYEAR.paper} strokeWidth={2} />
      <Circle cx={16} cy={4} r={3} fill={NEWYEAR.gold} {...INK} />
    </Svg>
  );
}

/* ───────── 아래: 눈 덮인 언덕 · 연도 숫자 풍선 · 고깔모자 · 선물상자 ───────── */

/** 숫자 풍선 하나 (연도 네 자리) — 글자에 진한 테두리 */
function DigitBalloon({ d, c, lift }: { d: string; c: string; lift: number }) {
  return (
    <View style={[styles.digit, { marginBottom: lift }]}>
      <PText style={[styles.digitText, { color: c, textShadowColor: NEWYEAR.ink }]}>{d}</PText>
      <View style={styles.digitString} />
    </View>
  );
}

function PartyHill({ still, paused }: { still: boolean; paused: boolean }) {
  // 1월이면 그해, 그 전(12월에 미리 보기)이면 다가오는 해
  const now = new Date();
  const year = String(now.getMonth() === 0 ? now.getFullYear() : now.getFullYear() + 1);
  return (
    <View style={styles.hill} pointerEvents="none">
      {/* 언덕은 카드 폭에 맞춰 늘리고, 모자 · 선물은 따로 그려 카드 테두리 안쪽에 둬요 (좁은 폰에서 잘리지 않게) */}
      <Svg width="100%" height="100%" viewBox="0 0 370 120" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Path d="M0 86 Q60 72 130 84 T260 80 T370 84 V120 H0 Z" fill={NEWYEAR.hill} stroke={NEWYEAR.ink} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <Path d="M0 104 Q90 96 185 103 T370 101 V120 H0 Z" fill={NEWYEAR.snowShade} />
      </Svg>
      {/* 고깔모자 (왼쪽 끝) · 선물상자 (오른쪽 끝) — 작게 · 바닥 가까이 (보상 상자 이름을 가리지 않게) */}
      <Svg width={24} height={36} viewBox="4 50 24 36" style={styles.hat}>
        <Path d="M6 84 L16 58 L26 84 Z" fill={NEWYEAR.blue} {...INK} strokeWidth={1.6} />
        <Path d="M10 74 L22 74" stroke={NEWYEAR.paper} strokeWidth={2.6} />
        <Circle cx={16} cy={56} r={3.4} fill={NEWYEAR.gold} {...INK} />
      </Svg>
      <Svg width={34} height={32} viewBox="335 54 34 32" style={styles.gift}>
        <Rect x={340} y={68} width={24} height={17} rx={2} fill={NEWYEAR.red} {...INK} strokeWidth={1.6} />
        <Rect x={337} y={63} width={30} height={7} rx={1.6} fill={NEWYEAR.red} {...INK} strokeWidth={1.6} />
        <Path d="M352 63 V85" stroke={NEWYEAR.gold} strokeWidth={3} />
        <Path d="M352 63 C347 56 341 59 346 63 Z M352 63 C357 56 363 59 358 63 Z" fill={NEWYEAR.gold} {...INK} />
      </Svg>
      <View style={styles.digits}>
        {year.split('').map((d, k) => (
          <DigitBalloon key={k} d={d} c={PARTY[k % PARTY.length]} lift={k % 2 ? 6 : 0} />
        ))}
      </View>
      {/* 그해 띠 동물 — 지금은 양(2027 정미년)만 그려 뒀어요. 다른 해는 숫자 풍선만 */}
      {zodiacOf(Number(year)) === 'sheep' && (
        <Animated.View style={[styles.sheep, still ? null : loop(hopKf, 2600, 400, false, 'linear', paused)]}>
          <Sheep size={SHEEP_W} />
        </Animated.View>
      )}
    </View>
  );
}

/* ───────── 떨어지는 단어 오너먼트 (HAPPY · NEW · YEAR) ───────── */

const WORDS = ['HAPPY', 'NEW', 'YEAR'] as const;
type WordFall = { word: (typeof WORDS)[number]; left: number; dur: number; phase: number; swing: number };

// 오너먼트처럼 매달린 채 좌우로 살랑이며 내려와요 — 글자는 기울이지 않고 옆으로만 흔들려요 (글자는 늘 일자 · 사용자 규칙 2026-12-02)
const wordSwingKf = css.keyframes({ from: { transform: [{ translateX: -5 }] }, to: { transform: [{ translateX: 5 }] } });

// 글자 방울 색 — 핑크 바탕 위에서 또렷한 사탕 색 (글자는 진한 색)
const CANDY = ['#FFD84D', '#7FE0B5', '#8CCBFF', '#C3A6FF', '#FFFDF7', '#FFB27A'];
const BALL = 24;
const BALL_GAP = 2;
/** 리본 · 줄 자리 높이 */
const STRING_TOP = 22;

/** 줄이 처진 곳의 높이 (x: 0 ~ w) */
const sagY = (x: number, w: number) => {
  const t = w > 0 ? x / w : 0.5;
  return 11 + 8 * 4 * t * (1 - t);
};

/**
 * 단어 오너먼트 — 리본에 매단 줄에 글자마다 동글동글 사탕 방울이 하나씩 달려요.
 * 방울은 번갈아 높낮이가 달라 아기자기하게 · 글자는 일자 (k: 단어 순서 — 색을 엇갈리게)
 */
function WordOrnament({ word, k }: { word: string; k: number }) {
  const letters = word.split('');
  const w = letters.length * BALL + (letters.length - 1) * BALL_GAP;
  const cx = (i: number) => i * (BALL + BALL_GAP) + BALL / 2;
  const drop = (i: number) => (i % 2 ? 4 : 0);
  return (
    <View style={{ width: w, height: STRING_TOP + BALL + 6 }}>
      <Svg width={w} height={STRING_TOP + 6} style={StyleSheet.absoluteFill}>
        {/* 처진 줄 + 방울마다 짧은 실 */}
        <Path d={`M${cx(0)} ${sagY(cx(0), w)} Q${w / 2} ${11 + 16} ${cx(letters.length - 1)} ${sagY(cx(letters.length - 1), w)}`} fill="none" stroke={NEWYEAR.ink} strokeWidth={1.2} />
        {letters.map((_, i) => (
          <Path key={i} d={`M${cx(i)} ${sagY(cx(i), w)} V${STRING_TOP + 2 + drop(i)}`} stroke={NEWYEAR.ink} strokeWidth={1.2} />
        ))}
        {/* 가운데 리본 */}
        <G transform={`translate(${w / 2} 7)`}>
          <Path d="M0 0 C-4 -6 -11 -5 -10 0 C-11 5 -4 6 0 0 Z" fill={NEWYEAR.red} {...INK} />
          <Path d="M0 0 C4 -6 11 -5 10 0 C11 5 4 6 0 0 Z" fill={NEWYEAR.red} {...INK} />
          <Path d="M-1.5 1.5 L-5 9 M1.5 1.5 L5 9" stroke={NEWYEAR.red} strokeWidth={2.4} strokeLinecap="round" />
          <Circle cx={0} cy={0} r={2.6} fill={NEWYEAR.gold} {...INK} />
        </G>
      </Svg>
      {letters.map((ch, i) => (
        <View
          key={i}
          style={[
            styles.ball,
            { left: cx(i) - BALL / 2, top: STRING_TOP + drop(i), backgroundColor: CANDY[(i + k * 2) % CANDY.length] },
          ]}>
          <View style={styles.ballShine} />
          <PText style={styles.ballText}>{ch}</PText>
        </View>
      ))}
    </View>
  );
}

function FallingWord({ w, height, paused }: { w: WordFall; height: number; paused: boolean }) {
  const fall = useMemo(() => css.keyframes({ from: { transform: [{ translateY: -70 }] }, to: { transform: [{ translateY: height + 20 }] } }), [height]);
  return (
    <Animated.View style={[styles.piece, { left: `${w.left}%` }, loop(fall, w.dur, -w.dur * w.phase, false, 'linear', paused)]}>
      <Animated.View style={loop(wordSwingKf, w.swing, 0, true, 'ease-in-out', paused)}>
        <WordOrnament word={w.word} k={WORDS.indexOf(w.word)} />
      </Animated.View>
    </Animated.View>
  );
}

/** 움직임 줄이기: 떨어지지 않고 제자리에 걸려 있어요 */
const STILL_WORDS: { word: (typeof WORDS)[number]; left: number; top: number }[] = [
  { word: 'HAPPY', left: 6, top: 30 },
  { word: 'NEW', left: 70, top: 46 },
  { word: 'YEAR', left: 10, top: 64 },
];

/* ───────── 카드에 까는 겹 ───────── */

/** 맵 내용 뒤: 바탕 · 반짝이 · 불꽃 · 풍선 · 색종이 · 언덕 */
export function NewYearBackLayer() {
  // 움직임 줄이기면 떨어지는 것 대신 제자리 단어 · 다른 화면 · 카드가 스크롤로 화면 밖이면 그 자리에서 멈춰요
  const still = useReducedMotion();
  const onScreen = useDecoOnScreen();
  const paused = useStill() || !onScreen;
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [bits] = useState<Falling[]>(() =>
    Array.from({ length: BITS_N }, (_, k) => {
      const dur = rnd(10000, 16000);
      // 수가 적어서 한쪽에 몰리지 않게 칸을 나눠 칸마다 하나씩
      return { bit: BITS[Math.floor(Math.random() * BITS.length)], left: 2 + ((k + rnd(0.15, 0.85)) / BITS_N) * 90, size: Math.round(rnd(14, 22)), dur, phase: Math.random(), spin: rnd(800, 1600), spinDelay: rnd(0, 1200) };
    }),
  );
  const [balloons] = useState<Balloon[]>(() =>
    Array.from({ length: BALLOONS_N }, (_, k) => ({ c: PARTY[k % PARTY.length], left: k % 2 ? rnd(72, 88) : rnd(2, 16), size: Math.round(rnd(22, 30)), dur: rnd(16000, 24000), phase: k / BALLOONS_N, sway: rnd(2200, 3400) })),
  );
  const [bursts] = useState<Burst[]>(() =>
    Array.from({ length: BURSTS_N }, (_, k) => ({ x: rnd(4, 80), y: rnd(16, 66), size: Math.round(rnd(42, 60)), c: PARTY[(k + 2) % PARTY.length], c2: PARTY[(k + 4) % PARTY.length] })),
  );
  // 단어마다 한 번씩, 높이를 나눠 떨어져요 (왼쪽 · 오른쪽 번갈아 · 카드 밖으로 안 나가게)
  const [words] = useState<WordFall[]>(() =>
    Array.from({ length: WORDS_N }, (_, k) => ({
      word: WORDS[k % WORDS.length],
      left: k % 2 ? rnd(44, 56) : rnd(4, 16),
      dur: rnd(15000, 19000),
      phase: k / WORDS_N,
      swing: rnd(1600, 2400),
    })),
  );
  const [sparks] = useState<Spark[]>(() => Array.from({ length: 14 }, () => ({ x: rnd(3, 94), y: rnd(2, 85), size: Math.round(rnd(8, 13)) })));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e: LayoutChangeEvent) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      {width > 0 && <PartyBackground key={`${width}x${height}`} width={width} height={height} />}
      {sparks.map((s, k) => (
        <View key={k} style={{ position: 'absolute', left: `${s.x}%`, top: `${s.y}%`, opacity: SPARK_OPACITY }}>
          <StarShape size={s.size} color={NEWYEAR.gold} />
        </View>
      ))}
      {bursts.map((b, k) => <Firework key={k} b={b} />)}
      {/* 움직임 줄이기를 켠 사람에게는 풍선 · 색종이를 안 보여 줘요 */}
      {height > 0 && !still && balloons.map((b, k) => <RisingBalloon key={k} b={b} height={height} paused={paused} />)}
      <PartyHill still={still} paused={paused} />
      {height > 0 && !still && bits.map((p, k) => <FallingBit key={k} p={p} height={height} paused={paused} />)}
      {height > 0 && !still && words.map((w, k) => <FallingWord key={k} w={w} height={height} paused={paused} />)}
      {still &&
        STILL_WORDS.map((w, k) => (
          <View key={k} style={[styles.piece, { left: `${w.left}%`, top: `${w.top}%` }]}>
            <WordOrnament word={w.word} k={k} />
          </View>
        ))}
    </View>
  );
}

/** 띠 동물 폭 */
const SHEEP_W = 96;

/** 글자 깃발 — 칸이 비면 단어 사이 (HAPPY · NEW · YEAR) */
const BANNER = 'HAPPY NEW YEAR'.split('');
/** 단어 사이 빈칸 너비 (글자 칸의 몇 배) — HAPPY · NEW · YEAR 가 떨어져 보이게 */
const WORD_GAP = 1.6;
/** 깃발 자리 높이 — 크게 걸어요 (레벨 칩 · 전체 보기 뒤로 조금 가려져도 괜찮아요, 사용자 결정 2026-12-02) */
const NEW_YEAR_BANNER_H = 32;
const FLAG_H = 24;
/** 줄이 처지는 칸 가운데 높이 (줄 Q 곡선의 가운데) */
const FLAG_TOP = 3;

/** 카드 맨 위 'HAPPY NEW YEAR' 글자 깃발 (걸린 그림 · 살랑이지 않아요 — 2026-12-08 · 버튼에 가리지 않게 자기 자리에) */
export function NewYearBanner() {
  const [width, setWidth] = useState(0);
  // 글자 칸 1 · 단어 사이 칸 WORD_GAP — 칸마다 줄이 한 번씩 처져요
  const total = BANNER.reduce((sum, ch) => sum + (ch === ' ' ? WORD_GAP : 1), 0);
  const slot = width / total;
  const flagW = Math.min(21, slot - 2);
  const starts: number[] = [];
  let cord = 'M0 0.8';
  BANNER.reduce((at, ch) => {
    const w = ch === ' ' ? WORD_GAP : 1;
    starts.push(at);
    cord += ` Q${(((at + w / 2) * 100) / total).toFixed(2)} ${ch === ' ' ? 7 : 5.6} ${(((at + w) * 100) / total).toFixed(2)} 0.8`;
    return at + w;
  }, 0);
  let letter = 0;
  return (
    <View style={styles.banner} pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityLabel="Happy New Year">
      {width > 0 && (
        <>
          <Svg width={width} height={NEW_YEAR_BANNER_H} viewBox={`0 0 100 ${NEW_YEAR_BANNER_H}`} preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
            <Path d={cord} fill="none" stroke={NEWYEAR.ink} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
          </Svg>
          {BANNER.map((ch, k) => {
            if (ch === ' ') return null;
            const c = PARTY[letter++ % PARTY.length];
            return (
              <View key={k} style={{ position: 'absolute', left: (starts[k] + 0.5) * slot - flagW / 2, top: FLAG_TOP, width: flagW, height: FLAG_H }}>
                <Svg width={flagW} height={FLAG_H} viewBox={`0 0 ${flagW} ${FLAG_H}`} style={StyleSheet.absoluteFill}>
                  <Path d={`M1 1 H${flagW - 1} V${FLAG_H - 6} L${flagW / 2} ${FLAG_H - 1} L1 ${FLAG_H - 6} Z`} fill={c} stroke={NEWYEAR.ink} strokeWidth={1.4} strokeLinejoin="round" />
                  {/* 반짝이는 줄 (종이 광택) */}
                  <Path d={`M4 4 H${flagW - 4}`} stroke="#fff" strokeOpacity={0.6} strokeWidth={1.2} strokeLinecap="round" />
                </Svg>
                <PText style={[styles.flagText, { color: c === NEWYEAR.orange ? NEWYEAR.ink : NEWYEAR.paper }]}>{ch}</PText>
              </View>
            );
          })}
          {/* 줄 양 끝 금별 */}
          <View style={[styles.endStar, { left: -6, opacity: SPARK_OPACITY }]}>
            <StarShape size={13} color={NEWYEAR.gold} />
          </View>
          <View style={[styles.endStar, { right: -6, opacity: SPARK_OPACITY }]}>
            <StarShape size={13} color={NEWYEAR.gold} />
          </View>
        </>
      )}
    </View>
  );
}


const styles = StyleSheet.create({
  piece: { position: 'absolute', top: 0 },
  banner: { position: 'absolute', left: 16, right: 16, top: 0, height: NEW_YEAR_BANNER_H },
  endStar: { position: 'absolute', top: 7 },
  flagText: { fontFamily: Font.display, fontSize: 11, lineHeight: 14, textAlign: 'center', marginTop: 3.5 },
  ball: { position: 'absolute', width: BALL, height: BALL, borderRadius: BALL / 2, borderWidth: 1.6, borderColor: NEWYEAR.ink, alignItems: 'center', justifyContent: 'center' },
  ballShine: { position: 'absolute', left: 4, top: 3.5, width: 6, height: 4, borderRadius: 3, backgroundColor: '#FFFFFF', opacity: 0.85, transform: [{ rotate: '-30deg' }] },
  ballText: { fontFamily: Font.display, fontSize: 12, lineHeight: 15, color: NEWYEAR.ink, marginTop: 1 },
  hill: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  hat: { position: 'absolute', left: 10, bottom: 32 },
  gift: { position: 'absolute', right: 10, bottom: 33 },
  digits: { position: 'absolute', left: 0, right: 96, bottom: 4, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 2 },
  digit: { alignItems: 'center' },
  // 숫자 풍선(가운데에서 조금 왼쪽) 오른쪽 언덕 위에 서요
  sheep: { position: 'absolute', bottom: 20, left: '50%', marginLeft: 28 },
  digitText: { fontFamily: Font.display, fontSize: 36, lineHeight: 40, textShadowRadius: 0.1, textShadowOffset: { width: 2, height: 2 } },
  digitString: { width: 1, height: 16, backgroundColor: NEWYEAR.ink },
});
