import { Image } from 'expo-image';
import { useId, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Pattern, Polygon, Rect, Text as SvgText, TSpan } from 'react-native-svg';

import { PText, tightLines } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { cardColor, cardDark, resolveDesign, type CardDesign } from '@/data/poster-colors';
import { HANGUL, posterLineWidth, runFont, SCRIPT_RUNS } from '@/lib/script-fonts';

/*
 * 대표 카드 그림 (디자인 20가지 · 고른 색 · 적은 문구). 시안: 카드 고르기 보드(2026-12-04)에서 고른 N2 N4–N7 N10 · A2 A6 A7 A9 A14 A15 · B2 B4 B5 B8–B12.
 * 시안 카드 좌표로 적고, 칸 크기에 맞게 통째로 줄이거나 늘려요 (긴 칸은 옆으로, 높은 칸은 위아래로 늘어나요).
 * 예전 디자인(줄무늬 띠 · 물결 · 사선 띠 · 말풍선 · 큰 글자 · 반반)은 136 × 170, 새 디자인 14가지는 시안 그대로 132 × 166 좌표예요.
 * 늘릴 때 transform: scale 을 쓰면 iOS 는 글자 · SVG 를 작은 크기로 그린 그림을 늘려서 흐려져요.
 * 그래서 좌표 · 크기 · 글자 크기에 배율(k)을 곱해 실제 크기로 그리고, SVG 는 viewBox 로 늘려요 (상세 화면 큰 포스터도 또렷해요).
 * 부모 칸을 꽉 채워요 (absoluteFill) — 칸 모양 · 테두리 · 둥글기는 부모가 정해요.
 * 뺀 디자인(큰 원 · 무대 캐릭터 · 무대 조명 · 체크 띠)은 data/poster-colors 의 resolveDesign 으로 비슷한 새 디자인이 돼요.
 */

const INK = '#1E1A2B';
const YELLOW = '#FFE200';
const PINK = '#D0798E';
const PURPLE = '#493087';
const SKY = '#8FA6DC';
const CREAM = '#FBF6EA';
const WHITE = '#FFFFFF';
const GRAY = '#8b8597';

/** 새 디자인 (시안 132 × 166 좌표) */
const MOCK_132: ReadonlySet<CardDesign> = new Set<CardDesign>(['polaroid', 'note', 'film', 'rainbow', 'hill', 'flag', 'ticket', 'game', 'neon', 'cassette', 'comic', 'counter', 'jersey', 'stamp']);

/**
 * bg: 바탕 · acc: 무늬 색 · acc2: 무늬 색이 글자 색과 같으면 핑크 · text: 글자 색 (어두운 바탕은 노랑)
 * light: 빛 (조명 · 테두리) · shade: 그림자
 */
type Look = { bg: string; acc: string; acc2: string; text: string; dark: boolean; shade: string };

/** 시안 좌표 → 실제 크기 (배율 k 를 곱하는 값들) */
const SCALED_KEYS = ['left', 'right', 'top', 'bottom', 'width', 'height', 'borderRadius', 'borderWidth', 'borderTopWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderRightWidth', 'fontSize', 'lineHeight', 'letterSpacing', 'paddingTop', 'marginTop'] as const;
type ScaledKey = (typeof SCALED_KEYS)[number];
const scaled = <S extends Partial<Record<ScaledKey, unknown>>>(style: S, k: number): S => {
  const sized: Partial<Record<ScaledKey, number>> = {};
  for (const key of SCALED_KEYS) {
    const v = style[key];
    if (typeof v === 'number') sized[key] = v * k;
  }
  return { ...style, ...sized };
};
const lookOf = (hex: string): Look => {
  const c = cardColor(hex);
  const dark = cardDark(hex);
  const text = dark ? YELLOW : INK;
  const acc = c?.acc ?? (dark ? YELLOW : PINK);
  return { bg: hex, acc, acc2: acc === text ? PINK : acc, text, dark, shade: dark ? 'rgba(0,0,0,0.22)' : 'rgba(30,26,43,0.12)' };
};
/** 흰 바탕 위에 올릴 무늬 색 (밝은 카드의 흰 무늬는 핑크로) */
const vis = (c: string, look: Look) => (c === WHITE && !look.dark ? PINK : c);
/** 흰 종이 위 글자 색 (어두운 카드는 바탕색 · 잉크 카드는 잉크) */
const onWhite = (look: Look) => (look.dark && look.bg !== INK ? look.bg : INK);

/** 그릴 수 있는 디자인 key 면 그대로, 예전 · 모르는 key 는 resolveDesign 으로 바꿔요 */
export function CardArt({ design, color, words, style, safeTop = 0, testID }: { design?: string | null; color: string; words: string[]; style?: StyleProp<ViewStyle>; safeTop?: number; testID?: string }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const d = resolveDesign(design);
  return (
    <View
      testID={testID}
      pointerEvents="none"
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[StyleSheet.absoluteFill, { backgroundColor: color, overflow: 'hidden' }, style]}>
      {box && box.w > 0 && box.h > 0 ? <Art design={d} look={lookOf(color)} words={words} w={box.w} h={box.h} safeTop={safeTop} /> : null}
    </View>
  );
}

function Art({ design, look, words, w, h, safeTop }: { design: CardDesign; look: Look; words: string[]; w: number; h: number; safeTop: number }) {
  const [bw, bh] = MOCK_132.has(design) ? [132, 166] : [136, 170];
  const k = Math.min(w / bw, h / bh);
  // 시안 좌표로 본 칸 크기 (W × H) — 실제로는 k 배 (w × h)
  const W = w / k;
  const H = h / k;
  const down = Math.max(0, safeTop / k - 8);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Deco design={design} look={look} W={W} H={H} k={k} words={words} down={down} />
      <Words design={design} look={look} words={words} W={W} H={H} k={k} down={down} />
    </View>
  );
}

/** 글자 위 여백 (왼쪽 위 글자 모두 같은 높이) */
const TEXT_TOP = 18;
/** Anton 글자 칸 위 → 글자 바닥선 (글자 크기 1 기준 · 시안과 같은 값) */
const ANTON_ASC = 0.88;
const ANTON_LH = 1.02;

/** 가장 긴 줄이 자리 폭에 들어가는 글자 크기 — 글자마다 잰 폭으로 (W · M 같은 넓은 글자도 안 잘리게 · 4% 여유) */
const fitSize = (words: string[], size: number, room: number, font: 'anton' | 'unbounded') => {
  const longest = Math.max(1, ...words.map((x) => posterLineWidth(x, font)));
  return Math.min(size, (room * 0.96) / longest);
};

/** 글자 자리 · 크기 · 글꼴 (시안 그대로) */
function Words({ design, look, words, W, H, k, down }: { design: CardDesign; look: Look; words: string[]; W: number; H: number; k: number; down: number }) {
  const t = words.join('\n');
  const anton = design !== 'stripe';
  const font = anton ? Font.poster : Font.display;
  // 영문 · 숫자는 디자인 글꼴, 한글 · 일본어 · 중국어는 홈 닉네임 글꼴 (lib/script-fonts)
  const runs = t.split(SCRIPT_RUNS).map((part, i) => (part ? <Text key={i} style={{ fontFamily: runFont(part, font) }}>{part}</Text> : null));
  const txt = (size: number, room: number, pos: ViewStyle, color = look.text) => {
    const fs = fitSize(words, size, room, anton ? 'anton' : 'unbounded');
    if (down && typeof pos.top === 'number') pos = { ...pos, top: pos.top + down };
    // 줄 간격은 시안처럼 촘촘히 (윗부분이 안 잘리게 tightLines)
    // testID: 카드 문구 (장식 숫자 · 글자와 구분해서 scripts/qa 가 문구가 카드 안에 있는지 재요)
    return <PText testID="card-words" style={[styles.w, scaled({ ...pos, ...tightLines(fs, anton ? ANTON_LH : 0.98), letterSpacing: anton ? 0 : -0.5 }, k), { fontFamily: font, color }]}>{runs}</PText>;
  };
  // 글자는 특수 모양(말풍선 · 폴라로이드 사진 칸 · 카세트 라벨 · 우표 그림 칸)만 빼고 모두 왼쪽 위 (위 18) —
  // 왼쪽 아래는 챌린지 카드에서 프로필 사진이 덮어요 (사용자 결정 2026-12-04)
  switch (design) {
    case 'stripe':
      return txt(29, W - 26, { left: 14, top: TEXT_TOP });
    case 'diag':
      // 위 사선 띠(36) 바로 아래
      return txt(32, W - 22, { left: 12, top: 36 + 12 });
    case 'bubble':
      // 말풍선 오른쪽 안쪽 선(시안 좌표 약 119)까지 — 100 이면 긴 낱말이 말풍선 선에 닿았어요
      return txt(32, 90, { left: 24, top: 34 }, INK);
    case 'big': {
      const sh = look.acc !== look.text ? look.acc : look.bg === INK ? PINK : INK;
      return (
        <>
          {txt(47, W - 25, { left: 15, top: TEXT_TOP + 3 }, sh)}
          {txt(47, W - 25, { left: 12, top: TEXT_TOP })}
        </>
      );
    }
    case 'wave':
    case 'half':
      return txt(32, W - 22, { left: 12, top: TEXT_TOP });
    case 'polaroid':
      // 사진 칸 안
      return txt(32, W - 36, { left: 18, top: 19 });
    case 'film':
      // 오른쪽 필름 띠 앞까지
      return txt(32, W - 50, { left: 14, top: TEXT_TOP });
    case 'game':
      // 두꺼운 게임기 테두리 안
      return txt(32, W - 32, { left: 16, top: TEXT_TOP });
    case 'cassette':
      // 흰 라벨 안 · 잉크 글자
      return txt(28, W - 36, { left: 19, top: TEXT_TOP }, INK);
    case 'jersey':
      // 오른쪽 옆 줄무늬 앞까지
      return txt(32, W - 38, { left: 14, top: TEXT_TOP });
    case 'stamp':
      // 우표 그림 칸 안
      return txt(32, W - 48, { left: 24, top: 26 });
    case 'note':
    case 'neon':
      // 형광펜 · 네온 빛은 글자 모양에 맞춰 그려야 해서 SVG 글자로
      return <SvgWords mode={design} look={look} words={words} W={W} H={H} k={k} top={TEXT_TOP + down} room={design === 'note' ? W - 32 : W - 28} />;
    case 'rainbow':
    case 'hill':
    case 'flag':
    case 'ticket':
    case 'comic':
    case 'counter':
      return txt(32, W - 28, { left: 14, top: TEXT_TOP });
  }
}

/**
 * 형광펜 길이용 글자 폭: 크기 맞추기(posterLineWidth)는 한글을 1로 넉넉히 세는데, 실제 한글 글꼴(Black Han Sans)은 약 0.8이라
 * 그대로 쓰면 한글 줄 형광펜이 글자보다 길게 삐져나왔어요 (아이폰에서 확인 · 2026-12-04)
 */
const inkWidth = (word: string) => posterLineWidth(word, 'anton') - [...word].filter((ch) => HANGUL.test(ch)).length * 0.2;

/** 형광펜 줄 색 (시안 A6) */
const highlightOf = (look: Look) => {
  if (look.bg === YELLOW) return 'rgba(208,121,142,0.75)';
  if (look.acc2 === PURPLE || look.acc2 === YELLOW) return 'rgba(255,226,0,0.9)';
  // 어두운 바탕 + 흰 무늬(로즈 핑크): 흰 형광펜 위 노랑 글자가 안 보여서 보라로
  if (look.acc2 === WHITE) return look.dark ? 'rgba(73,48,135,0.75)' : 'rgba(255,255,255,0.7)';
  return look.acc2;
};
/** 네온 빛 색 (고른 색이 빛 색 · 시안 B5) */
const neonOf = (look: Look) => {
  if (look.dark) return look.bg === INK ? PINK : look.acc2 === WHITE ? '#FFD6E0' : look.acc2;
  return look.bg === CREAM ? YELLOW : look.bg;
};

/**
 * SVG 로 그리는 글자 (형광펜 노트 · 네온 사인). 줄마다 바닥선 = 위 + 0.88 × 글자 크기 (시안 T 와 같아요).
 * 네온 빛은 SVG 흐림 효과(filter)가 앱에서 잘 안 그려져서 굵기가 다른 선을 겹쳐 그려요 (넓고 옅은 빛 → 색 선 → 흰 심).
 */
function SvgWords({ mode, look, words, W, H, k, top, room }: { mode: 'note' | 'neon'; look: Look; words: string[]; W: number; H: number; k: number; top: number; room: number }) {
  const fs = fitSize(words, 32, room, 'anton');
  const x = 14;
  const base = (i: number) => top + ANTON_ASC * fs + i * fs * ANTON_LH;
  const line = (word: string, i: number, paint: { fill: string; stroke?: string; strokeWidth?: number; strokeOpacity?: number }) => (
    <SvgText x={x} y={base(i)} fontFamily={Font.poster} fontSize={fs} strokeLinejoin="round" {...paint}>
      {word.split(SCRIPT_RUNS).map((part, j) => (part ? <TSpan key={j} fontFamily={runFont(part, Font.poster)}>{part}</TSpan> : null))}
    </SvgText>
  );
  let body: ReactNode;
  if (mode === 'note') {
    const hl = highlightOf(look);
    body = words.map((word, i) => (
      <G key={i}>
        <Rect x={x - 3} y={base(i) - fs * 0.38} width={inkWidth(word) * fs + 6} height={fs * 0.42} rx={2} fill={hl} />
        {line(word, i, { fill: look.text })}
      </G>
    ));
  } else {
    const glow = neonOf(look);
    body = words.map((word, i) => (
      <G key={i}>
        {line(word, i, { fill: 'none', stroke: glow, strokeWidth: 7, strokeOpacity: 0.16 })}
        {line(word, i, { fill: 'none', stroke: glow, strokeWidth: 4.4, strokeOpacity: 0.35 })}
        {line(word, i, { fill: 'none', stroke: glow, strokeWidth: 2.6 })}
        {line(word, i, { fill: 'none', stroke: '#fff', strokeWidth: 0.9 })}
      </G>
    ));
  }
  return (
    <Svg testID="card-words" style={[StyleSheet.absoluteFill, styles.svgWords]} width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`}>
      {body}
    </Svg>
  );
}

/** 무늬 (글자 뒤) */
function Deco({ design, look, W, H, k, words, down }: { design: CardDesign; look: Look; W: number; H: number; k: number; words: string[]; down: number }) {
  const { acc } = look;
  // 시안 좌표 그대로 적고 실제 크기로 (z: 스타일 · svg: SVG 칸 크기 + viewBox)
  const z = <S extends ViewStyle>(style: S): S => scaled(style, k);
  const svg = (vw: number, vh: number) => ({ width: vw * k, height: vh * k, viewBox: `0 0 ${vw} ${vh}` });
  switch (design) {
    case 'stripe':
      return (
        <>
          <Svg style={StyleSheet.absoluteFill} {...svg(W, H)}>
            <Slants w={W} h={H} gap={30} width={15} color="rgba(255,255,255,0.2)" />
          </Svg>
          <View style={[styles.band, z({ left: -16, right: -16, top: H * 0.6, height: 44, borderTopWidth: 2, borderBottomWidth: 2, backgroundColor: acc })]} />
        </>
      );
    case 'wave':
      return (
        <Svg style={z({ position: 'absolute', left: -3, bottom: -3 })} width={(W + 6) * k} height={66 * k} viewBox="0 0 168 80" preserveAspectRatio="none">
          <Path d="M0 26 C21 6,42 6,63 26 S105 46,126 26 S168 6,189 26 V90 H0Z" fill={acc} stroke={INK} strokeWidth={2.5} />
          <Path d="M0 52 C21 32,42 32,63 52 S105 72,126 52 S168 32,189 52" fill="none" stroke={INK} strokeWidth={2.5} />
        </Svg>
      );
    case 'diag':
      return (
        <View style={[styles.edge, z({ top: 0, height: 36, borderBottomWidth: 2.5 })]}>
          {/* 줄무늬는 아래 선(2.5) 위까지만 — 선 아래로 줄 끝이 삐져나오지 않게 (2026-12-04) */}
          <Svg style={z({ position: 'absolute', left: 0, top: 0 })} {...svg(W, 33.5)}>
            <Rect x={0} y={0} width={W} height={33.5} fill={acc} />
            <Slants w={W} h={33.5} gap={20} width={10} color={INK} />
          </Svg>
        </View>
      );
    case 'bubble':
      return (
        <Svg style={{ position: 'absolute', left: 0, top: 0 }} width={132 * k} height={166 * k} viewBox="0 0 163 205">
          <Path d="M36 24H127Q147 24 147 44V122Q147 142 127 142H70L46 168L50 142H36Q16 142 16 122V44Q16 24 36 24Z" fill="#fff" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        </Svg>
      );
    case 'big':
      return null;
    case 'half':
      return (
        <Svg style={StyleSheet.absoluteFill} {...svg(W, H)}>
          <Polygon points={`0,${H * 0.7} ${W},${H * 0.44} ${W},${H} 0,${H}`} fill={acc} />
          <Line x1={0} y1={H * 0.7} x2={W} y2={H * 0.44} stroke={INK} strokeWidth={2.5} />
        </Svg>
      );
    default:
      return <Frame design={design} look={look} W={W} H={H} k={k} words={words} down={down} />;
  }
}

/* ---------- 새 디자인 14가지 (시안 132 × 166 좌표) ----------
 * 칸이 시안보다 넓거나 높으면 dx = W − 132 · dy = H − 166 만큼 오른쪽 · 아래 것을 옮기고, 틀(폴라로이드 · 카세트 · 우표 · 게임기)은 늘려요.
 * 작은 목록(44px)에도 그려져서, 많은 칸(벽돌 · 구멍 · 바코드 · 땅)은 하나의 Path 로 묶어 그려요.
 */

const HEART = 'M0 7 C-9 0,-9 -8,-3.5 -8 C-1 -8,0 -6,0 -4.5 C0 -6,1 -8,3.5 -8 C9 -8,9 0,0 7Z';
const PLANE = 'M0 -7 L1.6 -2 L7 1 L7 2.6 L1.6 1 L1.2 5 L3 6.4 L3 7.6 L0 6.8 L-3 7.6 L-3 6.4 L-1.2 5 L-1.6 1 L-7 2.6 L-7 1 L-1.6 -2Z';
const PX_HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const PX_STAR = ['..#..', '.###.', '#####', '.###.', '.#.#.'];
const BARS = [2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 2];
/** 팔로 그림 (c-upright 480 × 306) 높이 / 폭 */
const PAL_RATIO = 306 / 480;

const n1 = (v: number) => Math.round(v * 10) / 10;
const rectPath = (x: number, y: number, w: number, h: number) => `M${n1(x)} ${n1(y)}h${n1(w)}v${n1(h)}h${n1(-w)}Z`;
const roundRectPath = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const circlePath = (cx: number, cy: number, r: number) => `M${n1(cx - r)} ${n1(cy)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const starPoints = (cx: number, cy: number, R: number, r: number, n = 5, rot = -90) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    const rr = i % 2 ? r : R;
    return `${n1(cx + rr * Math.cos(a))},${n1(cy + rr * Math.sin(a))}`;
  }).join(' ');
const pixelPath = (ox: number, oy: number, rows: string[], size: number) =>
  rows.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? rectPath(ox + x * size, oy + y * size, size, size) : ''))).join('');
/** 바코드 막대 (가로로 놓인 막대 묶음): 왼쪽 위 (x, y) · 길이 len 을 따라 막대를 쌓아요 · thick: 막대 길이 */
const barcodePath = (x: number, y: number, len: number, thick: number, vertical: boolean) => {
  let d = '';
  for (let at = 0, i = 0; at < len - 1; i++) {
    const bw = (BARS[i % BARS.length] ?? 1) * 0.9;
    if (i % 2 === 0) d += vertical ? rectPath(x, y + at, thick, bw) : rectPath(x + at, y, bw, thick);
    at += bw + 0.9;
  }
  return d;
};

/** 팔로 그림 (노랑 카드는 보라 팔로, 나머지는 노랑 팔로) — 카드 테두리에서 3 이상 안쪽에 둬요 */
function Pallo({ look, x, y, w, k }: { look: Look; x: number; y: number; w: number; k: number }) {
  const purple = look.bg === YELLOW;
  return (
    <Image
      // 색이 바뀌어 그림이 바뀌면 새로 그려요 — 웹에서 그림을 바꾸는 도중에 빈 칸으로 남는 일이 있었어요
      key={purple ? 'purple' : 'yellow'}
      source={purple ? require('@/assets/characters/c-upright-purple.png') : require('@/assets/characters/c-upright-yellow.png')}
      contentFit="contain"
      style={{ position: 'absolute', left: x * k, top: y * k, width: w * k, height: w * PAL_RATIO * k }}
    />
  );
}

function Frame({ design, look, W, H, k, words, down }: { design: CardDesign; look: Look; W: number; H: number; k: number; words: string[]; down: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const dx = W - 132;
  const dy = H - 166;
  const { bg, acc2, dark } = look;
  const box = (children: ReactNode) => (
    <Svg style={StyleSheet.absoluteFill} width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`}>
      {children}
    </Svg>
  );
  const label = (x: number, y: number, t: string, size: number, color: string, anchor: 'start' | 'end' | 'middle' = 'start') => (
    <SvgText x={x} y={y} fontFamily={Font.poster} fontSize={size} fill={color} textAnchor={anchor} letterSpacing={0.3}>
      {t}
    </SvgText>
  );
  switch (design) {
    case 'polaroid': {
      // 흰 사진 틀 안에 고른 색 · 아래 흰 칸에 작은 하트
      const heart = acc2 === YELLOW || acc2 === WHITE ? PINK : acc2;
      return box(
        <>
          <Rect x={0} y={0} width={W} height={H} fill="#fff" />
          <Rect x={10} y={10} width={W - 20} height={H - 52} rx={3} fill={bg} stroke={INK} strokeWidth={2} />
          <G transform={`translate(${W - 28} ${H - 20})`}>
            <Path d={HEART} fill={heart} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          </G>
        </>,
      );
    }
    case 'note': {
      // 줄 노트 + 오른쪽 핑크 여백 선 (형광펜은 글자 쪽 SvgWords)
      let rows = '';
      for (let y = 30; y < H; y += 15) rows += `M0 ${y}H${n1(W)}`;
      return box(
        <>
          <Path d={rows} stroke={dark ? 'rgba(255,255,255,0.18)' : 'rgba(30,26,43,0.14)'} strokeWidth={1.2} />
          <Line x1={W - 12} y1={0} x2={W - 12} y2={H} stroke={PINK} strokeWidth={1.5} strokeOpacity={bg === PINK ? 0.5 : 0.9} />
        </>,
      );
    }
    case 'film': {
      // 오른쪽 세로 필름 띠 (구멍 뚫린 검은 띠)
      let holes = '';
      for (let y = 5; y < H; y += 14) holes += roundRectPath(W - 17, y, 10, 7, 1.5);
      return box(
        <>
          <Rect x={W - 24} y={0} width={24} height={H} fill={bg === INK ? '#3b3450' : INK} />
          <Path d={holes} fill={bg === INK ? YELLOW : '#fff'} />
          <Rect x={W - 28} y={0} width={4} height={H} fill={acc2} />
          <Line x1={W - 28} y1={0} x2={W - 28} y2={H} stroke={INK} strokeWidth={2} />
        </>,
      );
    }
    case 'rainbow': {
      // 오른쪽 아래 모서리에서 뜨는 4색 무지개
      let cols = [PINK, YELLOW, WHITE, PURPLE].filter((c) => c !== bg);
      if (cols.length < 4) cols.push(SKY);
      if (bg === PURPLE) cols = [PINK, YELLOW, WHITE, SKY];
      return box(
        <>
          {[92, 72, 52, 32].map((r, i) => (
            <Circle key={r} cx={W} cy={H} r={r} fill={cols[i]} stroke={INK} strokeWidth={2.5} />
          ))}
          <Circle cx={W} cy={H} r={14} fill={bg} stroke={INK} strokeWidth={2.5} />
        </>,
      );
    }
    case 'hill':
      // 오른쪽 아래 작은 언덕 위에 선 팔로
      return (
        <>
          {box(<Path d={`M${44 + dx} ${H + 4} Q${50 + dx} ${138 + dy} ${92 + dx} ${137 + dy} Q${132 + dx} ${136 + dy} ${W + 4} ${124 + dy} V${H + 4}Z`} fill={acc2} stroke={INK} strokeWidth={2.5} />)}
          <Pallo look={look} x={57 + dx} y={98 + dy} w={66} k={k} />
        </>
      );
    case 'flag': {
      // 깃발 옆에 선 팔로 · 깃발은 무늬 색
      const pole = bg === INK ? YELLOW : INK;
      return (
        <>
          {box(
            <G transform={`translate(${dx} ${dy})`}>
              <Line x1={114} y1={76} x2={114} y2={150} stroke={pole} strokeWidth={3} strokeLinecap="round" />
              <Path d="M114 78 L90 88 L114 98Z" fill={acc2} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
              <Circle cx={114} cy={75} r={3.5} fill={dark ? YELLOW : INK} stroke={pole} strokeWidth={1.5} />
              <Path d="M50 152a36 5 0 1 0 72 0a36 5 0 1 0 -72 0Z" fill={look.shade} />
            </G>,
          )}
          <Pallo look={look} x={48 + dx} y={112 + dy} w={64} k={k} />
        </>
      );
    }
    case 'ticket': {
      // 위는 색 · 아래는 흰 탑승권 (출발 → 도착 · 좌석 · 절취선 · 바코드)
      const c = onWhite(look);
      return box(
        <G transform={`translate(0 ${dy})`}>
          <Rect x={8} y={92} width={116 + dx} height={66} rx={6} fill="#fff" stroke={INK} strokeWidth={2} />
          {label(16, 103, 'FROM', 5.5, GRAY)}
          {label(16, 117, 'ICN', 13, c)}
          {label(62, 103, 'TO', 5.5, GRAY)}
          {label(62, 117, 'NRT', 13, c)}
          <G transform="translate(43 108) rotate(90)">
            <Path d={PLANE} fill={INK} />
          </G>
          {label(62, 134, 'SEAT', 5.5, GRAY)}
          {label(62, 146, '7A', 11, c)}
          <Line x1={94 + dx} y1={96} x2={94 + dx} y2={154} stroke={INK} strokeWidth={1.5} strokeDasharray="3 3" />
          <Path d={barcodePath(102 + dx, 99, 52, 16, true)} fill={INK} />
        </G>,
      );
    }
    case 'game': {
      // 두꺼운 게임기 테두리 · 픽셀 하트 · HP 바 · 픽셀 땅
      const fs = fitSize(words, 32, W - 32, 'anton');
      const tb = TEXT_TOP + down + words.length * fs * ANTON_LH;
      const hp = dark ? YELLOW : INK;
      let ground = '';
      for (let x = 6; x < W - 6; x += 12) ground += rectPath(x, 140 + dy, 12, 10);
      for (let x = 0; x < W; x += 12) ground += rectPath(x, 150 + dy, 12, 10);
      return box(
        <>
          <Path d={ground} fill={vis(acc2, look)} stroke={INK} strokeWidth={1.5} />
          {label(16, tb + 12, 'HP', 8, hp)}
          <Rect x={30} y={tb + 5} width={44} height={7} fill="none" stroke={hp} strokeWidth={1.5} />
          <Rect x={32} y={tb + 7} width={30} height={3} fill={hp} />
          <Path d={pixelPath(82 + dx, 112 + dy, PX_HEART, 2.6)} fill={bg === PINK || acc2 === PINK ? '#fff' : PINK} />
          <Path d={pixelPath(108 + dx, 92 + dy, PX_STAR, 2.2)} fill={dark ? YELLOW : '#fff'} />
          <Rect x={3} y={3} width={W - 6} height={H - 6} rx={10} fill="none" stroke={INK} strokeWidth={6} />
        </>,
      );
    }
    case 'neon': {
      // 어두운 벽돌 벽 · 빛나는 네온 하트 (글자는 SvgWords)
      const glow = neonOf(look);
      let bricks = '';
      for (let y = 0, r = 0; y < H; y += 11, r++) {
        bricks += `M0 ${y}H${n1(W)}`;
        for (let x = r % 2 ? 11 : 0; x < W; x += 22) bricks += `M${x} ${y}V${y + 11}`;
      }
      const heart = (sw: number, color: string, opacity = 1) => (
        <G transform={`translate(${98 + dx} ${122 + dy}) scale(2.1)`}>
          <Path d={HEART} fill="none" stroke={color} strokeWidth={sw / 2.1} strokeOpacity={opacity} strokeLinejoin="round" />
        </G>
      );
      return box(
        <>
          <Rect x={0} y={0} width={W} height={H} fill="rgba(18,14,28,0.78)" />
          <Path d={bricks} stroke="rgba(255,255,255,0.07)" strokeWidth={1} />
          {heart(7, glow, 0.16)}
          {heart(4.6, glow, 0.35)}
          {heart(2.73, glow)}
          {heart(0.95, '#fff')}
          <Path d={`M72 0V6M${112 + dx} 0V6`} stroke="#55506a" strokeWidth={1.5} />
        </>,
      );
    }
    case 'cassette': {
      // 카드 전체가 카세트 · 흰 라벨(글자) · 테이프 창과 릴
      const band = vis(acc2, look) === bg ? PINK : vis(acc2, look);
      const cx = W / 2;
      const spokes = (x: number) =>
        Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI) / 3;
          return `M${n1(x + 3.5 * Math.cos(a))} ${n1(111 + 3.5 * Math.sin(a))}L${n1(x + 6 * Math.cos(a))} ${n1(111 + 6 * Math.sin(a))}`;
        }).join('');
      const reel = (x: number) => (
        <>
          <Circle cx={x} cy={111} r={8} fill="#fff" stroke={INK} strokeWidth={1.5} />
          <Circle cx={x} cy={111} r={3} fill={INK} />
          <Path d={spokes(x)} stroke={INK} strokeWidth={1.3} />
        </>
      );
      const screw = (x: number, y: number) => <Circle cx={x} cy={y} r={2} fill="#fff" stroke={INK} strokeWidth={1} />;
      return box(
        <>
          <Rect x={5} y={5} width={W - 10} height={H - 10} rx={9} fill={bg} stroke={INK} strokeWidth={2} />
          <Rect x={12} y={12} width={W - 24} height={80} rx={4} fill="#fff" stroke={INK} strokeWidth={2} />
          <Rect x={13} y={76} width={W - 26} height={15} fill={band} />
          <Line x1={12} y1={76} x2={W - 12} y2={76} stroke={INK} strokeWidth={1.5} />
          {label(W - 18, 87, 'SIDE A', 7, INK, 'end')}
          <Rect x={cx - 36} y={99} width={72} height={24} rx={12} fill={INK} />
          {reel(cx - 20)}
          {reel(cx + 20)}
          <Rect x={cx - 10} y={104} width={20} height={14} fill="rgba(255,255,255,0.18)" />
          <G transform={`translate(${cx - 66} ${dy})`}>
            <Path d="M42 160 L48 136 H84 L90 160" fill={look.shade} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
            <Circle cx={58} cy={148} r={3} fill={INK} />
            <Circle cx={74} cy={148} r={3} fill={INK} />
          </G>
          {/* 왼쪽 아래 나사는 없어요 (프로필 자리) */}
          {screw(11, 11)}
          {screw(W - 11, 11)}
          {screw(W - 11, H - 11)}
        </>,
      );
    }
    case 'comic': {
      // 만화 칸 세 개 · 망점 바탕 · 오른쪽 아래 칸에 POW!
      const dot = dark ? 'rgba(255,255,255,0.16)' : 'rgba(30,26,43,0.13)';
      const burst = vis(acc2, look) === bg ? PINK : vis(acc2, look);
      // 보라 터짐(라벤더 카드)은 잉크 POW! 가 안 보여서 노랑으로
      const burstColor = burst === PURPLE ? YELLOW : burst;
      const bx = (48 + W) / 2;
      const by = 104 + ((H - 104) * 27) / 62;
      let speed = '';
      for (let i = 0; i < 5; i++) speed += `M${12 + i * 6} ${112 + i * 4 + dy * 0.5}H40`;
      return box(
        <>
          <Defs>
            <Pattern id={`d${id}`} patternUnits="userSpaceOnUse" width={6} height={6}>
              <Circle cx={3} cy={3} r={1.3} fill={dot} />
            </Pattern>
            <ClipPath id={`p${id}`}>
              <Rect x={48} y={104} width={W - 48} height={H - 104} />
            </ClipPath>
          </Defs>
          <Rect x={0} y={0} width={W} height={H} fill="#fff" />
          <Rect x={-3} y={-3} width={W + 6} height={102} fill={bg} stroke={INK} strokeWidth={2.5} />
          <Rect x={-3} y={-3} width={W + 6} height={102} fill={`url(#d${id})`} />
          <Rect x={-3} y={104} width={46} height={H - 101} fill={bg} stroke={INK} strokeWidth={2.5} />
          <Path d={speed} stroke={dark ? 'rgba(255,255,255,0.35)' : 'rgba(30,26,43,0.25)'} strokeWidth={1.5} />
          <Rect x={48} y={104} width={W - 45} height={H - 101} fill={bg} stroke={INK} strokeWidth={2.5} />
          <Rect x={48} y={104} width={W - 45} height={H - 101} fill={`url(#d${id})`} />
          <G clipPath={`url(#p${id})`}>
            <Polygon points={starPoints(bx, by, 30, 17, 11, -80)} fill={burstColor} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          </G>
          <SvgText x={bx - 1} y={by + 7} fontFamily={Font.poster} fontSize={15} fill={INK} textAnchor="middle">
            POW!
          </SvgText>
        </>,
      );
    }
    case 'counter': {
      // 카운터 뒤에서 몸을 내민 큰 팔로 (카드 안쪽 카운터에 가려져요 · 카드 테두리에는 안 닿아요)
      const top = vis(acc2, look) === bg ? PINK : vis(acc2, look);
      const desk = 131 + dy;
      let stripes = '';
      for (let x = 0; x < W; x += 16) stripes += rectPath(x, desk, 8, 35);
      return (
        <>
          <View style={[styles.clip, { height: desk * k }]}>
            <Pallo look={look} x={34 + dx} y={80 + dy} w={92} k={k} />
          </View>
          {box(
            <>
              <Rect x={-2} y={desk} width={W + 4} height={40} fill={top} stroke={INK} strokeWidth={2.5} />
              <Path d={stripes} fill="rgba(255,255,255,0.35)" />
              <Rect x={-2} y={desk - 6} width={W + 4} height={8} rx={2} fill="#fff" stroke={INK} strokeWidth={2.5} />
            </>,
          )}
        </>
      );
    }
    case 'jersey': {
      // 유니폼 뒷면 · 큰 등번호 · 오른쪽 옆 줄무늬
      const num = vis(acc2, look) === bg ? PINK : acc2;
      const seven = (paint: { fill: string; stroke?: string; strokeWidth?: number }) => (
        <SvgText x={86 + dx} y={156 + dy} fontFamily={Font.poster} fontSize={78} textAnchor="middle" strokeLinejoin="round" {...paint}>
          7
        </SvgText>
      );
      return box(
        <>
          <Rect x={0} y={0} width={W} height={6} fill={num} />
          <Line x1={0} y1={6} x2={W} y2={6} stroke={INK} strokeWidth={2} />
          <Rect x={W - 18} y={6} width={6} height={H - 6} fill={num} stroke={INK} strokeWidth={1.5} />
          <Rect x={W - 9} y={6} width={6} height={H - 6} fill={dark ? '#fff' : INK} />
          {/* 테두리를 글자 뒤에 먼저 그려요 (paint-order 대신 — 앱 SVG 는 paint-order 를 몰라요) */}
          {seven({ fill: INK, stroke: INK, strokeWidth: 6 })}
          {seven({ fill: num })}
        </>,
      );
    }
    case 'stamp': {
      // 톱니 구멍 흰 우표 안 색 그림 칸(글자) · 오른쪽 아래 소인
      const bottom = H - 14;
      const right = W - 10;
      let holes = '';
      for (let x = 12; x <= right - 2; x += 7.2) holes += circlePath(x, 12, 2.6) + circlePath(x, bottom, 2.6);
      for (let y = 12; y <= bottom; y += 7) holes += circlePath(10, y, 2.6) + circlePath(right, y, 2.6);
      let waves = '';
      for (let i = 0; i < 3; i++) waves += `M${98 + dx} ${122 + dy + i * 6}q4 -3 8 0t8 0t8 0t8 0`;
      return box(
        <>
          <Rect x={10} y={12} width={W - 20} height={H - 26} fill="#fff" />
          <Path d={holes} fill={bg} />
          <Rect x={18} y={20} width={W - 36} height={H - 62} fill={bg === CREAM ? YELLOW : bg} stroke={INK} strokeWidth={1.8} />
          {label(W - 20, H - 22, '500', 13, INK, 'end')}
          {label(W - 64, H - 22, 'PALLO POST', 6, GRAY, 'end')}
          <Circle cx={W - 28} cy={H - 38} r={15} fill="none" stroke={INK} strokeWidth={1.6} strokeOpacity={0.85} />
          <Path d={waves} fill="none" stroke={INK} strokeWidth={1.4} strokeOpacity={0.85} />
        </>,
      );
    }
    default:
      return null;
  }
}

/**
 * 사선 줄무늬 (왼쪽 아래 → 오른쪽 위). SVG 무늬(Pattern) 를 돌리면 iOS 에서 모양이 깨져서 선을 하나씩 그어요.
 * gap: 줄 간격(가로) · width: 줄 굵기(가로)
 */
function Slants({ w, h, gap, width, color }: { w: number; h: number; gap: number; width: number; color: string }) {
  const n = Math.ceil((w + h) / gap) + 1;
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const x = i * gap - h;
        return <Line key={i} x1={x} y1={h + 2} x2={x + h + 4} y2={-2} stroke={color} strokeWidth={width * Math.SQRT1_2} />;
      })}
    </>
  );
}

const styles = StyleSheet.create({
  w: { position: 'absolute', zIndex: 3 },
  svgWords: { zIndex: 3 },
  // 크기 · 굵기는 Deco 에서 배율을 곱해 줘요
  band: { position: 'absolute', borderColor: INK, transform: [{ rotate: '-6deg' }] },
  edge: { position: 'absolute', left: 0, right: 0, borderColor: INK, overflow: 'hidden' },
  clip: { position: 'absolute', left: 0, top: 0, right: 0, overflow: 'hidden' },
});
