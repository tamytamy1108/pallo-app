import { useId, useMemo, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Rect, Stop } from 'react-native-svg';

import { INK, rng } from './kit';

/*
 * 뭉게구름 (하늘 비행 장면). 동그란 봉우리를 두 겹(뒤 큰 봉우리 · 앞 아래 봉우리)으로 겹치고, 봉우리마다 네 번 칠해 입체감을 내요:
 * ① 테두리 — 봉우리마다 굵은 선을 먼저 깔면 겹친 안쪽은 다음 칠에 덮이고 바깥 윤곽만 남아요 (앞 겹은 옅은 안쪽 선)
 * ② 아래 그늘(옅은 라벤더 · 하늘색) ③ 해 쪽(오른쪽 위) 따뜻한 빛 ④ 흰 몸 — 칠할수록 작게 · 위로 옮겨 아래쪽에 그늘이 남아요.
 */

/** 구름 색 한 벌: 그늘 · 따뜻한 빛 · 흰 몸 · 바깥 윤곽(없으면 윤곽 없이) · 봉우리 사이 안쪽 선 */
export type CloudTone = { shade: string; warm: string; white: string; line?: string; lineW?: number; fold?: string };

export const TONE = {
  /** 먼 구름: 작고 옅게 · 하늘색에 가깝게 · 윤곽 없이 */
  far: { shade: '#B4C5EC', warm: '#E6E3F1', white: '#EDF1FC' },
  /** 중간 구름: 옅은 파란 윤곽 */
  mid: { shade: '#BCC9EE', warm: '#FBE4D8', white: '#FFFFFF', line: '#8FA2D6', lineW: 1.4, fold: '#C9D3F1' },
  /** 가까운 구름: 앱 그림처럼 잉크 윤곽 · 봉우리 사이엔 옅은 파란 선 */
  near: { shade: '#B7C3EC', warm: '#FFE2D0', white: '#FFFFFF', line: INK, lineW: 2, fold: '#B3C0E8' },
  /** 팔로로 앞을 지나는 안개: 윤곽 없이 (검은 선이 팔로로를 자르지 않게) */
  mist: { shade: '#D8E1F7', warm: '#FFF1E8', white: '#FFFFFF' },
} satisfies Record<string, CloudTone>;

type Lobe = { x: number; y: number; r: number };

/** 두 색(#RRGGBB) 섞기: k = 0 이면 a · 1 이면 b */
function mix(a: string, b: string, k: number) {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const ch = (i: number) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

/** 바깥 윤곽: 모든 봉우리(+ 몸)를 굵은 선 · 같은 색으로 깔아요 → 위에 칠하면 합친 모양의 바깥 선만 남아요 */
function Outline({ lobes, color, lw, extra }: { lobes: Lobe[]; color: string; lw: number; extra?: ReactNode[] }) {
  return (
    <G fill={color} stroke={color} strokeWidth={lw * 2}>
      {lobes.map((l, i) => (
        <Circle key={i} cx={l.x} cy={l.y} r={l.r} />
      ))}
      {extra}
    </G>
  );
}

/** 칠하기: (line 이 있으면 봉우리 사이 안쪽 선) → 그늘 → 따뜻한 빛 → 흰 몸. unit = 화면 1pt 의 viewBox 길이 */
function Passes({ lobes, tone, unit, line, extra }: { lobes: Lobe[]; tone: CloudTone; unit: number; line?: string; extra?: ReactNode[] }) {
  const lw = (tone.lineW ?? 1.2) * unit;
  return (
    <>
      {line ? (
        <G fill={line} stroke={line} strokeWidth={lw * 1.3}>
          {lobes.map((l, i) => (
            <Circle key={i} cx={l.x} cy={l.y} r={l.r} />
          ))}
          {extra}
        </G>
      ) : null}
      <G fill={tone.shade}>
        {lobes.map((l, i) => (
          <Circle key={i} cx={l.x} cy={l.y} r={l.r} />
        ))}
        {extra}
      </G>
      <G fill={tone.warm}>
        {lobes.map((l, i) => (
          <Circle key={i} cx={l.x + l.r * 0.1} cy={l.y - l.r * 0.17} r={l.r * 0.83} />
        ))}
      </G>
      <G fill={tone.white}>
        {lobes.map((l, i) => (
          <Circle key={i} cx={l.x - l.r * 0.07} cy={l.y - l.r * 0.24} r={l.r * 0.7} />
        ))}
      </G>
    </>
  );
}

/** 구름 하나의 봉우리 (viewBox 100 × 62 · seed 마다 모양이 달라요): 뒤에 솟은 큰 봉우리 2~3 + 앞 아래 봉우리 4~5 */
function cloudLobes(seed: number) {
  const r = rng(seed);
  const back: Lobe[] = [];
  const m = 2 + Math.floor(r() * 2);
  for (let i = 0; i < m; i++) {
    const u = (i + 0.5) / m;
    const rad = 12 + r() * 8 + (m === 2 ? 2 : 0);
    back.push({ x: 28 + u * 44 + (r() - 0.5) * 8, y: 25 + r() * 8 + (1 - Math.sin(Math.PI * u)) * 4, r: rad });
  }
  const front: Lobe[] = [];
  const n = 4 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const rad = 8 + 9 * Math.sin(Math.PI * u) + r() * 4;
    front.push({ x: 10 + u * 80 + (r() - 0.5) * 6, y: 52 - rad * 0.55 + r() * 2, r: rad });
  }
  return { back, front };
}

export const CUMULUS_RATIO = 62 / 100;

/** 뭉게구름 하나 (폭 w · 높이 w × 0.62) */
export function Cumulus({ w, seed, tone, style }: { w: number; seed: number; tone: CloudTone; style?: StyleProp<ViewStyle> }) {
  const { back, front } = useMemo(() => cloudLobes(seed), [seed]);
  const unit = 100 / w;
  const base = <Ellipse key="b" cx={50} cy={52.5} rx={36} ry={5.5} />;
  return (
    <View pointerEvents="none" style={style}>
      <Svg width={w} height={w * CUMULUS_RATIO} viewBox="-2 -2 104 66">
        {/* 바깥 윤곽 (모든 봉우리를 합친 모양) */}
        {tone.line ? <Outline lobes={[...back, ...front]} color={tone.line} lw={(tone.lineW ?? 1.2) * unit} extra={[base]} /> : null}
        <G fill={tone.shade}>{base}</G>
        <Passes lobes={back} tone={tone} unit={unit} />
        <Passes lobes={front} tone={tone} unit={unit} line={tone.fold} />
      </Svg>
    </View>
  );
}

/**
 * 구름 바다: 큰 봉우리 줄(뒤) + 반 칸 엇갈린 봉우리 줄(앞) + 그 아래 구름 몸(흰빛 → 따뜻한 빛 → 그늘).
 * period 마다 같은 모양이 되풀이돼요 (흘러가는 줄이 이음매 없이). 봉우리 윗끝이 잘리지 않게 Svg 위쪽에 SEA_PAD(rMax) 만큼 여유를 둬요.
 * 폭 width · 높이 height 인 Svg 안에 그려요 (단위 = pt).
 */
export const seaPad = (rMax: number) => rMax * 0.95 + 4;

export function CloudSea({ width, height, period, rMin, rMax, seed, tone }: { width: number; height: number; period: number; rMin: number; rMax: number; seed: number; tone: CloudTone }) {
  const id = `sea${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const top = seaPad(rMax);
  const { a, b, c } = useMemo(() => {
    const r = rng(seed);
    const avg = (rMin + rMax) / 2;
    const n = Math.max(3, Math.round(period / (avg * 1.3)));
    // 윗줄: 크기가 제각각인 큰 봉우리 (바깥 윤곽)
    const rowA: Lobe[] = Array.from({ length: n }, (_, i) => {
      const rad = rMin + r() * (rMax - rMin);
      return { x: ((i + 0.5) / n) * period + (r() - 0.5) * avg * 0.35, y: top + (rMax - rad) * 0.6 + r() * avg * 0.15, r: rad };
    });
    // 가운데 줄: 더 촘촘하고 작게 · 높낮이도 제각각 (윗줄 사이 아래를 채워요)
    const nb = Math.round(n * 1.5);
    const rowB: Lobe[] = Array.from({ length: nb }, (_, i) => {
      const rad = avg * (0.55 + r() * 0.35);
      return { x: ((i + 0.15 + r() * 0.3) / nb) * period, y: top + avg * (0.8 + r() * 0.35), r: rad };
    });
    // 아랫줄: 몸 안에 작게 · 옅게 (아래로 갈수록 몽글한 결이 흐려져요)
    const nc = n * 2;
    const rowC: Lobe[] = Array.from({ length: nc }, (_, i) => {
      const rad = avg * (0.4 + r() * 0.25);
      return { x: ((i + 0.6 + (r() - 0.5) * 0.4) / nc) * period, y: top + avg * (1.65 + r() * 0.4), r: rad };
    });
    const copies = Math.ceil(width / period) + 1;
    const rep = (list: Lobe[]) => Array.from({ length: copies }, (_, k) => list.map((l) => ({ ...l, x: l.x + (k - 0.5) * period }))).flat();
    return { a: rep(rowA), b: rep(rowB), c: rep(rowC) };
  }, [width, top, period, rMin, rMax, seed]);
  // 안쪽 줄일수록 그늘을 흰빛 쪽으로 옅게
  const toneB = { ...tone, shade: mix(tone.shade, tone.white, 0.35), fold: tone.fold ? mix(tone.fold, tone.white, 0.2) : undefined };
  const toneC = { ...tone, shade: mix(tone.shade, tone.white, 0.6), warm: mix(tone.warm, tone.white, 0.3), fold: tone.fold ? mix(tone.fold, tone.white, 0.5) : undefined };
  const avg = (rMin + rMax) / 2;
  // 몸 윗변은 두 봉우리 줄이 늘 덮는 깊이(1.1 avg)에 — 몸을 봉우리보다 먼저 칠해 곧은 선이 안 보여요
  const bodyTop = top + avg * 1.1;
  const body = <Rect key="body" x={-10} y={bodyTop} width={width + 20} height={height - bodyTop + 10} />;
  return (
    <>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tone.white} />
          <Stop offset="0.3" stopColor={tone.warm} />
          <Stop offset="1" stopColor={tone.shade} />
        </LinearGradient>
      </Defs>
      {tone.line ? <Outline lobes={[...a, ...b]} color={tone.line} lw={tone.lineW ?? 1.2} extra={[body]} /> : null}
      {/* 구름 몸 (위에서 아래로 흰빛 → 옅은 그늘) */}
      <Rect x={-10} y={bodyTop} width={width + 20} height={height - bodyTop + 10} fill={`url(#${id})`} />
      <Passes lobes={a} tone={tone} unit={1} />
      {/* 가운데 · 아랫줄: 몸 위로 몽글한 자락 · 봉우리 사이 옅은 선 (아래일수록 옅게) */}
      <Passes lobes={b} tone={toneB} unit={1} line={toneB.fold} />
      <Passes lobes={c} tone={toneC} unit={1} line={toneC.fold} />
    </>
  );
}
