/**
 * 보상 그림 바탕 (내 리워드 보상 카드 · 자세히 보기 창의 아이템 하나 그림 · 2026-12-04).
 * 보상마다 어울리는 장면을 깔아요 — 산타: 눈 오는 밤 · 왕관(트로피): 금빛 햇살 · 메달: 시상대 조명 · 그 밖: 라벤더 별밤.
 * 색은 constants/theme Scene. 장식 자리는 칸 크기에 대한 비율이라 카드 · 창 어디서나 같은 모양이에요.
 * 아이템 그림은 위에 따로 얹어요(RewardArt) — 이 파일은 바탕만.
 */
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Scene } from '@/constants/theme';

export type SceneKind = 'snow' | 'sun' | 'stage' | 'star';

/** 보상 아이템으로 장면 고르기 */
export function sceneOf(items: string[]): SceneKind {
  if (items.includes('bg:snow') || items.includes('h-santa')) return 'snow';
  if (items.includes('h-crown') || items.includes('d-trophy')) return 'sun';
  if (items.includes('a-medal')) return 'stage';
  return 'star';
}

/** 눈송이 · 색종이 · 별 자리 (x · y 비율, 크기 pt) — 늘 같은 자리에 */
const FLAKES: [number, number, number][] = [
  [0.08, 0.12, 1.6], [0.2, 0.3, 1.1], [0.32, 0.1, 1.4], [0.44, 0.24, 1], [0.58, 0.08, 1.2], [0.7, 0.32, 1.5],
  [0.86, 0.46, 1.1], [0.12, 0.52, 1.3], [0.92, 0.2, 1], [0.28, 0.62, 1], [0.78, 0.6, 1.3], [0.5, 0.44, 0.9],
  [0.04, 0.36, 1], [0.64, 0.52, 1], [0.38, 0.4, 1.2],
];
const SPARKS: [number, number, number][] = [[0.14, 0.18, 5], [0.86, 0.22, 6], [0.8, 0.72, 4], [0.18, 0.74, 4.5], [0.5, 0.1, 3.5]];

/** 초승달 (왼쪽으로 볼록) */
const moon = (x: number, y: number, r: number) => `M${x} ${y - r}A${r} ${r} 0 1 0 ${x} ${y + r}A${r * 0.7} ${r} 0 1 1 ${x} ${y - r}Z`;

/** 네 갈래 반짝임 */
const sparkle = (x: number, y: number, s: number) => `M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`;

export function RewardBackdrop({ kind, width, height, dim = false }: { kind: SceneKind; width: number; height: number; dim?: boolean }) {
  // 웹에선 같은 id 의 그라데이션이 화면 전체에서 겹쳐서, 칸마다 다른 id 를 써요
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const sky = `sky${uid}`;
  const glow = `glow${uid}`;
  const w = width;
  const h = height;
  const s = Scene[kind];
  return (
    <View style={[StyleSheet.absoluteFill, dim && styles.dim]} pointerEvents="none">
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={s.top} />
            <Stop offset="1" stopColor={s.bottom} />
          </LinearGradient>
          <RadialGradient id={glow} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={kind === 'sun' ? Scene.sun.glow : kind === 'snow' ? Scene.snow.moon : kind === 'stage' ? Scene.stage.beam : Scene.star.star} stopOpacity={0.95} />
            <Stop offset="1" stopColor={kind === 'sun' ? Scene.sun.glow : kind === 'snow' ? Scene.snow.moon : kind === 'stage' ? Scene.stage.beam : Scene.star.star} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${sky})`} />
        {kind === 'snow' ? <Snow w={w} h={h} glow={glow} /> : null}
        {kind === 'sun' ? <Sun w={w} h={h} glow={glow} /> : null}
        {kind === 'stage' ? <Stage w={w} h={h} glow={glow} /> : null}
        {kind === 'star' ? <Stars w={w} h={h} glow={glow} /> : null}
      </Svg>
    </View>
  );
}

/** 눈 오는 밤: 달(은은한 빛) · 눈송이 · 눈 덮인 언덕 두 겹 */
function Snow({ w, h, glow }: { w: number; h: number; glow: string }) {
  const c = Scene.snow;
  const mr = Math.max(5, h * 0.06);
  return (
    <>
      <Circle cx={w * 0.84} cy={h * 0.17} r={mr * 3} fill={`url(#${glow})`} opacity={0.35} />
      <Path d={moon(w * 0.84, h * 0.17, mr)} fill={c.moon} />
      {FLAKES.map(([x, y, r]) => (
        <Circle key={`${x}-${y}`} cx={x * w} cy={y * h} r={r * Math.max(1, h / 120)} fill={c.flake} opacity={0.9} />
      ))}
      <Path d={`M0 ${h * 0.8}Q${w * 0.22} ${h * 0.7} ${w * 0.5} ${h * 0.76}T${w} ${h * 0.72}V${h}H0Z`} fill={c.groundShade} />
      <Path d={`M0 ${h * 0.86}Q${w * 0.35} ${h * 0.76} ${w * 0.7} ${h * 0.84}T${w} ${h * 0.82}V${h}H0Z`} fill={c.ground} />
    </>
  );
}

/** 금빛 햇살: 가운데서 퍼지는 빛줄기 12갈래 · 가운데 밝은 빛 · 흰 반짝임 */
function Sun({ w, h, glow }: { w: number; h: number; glow: string }) {
  const c = Scene.sun;
  const cx = w / 2;
  const cy = h * 0.5;
  const R = Math.hypot(w, h);
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = a0 + Math.PI / 12;
    return `M${cx} ${cy}L${cx + Math.cos(a0) * R} ${cy + Math.sin(a0) * R}L${cx + Math.cos(a1) * R} ${cy + Math.sin(a1) * R}Z`;
  });
  return (
    <>
      <G opacity={0.75}>
        {rays.map((d) => (
          <Path key={d} d={d} fill={c.ray} />
        ))}
      </G>
      <Circle cx={cx} cy={cy} r={Math.min(w, h) * 0.42} fill={`url(#${glow})`} />
      {SPARKS.map(([x, y, r]) => (
        <Path key={`${x}-${y}`} d={sparkle(x * w, y * h, r * Math.max(1, h / 120))} fill={c.spark} />
      ))}
    </>
  );
}

/** 시상대 조명: 위 양쪽에서 가운데로 모이는 조명 두 줄기 · 가운데 빛 · 금빛 반짝임 · 둥근 무대 바닥 */
function Stage({ w, h, glow }: { w: number; h: number; glow: string }) {
  const c = Scene.stage;
  const k = Math.max(1, h / 120);
  const cx = w / 2;
  const fy = h * 0.86;
  const beam = (x0: number) => `M${x0 - w * 0.06} 0L${x0 + w * 0.06} 0L${cx + w * 0.2} ${fy}L${cx - w * 0.2} ${fy}Z`;
  return (
    <>
      <Path d={beam(w * 0.12)} fill={c.beam} opacity={0.14} />
      <Path d={beam(w * 0.88)} fill={c.beam} opacity={0.14} />
      <Circle cx={cx} cy={h * 0.5} r={Math.min(w, h) * 0.36} fill={`url(#${glow})`} opacity={0.35} />
      <Rect x={cx - w * 0.36} y={fy - h * 0.03} width={w * 0.72} height={h * 0.3} rx={w * 0.36} fill={c.floor} />
      <Rect x={cx - w * 0.3} y={fy - h * 0.05} width={w * 0.6} height={h * 0.1} rx={h * 0.05} fill={c.floorTop} />
      {SPARKS.map(([x, y, r]) => (
        <Path key={`${x}-${y}`} d={sparkle(x * w, y * h * 0.9, r * k * 0.9)} fill={c.spark} />
      ))}
    </>
  );
}

/** 라벤더 별밤: 가운데 은은한 빛 · 흰 반짝임 · 노랑 점 */
function Stars({ w, h, glow }: { w: number; h: number; glow: string }) {
  const c = Scene.star;
  return (
    <>
      <Circle cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.45} fill={`url(#${glow})`} opacity={0.8} />
      {SPARKS.map(([x, y, r]) => (
        <Path key={`${x}-${y}`} d={sparkle(x * w, y * h, r * Math.max(1, h / 120))} fill={c.star} />
      ))}
      {FLAKES.slice(0, 6).map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={(1 - x) * w} cy={(0.15 + y * 0.8) * h} r={1.2} fill={c.dot} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  dim: { opacity: 0.6 },
});
