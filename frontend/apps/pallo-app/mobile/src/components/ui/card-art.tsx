import { Image } from 'expo-image';
import { useId, useState } from 'react';
import { StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, Line, Path, Pattern, Polygon, Rect } from 'react-native-svg';

import { PText, tightLines } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { cardColor, cardDark, type CardDesign } from '@/data/poster-colors';
import { posterLineWidth, runFont, SCRIPT_RUNS } from '@/lib/script-fonts';

/*
 * 대표 카드 그림 (디자인 10가지 · 고른 색 · 적은 문구). 시안: 카드 고르기 보드에서 고른 A B D E F G H ① ② ⑤.
 * 시안 카드(136 × 170) 좌표로 적고, 칸 크기에 맞게 통째로 줄이거나 늘려요 (긴 칸은 옆으로, 높은 칸은 위아래로 늘어나요).
 * 늘릴 때 transform: scale 을 쓰면 iOS 는 글자 · SVG 를 작은 크기로 그린 그림을 늘려서 흐려져요.
 * 그래서 좌표 · 크기 · 글자 크기에 배율(k)을 곱해 실제 크기로 그리고, SVG 는 viewBox 로 늘려요 (상세 화면 큰 포스터도 또렷해요).
 * 부모 칸을 꽉 채워요 (absoluteFill) — 칸 모양 · 테두리 · 둥글기는 부모가 정해요.
 */

const BW = 136;
const BH = 170;
const INK = '#1E1A2B';
const YELLOW = '#FFE200';
const PINK = '#D0798E';

type Look = { bg: string; acc: string; text: string; dark: boolean };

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
  return { bg: hex, acc: c?.acc ?? (dark ? YELLOW : PINK), text: dark ? YELLOW : INK, dark };
};

/** safeTop: 칸 위에 다른 것(번개 카드의 '번개 · D-3' 줄)이 겹치면 그만큼(px) 위쪽 글자를 내려요 */
export function CardArt({ design = 'circle', color, words, style, safeTop = 0 }: { design?: CardDesign; color: string; words: string[]; style?: StyleProp<ViewStyle>; safeTop?: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  return (
    <View
      pointerEvents="none"
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[StyleSheet.absoluteFill, { backgroundColor: color, overflow: 'hidden' }, style]}>
      {box && box.w > 0 && box.h > 0 ? <Art design={design} look={lookOf(color)} words={words} w={box.w} h={box.h} safeTop={safeTop} /> : null}
    </View>
  );
}

function Art({ design, look, words, w, h, safeTop }: { design: CardDesign; look: Look; words: string[]; w: number; h: number; safeTop: number }) {
  const k = Math.min(w / BW, h / BH);
  // 시안 좌표로 본 칸 크기 (W × H) — 실제로는 k 배 (w × h)
  const W = w / k;
  const H = h / k;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Deco design={design} look={look} W={W} H={H} k={k} />
      <Words design={design} look={look} words={words} W={W} k={k} down={Math.max(0, safeTop / k - 8)} />
    </View>
  );
}

/** 글자 위 여백 (왼쪽 위 글자 모두 같은 높이) */
const TEXT_TOP = 18;

/** 글자 자리 · 크기 · 글꼴 (시안 그대로) */
function Words({ design, look, words, W, k, down }: { design: CardDesign; look: Look; words: string[]; W: number; k: number; down: number }) {
  const t = words.join('\n');
  const anton = !['circle', 'stripe', 'char'].includes(design);
  const font = anton ? Font.poster : Font.display;
  // 가장 긴 줄이 자리 폭에 들어가게 — 글자마다 잰 폭으로 (W · M 같은 넓은 글자도 안 잘리게 · 4% 여유)
  const fit = (size: number, room: number) => {
    const longest = Math.max(1, ...words.map((x) => posterLineWidth(x, anton ? 'anton' : 'unbounded')));
    return Math.min(size, (room * 0.96) / longest);
  };
  // 영문 · 숫자는 디자인 글꼴, 한글 · 일본어 · 중국어는 홈 닉네임 글꼴 (lib/script-fonts)
  const runs = t.split(SCRIPT_RUNS).map((part, i) => (part ? <Text key={i} style={{ fontFamily: runFont(part, font) }}>{part}</Text> : null));
  const txt = (size: number, room: number, pos: ViewStyle, color = look.text) => {
    const fs = fit(size, room);
    if (down && typeof pos.top === 'number') pos = { ...pos, top: pos.top + down };
    // 줄 간격은 시안처럼 촘촘히 (윗부분이 안 잘리게 tightLines)
    return <PText style={[styles.w, scaled({ ...pos, ...tightLines(fs, anton ? 1.02 : 0.98), letterSpacing: anton ? 0 : -0.5 }, k), { fontFamily: font, color }]}>{runs}</PText>;
  };
  // 글자는 말풍선(특수 모양)만 빼고 모두 왼쪽 위 — 왼쪽 아래는 챌린지 카드에서 프로필 사진이 덮어요 (사용자 결정 2026-12-04).
  // 위 여백은 18 (전에는 11~13 이라 너무 위에 붙어 보였어요)
  switch (design) {
    case 'circle':
    case 'stripe':
      return txt(29, W - 26, { left: 14, top: TEXT_TOP });
    case 'char':
      return txt(18, W - 26, { left: 14, top: TEXT_TOP });
    case 'diag':
      // 위 사선 띠(36) 바로 아래
      return txt(32, W - 22, { left: 12, top: 36 + 12 });
    case 'bubble':
      return txt(32, 100, { left: 24, top: 34 }, INK);
    case 'big': {
      const sh = look.acc !== look.text ? look.acc : look.bg === INK ? PINK : INK;
      return (
        <>
          {txt(47, W - 25, { left: 15, top: TEXT_TOP + 3 }, sh)}
          {txt(47, W - 25, { left: 12, top: TEXT_TOP })}
        </>
      );
    }
    case 'stage':
      return txt(27.5, W - 22, { left: 12, top: TEXT_TOP });
    default:
      return txt(32, W - 22, { left: 12, top: TEXT_TOP });
  }
}

/** 무늬 (글자 뒤) */
function Deco({ design, look, W, H, k }: { design: CardDesign; look: Look; W: number; H: number; k: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { acc } = look;
  // 시안 좌표 그대로 적고 실제 크기로 (z: 스타일 · svg: SVG 칸 크기 + viewBox)
  const z = <S extends ViewStyle | ImageStyle>(style: S): S => scaled(style, k);
  const svg = (vw: number, vh: number) => ({ width: vw * k, height: vh * k, viewBox: `0 0 ${vw} ${vh}` });
  switch (design) {
    case 'circle':
      return (
        <>
          {/* 글자가 왼쪽 위라 큰 원은 오른쪽 아래로 (2026-12-04) */}
          {/* 위 끝이 두 줄 글자(위 18 ~ 약 80) 아래로 오게 — 크게 두면 둘째 줄을 덮었어요 */}
          <View style={[styles.round, z({ right: -46, bottom: -58, width: 132, height: 132, borderRadius: 66, borderWidth: 2, backgroundColor: acc })]} />
          <View style={[styles.round, z({ right: 20, bottom: 18, width: 40, height: 40, borderRadius: 20, borderWidth: 2, backgroundColor: '#fff' })]} />
        </>
      );
    case 'stripe':
      return (
        <>
          <Svg style={StyleSheet.absoluteFill} {...svg(W, H)}>
            <Slants w={W} h={H} gap={30} width={15} color="rgba(255,255,255,0.2)" />
          </Svg>
          <View style={[styles.band, z({ left: -16, right: -16, top: H * 0.6, height: 44, borderTopWidth: 2, borderBottomWidth: 2, backgroundColor: acc })]} />
        </>
      );
    case 'char': {
      const light = look.dark ? 'rgba(255,226,0,0.45)' : 'rgba(255,255,255,0.6)';
      return (
        <>
          <Svg style={z({ position: 'absolute', left: W / 2 - 28, top: -5 })} {...svg(81, H)}>
            <Polygon points={`${81 * 0.4},0 ${81 * 0.6},0 81,${H} 0,${H}`} fill={light} />
          </Svg>
          <Svg style={z({ position: 'absolute', left: 18, bottom: 27 })} {...svg(W - 36, 27)}>
            <Ellipse cx={(W - 36) / 2} cy={13.5} rx={(W - 36) / 2 - 1} ry={12.5} fill={PINK} stroke={INK} strokeWidth={2} />
          </Svg>
          {/* 색이 바뀌어 그림이 바뀌면 새로 그려요 — 웹에서 그림을 바꾸는 도중에 빈 칸으로 남는 일이 있었어요 */}
          <Image
            key={look.bg === YELLOW ? 'purple' : 'yellow'}
            source={look.bg === YELLOW ? require('@/assets/characters/c-upright-purple.png') : require('@/assets/characters/c-upright-yellow.png')}
            contentFit="contain"
            // 발이 무대(분홍 원) 위에 올라서게 — 전에는 무대 위에 떠 보였어요 (2026-12-04)
            style={z({ position: 'absolute', left: W / 2 - 24, bottom: 29, width: 74, height: 74 })}
          />
        </>
      );
    }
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
          <Svg style={StyleSheet.absoluteFill} {...svg(W, 36)}>
            <Rect x={0} y={0} width={W} height={36} fill={acc} />
            <Slants w={W} h={36} gap={20} width={10} color={INK} />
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
    case 'stage': {
      const light = look.dark ? 'rgba(255,226,0,0.55)' : 'rgba(255,255,255,0.7)';
      return (
        <>
          <Svg style={z({ position: 'absolute', left: W / 2 - 40, top: -4 })} {...svg(80, H - 24)}>
            <Polygon points={`${80 * 0.38},0 ${80 * 0.62},0 80,${H - 24} 0,${H - 24}`} fill={light} />
          </Svg>
          <Svg style={z({ position: 'absolute', left: 11, bottom: 13 })} {...svg(W - 22, 28)}>
            <Ellipse cx={(W - 22) / 2} cy={14} rx={(W - 22) / 2 - 1.25} ry={12.75} fill={acc === look.text ? PINK : acc} stroke={INK} strokeWidth={2.5} />
          </Svg>
        </>
      );
    }
    case 'check':
      return (
        <View style={[styles.edge, z({ bottom: 0, height: 36, borderTopWidth: 2.5 })]}>
          <Svg style={StyleSheet.absoluteFill} {...svg(W, 36)}>
            <Defs>
              <Pattern id={`c${id}`} patternUnits="userSpaceOnUse" width={18} height={18}>
                <Rect x={0} y={0} width={18} height={18} fill={acc === INK ? '#fff' : acc} />
                <Rect x={9} y={0} width={9} height={9} fill={INK} />
                <Rect x={0} y={9} width={9} height={9} fill={INK} />
              </Pattern>
            </Defs>
            <Rect x={0} y={0} width={W} height={36} fill={`url(#c${id})`} />
          </Svg>
        </View>
      );
    case 'half':
      return (
        <Svg style={StyleSheet.absoluteFill} {...svg(W, H)}>
          <Polygon points={`0,${H * 0.7} ${W},${H * 0.44} ${W},${H} 0,${H}`} fill={acc} />
          <Line x1={0} y1={H * 0.7} x2={W} y2={H * 0.44} stroke={INK} strokeWidth={2.5} />
        </Svg>
      );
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
  // 크기 · 굵기는 Deco 에서 배율을 곱해 줘요
  round: { position: 'absolute', borderColor: INK },
  band: { position: 'absolute', borderColor: INK, transform: [{ rotate: '-6deg' }] },
  edge: { position: 'absolute', left: 0, right: 0, borderColor: INK, overflow: 'hidden' },
});
