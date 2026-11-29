
import { StyleSheet, View } from 'react-native';
import { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { Cumulus, CUMULUS_RATIO, TONE, type CloudTone } from './cumulus';
import { at, ContactShadow, Glow, HeroImg, HERO, INK, Layer, LINE, useClock, useFrame, type SceneBox } from './kit';

const FLY_IN = Easing.bezierFn(0.2, 0.8, 0.3, 1);

/**
 * 하늘 비행 (Lv.0 회차 완료): 위는 맑은 파랑 → 지평선 쪽은 옅은 복숭아빛 하늘.
 * 뭉게구름이 세 겹 깊이로 흘러가요 — 먼 구름(작고 옅게 · 테두리 없이 · 천천히) · 중간 구름(옅은 파란 테두리) · 가까운 구름(크게 · 잉크 테두리 · 빠르게).
 * 바닥은 커다란 뭉게구름 세 덩이(화면 폭의 60~80% · 윗부분이 겹치고 · 가장자리 밖으로 넘쳐요)가 천천히 좌우로 흔들리고,
 * 그 뒤를 옅은 안개(하늘색 → 흰빛 → 복숭아빛)가 채워 보상 · 버튼 자리가 차분해요. 하늘엔 가는 새털구름 몇 가닥.
 * 팔로로가 'COMPLETE!' 현수막을 끌고 왼쪽 아래에서 날아 들어와 둥실둥실, 옅은 안개 구름이 팔로로 앞을 지나가요.
 */
export function SkyScene({ box }: { box: SceneBox }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const far = useClock(36000, { rest: 0 });
  const mid = useClock(19000, { rest: 0.3 });
  const near = useClock(11000, { rest: 0 });
  const swayA = useClock(22000, { rest: 0 });
  const swayB = useClock(18000, { rest: 0.3 });
  const swayC = useClock(26000, { rest: 0.6 });
  const streak = useClock(1200, { rest: 0.5 });
  const enter = useClock(1500, { delay: 200, loop: false });
  const bob = useClock(2600, { delay: 1700, rest: 0 });
  const mist = useClock(9000, { rest: 0.45 });

  const heroW = S(124);
  const heroH = heroW * HERO.tilted.ratio;
  const seaTop = Y(322);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="skyBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#7397DD" />
            <Stop offset="0.38" stopColor="#9DB9EC" />
            <Stop offset="0.62" stopColor="#C9D6F2" />
            <Stop offset="0.8" stopColor="#F2DCD3" />
            <Stop offset="1" stopColor="#F8E8DE" />
          </LinearGradient>
          <LinearGradient id="skyHaze" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#DCE6F8" stopOpacity={0} />
            <Stop offset="0.3" stopColor="#E2EAFA" stopOpacity={0.85} />
            <Stop offset="0.65" stopColor="#FFFFFF" stopOpacity={0.92} />
            <Stop offset="1" stopColor="#FBE8DD" stopOpacity={1} />
          </LinearGradient>
          <RadialGradient id="skySun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFBEA" stopOpacity={0.85} />
            <Stop offset="0.35" stopColor="#FFEFD2" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#skyBg)" />
        <Rect x={w * 0.42} y={-h * 0.14} width={w * 0.9} height={w * 0.9} fill="url(#skySun)" />
        {/* 새털구름 (가늘고 옅게) */}
        <Ellipse cx={X(70)} cy={Y(64)} rx={S(70)} ry={S(3)} fill="#FFFFFF" opacity={0.45} />
        <Ellipse cx={X(96)} cy={Y(72)} rx={S(44)} ry={S(2)} fill="#FFFFFF" opacity={0.35} />
        <Ellipse cx={X(300)} cy={Y(214)} rx={S(64)} ry={S(2.6)} fill="#FFFFFF" opacity={0.4} />
        <Ellipse cx={X(276)} cy={Y(222)} rx={S(36)} ry={S(1.8)} fill="#FFFFFF" opacity={0.32} />
        {/* 바닥 안개 (큰 구름 뒤 · 아래로 갈수록 흰빛 → 복숭아빛) */}
        <Rect x={0} y={seaTop - S(80)} width={w} height={h - seaTop + S(80)} fill="url(#skyHaze)" />
      </Svg>

      {/* 먼 구름 (작고 옅게 · 천천히) */}
      <Strip t={far} w={w} top={Y(4)} tone={TONE.far} fade={0.9} items={[{ x: 0.04 * w, y: S(10), cw: S(62), seed: 3 }, { x: 0.4 * w, y: 0, cw: S(48), seed: 8 }, { x: 0.7 * w, y: S(18), cw: S(70), seed: 13 }]} />
      {/* 바닥 큰 구름 ① 뒤 왼쪽 (옅은 파란 윤곽) */}
      <BigCloud t={swayA} left={-0.14 * w} top={seaTop - S(14)} cw={0.74 * w} seed={61} tone={TONE.mid} amp={S(18)} />
      {/* 중간 구름 (옅은 파란 테두리) */}
      <Strip t={mid} w={w} top={Y(186)} tone={TONE.mid} fade={1} items={[{ x: 0.08 * w, y: 0, cw: S(80), seed: 21 }, { x: 0.62 * w, y: S(14), cw: S(66), seed: 27 }]} />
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
      <Strip t={near} w={w} top={Y(238)} tone={TONE.near} fade={1} items={[{ x: 0, y: 0, cw: S(124), seed: 34 }, { x: 0.56 * w, y: S(16), cw: S(98), seed: 41 }]} />
      {/* 바닥 큰 구름 ② 오른쪽 (팔로로 아래 · 잉크 윤곽) */}
      <BigCloud t={swayB} left={0.34 * w} top={seaTop + S(46)} cw={0.86 * w} seed={73} tone={TONE.near} amp={S(22)} />
      {/* 팔로로 그림자: 바로 아래 큰 구름 ② 윗면에 (높이 오르면 작고 옅게) */}
      <FloorShadow enter={enter} bob={bob} x={X(205)} y={seaTop + S(46) + 0.86 * w * CUMULUS_RATIO * 0.3} w={S(96)} k={F.k} />
      {/* 바닥 큰 구름 ③ 앞 왼쪽 아래 (화면 밖으로 넘쳐요) */}
      <BigCloud t={swayC} left={-0.1 * w} top={seaTop + S(136)} cw={0.72 * w} seed={88} tone={TONE.near} amp={S(16)} />
      <Flyer enter={enter} bob={bob} wind={streak} w={w} k={F.k} left={X(205) - heroW / 2} top={Y(150) - heroH / 2} heroW={heroW} heroH={heroH} />
      {/* 팔로로 앞을 지나가는 옅은 안개 구름 (테두리 없이 · 구름 속을 나는 느낌) */}
      <Strip t={mist} w={w} top={Y(122)} tone={TONE.mist} fade={0.8} items={[{ x: 0.12 * w, y: 0, cw: S(118), seed: 52 }, { x: 0.66 * w, y: S(40), cw: S(92), seed: 57 }]} />
    </View>
  );
}

/** 구름 띠: 화면 폭만큼 왼쪽으로 흘러가고 다시 처음부터 (세 벌을 이어 붙여 이음매가 안 보여요) */
function Strip({ t, w, top, items, tone, fade }: { t: SharedValue<number>; w: number; top: number; items: { x: number; y: number; cw: number; seed: number }[]; tone: CloudTone; fade: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -w * t.get() }] }));
  const tall = Math.max(...items.map((c) => c.y + c.cw * CUMULUS_RATIO)) + 4;
  return (
    <Layer style={[at(0, top, w, tall), { opacity: fade }, a]}>
      {[-1, 0, 1].flatMap((o) => items.map((c, i) => <Cumulus key={`${o}-${i}`} w={c.cw} seed={c.seed} tone={tone} style={at(c.x + o * w, c.y)} />))}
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

/** 바닥 큰 뭉게구름 하나: 제자리에서 천천히 좌우로 흔들려요 (화면 밖으로 넘친 채 · 흘러가 버리지 않아요) */
function BigCloud({ t, left, top, cw, seed, tone, amp }: { t: SharedValue<number>; left: number; top: number; cw: number; seed: number; tone: CloudTone; amp: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: amp * Math.sin(t.get() * Math.PI * 2) }] }));
  return (
    <Layer style={[at(left, top, cw, cw * CUMULUS_RATIO), a]}>
      <Cumulus w={cw} seed={seed} tone={tone} />
    </Layer>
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
