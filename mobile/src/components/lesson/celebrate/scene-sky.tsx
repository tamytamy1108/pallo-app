
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { Cumulus, CUMULUS_RATIO, TONE, type CloudTone } from './cumulus';
import { at, ContactShadow, DressedHero, Glow, HERO, INK, Layer, legOf, LINE, mixPalettes, rng, Twinkle, useClock, useFrame, useSceneSound, type SceneBox, type SceneProgress } from './kit';

/** 날아가는 팔로로 기울기 (꾸미기 몸 그림을 기울여 날아요) */
const TILT = -12;

const FLY_IN = Easing.bezierFn(0.2, 0.8, 0.3, 1);

/*
 * 하루 시간 (레벨 진도 p 0 ~ 1): 아침 → 한낮 → 노을 → 밤. 마지막 과는 별이 뜬 밤하늘.
 * 하늘 · 안개 · 구름 색은 아래 네 벌 사이를 이어요.
 */
const TIME_AT = [0, 0.35, 0.7, 1];
/** 하늘 (위 → 아래 다섯 칸) */
const SKY = [
  // 아침: 분홍 · 살구빛 새벽 (한낮 파랑과 확 달라요)
  ['#8E9BE0', '#C2AEE0', '#F5B4C0', '#FFCB9C', '#FFE4B5'],
  // 한낮: 진한 파랑
  ['#2C78DC', '#5A9EEC', '#97C6F4', '#CBE3FA', '#E8F3FE'],
  ['#7C78CC', '#B58DCB', '#EE9FA6', '#FFC08C', '#FFDDB0'],
  ['#0F0D2E', '#1E1B4C', '#2E2B66', '#45407E', '#57508C'],
];
/** 바닥 안개 (네 칸) */
const HAZE = [
  ['#F7CFC6', '#FFDDC6', '#FFF1DE', '#FFE1C2'],
  ['#D6E6FA', '#E4EFFC', '#FFFFFF', '#F2F7FD'],
  ['#F2B8B0', '#FCCFB0', '#FFE6C8', '#FFD9B4'],
  ['#3A3672', '#4A4585', '#5A5494', '#625A98'],
];
/** 이 진도부터 밤 (글자를 밝게 · 별 · 달) */
export const SKY_NIGHT_AT = 0.72;

/** 구름 색을 그 시간에 맞게: 한낮까지는 그대로 → 노을빛 → 밤엔 푸른 보랏빛 (잉크 윤곽은 그대로) */
function tintTone(base: CloudTone, p: number): CloudTone {
  const glow = { shade: '#E9C3CF', warm: '#FFDCC2', white: '#FFF6F0', line: '#D7A7B3', fold: '#EFD2D7' };
  const night = { shade: '#4E4A86', warm: '#6E68A6', white: '#8E89C2', line: '#5F5B99', fold: '#5A5690' };
  const keys = ['shade', 'warm', 'white', 'fold', 'line'] as const;
  const row = (src: Partial<Record<(typeof keys)[number], string>>, fb: CloudTone) => keys.map((k) => src[k] ?? fb[k] ?? base.white);
  const [shade, warm, white, fold, line] = mixPalettes(p, [0, 0.45, 0.7, 1], [row(base, base), row(base, base), row(glow, base), row(night, base)]);
  return { ...base, shade, warm, white, fold: base.fold ? fold : undefined, line: base.line && base.line !== INK ? line : base.line };
}

/**
 * 해 (무대 좌표): 과마다 하늘을 가로질러 한 칸씩 — 첫 과는 왼쪽 아래(해 뜨는 곳) → 한가운데 위(한낮) → 오른쪽 아래(해 지는 곳).
 * 뜰 때 · 질 때는 크고 주황, 한낮엔 작고 하얀 노랑 · 밤엔 사라져요.
 */
function sunOf(p: number) {
  const q = Math.min(1, p / 0.76);
  const arc = Math.sin(Math.PI * q);
  const [color] = mixPalettes(q, [0, 0.5, 1], [['#FFA45C'], ['#FFF4B0'], ['#FF8A4A']]);
  return { x: 30 + 300 * q, y: 246 - 236 * arc, r: 24 - 8 * arc, color, on: Math.max(0, Math.min(1, (0.86 - p) / 0.1)) };
}

/**
 * 하늘 비행 (Lv.0 회차 완료): 위는 맑은 파랑 → 지평선 쪽은 옅은 복숭아빛 하늘.
 * 뭉게구름이 세 겹 깊이로 흘러가요 — 먼 구름(작고 옅게 · 테두리 없이 · 천천히) · 중간 구름(옅은 파란 테두리) · 가까운 구름(크게 · 잉크 테두리 · 빠르게).
 * 팔로로 아래 오른쪽에만 큰 뭉게구름 한 덩이가 천천히 흔들리고, 바닥은 옅은 안개(하늘색 → 흰빛 → 복숭아빛)뿐이라
 * 보상 숫자 · 버튼 뒤가 비어 또렷해요 (사용자 결정 2026-11-29: 바닥 구름 덩이 빼기 · COMPLETE 현수막이 화면 안에 다 보이게). 하늘엔 가는 새털구름 몇 가닥.
 * 팔로로가 'COMPLETE!' 현수막을 끌고 왼쪽 아래에서 날아 들어와 둥실둥실, 옅은 안개 구름이 팔로로 앞을 지나가요.
 * 진도: 과마다 하루 시간이 흘러요 (아침 → 한낮 → 노을 → 밤 · 해가 낮아지며 주황으로 → 밤엔 달과 깜빡이는 별).
 * short: 가까이에서 빠르게 날아 들어와요 (0.45초).
 */
export function SkyScene({ box, prog }: { box: SceneBox; prog: SceneProgress }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const { p, short } = prog;
  const sky = useMemo(() => {
    const night = Math.max(0, Math.min(1, (p - 0.7) / 0.25));
    const r = rng(11);
    const stars = Array.from({ length: 34 }, () => ({ x: r(), y: r() * 0.7, s: r() < 0.3 ? 1.7 : 1.05, o: 0.45 + r() * 0.5 }));
    return {
      bg: mixPalettes(p, TIME_AT, SKY),
      haze: mixPalettes(p, TIME_AT, HAZE),
      sun: sunOf(p),
      night,
      stars,
      tone: { far: tintTone(TONE.far, p), mid: tintTone(TONE.mid, p), near: tintTone(TONE.near, p), mist: tintTone(TONE.mist, Math.min(p, 0.7)) },
    };
  }, [p]);
  const tw = useClock(2400, { rest: 0 });
  const far = useClock(36000, { rest: 0 });
  const mid = useClock(19000, { rest: 0.3 });
  const near = useClock(11000, { rest: 0 });
  const swayB = useClock(18000, { rest: 0.3 });
  const streak = useClock(1200, { rest: 0.5 });
  const enter = useClock(short ? 450 : 1500, { delay: short ? 0 : 200, loop: false });
  const bob = useClock(2600, { delay: short ? 450 : 1700, rest: 0 });
  // 짧은 장면은 가까이에서 날아 들어와요
  const reach = short ? 0.3 : 1;
  const mist = useClock(9000, { rest: 0.45 });

  const heroW = S(124);
  const heroH = heroW * HERO.yellowBody.ratio;
  const leg = legOf(prog);
  // 휙 날아 들어오는 소리
  useSceneSound([['whoosh', short ? 0 : 250]]);
  const seaTop = Y(322);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="skyBg" x1="0" y1="0" x2="0" y2="1">
            {[0, 0.38, 0.62, 0.8, 1].map((o, k) => (
              <Stop key={o} offset={o} stopColor={sky.bg[k]} />
            ))}
          </LinearGradient>
          <LinearGradient id="skyHaze" x1="0" y1="0" x2="0" y2="1">
            {[
              [0, 0],
              [0.3, 0.85],
              [0.65, 0.92],
              [1, 1],
            ].map(([o, op], k) => (
              <Stop key={o} offset={o} stopColor={sky.haze[k]} stopOpacity={op} />
            ))}
          </LinearGradient>
          <RadialGradient id="skySun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={p > 0.5 ? '#FFE2B8' : '#FFFBEA'} stopOpacity={0.85} />
            <Stop offset="0.35" stopColor={p > 0.5 ? '#FFC99A' : '#FFEFD2'} stopOpacity={0.35} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#skyBg)" />
        {/* 밤: 작은 별 (저녁부터 하나둘) */}
        {sky.night > 0 ? sky.stars.map((st, k) => <Circle key={k} cx={st.x * w} cy={st.y * h} r={st.s} fill="#FFFFFF" opacity={st.o * sky.night} />) : null}
        {/* 해 (번진 빛 + 동그라미) */}
        {sky.sun.on > 0 ? (
          <>
            <Rect x={X(sky.sun.x) - w * 0.45} y={Y(sky.sun.y) - w * 0.45} width={w * 0.9} height={w * 0.9} fill="url(#skySun)" opacity={sky.sun.on} />
            <Circle cx={X(sky.sun.x)} cy={Y(sky.sun.y)} r={S(sky.sun.r)} fill={sky.sun.color} stroke={INK} strokeWidth={LINE} opacity={sky.sun.on} />
          </>
        ) : null}
        {/* 달 (초승달 · 밤에만) */}
        {sky.night > 0.3 ? <Moon x={X(300)} y={Y(40)} r={S(20)} opacity={Math.min(1, (sky.night - 0.3) / 0.5)} /> : null}
        {/* 새털구름 (가늘고 옅게) */}
        <Ellipse cx={X(70)} cy={Y(64)} rx={S(70)} ry={S(3)} fill="#FFFFFF" opacity={0.45 * (1 - 0.6 * sky.night)} />
        <Ellipse cx={X(96)} cy={Y(72)} rx={S(44)} ry={S(2)} fill="#FFFFFF" opacity={0.35 * (1 - 0.6 * sky.night)} />
        <Ellipse cx={X(300)} cy={Y(214)} rx={S(64)} ry={S(2.6)} fill="#FFFFFF" opacity={0.4 * (1 - 0.6 * sky.night)} />
        <Ellipse cx={X(276)} cy={Y(222)} rx={S(36)} ry={S(1.8)} fill="#FFFFFF" opacity={0.32 * (1 - 0.6 * sky.night)} />
        {/* 바닥 안개 (큰 구름 뒤 · 아래로 갈수록 흰빛 → 복숭아빛) */}
        <Rect x={0} y={seaTop - S(80)} width={w} height={h - seaTop + S(80)} fill="url(#skyHaze)" />
      </Svg>

      {/* 아래 땅: 과마다 앞으로 날아가요 (도시 → 들판 → 산 → 바다 → 마지막 과 섬 도착) */}
      <SkyLand leg={leg} w={w} top={Y(296)} height={h - Y(296)} k={F.k} night={sky.night} />

      {/* 밤: 깜빡이는 별 */}
      {sky.night > 0.3
        ? [
            [40, 20, 0],
            [150, 6, 0.4],
            [214, 60, 0.75],
            [26, 120, 0.25],
            [344, 110, 0.6],
          ].map(([x, y, ph]) => <Twinkle key={`${x}-${y}`} t={tw} phase={ph} x={X(x)} y={Y(y)} size={S(ph > 0.5 ? 9 : 12)} color={ph > 0.5 ? Colors.yellow : '#FFFFFF'} />)
        : null}
      {/* 먼 구름 (작고 옅게 · 천천히) */}
      <Strip t={far} w={w} top={Y(4)} tone={sky.tone.far} fade={0.9} items={[{ x: 0.04 * w, y: S(10), cw: S(62), seed: 3 }, { x: 0.4 * w, y: 0, cw: S(48), seed: 8 }, { x: 0.7 * w, y: S(18), cw: S(70), seed: 13 }]} />
      {/* 중간 구름 (옅은 파란 테두리) */}
      <Strip t={mid} w={w} top={Y(186)} tone={sky.tone.mid} fade={1} items={[{ x: 0.08 * w, y: 0, cw: S(80), seed: 21 }, { x: 0.62 * w, y: S(14), cw: S(66), seed: 27 }]} />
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
      <Strip t={near} w={w} top={Y(238)} tone={sky.tone.near} fade={1} items={[{ x: 0, y: 0, cw: S(124), seed: 34 }, { x: 0.56 * w, y: S(16), cw: S(98), seed: 41 }]} />
      {/* 바닥 큰 구름 ② 오른쪽 (팔로로 아래 · 잉크 윤곽) */}
      <BigCloud t={swayB} left={0.48 * w} top={seaTop + S(40)} cw={0.78 * w} seed={73} tone={sky.tone.near} amp={S(22)} />
      {/* 팔로로 그림자: 바로 아래 큰 구름 ② 윗면에 (높이 오르면 작고 옅게) */}
      <FloorShadow enter={enter} bob={bob} reach={reach} x={X(236)} y={seaTop + S(40) + 0.78 * w * CUMULUS_RATIO * 0.3} w={S(96)} k={F.k} />
      <Flyer enter={enter} bob={bob} reach={reach} wind={streak} w={w} k={F.k} left={X(236) - heroW / 2} top={Y(150) - heroH / 2} heroW={heroW} heroH={heroH} prog={prog} />
      {/* 팔로로 앞을 지나가는 옅은 안개 구름 (테두리 없이 · 구름 속을 나는 느낌) */}
      <Strip t={mist} w={w} top={Y(122)} tone={sky.tone.mist} fade={0.8 * (1 - 0.45 * sky.night)} items={[{ x: 0.12 * w, y: 0, cw: S(118), seed: 52 }, { x: 0.66 * w, y: S(40), cw: S(92), seed: 57 }]} />
    </View>
  );
}

/**
 * 아래 땅 (여정): 구간마다 다른 땅 위를 날아요. 0 도시 · 1 들판과 풍차 · 2 눈 덮인 산 · 3 바다와 돛단배 · 4 섬 도착 (야자수 · 노란 깃발).
 * 밤이 되면 남보라로 어둡게 덮어요.
 */
function SkyLand({ leg, w, top, height, k, night }: { leg: number; w: number; top: number; height: number; k: number; night: number }) {
  const s = (n: number) => n * k;
  const g = s(34);
  const sea = (y: number) => (
    <>
      <Rect x={-4} y={y} width={w + 8} height={height} fill="#8FC6EC" stroke={INK} strokeWidth={LINE} />
      {[14, 32, 52].map((dy, j) => {
        let d = `M-4 ${y + s(dy)}`;
        for (let x = 0; x < w + s(30); x += s(30)) d += ` q${s(7.5)} ${-s(4)} ${s(15)} 0 q${s(7.5)} ${s(4)} ${s(15)} 0`;
        return <Path key={dy} d={d} fill="none" stroke="#FFFFFF" strokeWidth={s(2)} strokeLinecap="round" opacity={0.7 - j * 0.18} />;
      })}
    </>
  );
  let art;
  if (leg === 0) {
    // 도시: 높낮이 다른 빌딩 + 창문
    const B = [
      [0.02, 0.16, 46, '#F6C9A8'],
      [0.17, 0.12, 70, '#B9C6EE'],
      [0.3, 0.15, 38, '#F28CB1'],
      [0.44, 0.11, 58, '#FFE08A'],
      [0.56, 0.16, 30, '#B5E3C2'],
      [0.71, 0.12, 64, '#C9B8EC'],
      [0.84, 0.15, 44, '#F6C9A8'],
    ] as const;
    art = (
      <>
        {B.map(([x, bw, bh, c]) => (
          <G key={x}>
            <Rect x={x * w} y={g - s(bh)} width={bw * w} height={s(bh) + height} fill={c} stroke={INK} strokeWidth={LINE} />
            {Array.from({ length: Math.floor(bh / 16) }, (_, r) => (
              <G key={r}>
                <Rect x={x * w + bw * w * 0.2} y={g - s(bh) + s(8 + r * 16)} width={bw * w * 0.22} height={s(7)} fill="#FFF6D6" stroke={INK} strokeWidth={1.2} />
                <Rect x={x * w + bw * w * 0.58} y={g - s(bh) + s(8 + r * 16)} width={bw * w * 0.22} height={s(7)} fill="#FFF6D6" stroke={INK} strokeWidth={1.2} />
              </G>
            ))}
          </G>
        ))}
      </>
    );
  } else if (leg === 1) {
    // 들판: 초록 언덕 + 밭 줄 + 풍차
    const mx = w * 0.3;
    art = (
      <>
        <Path d={`M-4 ${g} C${w * 0.25} ${g - s(26)} ${w * 0.6} ${g - s(20)} ${w + 4} ${g - s(4)} V${height + 4} H-4 Z`} fill="#A8DCA0" stroke={INK} strokeWidth={LINE} />
        {[0, 1, 2, 3].map((r) => (
          <Path key={r} d={`M-4 ${g + s(14 + r * 14)} C${w * 0.3} ${g + s(4 + r * 14)} ${w * 0.7} ${g + s(10 + r * 14)} ${w + 4} ${g + s(4 + r * 14)}`} fill="none" stroke="#7CC08A" strokeWidth={s(3)} />
        ))}
        <Path d={`M${mx - s(9)} ${g - s(6)} L${mx - s(5)} ${g - s(46)} L${mx + s(5)} ${g - s(46)} L${mx + s(9)} ${g - s(6)} Z`} fill={Colors.cream} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        {[0, 90, 180, 270].map((a) => (
          <Rect key={a} x={mx - s(3)} y={g - s(72)} width={s(6)} height={s(26)} fill="#F28CB1" stroke={INK} strokeWidth={1.6} transform={`rotate(${a + 20} ${mx} ${g - s(46)})`} />
        ))}
        <Circle cx={mx} cy={g - s(46)} r={s(3.5)} fill={Colors.yellow} stroke={INK} strokeWidth={1.6} />
      </>
    );
  } else if (leg === 2) {
    // 산: 보랏빛 봉우리 + 눈
    const peak = (x: number, pw: number, ph: number, c: string) => (
      <G key={x}>
        <Path d={`M${x} ${g + s(6)} L${x + pw / 2} ${g - ph} L${x + pw} ${g + s(6)} Z`} fill={c} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        <Path d={`M${x + pw * 0.33} ${g - ph * 0.55} L${x + pw / 2} ${g - ph} L${x + pw * 0.67} ${g - ph * 0.55} L${x + pw * 0.57} ${g - ph * 0.48} L${x + pw / 2} ${g - ph * 0.58} L${x + pw * 0.43} ${g - ph * 0.48} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      </G>
    );
    art = (
      <>
        {peak(-s(30), s(170), s(70), '#B7A6DA')}
        {peak(w * 0.42, s(160), s(84), '#9F8CCB')}
        {peak(w * 0.2, s(130), s(52), '#C4B6E2')}
        <Path d={`M-4 ${g + s(4)} C${w * 0.3} ${g - s(6)} ${w * 0.7} ${g + s(2)} ${w + 4} ${g - s(4)} V${height + 4} H-4 Z`} fill="#8FD3A8" stroke={INK} strokeWidth={LINE} />
      </>
    );
  } else if (leg === 3) {
    // 바다: 물결 + 돛단배
    const bx = w * 0.22;
    art = (
      <>
        {sea(g - s(6))}
        <Path d={`M${bx} ${g - s(10)} h${s(42)} l${-s(6)} ${s(10)} h${-s(30)} Z`} fill="#F28CB1" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d={`M${bx + s(21)} ${g - s(12)} V${g - s(46)} L${bx + s(40)} ${g - s(14)} Z`} fill={Colors.cream} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
      </>
    );
  } else {
    // 도착: 바다 위 섬 · 야자수 · 노란 깃발
    const ix = w * 0.14;
    const iw = w * 0.46;
    art = (
      <>
        {sea(g - s(6))}
        <Path d={`M${ix} ${g} C${ix + iw * 0.2} ${g - s(30)} ${ix + iw * 0.8} ${g - s(30)} ${ix + iw} ${g} Z`} fill="#F6E1A6" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        <Path d={`M${ix + iw * 0.35} ${g - s(20)} C${ix + iw * 0.33} ${g - s(44)} ${ix + iw * 0.38} ${g - s(60)} ${ix + iw * 0.42} ${g - s(70)}`} fill="none" stroke="#B9773F" strokeWidth={s(5)} strokeLinecap="round" />
        {[-60, -20, 20, 60, 100].map((a) => (
          <Path key={a} d={`M${ix + iw * 0.42} ${g - s(70)} q${s(14)} ${-s(8)} ${s(26)} ${s(4)}`} fill="none" stroke="#3E9B62" strokeWidth={s(5)} strokeLinecap="round" transform={`rotate(${a} ${ix + iw * 0.42} ${g - s(70)})`} />
        ))}
        <Line x1={ix + iw * 0.7} y1={g - s(22)} x2={ix + iw * 0.7} y2={g - s(62)} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
        <Path d={`M${ix + iw * 0.7} ${g - s(62)} L${ix + iw * 0.7 + s(22)} ${g - s(55)} L${ix + iw * 0.7} ${g - s(48)} Z`} fill={Colors.yellow} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      </>
    );
  }
  return (
    <Svg width={w} height={height} style={at(0, top)} pointerEvents="none">
      {art}
      {night > 0 ? <Rect x={0} y={0} width={w} height={height} fill="#2A2466" opacity={0.5 * night} /> : null}
    </Svg>
  );
}

/** 초승달 (번진 빛 + 왼쪽으로 굽은 달) */
function Moon({ x, y, r, opacity }: { x: number; y: number; r: number; opacity: number }) {
  return (
    <>
      <Circle cx={x} cy={y} r={r * 1.5} fill="#FFF6D6" opacity={0.07 * opacity} />
      <Path d={`M${x} ${y - r} A${r} ${r} 0 1 0 ${x} ${y + r} A${r * 0.72} ${r} 0 1 1 ${x} ${y - r} Z`} fill="#FFF3C4" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" opacity={opacity} />
    </>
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
function FloorShadow({ enter, bob, reach, x, y, w, k }: { enter: SharedValue<number>; bob: SharedValue<number>; reach: number; x: number; y: number; w: number; k: number }) {
  const a = useAnimatedStyle(() => {
    const e = FLY_IN(enter.get());
    const c = 0.5 - 0.5 * Math.cos(bob.get() * Math.PI * 2);
    return { opacity: e * (1 - 0.35 * c), transform: [{ translateX: -(1 - e) * 200 * k * reach }, { scaleX: 1 - 0.15 * c }] };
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
function Flyer({ enter, bob, reach, wind, w, k, left, top, heroW, heroH, prog }: { enter: SharedValue<number>; bob: SharedValue<number>; reach: number; wind: SharedValue<number>; w: number; k: number; left: number; top: number; heroW: number; heroH: number; prog: SceneProgress }) {
  const inA = useAnimatedStyle(() => {
    const e = FLY_IN(enter.get());
    return { transform: [{ translateX: -(1 - e) * w * 0.95 * reach }, { translateY: (1 - e) * 130 * k * reach }, { rotate: `${-16 * (1 - e) * reach}deg` }] };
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
  const bw = 146 * k;
  const bh = 36 * k;
  const rope = 24 * k;
  // 왼손 끝: 몸 그림의 왼팔 끝(폭 4% · 높이 42%)을 기울인 만큼 돌린 자리
  const rad = (TILT * Math.PI) / 180;
  const dx = -0.46 * heroW;
  const dy = -0.08 * heroH;
  const handX = heroW / 2 + dx * Math.cos(rad) - dy * Math.sin(rad);
  const handY = heroH / 2 + dx * Math.sin(rad) + dy * Math.cos(rad);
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
        <DressedHero hero="yellowBody" w={heroW} prog={prog} popDelay={1500} style={{ transform: [{ rotate: `${TILT}deg` }] }} />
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
        <Path d={`M${30 * k} ${h - 6 * k} L${w - 16 * k} ${h - 6 * k}`} stroke="#F28CB1" strokeWidth={2.5 * k} strokeLinecap="round" />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.bannerText, { width: w, paddingLeft: 16 * k, paddingRight: 6 * k, paddingBottom: 4 * k }]}>
        <PText style={[styles.banner, { fontSize: 13 * k, lineHeight: 17 * k }]} color={INK} numberOfLines={1}>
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
