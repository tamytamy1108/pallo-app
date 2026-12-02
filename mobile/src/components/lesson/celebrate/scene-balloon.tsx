import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';

import { Cumulus, CUMULUS_RATIO, TONE, type CloudTone } from './cumulus';
import { at, DressedHero, Glow, HERO, INK, Layer, legOf, LINE, mixPalettes, useClock, useFrame, useSceneSound, type SceneBox, type SceneProgress } from './kit';

/** 하늘 (위 · 가운데 · 아래): 과마다 금빛 아침 → 파란 낮 → 노을 → 분홍 해 질 녘 */
const BALLOON_SKY = [
  ['#FFD77A', '#FFEBB5', '#FFF8E2'],
  ['#7DB6EE', '#BFDDF7', '#FFF2D6'],
  ['#FFAE94', '#FFD3B0', '#FFF4D8'],
  ['#C97FB8', '#F4A3A6', '#FFDDBE'],
];

/** 노을 하늘 뭉게구름 (하늘 비행과 같은 그림 · 그늘은 분홍 라벤더, 해 쪽은 살구빛). 큰 구름만 잉크 윤곽 */
const SUNSET_NEAR: CloudTone = { shade: '#E9C3CF', warm: '#FFDCC2', white: '#FFFFFF', line: INK, lineW: 2, fold: '#E8C2CC' };
const SUNSET_MID: CloudTone = { shade: '#EECBD2', warm: '#FFE4CF', white: '#FFF9F4', line: '#D7A7B3', lineW: 1.4, fold: '#EFD2D7' };

/** 먼 구름 (노을 · 윤곽 없이) */
const SUNSET_FAR: CloudTone = { shade: '#EFCFD6', warm: '#FFE7D6', white: '#FFF4EE' };

/**
 * 구름 색 (구역 완료 · tod 따라): 금빛 아침 → 파란 낮 → 노을 → 해 질 녘 달빛.
 * 해 질 녘에도 칙칙하지 않게 밝은 라벤더 몸 · 위쪽은 달빛 크림 (하늘 비행 밤 구름과 같은 느낌).
 */
const TONE_KEYS = ['shade', 'warm', 'white', 'fold', 'line'] as const;
const CLOUD_TIME = [0, 0.33, 0.66, 1];
const CLOUD_ROWS = {
  morning: { shade: '#F1D7B4', warm: '#FFE9BE', white: '#FFFDF4', fold: '#EBD3AE', line: '#D9B47E' },
  day: { shade: TONE.near.shade, warm: TONE.near.warm, white: '#FFFFFF', fold: TONE.near.fold, line: TONE.mid.line },
  sunset: { shade: SUNSET_NEAR.shade, warm: SUNSET_NEAR.warm, white: '#FFFAF6', fold: '#E8C2CC', line: '#D7A7B3' },
  dusk: { shade: '#B7A6DC', warm: '#FFE9D2', white: '#F4EEFF', fold: '#C9BCE8', line: '#9A8BCB' },
};
function cloudTones(p: number) {
  const rows = [CLOUD_ROWS.morning, CLOUD_ROWS.day, CLOUD_ROWS.sunset, CLOUD_ROWS.dusk].map((r) => TONE_KEYS.map((k) => r[k]));
  const [shade, warm, white, fold, line] = mixPalettes(p, CLOUD_TIME, rows);
  return {
    far: { shade, warm, white },
    mid: { shade, warm, white, line, lineW: 1.4, fold },
    near: { shade, warm, white, line: INK, lineW: 2, fold },
  } satisfies Record<string, CloudTone>;
}

const UP = Easing.bezierFn(0.2, 0.75, 0.3, 1);
const DROP = Easing.bezierFn(0.4, 0, 0.6, 1);

/** 열기구 그림 원본 크기 (풍선 · 줄 · 바구니) */
const BW = 160;
const BH = 280;

/** 풍선 세로 줄(경선): s = -1(왼쪽 끝) ~ 1(오른쪽 끝). 꼭대기 → 목 */
const mer = (s: number) => ({
  top: [80, 6],
  c: [
    [80 + 42 * s, 6, 80 + 77 * s, 42, 80 + 75 * s, 90],
    [80 + 73 * s, 132, 80 + 27 * s, 156, 80 + 17 * s, 176],
  ],
});
const n1 = (v: number) => v.toFixed(1);
function down(s: number) {
  const m = mer(s);
  return m.c.map((c) => `C${c.map(n1).join(' ')}`).join(' ');
}
function up(s: number) {
  // 같은 곡선을 아래 → 위로 (조절점 순서를 뒤집어요)
  const m = mer(s);
  const [a, b] = m.c;
  return `C${n1(b[2])} ${n1(b[3])} ${n1(b[0])} ${n1(b[1])} ${n1(a[4])} ${n1(a[5])} C${n1(a[2])} ${n1(a[3])} ${n1(a[0])} ${n1(a[1])} 80 6`;
}
const ENVELOPE = `M80 6 ${down(1)} L${n1(80 - 17)} 176 ${up(-1)} Z`;
const GORE_C = ['#FFE200', '#F28CB1', '#FFE200', '#493087', '#FFE200', '#F28CB1', '#FFE200'];
const GORES = GORE_C.map((c, j) => {
  const s0 = -1 + (2 * j) / GORE_C.length;
  const s1 = -1 + (2 * (j + 1)) / GORE_C.length;
  return { c, d: `M80 6 ${down(s0)} L${n1(80 + 17 * s1)} 176 ${up(s1)} Z` };
});
const SEAMS = GORE_C.slice(1).map((_, j) => `M80 6 ${down(-1 + (2 * (j + 1)) / GORE_C.length)}`);

/**
 * 열기구 (Lv.1 회차 완료): 노을 하늘 · 마을 땅이 아래로 멀어지고, 줄무늬 열기구가 아래에서 떠올라 둥실 흔들려요.
 * 팔로로는 바구니 위에 타고, 구름이 아래로 지나가고 새 두 마리가 날아가요.
 * 진도: 과마다 조금 더 높이 떠 있고(땅이 더 아래로 멀어져요), 아래 땅이 마을 → 산 → 바다로 바뀌어요.
 * 구역 완료(tod): 구역마다 더 높이 — 예습은 마을이 다 보이고, 본학습은 땅이 멀리 내려가 지붕 · 나무 끝만, 과 완료는 구름 위 (땅 대신 구름 바다 · 해 · 새가 아래로).
 * short: 아래에서 조금만 떠올라요 (0.5초).
 */
export function BalloonScene({ box, prog }: { box: SceneBox; prog: SceneProgress }) {
  // 하늘이 바뀌는 동안(구역 완료 · 0.05초마다 prog.sky 만 바뀌어요) 땅 · 구름 · 주인공은 다시 그리지 않아요 (끊김 원인 · 2026-12-02)
  const heroProg = useMemo(() => ({ i: prog.i, n: prog.n, p: prog.p, short: prog.short, tod: prog.tod }), [prog.i, prog.n, prog.p, prog.short, prog.tod]);
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const rise = useClock(prog.short ? 500 : 2200, { delay: prog.short ? 0 : 100, loop: false });
  const sway = useClock(4400, { delay: prog.short ? 500 : 2200, rest: 0 });
  const fall = useClock(8000, { rest: 0.35 });
  const fly = useClock(10000, { rest: 0.4 });
  const flap = useClock(460, { rest: 0 });

  const bk = S(300) / BH;
  // 높이: 구역 완료면 구역마다 더 높이 (-1 = 구역 아님 · 지금 그대로)
  const alt = prog.tod == null ? -1 : prog.tod < 0.2 ? 0 : prog.tod < 0.5 ? 1 : 2;
  const groundTop = Y(300) + (alt === 1 ? S(212) : 0);
  const seaTop = Y(304);
  const sky = useMemo(() => mixPalettes(prog.sky ?? prog.tod ?? prog.p, [0, 0.33, 0.66, 1], BALLOON_SKY), [prog.sky, prog.tod, prog.p]);
  const tones = useMemo(() => (prog.tod == null ? { far: SUNSET_FAR, mid: SUNSET_MID, near: SUNSET_NEAR } : cloudTones(prog.sky ?? prog.tod)), [prog.sky, prog.tod]);
  // 구름 위에선 해 · 새가 발아래 가까이 (높이 올라왔어요)
  const sunX = alt === 2 ? S(70) : w - S(60);
  const sunY = alt === 2 ? Y(262) : Y(30);
  const birdY = alt === 2 ? [Y(214), Y(236)] : alt === 1 ? [Y(150), Y(172)] : [Y(48), Y(70)];

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="sunsetBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={sky[0]} />
            <Stop offset="0.45" stopColor={sky[1]} />
            <Stop offset="1" stopColor={sky[2]} />
          </LinearGradient>
          <LinearGradient id="blnHaze" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.7" stopColor="#FFFFFF" stopOpacity={0.45} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.2} />
          </LinearGradient>
          <RadialGradient id="sunsetGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF3A0" stopOpacity={0.85} />
            <Stop offset="0.4" stopColor="#FFE7A0" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#FFE7A0" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#sunsetBg)" />
        {/* 땅 위 옅은 안개 띠 (멀수록 흐려 보이게) */}
        <Rect x={0} y={(alt === 2 ? seaTop : groundTop) - S(90)} width={w} height={S(120)} fill="url(#blnHaze)" />
        {/* 햇살: 해에서 퍼지는 옅은 빛줄기 */}
        {[-38, -12, 14, 40, 66].map((deg) => (
          <Rect key={deg} x={sunX - S(3)} y={sunY} width={S(6)} height={S(170)} fill="#FFFFFF" opacity={0.16} transform={`rotate(${alt === 2 ? deg + 180 : deg + 90} ${sunX} ${sunY})`} />
        ))}
        {/* 해 + 번진 빛 */}
        <Rect x={sunX - S(90)} y={sunY - S(90)} width={S(180)} height={S(180)} fill="url(#sunsetGlow)" />
        <Circle cx={sunX} cy={sunY} r={S(26)} fill={Colors.yellow} stroke={INK} strokeWidth={LINE} />
        <Circle cx={sunX} cy={sunY} r={S(19)} fill="#FFF07A" opacity={0.7} />
        <Circle cx={sunX - S(8)} cy={sunY - S(8)} r={S(5)} fill="#FFFFFF" opacity={0.55} />
        {/* 길게 깔린 노을 구름 */}
        <Rect x={-S(20)} y={Y(70)} width={S(150)} height={S(9)} rx={S(4.5)} fill="#FFFFFF" opacity={0.45} />
        <Rect x={w - S(130)} y={Y(118)} width={S(160)} height={S(8)} rx={S(4)} fill="#FFFFFF" opacity={0.4} />
        <Rect x={S(30)} y={Y(170)} width={S(110)} height={S(7)} rx={S(3.5)} fill="#FFFFFF" opacity={0.35} />
      </Svg>

      {/* 지나가는 구름 (열기구가 올라가니 구름은 아래로) */}
      {[
        [0.06, 0, 86],
        [0.62, 0.27, 70],
        [0.3, 0.52, 96],
        [0.74, 0.78, 62],
      ].map(([x, ph, cw]) => (
        <FallingCloud key={ph} t={fall} phase={ph} left={x * w} from={-S(80)} to={h + S(20)} cw={S(cw)} seed={Math.round(ph * 100) + 7} tone={cw >= 86 ? tones.near : tones.mid} />
      ))}

      {/* 구름 위 (과 완료): 땅 대신 아래에 구름 바다 */}
      {alt === 2 ? <CloudSea t={rise} w={w} top={seaTop} height={h - seaTop} k={F.k} tones={tones} /> : null}

      <Bird t={fly} flap={flap} phase={0} y={birdY[0]} w={w} size={S(24)} />
      <Bird t={fly} flap={flap} phase={0.08} y={birdY[1]} w={w} size={S(18)} />

      {alt < 2 ? <Land t={rise} kind={LANDS[legOf(prog)]} p={prog.p} w={w} top={groundTop} height={h - Y(300)} k={F.k} /> : null}

      <Balloon rise={rise} sway={sway} short={prog.short} prog={heroProg} left={X(192) - (BW * bk) / 2} top={Y(28) - S(14) * prog.p} bk={bk} lift={prog.short ? S(90) : h} />
    </View>
  );
}

/**
 * 구름 바다 (과 완료 — 높이 올라 땅이 안 보여요): 뭉게구름을 세 줄로 겹쳐 쌓아요 (하늘 비행 구름 바다와 같은 그림).
 * 뒤 줄은 작고 옅게(윤곽 없이) · 가운데 줄은 옅은 윤곽 · 앞 줄은 크게 잉크 윤곽. 앞 줄 아래는 구름 몸 색으로 채워 틈이 없어요.
 * 열기구가 떠오르는 동안 조금 아래로 가라앉아요.
 */
const CloudSea = memo(function CloudSea({ t, w, top, height, k, tones }: { t: SharedValue<number>; w: number; top: number; height: number; k: number; tones: { far: CloudTone; mid: CloudTone; near: CloudTone } }) {
  const sink = useAnimatedStyle(() => ({ transform: [{ translateY: DROP(t.get()) * 26 * k }] }));
  const rows = [
    { tone: tones.far, cw: w * 0.46, step: 0.36, y: 0, shift: 0.1, seed: 101 },
    { tone: tones.mid, cw: w * 0.58, step: 0.42, y: 34 * k, shift: -0.18, seed: 131 },
    { tone: tones.near, cw: w * 0.74, step: 0.5, y: 78 * k, shift: 0.05, seed: 161 },
  ];
  const front = rows[2];
  const fillTop = front.y + front.cw * CUMULUS_RATIO * 0.62;
  return (
    <Layer style={[at(0, top - 26 * k, w, height + 30 * k), sink]}>
      {rows.map((r, ri) => {
        const n = Math.ceil((w + r.cw) / (w * r.step)) + 1;
        const clouds = Array.from({ length: n }, (_, j) => (
          <Cumulus
            key={`${ri}-${j}`}
            w={r.cw}
            seed={r.seed + j * 7}
            tone={r.tone}
            style={{ position: 'absolute', left: (j - 0.5 + r.shift) * w * r.step - r.cw * 0.2, top: r.y + (j % 2 ? 6 * k : 0) }}
          />
        ));
        if (ri < 2) return clouds;
        return [
          <View key="fill" style={{ position: 'absolute', left: 0, right: 0, top: fillTop, bottom: 0, backgroundColor: tones.near.white }} />,
          <View key="fillShade" style={{ position: 'absolute', left: 0, right: 0, top: fillTop + (height - fillTop) * 0.55, bottom: 0, backgroundColor: tones.near.shade, opacity: 0.3 }} />,
          ...clouds,
        ];
      })}
      {/* 구름 바다 아래에서 은은하게 올라오는 빛 (해 질 녘엔 달빛 크림) */}
      <Svg width={w} height={height + 30 * k} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="blnSeaGlow" cx="50%" cy="100%" rx="75%" ry="70%">
            <Stop offset="0" stopColor="#FFF1C9" stopOpacity={0.75} />
            <Stop offset="0.45" stopColor="#FFE6C2" stopOpacity={0.32} />
            <Stop offset="1" stopColor="#FFE6C2" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={height + 30 * k} fill="url(#blnSeaGlow)" />
      </Svg>
    </Layer>
  );
});

const FallingCloud = memo(function FallingCloud({ t, phase, left, from, to, cw, seed, tone }: { t: SharedValue<number>; phase: number; left: number; from: number; to: number; cw: number; seed: number; tone: CloudTone }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    return { transform: [{ translateY: from + (to - from) * p }] };
  });
  return (
    <Layer style={[at(left, 0), { opacity: 0.92 }, a]}>
      <Cumulus w={cw} seed={seed} tone={tone} />
    </Layer>
  );
});

/** 새 한 마리: 오른쪽 → 왼쪽으로 날며 날개를 파닥 */
const Bird = memo(function Bird({ t, flap, phase, y, w, size }: { t: SharedValue<number>; flap: SharedValue<number>; phase: number; y: number; w: number; size: number }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    return { transform: [{ translateX: w + size - (w + size * 3) * p }, { translateY: Math.sin(p * Math.PI * 4) * size * 0.25 }] };
  });
  const f = useAnimatedStyle(() => ({ transform: [{ scaleY: 0.45 + 0.55 * Math.abs(Math.sin(flap.get() * Math.PI)) }] }));
  return (
    <Layer style={[at(0, y, size, size * 0.5), a]}>
      <Layer style={[StyleSheet.absoluteFill, f]}>
        <Svg width={size} height={size * 0.5} viewBox="0 0 22 11">
          <Path d="M1 3 Q6 10 11 4.5 Q16 10 21 3" fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Layer>
    </Layer>
  );
});

type LandKind = 'town' | 'hills' | 'sea' | 'clouds' | 'island';
/** 여정 구간 → 아래: 마을 → 산 → 바다 → 구름 위 → 마지막 과 무지개 섬 도착 */
const LANDS: readonly LandKind[] = ['town', 'hills', 'sea', 'clouds', 'island'];

/**
 * 아래 땅 두 겹 (뒤 · 앞). 열기구가 떠오르는 동안 아래로 멀어져요 (뒤 겹은 조금 느리게).
 * 진도가 클수록 더 멀리 (높이 떠 있어요) — 첫 과는 땅이 거의 그대로 · 마지막 과는 바다 윗자락만 보여요.
 * town: 언덕 · 집 · 나무 · hills: 눈 덮인 산 + 초록 언덕 · sea: 먼 섬 + 물결 · 돛단배
 */
const Land = memo(function Land({ t, kind, p, w, top, height, k }: { t: SharedValue<number>; kind: LandKind; p: number; w: number; top: number; height: number; k: number }) {
  // 마지막 과에도 바다 · 돛단배가 보상 줄 위에 보이게 (너무 멀리 내려가지 않게)
  const far = 0.08 + 0.16 * p;
  const back = useAnimatedStyle(() => ({ transform: [{ translateY: DROP(t.get()) * height * far * 0.8 }] }));
  const front = useAnimatedStyle(() => ({ transform: [{ translateY: DROP(t.get()) * height * far }] }));
  const s = (n: number) => n * k;
  const g = s(34);
  // 집: 굴뚝 · 지붕 그늘 · 창문(십자 창살) · 문 · 바닥 그림자
  const house = (x: number, base: number, bw: number, roof: string) => (
    <G key={x}>
      <Ellipse cx={x + bw / 2} cy={base + s(1)} rx={bw * 0.7} ry={s(3)} fill={INK} opacity={0.12} />
      <Rect x={x + bw * 0.66} y={base - bw * 1.38} width={bw * 0.14} height={bw * 0.36} fill="#C9826B" stroke={INK} strokeWidth={1.8} />
      <Rect x={x} y={base - bw * 0.8} width={bw} height={bw * 0.8} fill={Colors.cream} stroke={INK} strokeWidth={LINE} />
      <Rect x={x + bw * 0.55} y={base - bw * 0.8 + 1} width={bw * 0.45 - 1} height={bw * 0.8 - 2} fill="#EADFC6" opacity={0.7} />
      <Path d={`M${x - s(4)} ${base - bw * 0.8 + 1} L${x + bw / 2} ${base - bw * 1.45} L${x + bw + s(4)} ${base - bw * 0.8 + 1} Z`} fill={roof} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
      <Path d={`M${x + bw / 2} ${base - bw * 1.45} L${x + bw + s(4)} ${base - bw * 0.8 + 1} L${x + bw / 2} ${base - bw * 0.8 + 1} Z`} fill={INK} opacity={0.12} />
      <Rect x={x + bw * 0.12} y={base - bw * 0.62} width={bw * 0.22} height={bw * 0.22} fill="#BFE4EC" stroke={INK} strokeWidth={1.6} />
      <Path d={`M${x + bw * 0.23} ${base - bw * 0.62} V${base - bw * 0.4} M${x + bw * 0.12} ${base - bw * 0.51} H${x + bw * 0.34}`} stroke={INK} strokeWidth={1.2} />
      <Rect x={x + bw * 0.5} y={base - bw * 0.42} width={bw * 0.26} height={bw * 0.42} fill="#E3A35E" stroke={INK} strokeWidth={2} />
      <Circle cx={x + bw * 0.71} cy={base - bw * 0.2} r={s(1.2)} fill={INK} />
    </G>
  );
  // 나무: 잎 덩이 두 겹 + 아래 그늘 + 하이라이트
  const tree = (x: number, base: number, r: number) => (
    <G key={`t${x}`}>
      <Ellipse cx={x} cy={base + s(1)} rx={r * 0.9} ry={s(2.5)} fill={INK} opacity={0.12} />
      <Rect x={x - s(2.5)} y={base - r * 1.3} width={s(5)} height={r * 1.3} fill="#B9773F" stroke={INK} strokeWidth={2} />
      <Circle cx={x + r * 0.45} cy={base - r * 1.25} r={r * 0.7} fill="#4FAE7B" stroke={INK} strokeWidth={LINE} />
      <Circle cx={x} cy={base - r * 1.6} r={r} fill="#5CBF8A" stroke={INK} strokeWidth={LINE} />
      <Path d={`M${x + r * 0.2} ${base - r * 0.72} A${r} ${r} 0 0 0 ${x + r * 0.98} ${base - r * 1.4}`} fill="none" stroke="#3E9B62" strokeWidth={s(2.4)} strokeLinecap="round" opacity={0.6} />
      <Circle cx={x - r * 0.35} cy={base - r * 1.95} r={r * 0.28} fill="#FFFFFF" opacity={0.4} />
    </G>
  );
  // 덤불 · 꽃 · 풀 한 포기
  const bush = (x: number, base: number, r: number) => (
    <G key={`b${x}`}>
      <Path d={`M${x - r * 1.4} ${base} a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 0.9} ${-r * 0.7} a${r * 0.8} ${r * 0.8} 0 0 1 ${r * 1.2} ${-r * 0.1} a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 0.6} ${r * 0.8} Z`} fill="#6CC596" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
    </G>
  );
  const flower = (x: number, y: number, c: string) => <Circle key={`f${x}${y}`} cx={x} cy={y} r={s(2.4)} fill={c} stroke={INK} strokeWidth={1.1} />;
  const tuft = (x: number, y: number) => <Path key={`g${x}${y}`} d={`M${x - s(4)} ${y} l${s(2)} ${-s(5)} l${s(2)} ${s(5)} l${s(2)} ${-s(6)} l${s(2)} ${s(6)}`} fill="none" stroke="#5FAF83" strokeWidth={s(1.6)} strokeLinecap="round" strokeLinejoin="round" />;
  const peak = (x: number, base: number, pw: number, ph: number, c: string) => (
    <G key={`m${x}`}>
      <Path d={`M${x} ${base} L${x + pw / 2} ${base - ph} L${x + pw} ${base} Z`} fill={c} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
      <Path d={`M${x + pw * 0.33} ${base - ph * 0.66} L${x + pw / 2} ${base - ph} L${x + pw * 0.67} ${base - ph * 0.66} L${x + pw * 0.58} ${base - ph * 0.6} L${x + pw / 2} ${base - ph * 0.68} L${x + pw * 0.42} ${base - ph * 0.6} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
    </G>
  );
  const wave = (y: number, amp: number, op: number) => {
    let d = `M-4 ${y}`;
    for (let x = 0; x < w + s(30); x += s(30)) d += ` q${s(7.5)} ${-amp} ${s(15)} 0 q${s(7.5)} ${amp} ${s(15)} 0`;
    return <Path key={y} d={d} fill="none" stroke="#FFFFFF" strokeWidth={s(2)} strokeLinecap="round" opacity={op} />;
  };
  // 구름 바다 (둥근 구름 덩이를 이어 붙여요)
  const cloudFloor = (y: number, r: number, c: string, line: string) => {
    let d = `M-4 ${height + s(70)} V${y}`;
    for (let x = -4, j = 0; x < w + r; x += r * 1.5, j++) d += ` a${r} ${r * (j % 2 ? 0.8 : 1)} 0 0 1 ${r * 1.5} 0`;
    return <Path d={`${d} V${height + s(70)} Z`} fill={c} stroke={line} strokeWidth={LINE} strokeLinejoin="round" />;
  };
  // 오솔길 (마을): 가운데 선을 따라 폭이 아래 넓게 → 위 좁게 (멀어지는 원근). 아래 끝은 땅 칸보다 더 아래에서 시작해요.
  const roadPts: [number, number, number][] = [
    [w * 0.3, height + s(40), s(48)],
    [w * 0.36, g + s(60), s(30)],
    [w * 0.46 + s(4), g + s(8), s(12)],
    [w * 0.46 + s(15), g - s(24), s(4)],
  ];
  const edge = (side: number) => roadPts.map(([x, y, rw]) => `${x + (side * rw) / 2} ${y}`);
  const [l0, l1, l2, l3] = edge(-1);
  const [r0, r1, r2, r3] = edge(1);
  const road = `M${l0} C${l1} ${l2} ${l3} L${r3} C${r2} ${r1} ${r0} Z`;
  const roadMid = `M${roadPts[0][0]} ${roadPts[0][1]} C${roadPts[1][0]} ${roadPts[1][1]} ${roadPts[2][0]} ${roadPts[2][1]} ${roadPts[3][0]} ${roadPts[3][1] + s(14)}`;
  const backArt =
    kind === 'island' || kind === 'clouds' ? (
      <>
        {cloudFloor(s(46), s(22), '#FFF4F2', '#D7A7B3')}
        {kind === 'island' ? (
          <>
            {/* 무지개 (멀리) */}
            {['#F28CB1', '#FFB36B', '#FFE200', '#8FD3A8', '#8FA6DC'].map((c, j) => (
              <Path key={c} d={`M${w * 0.08 + j * s(6)} ${s(46)} A${w * 0.3 - j * s(6)} ${s(70) - j * s(6)} 0 0 1 ${w * 0.68 - j * s(6)} ${s(46)}`} fill="none" stroke={c} strokeWidth={s(6)} opacity={0.9} />
            ))}
          </>
        ) : null}
      </>
    ) : kind === 'sea' ? (
      <>
        {/* 먼 바다 (앞 바다가 더 빨리 내려가도 틈이 안 보이게 아래까지) */}
        <Rect x={-4} y={s(40)} width={w + 8} height={height + s(70)} fill="#A9D4F0" stroke={INK} strokeWidth={LINE} />
        <Path d={`M${w * 0.06} ${s(41)} C${w * 0.12} ${s(18)} ${w * 0.26} ${s(16)} ${w * 0.34} ${s(41)} Z`} fill="#B5E3C2" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        {tree(w * 0.2, s(30), s(6))}
      </>
    ) : kind === 'hills' ? (
      <>
        <Rect x={-4} y={s(44)} width={w + 8} height={height + s(70)} fill="#B5E3C2" />
        {peak(-s(20), s(46), s(150), s(42), '#B7A6DA')}
        {peak(w * 0.5, s(46), s(130), s(38), '#9F8CCB')}
        {peak(w * 0.28, s(46), s(120), s(32), '#C4B6E2')}
      </>
    ) : (
      <>
        {/* 아주 먼 언덕 (옅은 푸른빛 · 윤곽 얇게) + 작은 집 실루엣 */}
        <Path d={`M-4 ${s(16)} C${w * 0.18} ${-s(8)} ${w * 0.36} ${-s(4)} ${w * 0.5} ${s(10)} C${w * 0.66} ${-s(10)} ${w * 0.86} ${-s(8)} ${w + 4} ${s(8)} V${height + s(90)} H-4 Z`} fill="#D3EBDC" stroke="#9FC7AE" strokeWidth={1.4} />
        {[0.2, 0.27, 0.7, 0.78].map((fx, j) => (
          <Path key={fx} d={`M${w * fx} ${s(8 + j)} v${-s(6)} l${s(5)} ${-s(5)} l${s(5)} ${s(5)} v${s(6)} Z`} fill="#F4EEDD" stroke="#9FC7AE" strokeWidth={1.1} />
        ))}
        <Path d={`M-4 ${s(40)} C${w * 0.2} ${s(6)} ${w * 0.42} ${s(10)} ${w * 0.6} ${s(30)} C${w * 0.75} ${s(12)} ${w * 0.9} ${s(8)} ${w + 4} ${s(22)} V${height + s(90)} H-4 Z`} fill="url(#blnBackGrass)" stroke={INK} strokeWidth={LINE} />
        {tree(w * 0.48, s(28), s(9))}
        {tree(w * 0.55, s(31), s(6))}
        {tree(w * 0.86, s(20), s(8))}
        {bush(w * 0.2, s(34), s(8))}
      </>
    );
  const frontArt =
    kind === 'clouds' ? (
      cloudFloor(g - s(10), s(30), '#FFFFFF', INK)
    ) : kind === 'island' ? (
      <>
        {cloudFloor(g + s(6), s(30), '#FFFFFF', INK)}
        {/* 떠 있는 섬 (도착): 풀밭 · 흙 · 나무 · 노란 깃발 */}
        <Path d={`M${w * 0.5} ${g - s(16)} H${w * 0.94} L${w * 0.86} ${g + s(10)} L${w * 0.74} ${g + s(26)} L${w * 0.6} ${g + s(10)} Z`} fill="#D9A26A" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        <Path d={`M${w * 0.48} ${g - s(14)} C${w * 0.56} ${g - s(34)} ${w * 0.86} ${g - s(34)} ${w * 0.96} ${g - s(14)} Z`} fill="#8FD3A8" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        {tree(w * 0.6, g - s(22), s(9))}
        <Path d={`M${w * 0.82} ${g - s(28)} V${g - s(62)}`} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
        <Path d={`M${w * 0.82} ${g - s(62)} L${w * 0.82 + s(22)} ${g - s(55)} L${w * 0.82} ${g - s(48)} Z`} fill={Colors.yellow} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      </>
    ) : kind === 'sea' ? (
      <>
        <Path d={`M-4 ${g - s(6)} H${w + 4} V${height + s(70)} H-4 Z`} fill="#8FC6EC" stroke={INK} strokeWidth={LINE} />
        {wave(g + s(12), s(4), 0.7)}
        {wave(g + s(32), s(4), 0.5)}
        {wave(g + s(54), s(4), 0.35)}
        {/* 돛단배 */}
        <Path d={`M${w * 0.62} ${g - s(8)} h${s(40)} l${-s(6)} ${s(10)} h${-s(28)} Z`} fill="#F28CB1" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d={`M${w * 0.62 + s(20)} ${g - s(10)} V${g - s(44)} L${w * 0.62 + s(38)} ${g - s(12)} Z`} fill={Colors.cream} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
      </>
    ) : kind === 'hills' ? (
      <>
        <Path d={`M-4 ${g} C${w * 0.2} ${g - s(30)} ${w * 0.45} ${g - s(8)} ${w * 0.62} ${g - s(18)} C${w * 0.8} ${g - s(28)} ${w * 0.92} ${g - s(10)} ${w + 4} ${g - s(4)} V${height + s(70)} H-4 Z`} fill="#8FD3A8" stroke={INK} strokeWidth={LINE} />
        {tree(w * 0.14, g - s(16), s(9))}
        {tree(w * 0.24, g - s(18), s(7))}
        {tree(w * 0.74, g - s(18), s(10))}
        {tree(w * 0.86, g - s(14), s(8))}
      </>
    ) : (
      <>
        <Path d={`M-4 ${g} C${w * 0.25} ${g - s(26)} ${w * 0.62} ${g - s(26)} ${w + 4} ${g} V${height + s(70)} H-4 Z`} fill="url(#blnGrass)" stroke={INK} strokeWidth={LINE} />
        {/* 들판 줄무늬 (밭고랑) */}
        {[0.42, 0.6, 0.8].map((fy) => (
          <Path key={fy} d={`M-4 ${g + height * fy * 0.5} C${w * 0.3} ${g + height * fy * 0.5 - s(10)} ${w * 0.7} ${g + height * fy * 0.5 - s(10)} ${w + 4} ${g + height * fy * 0.5}`} fill="none" stroke="#7CC79A" strokeWidth={s(3)} opacity={0.5} />
        ))}
        {/* 오솔길: 화면 아래 끝(땅 칸 밖)에서 넓게 시작해 가운데 집 문 앞으로 좁아져요 — 끝은 집 뒤로 숨어 잘린 데가 안 보여요 */}
        <Path d={road} fill="#F6E7C1" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d={roadMid} fill="none" stroke="#D9C08E" strokeWidth={s(2)} strokeLinecap="round" strokeDasharray={`${s(6)} ${s(7)}`} opacity={0.7} />
        {/* 울타리 */}
        {[0, 1, 2, 3, 4].map((j) => (
          <Rect key={`fc${j}`} x={w * 0.62 + j * s(9)} y={g - s(2) + j * s(1.2)} width={s(2.6)} height={s(9)} rx={s(1)} fill="#FFF8E6" stroke={INK} strokeWidth={1.1} />
        ))}
        <Path d={`M${w * 0.62} ${g + s(2)} L${w * 0.62 + s(40)} ${g + s(7)}`} stroke={INK} strokeWidth={1.2} />
        {house(w * 0.1, g - s(10), s(32), '#F28CB1')}
        {house(w * 0.7, g - s(13), s(36), '#8FA6DC')}
        {tree(w * 0.3, g - s(15), s(10))}
        {tree(w * 0.9, g - s(4), s(9))}
        {bush(w * 0.06, g + s(4), s(9))}
        {bush(w * 0.84, g + s(8), s(8))}
        {house(w * 0.46, g - s(19), s(24), '#FF7A59')}
        {[
          [0.16, 26, '#F28CB1'],
          [0.22, 34, Colors.yellow],
          [0.66, 30, '#FFFFFF'],
          [0.74, 40, '#F28CB1'],
          [0.9, 28, Colors.yellow],
          [0.12, 48, '#FFFFFF'],
        ].map(([fx, dy, c]) => flower(w * Number(fx), g + s(Number(dy)), String(c)))}
        {[
          [0.24, 20],
          [0.58, 36],
          [0.82, 22],
          [0.08, 34],
          [0.7, 54],
        ].map(([fx, dy]) => tuft(w * fx, g + s(dy)))}
      </>
    );
  // 지붕 · 나무 꼭대기가 땅 그림 칸 위로 솟아요 → 칸을 위로 넉넉히 늘리고 그림은 그만큼 내려 그려요 (잘리지 않게)
  const head = s(70);
  // 아래로도 넉넉히 (내려가도 화면 아래에 틈이 안 보이게)
  const foot = s(60);
  return (
    <>
      <Layer style={[at(0, top - s(26) - head, w, height + s(26) + head + foot), back]}>
        <Svg width={w} height={height + s(26) + head + foot}>
          <Defs>
            <LinearGradient id="blnBackGrass" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#C4EBCF" />
              <Stop offset="0.5" stopColor="#ACDDBB" />
            </LinearGradient>
          </Defs>
          <G transform={`translate(0 ${head})`}>{backArt}</G>
        </Svg>
      </Layer>
      <Layer style={[at(0, top - head, w, height + head + foot), front]}>
        <Svg width={w} height={height + head + foot}>
          <Defs>
            <LinearGradient id="blnGrass" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#A2DDB6" />
              <Stop offset="0.35" stopColor="#8FD3A8" />
              <Stop offset="1" stopColor="#74C091" />
            </LinearGradient>
          </Defs>
          <G transform={`translate(0 ${head})`}>{frontArt}</G>
        </Svg>
      </Layer>
    </>
  );
});

/** 팔로로 자리 (바구니 안 · 몸 아래 40%는 바구니 앞판 뒤로 · 눈과 팔은 테 위로 또렷하게) */
const RIDER_W = 62;
const RIM_Y = 246;
const RIDER_BOTTOM = RIM_Y + RIDER_W * (332 / 520) * 0.4;

/**
 * 열기구: 아래에서 떠올라(2.2초) 꼭대기를 축으로 살랑 흔들려요.
 * 팔로로는 바구니 안에 타요 — 뒤(줄 · 풍선 · 바구니 안쪽) → 팔로로 → 바구니 앞판(테 · 엮은 줄) 순서로 그려 아랫몸이 앞판 뒤로 들어가요.
 * 팔로로는 바구니 안에서 살짝 통통 뛰고, 풍선이 기울면 반대로 몸을 살짝 기울여 균형을 잡아요.
 */
const Balloon = memo(function Balloon({ rise, sway, short, prog, left, top, bk, lift }: { rise: SharedValue<number>; sway: SharedValue<number>; short: boolean; prog: SceneProgress; left: number; top: number; bk: number; lift: number }) {
  // 버너 '화르륵' 하고 떠올라요
  useSceneSound([['burner', short ? 0 : 150]]);
  const bounce = useClock(1700, { delay: short ? 600 : 2300, rest: 0 });
  const upA = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - UP(rise.get())) * lift * 0.8 }] }));
  const swayA = useAnimatedStyle(() => {
    const s = Math.sin(sway.get() * Math.PI * 2);
    return { transform: [{ translateY: -6 * bk * (0.5 - 0.5 * Math.cos(sway.get() * Math.PI * 2)) }, { rotate: `${3 * s}deg` }] };
  });
  // 바구니 안에서 살짝 통통 + 풍선이 기우는 반대로 몸을 기울여 균형
  const riderA = useAnimatedStyle(() => {
    const b = 0.5 - 0.5 * Math.cos(bounce.get() * Math.PI * 2);
    return { transform: [{ translateY: -2 * b * bk }, { rotate: `${-1.8 * Math.sin(sway.get() * Math.PI * 2)}deg` }] };
  });
  const W = BW * bk;
  const H = BH * bk;
  const back = useMemo(() => <BalloonBack w={W} h={H} />, [W, H]);
  const front = useMemo(() => <BasketFront w={W} h={H} />, [W, H]);
  const rw = RIDER_W * bk;
  const rh = rw * HERO.lashBody.ratio;
  return (
    <Layer style={[at(left, top, W, H), upA]}>
      <Layer style={[StyleSheet.absoluteFill, styles.topOrigin, swayA]}>
        {back}
        {/* 노을빛이 팔로로 뒤에서 은은하게 */}
        <Glow w={rw * 1.6} h={rh * 1.5} color="#FFE3A0" opacity={0.75} style={at(80 * bk - rw * 0.8, RIDER_BOTTOM * bk - rh * 1.3)} />
        <Layer style={[at(80 * bk - rw / 2, RIDER_BOTTOM * bk - rh, rw, rh), styles.bottomOrigin, riderA]}>
          <DressedHero hero="lashBody" w={rw} prog={prog} popDelay={short ? 700 : 2400} />
        </Layer>
        {front}
      </Layer>
    </Layer>
  );
});

/** 바구니 앞판: 테 띠 + 엮은 몸통 (팔로로 아랫몸 앞에) */
const BasketFront = memo(function BasketFront({ w, h }: { w: number; h: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { width: w, height: h }]}>
      <Svg width={w} height={h} viewBox={`0 0 ${BW} ${BH}`}>
        <Defs>
          <LinearGradient id="basketWood" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#EDB46E" />
            <Stop offset="1" stopColor="#D48F48" />
          </LinearGradient>
        </Defs>
        <Path d={`M42 ${RIM_Y + 6} H118 L113 274 Q112 278 108 278 H52 Q48 278 47 274 Z`} fill="url(#basketWood)" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        <Path d={`M56 ${RIM_Y + 9} V276 M68 ${RIM_Y + 9} V277 M80 ${RIM_Y + 9} V277 M92 ${RIM_Y + 9} V277 M104 ${RIM_Y + 9} V276 M45 266 H115`} stroke={INK} strokeWidth={1.4} opacity={0.28} />
        <Rect x={38} y={RIM_Y} width={84} height={9} rx={4} fill="#B9773F" stroke={INK} strokeWidth={LINE} />
        <Path d={`M44 ${RIM_Y + 3} H116`} stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" opacity={0.35} />
      </Svg>
    </View>
  );
});

/** 풍선 · 줄 · 바구니 안쪽 (팔로로 뒤) */
const BalloonBack = memo(function BalloonBack({ w, h }: { w: number; h: number }) {
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${BW} ${BH}`}>
      <Defs>
        <ClipPath id="balloonEnv">
          <Path d={ENVELOPE} />
        </ClipPath>
        <RadialGradient id="balloonShade" cx="36%" cy="30%" r="72%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.38} />
          <Stop offset="0.42" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="1" stopColor={INK} stopOpacity={0.34} />
        </RadialGradient>
      </Defs>
      {/* 줄 네 가닥 (목 → 바구니 뒤 테) */}
      <Path d="M66 188 L43 232 M94 188 L117 232 M74 188 L62 232 M86 188 L98 232" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      {/* 풍선 천: 일곱 폭 줄무늬 + 그늘 + 반짝 */}
      <G clipPath="url(#balloonEnv)">
        {GORES.map((g) => (
          <Path key={g.d} d={g.d} fill={g.c} />
        ))}
        {SEAMS.map((d) => (
          <Path key={d} d={d} fill="none" stroke={INK} strokeWidth={1.6} opacity={0.5} />
        ))}
        <Rect x={0} y={0} width={BW} height={180} fill="url(#balloonShade)" />
        <Path d="M0 150 C40 160 120 160 160 150 L160 180 L0 180 Z" fill={INK} opacity={0.12} />
      </G>
      <Path d={ENVELOPE} fill="none" stroke={INK} strokeWidth={2.8} strokeLinejoin="round" />
      <Path d="M36 46 C38 32 48 20 60 15" fill="none" stroke="#FFFFFF" strokeWidth={6} strokeLinecap="round" opacity={0.75} />
      <Ellipse cx={33} cy={58} rx={3.2} ry={4.5} fill="#FFFFFF" opacity={0.75} />
      {/* 치마 (목 아래 천) */}
      <Path d="M62 175 L98 175 L94 190 L66 190 Z" fill={Colors.purple} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
      {/* 바구니 뒤 테 + 어두운 안쪽 */}
      <Rect x={42} y={232} width={76} height={RIM_Y - 232 + 4} fill="#7E4A22" stroke={INK} strokeWidth={2} />
      <Rect x={40} y={229} width={80} height={6} rx={3} fill="#A86A35" stroke={INK} strokeWidth={2} />
    </Svg>
  );
});

const styles = StyleSheet.create({
  topOrigin: { transformOrigin: '50% 0%' },
  bottomOrigin: { transformOrigin: '50% 100%' },
});
