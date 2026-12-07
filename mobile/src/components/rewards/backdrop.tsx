/**
 * 보상 그림 바탕 (내 리워드 보상 카드 · 자세히 보기 창 · 2026-12-04).
 * 규칙 (사용자 결정 2026-12-04):
 *   - 세트(아이템 여럿 · 산타처럼)에 배경 아이템(bg:…)이 들어 있으면 → 그 배경 그림 (보상을 만들 때 직접 고른 배경)
 *   - 그 밖(왕관 · 메달처럼 아이템 하나 · 배경 없는 세트) → 언제나 같은 금빛 햇살 바탕 (새 아이템을 만들어도 바탕은 따로 안 만들어요)
 * 색은 constants/theme Scene.sun. 장식 자리는 칸 크기에 대한 비율이라 카드 · 창 어디서나 같은 모양이에요.
 * 아이템 그림은 위에 따로 얹어요(RewardArt) — 이 파일은 바탕만.
 */
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { StageArt } from '@/components/character/avatar';
import { Scene } from '@/constants/theme';
import { useAvArt, type AvArtLayer } from '@/state/av-catalog';

/** 세트가 고른 배경 id (세트가 아니거나 배경이 없으면 null) — 세트 = 서버 그림이 있는 아이템이 둘 이상 */
export function setBgOf(items: string[], art: Record<string, AvArtLayer[]>): string | null {
  const wear = items.filter((k) => !k.startsWith('bg:') && art[k]?.length);
  if (wear.length < 2) return null;
  return items.find((k) => k.startsWith('bg:'))?.slice(3) ?? null;
}

/** 흰 반짝임 자리 (x · y 비율, 크기 pt) — 늘 같은 자리에 */
const SPARKS: [number, number, number][] = [[0.14, 0.18, 5], [0.86, 0.22, 6], [0.8, 0.72, 4], [0.18, 0.74, 4.5], [0.5, 0.1, 3.5]];

/** 네 갈래 반짝임 */
const sparkle = (x: number, y: number, s: number) => `M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`;

/** 보상 바탕: 세트가 고른 배경 그림 · 아니면 고정 금빛 햇살 */
export function RewardBackdrop({ items, width, height, dim = false }: { items: string[]; width: number; height: number; dim?: boolean }) {
  const bg = setBgOf(items, useAvArt());
  if (bg) {
    return (
      <View style={[StyleSheet.absoluteFill, dim && styles.dim]} pointerEvents="none">
        <StageArt bgId={bg} width={width} height={height} />
      </View>
    );
  }
  return <SunBackdrop width={width} height={height} dim={dim} />;
}

/** 고정 바탕 — 금빛 햇살: 크림 → 노랑 · 가운데서 퍼지는 빛줄기 12갈래 · 가운데 밝은 빛 · 흰 반짝임 */
function SunBackdrop({ width: w, height: h, dim }: { width: number; height: number; dim: boolean }) {
  // 웹에선 같은 id 의 그라데이션이 화면 전체에서 겹쳐서, 칸마다 다른 id 를 써요
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const sky = `sky${uid}`;
  const glow = `glow${uid}`;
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
    <View style={[StyleSheet.absoluteFill, dim && styles.dim]} pointerEvents="none">
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.top} />
            <Stop offset="1" stopColor={c.bottom} />
          </LinearGradient>
          <RadialGradient id={glow} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={c.glow} stopOpacity={0.95} />
            <Stop offset="1" stopColor={c.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${sky})`} />
        <G opacity={0.75}>
          {rays.map((d) => (
            <Path key={d} d={d} fill={c.ray} />
          ))}
        </G>
        <Circle cx={cx} cy={cy} r={Math.min(w, h) * 0.42} fill={`url(#${glow})`} />
        {SPARKS.map(([x, y, r]) => (
          <Path key={`${x}-${y}`} d={sparkle(x * w, y * h, r * Math.max(1, h / 120))} fill={c.spark} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { opacity: 0.6 },
});
