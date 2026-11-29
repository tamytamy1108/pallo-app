import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { at, Cloud, CLOUD_RATIO, ContactShadow, Glow, HeroImg, HERO, INK, Layer, LINE, useClock, useFrame, type SceneBox } from './kit';

const FLY_IN = Easing.bezierFn(0.2, 0.8, 0.3, 1);

/**
 * 하늘 비행 (Lv.0 회차 완료): 파란 하늘에 먼 구름 · 가까운 구름이 다른 빠르기로 흘러가고,
 * 팔로로가 'COMPLETE!' 현수막을 끌고 왼쪽 아래에서 날아 들어와 둥실둥실. 바닥은 몽글한 구름 둑 두 겹(뒤 겹은 천천히 흘러요).
 */
export function SkyScene({ box }: { box: SceneBox }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const far = useClock(30000, { rest: 0 });
  const near = useClock(11000, { rest: 0 });
  const drift = useClock(42000, { rest: 0 });
  const streak = useClock(1200, { rest: 0.5 });
  const enter = useClock(1500, { delay: 200, loop: false });
  const bob = useClock(2600, { delay: 1700, rest: 0 });
  const mist = useClock(9000, { rest: 0.45 });

  const heroW = S(124);
  const heroH = heroW * HERO.tilted.ratio;
  const bankTop = Y(318);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="skyBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#6C8DD6" />
            <Stop offset="0.5" stopColor="#A7BFEC" />
            <Stop offset="1" stopColor="#E6EDFA" />
          </LinearGradient>
          <RadialGradient id="skySun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.7} />
            <Stop offset="0.45" stopColor="#FFF6D6" stopOpacity={0.28} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#skyBg)" />
        <Rect x={w * 0.45} y={-h * 0.12} width={w * 0.8} height={w * 0.8} fill="url(#skySun)" />
      </Svg>

      {/* 먼 구름 (옅게 · 천천히) */}
      <Strip t={far} w={w} top={Y(8)} items={[0.04, 0.42, 0.74].map((x, i) => ({ x: x * w, y: i === 1 ? S(22) : 0, cw: S(i === 1 ? 64 : 84) }))} fade={0.72} />
      {/* 뒤 구름 둑 (아주 천천히 흘러요) */}
      <BackBank t={drift} w={w} top={bankTop - S(30)} height={h - bankTop + S(30)} k={F.k} />
      {/* 바람 줄 (팔로로 옆을 휙휙 지나가요) */}
      {[
        [130, 30, 0],
        [158, 46, 0.35],
        [184, 26, 0.7],
        [112, 38, 0.55],
      ].map(([y, len, ph]) => (
        <Streak key={y} t={streak} phase={ph} x0={X(300)} x1={X(-40)} y={Y(y)} len={S(len)} />
      ))}
      {/* 가까운 구름 (크게 · 빠르게) */}
      <Strip t={near} w={w} top={Y(236)} items={[0.0, 0.55].map((x, i) => ({ x: x * w, y: i ? S(18) : 0, cw: S(i ? 92 : 118) }))} fade={1} />
      {/* 앞 구름 둑 (바닥) */}
      <FrontBank w={w} top={bankTop} height={h - bankTop} k={F.k} />

      {/* 구름 바닥에 비친 팔로로 그림자 (높이 오르면 작고 옅게) */}
      <FloorShadow enter={enter} bob={bob} x={X(205)} y={bankTop + S(26)} w={S(110)} k={F.k} />
      <Flyer enter={enter} bob={bob} wind={streak} w={w} k={F.k} left={X(205) - heroW / 2} top={Y(150) - heroH / 2} heroW={heroW} heroH={heroH} />
      {/* 팔로로 앞을 지나가는 옅은 안개 구름 (테두리 없이 · 구름 속을 나는 느낌) */}
      <Strip t={mist} w={w} top={Y(118)} items={[0.12, 0.66].map((x, i) => ({ x: x * w, y: i ? S(46) : 0, cw: S(i ? 96 : 124) }))} fade={1} soft />
    </View>
  );
}

/** 구름 띠: 화면 폭만큼 왼쪽으로 흘러가고 다시 처음부터 (세 벌을 이어 붙여 이음매가 안 보여요) */
function Strip({ t, w, top, items, fade, soft = false }: { t: SharedValue<number>; w: number; top: number; items: { x: number; y: number; cw: number }[]; fade: number; soft?: boolean }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -w * t.get() }] }));
  const tall = Math.max(...items.map((c) => c.y + c.cw * CLOUD_RATIO)) + 4;
  return (
    <Layer style={[at(0, top, w, tall), { opacity: fade }, a]}>
      {[-1, 0, 1].flatMap((o) => items.map((c, i) => <Cloud key={`${o}-${i}`} w={c.cw} soft={soft} style={at(c.x + o * w, c.y)} />))}
    </Layer>
  );
}

/** 바람 줄 하나: 오른쪽에서 왼쪽으로 휙 (나타났다 사라져요) */
function Streak({ t, phase, x0, x1, y, len }: { t: SharedValue<number>; phase: number; x0: number; x1: number; y: number; len: number }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    return { opacity: kf(p, [0, 15, 80, 100], [0, 0.95, 0.6, 0]), transform: [{ translateX: x0 + (x1 - x0) * p }] };
  });
  return <Layer style={[at(0, y, len, 3), styles.streak, a]} />;
}

/** 구름 둑 윗선: 봉우리가 period 마다 되풀이 (x0 ~ x1) */
function bankPath(x0: number, x1: number, period: number, top: number, bottom: number, lobes: number[], k: number) {
  const n = lobes.length;
  const step = period / n;
  let d = `M${x0} ${bottom} L${x0} ${top + lobes[0] * k}`;
  let x = x0;
  let i = 0;
  while (x < x1) {
    const y0 = top + lobes[i % n] * k;
    const y1 = top + lobes[(i + 1) % n] * k;
    const peak = Math.min(y0, y1) - step * 0.42;
    d += ` C${x + step * 0.02} ${peak} ${x + step * 0.98} ${peak} ${x + step} ${y1}`;
    x += step;
    i += 1;
  }
  return `${d} L${x} ${bottom} Z`;
}

function BackBank({ t, w, top, height, k }: { t: SharedValue<number>; w: number; top: number; height: number; k: number }) {
  // 세 벌 폭(-w ~ 2w)으로 그려 두고 한 벌만큼 흘려요 (봉우리가 w 마다 되풀이라 이음매가 없어요)
  const d = useMemo(() => bankPath(0, 3 * w, w, 18, height + 4, [10, 0, 14, 4, 12], k), [w, height, k]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -w * t.get() }] }));
  return (
    <Layer style={[at(-w, top, 3 * w, height), a]}>
      <Svg width={3 * w} height={height}>
        <Path d={d} fill="#D4E0F6" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
      </Svg>
    </Layer>
  );
}

function FrontBank({ w, top, height, k }: { w: number; top: number; height: number; k: number }) {
  const d = useMemo(() => bankPath(-4, w + 4, (w + 8) / 1, 26, height + 4, [14, 2, 18, 6], k), [w, height, k]);
  return (
    <Svg width={w} height={height} style={at(0, top)} pointerEvents="none">
      <Defs>
        <LinearGradient id="skyBank" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.6" stopColor="#F4F7FD" />
          <Stop offset="1" stopColor="#E1E9F8" />
        </LinearGradient>
      </Defs>
      <Path d={d} fill="url(#skyBank)" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
    </Svg>
  );
}

/** 구름 바닥 그림자: 날아 들어오며 나타나고, 팔로로가 위로 뜨면 작고 옅어져요 */
function FloorShadow({ enter, bob, x, y, w, k }: { enter: SharedValue<number>; bob: SharedValue<number>; x: number; y: number; w: number; k: number }) {
  const a = useAnimatedStyle(() => {
    const e = FLY_IN(enter.get());
    const c = 0.5 - 0.5 * Math.cos(bob.get() * Math.PI * 2);
    return { opacity: e * (1 - 0.35 * c), transform: [{ translateX: -(1 - e) * 200 * k }, { scaleX: 1 - 0.15 * c }] };
  });
  return (
    <Layer style={[at(x - w / 2, y - 7 * k, w, 14 * k), a]}>
      <ContactShadow w={w} h={14 * k} color="#5D74B8" opacity={0.35} />
    </Layer>
  );
}

/**
 * 날아 들어오는 팔로로 + 현수막 (왼쪽 아래에서 기울어진 채 → 둥실).
 * 현수막 줄은 팔로로 왼손 끝에 이어져요 (줄 끝은 손 뒤로 숨어요). 등 뒤로 바람 자국이 흘러가고, 뒤에서 은은한 햇빛.
 * 둥실 위로 오를 땐 몸이 살짝 들리고(뒤로 기울고), 내려올 땐 앞으로 숙여요.
 */
function Flyer({ enter, bob, wind, w, k, left, top, heroW, heroH }: { enter: SharedValue<number>; bob: SharedValue<number>; wind: SharedValue<number>; w: number; k: number; left: number; top: number; heroW: number; heroH: number }) {
  const inA = useAnimatedStyle(() => {
    const e = FLY_IN(enter.get());
    return { transform: [{ translateX: -(1 - e) * w * 0.95 }, { translateY: (1 - e) * 130 * k }, { rotate: `${-16 * (1 - e)}deg` }] };
  });
  const bobA = useAnimatedStyle(() => {
    const c = 0.5 - 0.5 * Math.cos(bob.get() * Math.PI * 2);
    const v = Math.sin(bob.get() * Math.PI * 2);
    return { transform: [{ translateY: -14 * k * c }, { rotate: `${-4 * v}deg` }] };
  });
  const trailA = useAnimatedStyle(() => {
    const p = wind.get();
    return { opacity: 0.55 + 0.35 * Math.sin(p * Math.PI * 2), transform: [{ translateX: -6 * k * p }] };
  });
  const bw = 124 * k;
  const bh = 34 * k;
  const rope = 34 * k;
  // 왼손 끝 (c-tilted 그림 기준 · 왼쪽 팔 끝 둥근 곳)
  const handX = heroW * 0.08;
  const handY = heroH * 0.47;
  const tw = heroW * 1.1;
  const th = heroH * 0.7;
  return (
    <Layer style={[at(left, top, heroW, heroH), inA]}>
      <Layer style={[StyleSheet.absoluteFill, bobA]}>
        <Glow w={heroW * 1.5} h={heroH * 1.45} color="#FFF8DC" opacity={0.7} style={at(-heroW * 0.25, -heroH * 0.22)} />
        {/* 바람 자국 (등 뒤 왼쪽 아래로) */}
        <Layer style={[at(heroW * 0.32 - tw, heroH * 0.62, tw, th), trailA]}>
          <Svg width={tw} height={th}>
            <Path d={`M${tw} ${th * 0.18} C${tw * 0.7} ${th * 0.3} ${tw * 0.45} ${th * 0.2} ${tw * 0.12} ${th * 0.42}`} fill="none" stroke="#FFFFFF" strokeWidth={3.2 * k} strokeLinecap="round" />
            <Path d={`M${tw * 0.92} ${th * 0.5} C${tw * 0.68} ${th * 0.6} ${tw * 0.5} ${th * 0.52} ${tw * 0.28} ${th * 0.72}`} fill="none" stroke="#FFFFFF" strokeWidth={2.4 * k} strokeLinecap="round" opacity={0.8} />
            <Path d={`M${tw * 0.78} ${th * 0.82} C${tw * 0.64} ${th * 0.88} ${tw * 0.52} ${th * 0.86} ${tw * 0.42} ${th * 0.96}`} fill="none" stroke="#FFFFFF" strokeWidth={1.8 * k} strokeLinecap="round" opacity={0.6} />
          </Svg>
        </Layer>
        <Banner w={bw} h={bh} rope={rope} k={k} style={at(handX - bw - rope, handY - bh / 2 + 2 * k)} />
        <HeroImg hero="tilted" w={heroW} />
      </Layer>
    </Layer>
  );
}

/** 'COMPLETE!' 현수막 (왼쪽 끝이 제비꼬리 · 줄이 팔로로 손에 이어져요) — 펄럭펄럭 */
function Banner({ w, h, rope, k, style }: { w: number; h: number; rope: number; k: number; style: object }) {
  const t = useClock(1300, { rest: 0 });
  const a = useAnimatedStyle(() => {
    const s = Math.sin(t.get() * Math.PI * 2);
    return { transform: [{ skewY: `${-0.5 + 3.8 * s}deg` }, { translateY: 2 * k * (0.5 + 0.5 * s) }] };
  });
  const cloth = `M2 2 L${w - 2} 2 L${w - 2} ${h - 2} L2 ${h - 2} L${12 * k} ${h / 2} Z`;
  return (
    <Layer style={[style, { width: w + rope, height: h, transformOrigin: '100% 50%' }, a]}>
      <Svg width={w + rope} height={h}>
        <Path d={`M${w - 2} ${h / 2} Q${w + rope / 2} ${h / 2 + 5 * k} ${w + rope} ${h / 2 - 2 * k}`} fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
        <Path d={cloth} fill={Colors.cream} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        <Path d={`M${16 * k} ${h - 7 * k} L${w - 8 * k} ${h - 7 * k}`} stroke="#F28CB1" strokeWidth={3 * k} strokeLinecap="round" />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.bannerText, { width: w, paddingLeft: 10 * k, paddingBottom: 3 * k }]}>
        <PText style={[styles.banner, { fontSize: 12.5 * k, lineHeight: 16 * k }]} color={INK} numberOfLines={1}>
          COMPLETE!
        </PText>
      </View>
    </Layer>
  );
}

const styles = StyleSheet.create({
  streak: { borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.95)' },
  bannerText: { alignItems: 'center', justifyContent: 'center' },
  banner: { fontFamily: Font.display, letterSpacing: 0.5 },
});
