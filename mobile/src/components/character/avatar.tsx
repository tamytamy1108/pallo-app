import { Image, type ImageProps } from 'expo-image';
import { Fragment, memo, useId, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { css, useReducedMotion } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, Ellipse, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { AV_BG, AV_COLOR_HEX, memberAvatar, type Avatar, type AvCat, type AvItem, type AvLayer } from '@/data/my';
import { avItem, useAvArt, useAvBgs, useStageArt, type AvArtLayer } from '@/state/av-catalog';
import { getMe } from '@/state/me';
import { useMyAvatar } from '@/state/avatar';

import { sayRuns } from './say-text';
import { AV_ART, AV_BG_ART, AV_BODY, AV_GEO, AV_HAIR_FILL, AV_HAIR_FRONT, AV_TINT, type AvRect } from './av-assets';

/*
 * 꾸민 캐릭터 그리기 (프로토타입 avCharHTML · avStage · lgFace).
 * 몸은 원본 3D PNG 그대로 — 추천 색은 색마다 원본, 직접 고른 색은 노랑 원본의 노랑 몸 픽셀만 같은 계산으로 바꿔요.
 * 아이템은 캐릭터 원본 좌표 위에 그린 그림(scripts/av-art)을 뜬 PNG 라 눈 · 팔 · 다리 자리에 꼭 맞아요.
 * 겹침: 날개 · 망토 · 손에 든 것 · 헤어 → 모자(캐릭터 뒤) · 몸 · 칠한 옷 · 눈 · 깜빡임 · 앞머리(모자 없을 때) · 앞 아이템. 무대는 배경 → 배경 효과(fx) → 캐릭터 순(서버 CharacterLayer: bg 0 · fx 50 · 캐릭터 100~).
 * 겹침은 숫자 z 하나로 정해요(백엔드 설계 문서 6장): 몸 200 · 깜빡임 500 은 고정, 번들 그림은 자리 이름을 z 로(뒤 100 · 칠한 옷 300 · 눈 400 · 앞머리 600 · 앞 700).
 * 서버 카탈로그(state/av-catalog)에 그림이 있는 아이템은 그 레이어들(주소 · 자리 · z · 칠할 색)로 그리고, 없으면 번들 그림으로 그려요 — 둘이 섞여도 같은 줄에 z 순서로 서요.
 */

/**
 * 캐릭터 그림 한 장: 메모리에 두고 바로 꺼내 써요 (기본값 'disk' 는 보일 때마다 다시 읽어서 프사 · 랜덤 캐릭터가 조각조각 늦게 떴어요).
 * 앱을 켤 때 preload-art.ts 가 미리 읽어 둬요.
 */
function AvImg(props: ImageProps) {
  return <Image cachePolicy="memory-disk" transition={0} {...props} />;
}

export const CHAR_RATIO = 332 / 520;
export const STAGE_RATIO = 220 / 300;

const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mixHex = (h: string, t: string, k: number) => {
  const a = hexRgb(h);
  const b = hexRgb(t);
  return rgbHex(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
};
export const bodyHex = (color: string) => (color[0] === '#' ? color : AV_COLOR_HEX[color] || '#FFE200');

/** 입은 아이템 (모자 > 헤어 > 나머지 순으로 뒤에서 앞으로) */
const wornItems = (a: Avatar) =>
  Object.values(a.eq)
    .map((id) => (id ? avItem(id) : undefined))
    .filter((i): i is AvItem => !!i)
    .sort((x, y) => (x.hat ? 2 : x.hair ? 1 : 0) - (y.hat ? 2 : y.hair ? 1 : 0));

const rectStyle = (r: AvRect, w: number, h: number) => ({ position: 'absolute' as const, left: r[0] * w, top: r[1] * h, width: r[2] * w, height: r[3] * h });

// ---------------------------------------------------------------- 몸

/** 몸: 추천 색은 원본 PNG · 직접 고른 색은 4장 겹치기 (노랑을 뺀 원본 + 회색(명도) + 목표 색(채도만큼) + 그림자) */
function Body({ color, w, h }: { color: string; w: number; h: number }) {
  const box = { position: 'absolute' as const, left: 0, top: 0, width: w, height: h };
  if (color[0] !== '#') return <AvImg source={AV_BODY[color] ?? AV_BODY.yellow} style={box} contentFit="fill" />;
  const v = Math.max(...hexRgb(color));
  const gray = rgbHex(v, v, v);
  return (
    <>
      <AvImg source={AV_TINT.base} style={box} contentFit="fill" />
      <AvImg source={AV_TINT.fill} style={box} contentFit="fill" tintColor={gray} />
      <AvImg source={AV_TINT.sat} style={box} contentFit="fill" tintColor={color} />
      <AvImg source={AV_TINT.shade} style={box} contentFit="fill" />
    </>
  );
}

// ---------------------------------------------------------------- 눈꺼풀 (졸린 · 느긋한 눈 · 깜빡임) — 몸 색

const EYES = [
  { x: 258.5, y: 64, ix: 260, iy: 64.5 },
  { x: 339.5, y: 65.5, ix: 341, iy: 65.5 },
];
const ERY = 57.5;
const EIRX = 25.5;
const EIRY = 44;

type LidSpec = { t?: number; b?: number; only?: number };

/** 몸 색 눈꺼풀: t = 위에서 덮는 정도 · b = 아래에서 둥글게 올라오는 정도(웃는 눈) · only = 한쪽 눈만. 끝에 속눈썹 선 */
function Lids({ color, lid, w, h }: { color: string; lid: LidSpec; w: number; h: number }) {
  const u = useId().replace(/[^a-zA-Z0-9]/g, '');
  const col = bodyHex(color);
  return (
    <Svg width={w} height={h} viewBox="0 0 520 332" style={styles.abs} pointerEvents="none">
      <Defs>
        <LinearGradient id={`g${u}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={mixHex(col, '#FFFFFF', 0.28)} />
          <Stop offset="0.7" stopColor={col} />
          <Stop offset="1" stopColor={mixHex(col, '#1E1A2B', 0.14)} />
        </LinearGradient>
        {EYES.map((e, i) => (
          <ClipPath key={i} id={`c${u}${i}`}>
            <Ellipse cx={e.ix} cy={e.iy} rx={EIRX} ry={EIRY} />
          </ClipPath>
        ))}
      </Defs>
      {EYES.map(({ x, y }, i) => {
        if (lid.only != null && lid.only !== i) return null;
        const t = y - ERY - 3;
        const b = y - ERY + 2 * ERY * (lid.t ?? 0);
        const bt = y + ERY + 3;
        const tp = y + ERY - 2 * ERY * (lid.b ?? 0);
        return (
          <G key={i} clipPath={`url(#c${u}${i})`}>
            {!!lid.t && <Path d={`M${x - 42} ${t} L${x + 42} ${t} L${x + 42} ${b} Q${x} ${b + 12} ${x - 42} ${b}Z`} fill={`url(#g${u})`} />}
            {!!lid.t && <Path d={`M${x + 42} ${b} Q${x} ${b + 12} ${x - 42} ${b}`} fill="none" stroke={Colors.ink} strokeWidth={7} />}
            {!!lid.b && <Path d={`M${x - 42} ${bt} L${x + 42} ${bt} L${x + 42} ${tp + 16} Q${x} ${tp - 22} ${x - 42} ${tp + 16}Z`} fill={col} />}
            {!!lid.b && <Path d={`M${x + 42} ${tp + 16} Q${x} ${tp - 22} ${x - 42} ${tp + 16}`} fill="none" stroke={Colors.ink} strokeWidth={7} />}
          </G>
        );
      })}
    </Svg>
  );
}

/**
 * 깜빡임 (프로토타입 avBlink: 3초마다 93~95% 동안 눈꺼풀이 덮여요 · 캐릭터마다 때가 달라요).
 * 다 덮인 눈꺼풀을 위에서부터 드러내는 칸의 높이를 움직여요 (홈 맵 캐릭터와 같은 방법). 움직임 줄이기면 안 깜빡여요.
 */
const BLINK: LidSpec = { t: 1.04 };

function Blink({ color, w, h }: { color: string; w: number; h: number }) {
  const still = useReducedMotion();
  const [delay] = useState(() => `${Math.round(Math.random() * 3000)}ms`);
  const lidH = (112 / 332) * h;
  const kf = useMemo(() => css.keyframes({ '0%, 90%, 100%': { height: 0 }, '93%, 95%': { height: lidH } }), [lidH]);
  if (still) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.lidBox, { width: w, animationName: kf, animationDuration: '3s', animationDelay: delay, animationIterationCount: 'infinite' }]}>
      <Lids color={color} lid={BLINK} w={w} h={h} />
    </Animated.View>
  );
}

// ---------------------------------------------------------------- 아이템

/** 바탕 위에 머리 색 칠하기 */
function Tinted({ base, fill, r, hc, w, h }: { base: number; fill: number; r: AvRect; hc: string; w: number; h: number }) {
  const box = rectStyle(r, w, h);
  return (
    <>
      <AvImg source={base} style={box} contentFit="fill" />
      <AvImg source={fill} style={box} contentFit="fill" tintColor={hc} />
    </>
  );
}

/** 아이템 한 개 (캐릭터 상자 w × h 기준 자리) — 헤어는 뒷머리 (모자를 써도 그대로, 모자가 위에 얹혀요) */
function Sticker({ it, hc, w, h }: { it: AvItem; hc: string; w: number; h: number }) {
  const g = AV_GEO[it.id];
  if (!g) return null;
  if (g.k === 'hair') return <Tinted base={AV_ART[it.id]} fill={AV_HAIR_FILL[it.id]} r={g.back} hc={hc} w={w} h={h} />;
  if (g.k !== 'box') return null;
  return <AvImg source={AV_ART[it.id]} style={rectStyle(g.r, w, h)} contentFit="fill" />;
}

/** 모자 아랫선 아래로 앞머리가 이만큼(원본 좌표)도 안 남으면 앞머리를 숨겨요 — 눈 위에 가는 띠로 걸쳐 보여서 */
const MIN_BANGS_BELOW_HAT = 12;

/** 눈 위 앞머리: 머리를 덮는 모자를 쓰면 모자 아랫선(clipY) 아래로 보이는 부분만 (단발 · 긴 머리처럼 길게 내려오는 앞머리만 남아요) */
function HairFront({ it, cover, hc, w, h }: { it: AvItem; cover?: AvItem; hc: string; w: number; h: number }) {
  const g = AV_GEO[it.id];
  const p = AV_HAIR_FRONT[it.id];
  if (!g || g.k !== 'hair' || !p || !g.front) return null;
  const bangs = <Tinted base={p.base} fill={p.fill} r={g.front} hc={hc} w={w} h={h} />;
  if (!cover) return bangs;
  const clipY = cover.clipY ?? 40;
  const bangsBottom = (g.front[1] + g.front[3]) * 332;
  if (bangsBottom - clipY < MIN_BANGS_BELOW_HAT) return null;
  return (
    <ClipBelow clipY={clipY} w={w} h={h}>
      {bangs}
    </ClipBelow>
  );
}

/** 모자 아랫선(clipY, 캐릭터 좌표) 아래만 보여 줘요 — 머리를 덮는 모자를 쓸 때 앞머리 */
function ClipBelow({ clipY, w, h, children }: { clipY: number; w: number; h: number; children: ReactNode }) {
  const top = (clipY / 332) * h;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -w, top, width: w * 3, height: h * 2, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: w, top: -top, width: w, height: h }}>{children}</View>
    </View>
  );
}

/** 서버 그림 한 장 — 몸 상자 기준 자리에 늘여 그리고, 칠할 색이 있으면 머리 색 · 몸 색으로 칠해요 */
function ArtLayer({ l, hc, body, w, h }: { l: AvArtLayer; hc: string; body: string; w: number; h: number }) {
  const tint = l.tint === 'hair' ? hc : l.tint === 'body' ? body : undefined;
  return <AvImg source={{ uri: l.url }} style={rectStyle(l.rect, w, h)} contentFit="fill" tintColor={tint} />;
}

function EyeLayer({ it, color, w, h }: { it: AvItem; color: string; w: number; h: number }) {
  return (
    <>
      {it.lid && <Lids color={color} lid={it.lid} w={w} h={h} />}
      <Sticker it={it} hc="" w={w} h={h} />
    </>
  );
}

// ---------------------------------------------------------------- 캐릭터 · 무대 · 얼굴

type CharProps = { av: Avatar; width: number; flip?: boolean; blink?: boolean; style?: StyleProp<ViewStyle> };

/** 고정 부품 z — 몸 · 깜빡임 (서버 CharacterLayer 와 같아요) */
const Z_BODY = 200;
const Z_BLINK = 500;
/** 번들 그림 자리 → z */
const BUNDLE_Z: Record<Exclude<AvLayer, 'fx'>, number> = { back: 100, paint: 300, eye: 400, front: 700 };
const Z_HAIR_FRONT = 600;
/** 같은 z 면 나머지 → 신발 → 헤어 → 모자 순으로 뒤에서 앞 — 신발은 늘 옷 위에 신어요(긴 옷 · 바지 밑단이 신발을 덮지 않게) */
const slotRank = (i: AvItem) => (i.hat ? 3 : i.hair ? 2 : i.cat === 'shoe' ? 1 : 0);

type Piece = { z: number; rank: number; key: string; node: ReactNode; cat?: AvCat };

/** 캐릭터(몸 + 입은 아이템)만 · 배경 없이 — 상자 크기 = width × width·332/520 (아이템은 상자 밖으로 삐져나와요) */
export const AvatarChar = memo(function AvatarChar({ av, width: w, flip = av.flip, blink = true, style }: CharProps) {
  const art = useAvArt();
  const h = w * CHAR_RATIO;
  const its = wornItems(av);
  const hc = av.hc || '#3B2A20';
  const cover = its.find((i) => i.hat && i.cover);
  const body = bodyHex(av.color);
  const pieces: Piece[] = [{ z: Z_BODY, rank: 0, key: 'body', node: <Body color={av.color} w={w} h={h} /> }];
  if (blink) pieces.push({ z: Z_BLINK, rank: 0, key: 'blink', node: <Blink color={av.color} w={w} h={h} /> });
  for (const it of its) {
    const rank = slotRank(it);
    const layers = art[it.id];
    if (layers) {
      layers.forEach((l, n) => {
        const img = <ArtLayer l={l} hc={hc} body={body} w={w} h={h} />;
        const node = l.part === 'front' && cover ? <ClipBelow clipY={cover.clipY ?? 40} w={w} h={h}>{img}</ClipBelow> : img;
        pieces.push({ z: l.z, rank, key: `${it.id}:${n}`, node, cat: it.cat });
      });
    } else if (it.hair) {
      pieces.push({ z: BUNDLE_Z.back, rank, key: it.id, node: <Sticker it={it} hc={hc} w={w} h={h} /> });
      pieces.push({ z: Z_HAIR_FRONT, rank, key: `${it.id}:front`, node: <HairFront it={it} cover={cover} hc={hc} w={w} h={h} /> });
    } else if (it.layer === 'eye') {
      pieces.push({ z: BUNDLE_Z.eye, rank, key: it.id, node: <EyeLayer it={it} color={av.color} w={w} h={h} /> });
    } else if (it.layer !== 'fx') {
      pieces.push({ z: BUNDLE_Z[it.layer], rank, key: it.id, node: <Sticker it={it} hc={hc} w={w} h={h} />, cat: it.cat });
    }
  }
  // 신발은 늘 옷 위: 서버가 옷에 신발보다 큰 z 를 줘도 신발을 옷의 가장 위 z(눈 아래)까지 올려요 — 같은 z 면 slotRank 로 신발이 앞
  const wearZ = pieces.filter((p) => p.cat === 'wear' && p.z < BUNDLE_Z.eye).reduce((m, p) => Math.max(m, p.z), 0);
  for (const p of pieces) if (p.cat === 'shoe' && p.z < wearZ) p.z = wearZ;
  // 정렬은 안정적이라 같은 z · 같은 칸이면 적힌 순서 그대로예요
  pieces.sort((a, b) => a.z - b.z || a.rank - b.rank);
  return (
    <View pointerEvents="none" style={[{ width: w, height: h }, flip && styles.flip, style]}>
      {pieces.map((p) => (
        <Fragment key={p.key}>{p.node}</Fragment>
      ))}
    </View>
  );
});

type StageProps = { av: Avatar; width: number; border?: boolean; big?: boolean; style?: StyleProp<ViewStyle> };

/** 캐릭터 룸: 배경 + 효과 + 캐릭터 + 말풍선 (프로토타입 .av-stage · 300:220 · 둥글기 20) */
export function AvatarStage({ av, width, border = false, big = false, style }: StageProps) {
  const bw = border ? 2 : 0;
  const iw = width - bw * 2;
  const ih = width * STAGE_RATIO - bw * 2;
  const cw = iw * 0.64;
  const stageArt = useStageArt();
  const bgs = useAvBgs();
  const fx = wornItems(av).filter((i) => i.layer === 'fx');
  const hexBg = av.bg[0] === '#';
  const bg = hexBg ? null : bgs.some((b) => b.id === av.bg) || AV_BG_ART[av.bg] ? av.bg : 'cream';
  const full = { position: 'absolute' as const, left: 0, top: 0, width: iw, height: ih };
  return (
    <View style={[styles.stage, { width, height: width * STAGE_RATIO, borderWidth: bw, backgroundColor: hexBg ? av.bg : Colors.cream }, style]}>
      {bg && <AvImg source={stageArt['bg:' + bg] ? { uri: stageArt['bg:' + bg] } : AV_BG_ART[bg]} style={full} contentFit="fill" />}
      {fx.map((i) => {
        // 서버 효과 그림은 무대 전체 크기 한 장
        if (stageArt[i.id]) return <AvImg key={i.id} source={{ uri: stageArt[i.id] }} style={full} contentFit="fill" />;
        const g = AV_GEO[i.id];
        return g && g.k === 'stage' ? <AvImg key={i.id} source={AV_ART[i.id]} style={rectStyle(g.r, iw, ih)} contentFit="fill" /> : null;
      })}
      <AvatarChar av={av} width={cw} style={{ position: 'absolute', left: iw * 0.18, top: ih * 0.9 - cw * CHAR_RATIO }} />
      {/* 말풍선은 무대 왼쪽 위 — 캐릭터 팔 · 손에 든 아이템보다 위에 두고, 머리(모자 · 귀)에 닿지 않게 폭을 줄였어요 (2026-11-29) */}
      {!!av.say && <SayBubble text={av.say} big={big} maxWidth={iw * 0.4} left={iw * 0.05} top={ih * 0.06} />}
    </View>
  );
}

/** 말풍선 (프로토타입 .av-say: 흰 바탕 · 잉크 2px · 오른쪽 아래 꼬리) */
function SayBubble({ text, big, maxWidth, left, top }: { text: string; big: boolean; maxWidth: number; left: number; top: number }) {
  return (
    <View style={[styles.say, { left, top, maxWidth }]}>
      <PText style={[styles.sayText, big && styles.sayBig]}>{sayRuns(text)}</PText>
      <View style={styles.sayTail} />
    </View>
  );
}

/** 동그란 프로필 얼굴 (프로토타입 lgFace · .fc .lgf: 캐릭터를 116% 로 크게 · 위 22%) — 내 이름이면 내 캐릭터 */
export function MemberFace({ name, size, border = 2, bg, style, av: given }: { name: string; size: number; border?: number; bg?: string; style?: StyleProp<ViewStyle>; /** 정해 둔 꾸밈 (상황 맵 직원) — 없으면 이름으로 */ av?: Avatar }) {
  const mine = useMyAvatar();
  const bgs = useAvBgs();
  const av = given ?? (name === getMe().name ? mine : memberAvatar(name));
  const face = av.bg[0] === '#' ? av.bg : (bgs.find((b) => b.id === av.bg) ?? AV_BG.find((b) => b.id === av.bg) ?? AV_BG[0]).face;
  const inner = size - border * 2;
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: border, borderColor: Colors.ink, backgroundColor: bg ?? face, overflow: 'hidden' }, style]}>
      <View style={[styles.abs, { width: inner, height: inner, borderRadius: inner / 2, overflow: 'hidden', backgroundColor: face }]}>
        <AvatarChar av={av} width={inner * 1.16} style={{ position: 'absolute', left: -inner * 0.08, top: inner * 0.22 }} />
      </View>
    </View>
  );
}

/** 타일에서 보여 줄 캐릭터 부분 [x, y, 폭, 높이] (캐릭터 원본 좌표) */
const TILE_VIEW: Record<string, readonly [number, number, number, number]> = {
  hair: [150, -110, 300, 240],
  hat: [150, -125, 300, 255],
  eye: [200, 0, 200, 130],
  face: [180, 10, 240, 210],
  wear: [-10, 20, 540, 320],
  mitt: [-10, 30, 540, 170],
  shoe: [70, 160, 380, 230],
  hand: [330, -200, 320, 360],
  acc: [-90, -110, 700, 450],
};

/** 손에 든 아이템: 아이템 자리 + 쥔 손 끝을 다 담는 칸 (길쭉한 깃발 · 우산도 안 잘려요) */
function itemView(id: string): readonly [number, number, number, number] {
  const g = AV_GEO[id];
  if (!g || g.k !== 'box') return TILE_VIEW.hand;
  const x0 = Math.min(g.r[0] * 520, 420) - 12;
  const y0 = Math.min(g.r[1] * 332, 60) - 12;
  const x1 = Math.max((g.r[0] + g.r[2]) * 520, 500) + 12;
  const y1 = Math.max((g.r[1] + g.r[3]) * 332, 150) + 12;
  return [x0, y0, x1 - x0, y1 - y0];
}

/**
 * 상점 타일 그림: 노랑 캐릭터에 그 아이템 하나만 입혀서, 아이템이 있는 부분만 보여 줘요 (캐릭터에 어떻게 맞는지 바로 보여요).
 * 헤어는 고르는 중인 머리 색으로.
 */
export function ItemArt({ it, width, height, hc = '#3B2A20' }: { it: AvItem; width: number; height: number; hc?: string }) {
  const [vx, vy, vw, vh] = it.cat === 'hand' ? itemView(it.id) : (TILE_VIEW[it.cat] ?? TILE_VIEW.acc);
  const k = Math.min(width / vw, height / vh);
  const av = useMemo<Avatar>(() => ({ color: 'yellow', flip: false, bg: 'cream', hc, say: '', eq: { hair: null, eye: null, mitt: null, shoe: null, hat: null, face: null, wear: null, hand: null, acc: null, fx: null, [it.cat]: it.id } }), [it, hc]);
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <AvatarChar av={av} width={520 * k} blink={false} style={{ position: 'absolute', left: -vx * k + (width - vw * k) / 2, top: -vy * k + (height - vh * k) / 2 }} />
    </View>
  );
}

/** 효과 · 배경 타일 그림 (무대 그림을 작게) */
export function StageArt({ it, bgId, width, height }: { it?: AvItem; bgId?: string; width: number; height: number }) {
  const stageArt = useStageArt();
  if (bgId) return <AvImg source={stageArt['bg:' + bgId] ? { uri: stageArt['bg:' + bgId] } : AV_BG_ART[bgId]} style={{ width, height }} contentFit="cover" />;
  if (it && stageArt[it.id])
    return (
      <View style={{ width, height, backgroundColor: Colors.cream }}>
        <AvImg source={{ uri: stageArt[it.id] }} style={{ position: 'absolute', left: 0, top: 0, width, height }} contentFit="fill" />
      </View>
    );
  const g = it ? AV_GEO[it.id] : null;
  if (!it || !g || g.k !== 'stage') return null;
  return (
    <View style={{ width, height, backgroundColor: Colors.cream }}>
      <AvImg source={AV_ART[it.id]} style={rectStyle(g.r, width, height)} contentFit="fill" />
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  flip: { transform: [{ scaleX: -1 }] },
  lidBox: { position: 'absolute', left: 0, top: 0, height: 0, overflow: 'hidden' },
  stage: { position: 'relative', overflow: 'hidden', borderRadius: 20, borderColor: Colors.ink },
  say: { position: 'absolute', zIndex: 4, backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.ink, borderRadius: 14, paddingVertical: 4, paddingHorizontal: 10 },
  // 줄 높이를 글자보다 넉넉하게 (g · y 아래가 잘리지 않게 · 이모지도 들어가게)
  sayText: { fontFamily: Font.body900, fontSize: 12, lineHeight: 18 },
  sayBig: { fontSize: 13.5, lineHeight: 20 },
  sayTail: {
    position: 'absolute',
    right: 16,
    bottom: -7,
    width: 11,
    height: 11,
    backgroundColor: Colors.white,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: Colors.ink,
    borderBottomRightRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
});
