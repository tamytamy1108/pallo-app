
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';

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
  // 밤: 짙은 남색 → 로열 블루 → 보랏빛 → 지평선 장밋빛 노을 (밋밋한 회보라 대신 · 사용자 요청 2026-12-01)
  ['#0A1140', '#18267A', '#3A3FA6', '#7457B8', '#C27BB6'],
];
/** 바닥 안개 (네 칸) */
const HAZE = [
  ['#F7CFC6', '#FFDDC6', '#FFF1DE', '#FFE1C2'],
  ['#D6E6FA', '#E4EFFC', '#FFFFFF', '#F2F7FD'],
  ['#F2B8B0', '#FCCFB0', '#FFE6C8', '#FFD9B4'],
  ['#6C56B4', '#9A6CC2', '#D58DC0', '#F2A9C2'],
];
// 밤이 되는 진도(SKY_NIGHT_AT)는 글자 색(session-scene)도 같이 써서 작은 파일 ./sky-night 에 있어요

/** 구름 색을 그 시간에 맞게: 한낮까지는 그대로 → 노을빛 → 밤엔 푸른 보랏빛 (잉크 윤곽은 그대로) */
function tintTone(base: CloudTone, p: number): CloudTone {
  const glow = { shade: '#E9C3CF', warm: '#FFDCC2', white: '#FFF6F0', line: '#D7A7B3', fold: '#EFD2D7' };
  // 밤: 달빛 받은 구름 — 어둡지 않게 밝은 라벤더 몸 · 위쪽은 달빛 크림 (사용자 요청 2026-12-01 '너무 칙칙해')
  const night = { shade: '#8C86C9', warm: '#F3E7D2', white: '#D9D5F4', line: '#6E69AE', fold: '#A8A2DA' };
  const keys = ['shade', 'warm', 'white', 'fold', 'line'] as const;
  const row = (src: Partial<Record<(typeof keys)[number], string>>, fb: CloudTone) => keys.map((k) => src[k] ?? fb[k] ?? base.white);
  const [shade, warm, white, fold, line] = mixPalettes(p, [0, 0.45, 0.7, 1], [row(base, base), row(base, base), row(glow, base), row(night, base)]);
  return { ...base, shade, warm, white, fold: base.fold ? fold : undefined, line: base.line && base.line !== INK ? line : base.line };
}

/**
 * 해 (무대 좌표): 과마다 하늘을 가로질러 한 칸씩 — 첫 과는 왼쪽 아래(해 뜨는 곳) → 오른쪽 위(한낮 · 제목 아래) → 오른쪽 아래(해 지는 곳).
 * 뜰 때 · 질 때는 크고 주황, 한낮엔 작고 하얀 노랑 · 밤엔 사라져요.
 */
function sunOf(p: number) {
  const q = Math.min(1, p / 0.76);
  const arc = Math.sin(Math.PI * q);
  const [color] = mixPalettes(q, [0, 0.5, 1], [['#FFA45C'], ['#FFF4B0'], ['#FF8A4A']]);
  // 한낮 해가 제목 글자와 겹치지 않게: 오른쪽으로 치우쳐 지나가요 (사용자 요청 2026-12-01) · 팔로로 머리 뒤에 걸리지 않게 조금 더 높이 (사용자 요청 2026-12-01)
  return { x: 40 + 290 * Math.sqrt(q), y: 182 - 150 * arc, r: 24 - 8 * arc, color, on: Math.max(0, Math.min(1, (0.86 - p) / 0.1)) };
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
  // 하늘이 바뀌는 동안(구역 완료 · 0.05초마다 prog.sky 만 바뀌어요) 땅 · 구름 · 주인공은 다시 그리지 않아요 (끊김 원인 · 2026-12-02)
  const heroProg = useMemo(() => ({ i: prog.i, n: prog.n, p: prog.p, short: prog.short, tod: prog.tod }), [prog.i, prog.n, prog.p, prog.short, prog.tod]);
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const { short } = prog;
  // 하늘 시간: 구역 완료면 구역 시간대(tod), 아니면 레벨 진도
  const p = prog.sky ?? prog.tod ?? prog.p;
  const sky = useMemo(() => {
    const night = Math.max(0, Math.min(1, (p - 0.7) / 0.25));
    const r = rng(11);
    // 밤 별: 촘촘하게 (작은 별 많이 · 중간 · 밝은 별 조금)
    const stars = Array.from({ length: 110 }, () => {
      const q = r();
      return { x: r(), y: r() * 0.78, s: q < 0.08 ? 2.2 : q < 0.3 ? 1.5 : 0.95, o: 0.4 + r() * 0.6 };
    });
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
  // 높이: 구역마다 더 높이 올라가요 — 예습은 건물이 다 보이고, 본학습은 건물 끝만, 복습 · 과 완료는 구름 위 (땅이 안 보여요)
  const alt = prog.tod == null ? 0 : prog.tod < 0.2 ? 0 : prog.tod < 0.5 ? 1 : 2;
  const landDrop = alt === 0 ? 0 : alt === 1 ? S(196) : h;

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
            {/* 해답게: 둥근 햇살 12갈래(긴 것 · 짧은 것 번갈아) + 몸 안쪽 밝은 빛 + 윤기 */}
            <G opacity={sky.sun.on}>
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2;
                const r0 = S(sky.sun.r) * 1.32;
                const r1 = S(sky.sun.r) * (i % 2 ? 1.62 : 1.86);
                const cx = X(sky.sun.x);
                const cy = Y(sky.sun.y);
                return <Path key={i} d={`M${cx + Math.cos(a) * r0} ${cy + Math.sin(a) * r0} L${cx + Math.cos(a) * r1} ${cy + Math.sin(a) * r1}`} stroke={INK} strokeWidth={S(5.6)} strokeLinecap="round" />;
              })}
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2;
                const r0 = S(sky.sun.r) * 1.32;
                const r1 = S(sky.sun.r) * (i % 2 ? 1.62 : 1.86);
                const cx = X(sky.sun.x);
                const cy = Y(sky.sun.y);
                return <Path key={`f${i}`} d={`M${cx + Math.cos(a) * r0} ${cy + Math.sin(a) * r0} L${cx + Math.cos(a) * r1} ${cy + Math.sin(a) * r1}`} stroke={sky.sun.color} strokeWidth={S(3.2)} strokeLinecap="round" />;
              })}
              <Circle cx={X(sky.sun.x)} cy={Y(sky.sun.y)} r={S(sky.sun.r)} fill={sky.sun.color} stroke={INK} strokeWidth={LINE} />
              <Circle cx={X(sky.sun.x)} cy={Y(sky.sun.y)} r={S(sky.sun.r) * 0.7} fill="#FFF3B0" opacity={0.55} />
              <Circle cx={X(sky.sun.x) - S(sky.sun.r) * 0.38} cy={Y(sky.sun.y) - S(sky.sun.r) * 0.38} r={S(sky.sun.r) * 0.2} fill="#FFFFFF" opacity={0.7} />
            </G>
          </>
        ) : null}
        {/* 달 (초승달 · 밤에만) */}
        {sky.night > 0.3 ? <Moon x={X(300)} y={Y(40)} r={S(24)} opacity={Math.min(1, (sky.night - 0.3) / 0.5)} /> : null}
        {/* 새털구름 (가늘고 옅게) */}
        <Ellipse cx={X(70)} cy={Y(64)} rx={S(70)} ry={S(3)} fill="#FFFFFF" opacity={0.45 * (1 - 0.6 * sky.night)} />
        <Ellipse cx={X(96)} cy={Y(72)} rx={S(44)} ry={S(2)} fill="#FFFFFF" opacity={0.35 * (1 - 0.6 * sky.night)} />
        <Ellipse cx={X(300)} cy={Y(214)} rx={S(64)} ry={S(2.6)} fill="#FFFFFF" opacity={0.4 * (1 - 0.6 * sky.night)} />
        <Ellipse cx={X(276)} cy={Y(222)} rx={S(36)} ry={S(1.8)} fill="#FFFFFF" opacity={0.32 * (1 - 0.6 * sky.night)} />
        {/* 멀리 나는 새 세 마리 (낮에만 · 지평선 위) */}
        {sky.night < 1
          ? [
              [112, 258, 1],
              [128, 250, 0.8],
              [146, 262, 0.7],
            ].map(([bx, by, bs]) => (
              <Path key={bx} d={`M${X(bx) - S(5 * bs)} ${Y(by)} q${S(2.5 * bs)} ${-S(3 * bs)} ${S(5 * bs)} 0 q${S(2.5 * bs)} ${-S(3 * bs)} ${S(5 * bs)} 0`} fill="none" stroke={INK} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" opacity={0.55 * (1 - sky.night)} />
            ))
          : null}
        {/* 바닥 안개 (큰 구름 뒤 · 아래로 갈수록 흰빛 → 복숭아빛) */}
        <Rect x={0} y={seaTop - S(80)} width={w} height={h - seaTop + S(80)} fill="url(#skyHaze)" />
      </Svg>

      {/* 아래 땅: 과마다 앞으로 날아가요 (도시 → 들판 → 산 → 바다 → 마지막 과 섬 도착) */}
      {alt < 2 ? <SkyLand leg={leg} w={w} top={Y(296) + landDrop} height={h - Y(296)} k={F.k} night={sky.night} haze={sky.haze[2] ?? '#FFF1DE'} /> : null}
      {/* 구름 위 (복습 · 과 완료): 땅 대신 아래에 구름 바다가 깔려요 */}
      {alt === 2 ? <CloudSea w={w} top={Y(286)} height={h - Y(286)} k={F.k} tones={sky.tone} /> : null}

      {/* 밤: 깜빡이는 별 */}
      {sky.night > 0.3
        ? [
            [40, 20, 0],
            [150, 6, 0.4],
            [214, 60, 0.75],
            [26, 120, 0.25],
            [344, 110, 0.6],
            [96, 70, 0.15],
            [262, 24, 0.55],
            [180, 128, 0.85],
            [310, 176, 0.3],
            [64, 196, 0.7],
            [122, 236, 0.45],
            [356, 40, 0.9],
          ].map(([x, y, ph]) => <Twinkle key={`${x}-${y}`} t={tw} phase={ph} x={X(x)} y={Y(y)} size={S(ph > 0.5 ? 9 : 12)} color={ph > 0.5 ? Colors.yellow : '#FFFFFF'} />)
        : null}
      {/* 먼 구름 (작고 옅게 · 천천히) */}
      <Strip t={far} w={w} top={Y(4)} tone={sky.tone.far} fade={0.9} items={[{ x: 0.04 * w, y: S(10), cw: S(62), seed: 3 }, { x: 0.4 * w, y: 0, cw: S(48), seed: 8 }, { x: 0.7 * w, y: S(18), cw: S(70), seed: 13 }]} />
      {/* 중간 구름 (옅은 파란 테두리) */}
      <Strip t={mid} w={w} top={Y(186)} tone={sky.tone.mid} fade={1} items={[{ x: 0.08 * w, y: 0, cw: S(80), seed: 21 }, { x: 0.62 * w, y: S(14), cw: S(66), seed: 27 }]} />
      {/* 가까운 구름 (크게 · 빠르게) */}
      <Strip t={near} w={w} top={Y(238)} tone={sky.tone.near} fade={1} items={[{ x: 0, y: 0, cw: S(124), seed: 34 }, { x: 0.56 * w, y: S(16), cw: S(98), seed: 41 }]} />
      {/* 바닥 큰 구름 ② 오른쪽 (팔로로 아래 · 잉크 윤곽) */}
      <BigCloud t={swayB} left={0.48 * w} top={seaTop + S(40)} cw={0.78 * w} seed={73} tone={sky.tone.near} amp={S(22)} />
      {/* 팔로로 그림자: 바로 아래 큰 구름 ② 윗면에 (높이 오르면 작고 옅게) */}
      <FloorShadow enter={enter} bob={bob} reach={reach} x={X(236)} y={seaTop + S(40) + 0.78 * w * CUMULUS_RATIO * 0.3} w={S(96)} k={F.k} />
      <Flyer enter={enter} bob={bob} reach={reach} w={w} k={F.k} left={X(236) - heroW / 2} top={Y(150) - heroH / 2} heroW={heroW} heroH={heroH} prog={heroProg} />
      {/* 팔로로 앞을 지나가는 옅은 안개 구름 (테두리 없이 · 구름 속을 나는 느낌) */}
      <Strip t={mist} w={w} top={Y(122)} tone={sky.tone.mist} fade={0.8 * (1 - 0.45 * sky.night)} items={[{ x: 0.12 * w, y: 0, cw: S(118), seed: 52 }, { x: 0.66 * w, y: S(40), cw: S(92), seed: 57 }]} />
    </View>
  );
}

/**
 * 아래 땅 (여정): 구간마다 다른 땅 위를 날아요. 0 도시 · 1 들판과 풍차 · 2 눈 덮인 산 · 3 바다와 돛단배 · 4 섬 도착 (야자수 · 노란 깃발).
 * 밤이 되면 남보라로 어둡게 덮어요.
 */
const SkyLand = memo(function SkyLand({ leg, w, top, height, k, night, haze }: { leg: number; w: number; top: number; height: number; k: number; night: number; haze: string }) {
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
  let glow = null;
  if (leg === 0) {
    const city = cityArt(w, s, haze);
    art = city.art;
    glow = night > 0 ? city.glow(night) : null;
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
  // 빌딩 지붕 · 안테나 · 산봉우리 · 풍차가 땅 칸 위로 솟아요 → 칸을 위로 넉넉히 늘리고 그림은 그만큼 내려 그려요 (잘리지 않게)
  const head = s(80);
  return (
    <Svg width={w} height={height + head} style={at(0, top - head)} pointerEvents="none">
      <Defs>
        {/* 밤 덮개: 위쪽 머리 칸은 0 → 땅 칸 위끝에서 다 덮여요 (하늘에 덮개 경계선이 안 보이게) */}
        <LinearGradient id="skyLandNight" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2A2466" stopOpacity={0} />
          <Stop offset={head / (height + head)} stopColor="#2A2466" stopOpacity={0.5} />
          <Stop offset="1" stopColor="#2A2466" stopOpacity={0.5} />
        </LinearGradient>
      </Defs>
      <G transform={`translate(0 ${head})`}>
        {art}
        {night > 0 ? <Rect x={0} y={-head} width={w} height={height + head} fill="url(#skyLandNight)" opacity={night} /> : null}
        {glow}
      </G>
    </Svg>
  );
});

type Roof = 'flat' | 'gable' | 'step' | 'tower' | 'antenna' | 'dome';
/** 도시 길 높이 (땅 칸 위에서): 빌딩 바닥 · 보도 · 차도 · 공원 */
const STREET = 150;
/** 가운데 줄 빌딩: [왼쪽 · 폭 (화면 폭 비율), 높이, 벽 색, 지붕, 1층 차양 색]. 키 큰 순서로 그려 낮은 빌딩이 앞에 겹쳐요 */
const TOWN: readonly (readonly [number, number, number, string, Roof, string | null])[] = [
  [0.14, 0.13, 168, '#B9C6EE', 'antenna', null],
  [0.67, 0.13, 152, '#C9B8EC', 'step', '#FFE08A'],
  [0.4, 0.13, 140, '#FFE08A', 'step', null],
  [0.9, 0.12, 128, '#B9C6EE', 'flat', '#F28CB1'],
  [-0.02, 0.17, 118, '#F6C9A8', 'tower', '#8FD3A8'],
  [0.79, 0.12, 108, '#F6C9A8', 'tower', null],
  [0.26, 0.15, 94, '#F5A9C2', 'gable', '#FFFFFF'],
  [0.52, 0.16, 82, '#B5E3C2', 'dome', '#F28CB1'],
];
/** 먼 빌딩 줄 (옅은 보랏빛 · 안개 속): [왼쪽 · 폭, 높이, 꼭대기] */
const FAR_TOWN: readonly (readonly [number, number, number, 'spire' | 'flat' | 'dome'])[] = [
  [0.04, 0.1, 150, 'flat'],
  [0.12, 0.08, 186, 'spire'],
  [0.24, 0.12, 132, 'flat'],
  [0.35, 0.09, 176, 'dome'],
  [0.47, 0.11, 146, 'flat'],
  [0.57, 0.08, 196, 'spire'],
  [0.66, 0.12, 128, 'flat'],
  [0.8, 0.09, 170, 'dome'],
  [0.9, 0.1, 140, 'flat'],
];

/** 창문 칸 하나를 이어 붙일 path 조각 */
const box = (x: number, y: number, bw: number, bh: number) => `M${x} ${y}h${bw}v${bh}h${-bw}Z`;

/**
 * 도시 (Lv.0 첫 구간): 먼 빌딩 줄(안개 속) → 가운데 빌딩(지붕 모양 · 물탱크 · 안테나 · 층마다 창문 · 1층 문과 차양 · 옆면 그늘)
 * → 보도(가로등 · 가로수) → 차도(작은 차) → 공원 덤불. 창문은 빌딩마다 path 하나로 묶어 그려요.
 * glow: 밤 덮개 위에 그리는 불 켜진 창 · 가로등 빛 · 안테나 불빛.
 */
function cityArt(w: number, s: (n: number) => number, haze: string) {
  const r = rng(29);
  const base = s(STREET);
  const lit: string[] = [];
  const tips: [number, number][] = [];
  const farWin: string[] = [];
  const far = FAR_TOWN.map(([fx, fw, fh, cap]) => {
    const x = fx * w;
    const bw = fw * w;
    const top = base - s(fh);
    for (let y = top + s(10); y < top + s(70); y += s(12)) for (let c = 0; c < 2; c++) farWin.push(box(x + bw * (0.25 + c * 0.32), y, bw * 0.16, s(5)));
    return (
      <G key={fx}>
        {cap === 'spire' ? <Path d={`M${x + bw * 0.3} ${top} L${x + bw / 2} ${top - s(26)} L${x + bw * 0.7} ${top} Z`} fill="#D9D3F1" stroke="#B7AEDB" strokeWidth={1.3} strokeLinejoin="round" /> : null}
        {cap === 'dome' ? <Path d={`M${x + bw * 0.15} ${top} A${bw * 0.35} ${bw * 0.32} 0 0 1 ${x + bw * 0.85} ${top} Z`} fill="#D9D3F1" stroke="#B7AEDB" strokeWidth={1.3} /> : null}
        <Rect x={x} y={top} width={bw} height={base - top} fill="#D9D3F1" stroke="#B7AEDB" strokeWidth={1.3} />
      </G>
    );
  });
  const town = TOWN.map(([fx, fw, bh, wall, roof, awning]) => {
    const x = fx * w;
    const bw = fw * w;
    const top = base - s(bh);
    // 층마다 창문 (몇 개는 낮에도 불이 켜져 있어요 · 밤엔 절반쯤 켜져요)
    const cols = Math.max(2, Math.floor(bw / s(15)));
    const cw = s(7);
    const gap = (bw * 0.84 - cols * cw) / (cols + 1);
    const win: string[] = [];
    const warm: string[] = [];
    let floors = '';
    for (let y = top + s(12); y + s(9) < base - s(28); y += s(17)) {
      for (let c = 0; c < cols; c++) {
        const wx = x + gap + c * (cw + gap);
        const d = box(wx, y, cw, s(9));
        const roll = r();
        (roll < 0.14 ? warm : win).push(d);
        if (roll < 0.5) lit.push(d);
      }
      floors += `M${x + s(3)} ${y + s(13)}H${x + bw - s(3)}`;
    }
    const mid = x + bw * 0.42;
    let extra = null;
    if (roof === 'gable') {
      const apex = top - bw * 0.42;
      extra = (
        <>
          <Path d={`M${x - s(3)} ${top + 1} L${x + bw / 2} ${apex} L${x + bw + s(3)} ${top + 1} Z`} fill="#8FA6DC" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
          <Path d={`M${x + bw / 2} ${apex} L${x + bw + s(3)} ${top + 1} L${x + bw / 2} ${top + 1} Z`} fill={INK} opacity={0.12} />
          <Circle cx={x + bw / 2} cy={top - bw * 0.16} r={s(4)} fill="#FFF3C4" stroke={INK} strokeWidth={1.4} />
        </>
      );
    } else if (roof === 'step') {
      // 계단식 윗층 + 꼭대기 깃대
      const ux = x + bw * 0.2;
      const uw = bw * 0.6;
      const ut = top - s(24);
      warm.push(box(ux + uw * 0.22, ut + s(8), uw * 0.2, s(8)));
      win.push(box(ux + uw * 0.58, ut + s(8), uw * 0.2, s(8)));
      lit.push(box(ux + uw * 0.22, ut + s(8), uw * 0.2, s(8)));
      tips.push([ux + uw / 2, ut - s(18)]);
      extra = (
        <>
          <Path d={`M${ux + uw / 2} ${ut} V${ut - s(18)}`} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
          <Rect x={ux} y={ut} width={uw} height={s(25)} fill={wall} stroke={INK} strokeWidth={LINE} />
          <Rect x={ux + uw * 0.8} y={ut + 1} width={uw * 0.2 - 1} height={s(24) - 2} fill={INK} opacity={0.08} />
          <Rect x={ux - s(2)} y={ut - s(4)} width={uw + s(4)} height={s(5)} fill={wall} stroke={INK} strokeWidth={1.6} />
        </>
      );
    } else if (roof === 'tower') {
      // 나무 물탱크 (다리 · 띠 · 고깔 지붕)
      const tx = x + bw * 0.52;
      const tw = Math.min(s(18), bw * 0.34);
      const tb = top - s(10);
      extra = (
        <>
          <Path d={`M${tx + tw * 0.15} ${top} L${tx + tw * 0.25} ${tb} M${tx + tw * 0.85} ${top} L${tx + tw * 0.75} ${tb} M${tx + tw * 0.2} ${top - s(4)} L${tx + tw * 0.8} ${top - s(7)}`} stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
          <Rect x={tx} y={tb - s(16)} width={tw} height={s(16)} rx={s(2)} fill="#D9A26A" stroke={INK} strokeWidth={1.8} />
          <Path d={`M${tx} ${tb - s(6)} H${tx + tw} M${tx} ${tb - s(11)} H${tx + tw}`} stroke={INK} strokeWidth={1.1} opacity={0.5} />
          <Path d={`M${tx - s(2)} ${tb - s(16)} L${tx + tw / 2} ${tb - s(25)} L${tx + tw + s(2)} ${tb - s(16)} Z`} fill="#F28CB1" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        </>
      );
    } else if (roof === 'antenna') {
      const ax = x + bw * 0.5;
      tips.push([ax, top - s(36)]);
      extra = (
        <>
          <Path d={`M${ax} ${top} V${top - s(36)} M${ax - s(6)} ${top - s(16)} H${ax + s(6)} M${ax - s(4)} ${top - s(25)} H${ax + s(4)}`} stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <Circle cx={ax} cy={top - s(37)} r={s(2.6)} fill="#FF7A7A" stroke={INK} strokeWidth={1.3} />
        </>
      );
    } else if (roof === 'dome') {
      extra = (
        <>
          <Path d={`M${x + bw / 2} ${top - bw * 0.3} V${top - bw * 0.3 - s(10)}`} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
          <Path d={`M${x + bw * 0.2} ${top + 1} A${bw * 0.3} ${bw * 0.3} 0 0 1 ${x + bw * 0.8} ${top + 1} Z`} fill="#9FB5E8" stroke={INK} strokeWidth={LINE} />
          <Path d={`M${x + bw * 0.36} ${top - bw * 0.18} A${bw * 0.18} ${bw * 0.16} 0 0 1 ${x + bw * 0.5} ${top - bw * 0.27}`} fill="none" stroke="#FFFFFF" strokeWidth={s(2)} strokeLinecap="round" opacity={0.6} />
        </>
      );
    }
    // 1층 차양 (줄무늬 · 아래 가장자리 물결)
    let shade = null;
    if (awning) {
      const n = Math.max(3, Math.floor((bw * 0.86) / s(7)));
      const ax = x + (bw - n * s(7)) / 2;
      const ay = base - s(27);
      let scallop = `M${ax} ${ay} H${ax + n * s(7)} V${ay + s(5)}`;
      let stripes = '';
      for (let j = 0; j < n; j++) {
        scallop += ` a${s(3.5)} ${s(3)} 0 0 1 ${-s(7)} 0`;
        if (j % 2 === 0) stripes += box(ax + j * s(7), ay, s(7), s(5));
      }
      shade = (
        <>
          <Path d={`${scallop} Z`} fill={awning} />
          <Path d={stripes} fill={awning === '#FFFFFF' ? '#F28CB1' : '#FFFFFF'} opacity={awning === '#FFFFFF' ? 1 : 0.75} />
          <Path d={`${scallop} Z`} fill="none" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
        </>
      );
    }
    return (
      <G key={fx}>
        {extra}
        <Rect x={x} y={top} width={bw} height={base - top} fill={wall} stroke={INK} strokeWidth={LINE} />
        {/* 옆면 그늘 + 위쪽 처마 */}
        <Rect x={x + bw * 0.82} y={top + 1} width={bw * 0.18 - 1} height={base - top - 2} fill={INK} opacity={0.09} />
        {roof !== 'gable' && roof !== 'dome' ? <Rect x={x - s(2)} y={top - s(4)} width={bw + s(4)} height={s(5)} fill={wall} stroke={INK} strokeWidth={1.6} /> : null}
        <Path d={floors} stroke={INK} strokeWidth={1} opacity={0.12} />
        <Path d={win.join('')} fill="#E1ECFA" stroke={INK} strokeWidth={1.2} />
        <Path d={warm.join('')} fill="#FFF0BC" stroke={INK} strokeWidth={1.2} />
        {/* 1층: 진열창 · 문 (손잡이) */}
        <Rect x={x + bw * 0.08} y={base - s(17)} width={bw * 0.24} height={s(10)} fill="#E1ECFA" stroke={INK} strokeWidth={1.3} />
        <Rect x={mid} y={base - s(18)} width={s(10)} height={s(18)} rx={s(1.5)} fill="#8C7BC0" stroke={INK} strokeWidth={1.6} />
        <Circle cx={mid + s(7.5)} cy={base - s(9)} r={s(1.1)} fill={INK} />
        {shade}
      </G>
    );
  });
  // 가로등 · 가로수 자리 (보도 위)
  const lamps = [0.08, 0.36, 0.64, 0.93].map((f) => f * w);
  const trees = [0.22, 0.5, 0.79].map((f) => f * w);
  const walk = base + s(10);
  const road = walk + s(26);
  let tiles = '';
  for (let x = s(8); x < w; x += s(18)) tiles += `M${x} ${base + s(1)}V${walk - s(1)}`;
  const art = (
    <>
      <Defs>
        <LinearGradient id="skyCityHaze" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={haze} stopOpacity={0} />
          <Stop offset="0.55" stopColor={haze} stopOpacity={0.35} />
          <Stop offset="1" stopColor={haze} stopOpacity={0.75} />
        </LinearGradient>
        <LinearGradient id="skyPark" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#A2DDB6" />
          <Stop offset="0.4" stopColor="#8FD3A8" />
          <Stop offset="1" stopColor="#7CC79A" />
        </LinearGradient>
      </Defs>
      {/* 먼 빌딩 줄 + 지평선 안개 */}
      {far}
      <Path d={farWin.join('')} fill="#F1EEFB" opacity={0.8} />
      <Rect x={0} y={base - s(200)} width={w} height={s(200)} fill="url(#skyCityHaze)" />
      {town}
      {/* 보도 (보도블록 줄) */}
      <Rect x={-4} y={base} width={w + 8} height={s(10)} fill="#F3E8D6" stroke={INK} strokeWidth={LINE} />
      <Path d={tiles} stroke={INK} strokeWidth={1} opacity={0.15} />
      {/* 차도 (가운데 점선) + 작은 차 */}
      <Rect x={-4} y={walk} width={w + 8} height={s(26)} fill="#B8B1D4" stroke={INK} strokeWidth={LINE} />
      <Path d={`M0 ${walk + s(13)} H${w}`} stroke="#FFFFFF" strokeWidth={s(2)} strokeDasharray={`${s(10)} ${s(9)}`} opacity={0.8} />
      <Car x={w * 0.3} y={walk + s(11)} s={s} />
      {/* 길 건너 공원 (덤불 · 꽃) */}
      <Rect x={-4} y={road} width={w + 8} height={s(400)} fill="url(#skyPark)" stroke={INK} strokeWidth={LINE} />
      {/* 잔디 결 (옅은 줄 · 풀 한 포기) */}
      {[34, 70, 116].map((dy, j) => (
        <Path key={dy} d={`M-4 ${road + s(dy)} C${w * 0.3} ${road + s(dy - 8)} ${w * 0.7} ${road + s(dy + 6)} ${w + 4} ${road + s(dy - 4)}`} fill="none" stroke="#B9E6C6" strokeWidth={s(5)} strokeLinecap="round" opacity={0.55 - j * 0.12} />
      ))}
      {[
        [0.1, 26],
        [0.36, 44],
        [0.62, 30],
        [0.86, 48],
        [0.24, 62],
      ].map(([f, dy]) => (
        <Path key={`g${f}`} d={`M${f * w - s(4)} ${road + s(dy)} l${s(2)} ${-s(5)} l${s(2)} ${s(5)} l${s(2)} ${-s(6)} l${s(2)} ${s(6)}`} fill="none" stroke="#5FAF83" strokeWidth={s(1.6)} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {[0.06, 0.2, 0.42, 0.58, 0.74, 0.9].map((f, j) => (
        <Path key={f} d={`M${f * w - s(13)} ${road + s(8)} a${s(6)} ${s(6)} 0 0 1 ${s(8)} ${-s(7)} a${s(7)} ${s(7)} 0 0 1 ${s(11)} ${-s(1)} a${s(6)} ${s(6)} 0 0 1 ${s(6)} ${s(8)} Z`} fill={j % 2 ? '#6CC596' : '#5FB98A'} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      ))}
      {[
        [0.13, 14, '#F28CB1'],
        [0.32, 18, Colors.yellow],
        [0.5, 12, '#FFFFFF'],
        [0.67, 20, '#F28CB1'],
        [0.84, 14, Colors.yellow],
      ].map(([f, dy, c]) => (
        <Circle key={String(f)} cx={Number(f) * w} cy={road + s(Number(dy))} r={s(2.2)} fill={String(c)} stroke={INK} strokeWidth={1.1} />
      ))}
      {/* 가로수 (두 겹 잎 · 하이라이트) · 가로등 */}
      {trees.map((x) => (
        <G key={`t${x}`}>
          <Ellipse cx={x} cy={walk - s(2)} rx={s(8)} ry={s(2)} fill={INK} opacity={0.14} />
          <Rect x={x - s(2)} y={walk - s(16)} width={s(4)} height={s(14)} fill="#B9773F" stroke={INK} strokeWidth={1.6} />
          <Circle cx={x + s(4)} cy={walk - s(17)} r={s(6.5)} fill="#4FAE7B" stroke={INK} strokeWidth={1.8} />
          <Circle cx={x - s(1)} cy={walk - s(22)} r={s(8.5)} fill="#5CBF8A" stroke={INK} strokeWidth={1.8} />
          <Circle cx={x - s(4)} cy={walk - s(25)} r={s(2.4)} fill="#FFFFFF" opacity={0.45} />
        </G>
      ))}
      {lamps.map((x) => (
        <G key={`l${x}`}>
          <Path d={`M${x} ${walk - s(2)} V${walk - s(36)} q0 ${-s(4)} ${s(5)} ${-s(4)}`} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <Rect x={x + s(3)} y={walk - s(42)} width={s(9)} height={s(4.5)} rx={s(2)} fill="#FFE9A8" stroke={INK} strokeWidth={1.4} />
          <Rect x={x - s(2)} y={walk - s(4)} width={s(4)} height={s(3)} fill={INK} />
        </G>
      ))}
    </>
  );
  const glow = (night: number) => (
    <G opacity={night}>
      <Path d={lit.join('')} fill="#FFE27A" stroke={INK} strokeWidth={1.2} />
      {lamps.map((x) => (
        <G key={`g${x}`}>
          <Circle cx={x + s(7.5)} cy={walk - s(38)} r={s(14)} fill="#FFE58A" opacity={0.22} />
          <Ellipse cx={x + s(7)} cy={walk - s(1)} rx={s(12)} ry={s(3)} fill="#FFE58A" opacity={0.3} />
          <Rect x={x + s(3)} y={walk - s(42)} width={s(9)} height={s(4.5)} rx={s(2)} fill="#FFF3C4" stroke={INK} strokeWidth={1.4} />
        </G>
      ))}
      {tips.map(([x, y]) => (
        <G key={`a${x}`}>
          <Circle cx={x} cy={y} r={s(6)} fill="#FF8A8A" opacity={0.3} />
          <Circle cx={x} cy={y} r={s(2.4)} fill="#FF9A9A" />
        </G>
      ))}
    </G>
  );
  return { art, glow };
}

/** 길 위 작은 차 (둥근 몸 · 창 · 바퀴 둘) */
const Car = memo(function Car({ x, y, s }: { x: number; y: number; s: (n: number) => number }) {
  return (
    <G>
      <Path d={`M${x + s(6)} ${y - s(4)} l${s(4)} ${-s(6)} h${s(12)} l${s(5)} ${s(6)}`} fill="#E1ECFA" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <Rect x={x} y={y - s(5)} width={s(32)} height={s(9)} rx={s(3.5)} fill="#F28CB1" stroke={INK} strokeWidth={1.8} />
      <Circle cx={x + s(8)} cy={y + s(4)} r={s(3.2)} fill={INK} />
      <Circle cx={x + s(24)} cy={y + s(4)} r={s(3.2)} fill={INK} />
      <Circle cx={x + s(30)} cy={y - s(2)} r={s(1.3)} fill="#FFF3C4" />
    </G>
  );
});

/** 초승달 (번진 빛 + 왼쪽으로 굽은 달) */
const Moon = memo(function Moon({ x, y, r, opacity }: { x: number; y: number; r: number; opacity: number }) {
  return (
    <>
      {/* 달빛: 겹겹이 번지는 빛 + 아래로 비스듬히 내려오는 옅은 빛줄기 */}
      <Path d={`M${x - r * 0.8} ${y} L${x - r * 7} ${y + r * 22} L${x + r * 3} ${y + r * 22} L${x + r * 0.8} ${y} Z`} fill="#FFF3C4" opacity={0.08 * opacity} />
      <Circle cx={x} cy={y} r={r * 4.2} fill="#FFF3C4" opacity={0.06 * opacity} />
      <Circle cx={x} cy={y} r={r * 2.6} fill="#FFF3C4" opacity={0.12 * opacity} />
      <Circle cx={x} cy={y} r={r * 1.6} fill="#FFF6D6" opacity={0.22 * opacity} />
      <Path d={`M${x} ${y - r} A${r} ${r} 0 1 0 ${x} ${y + r} A${r * 0.72} ${r} 0 1 1 ${x} ${y - r} Z`} fill="#FFF3C4" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" opacity={opacity} />
    </>
  );
});

/** 구름 띠: 화면 폭만큼 왼쪽으로 흘러가고 다시 처음부터 (세 벌을 이어 붙여 이음매가 안 보여요) */
const Strip = memo(function Strip({ t, w, top, items, tone, fade }: { t: SharedValue<number>; w: number; top: number; items: { x: number; y: number; cw: number; seed: number }[]; tone: CloudTone; fade: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -w * t.get() }] }));
  const tall = Math.max(...items.map((c) => c.y + c.cw * CUMULUS_RATIO)) + 4;
  return (
    <Layer style={[at(0, top, w, tall), { opacity: fade }, a]}>
      {[-1, 0, 1].flatMap((o) => items.map((c, i) => <Cumulus key={`${o}-${i}`} w={c.cw} seed={c.seed} tone={tone} style={at(c.x + o * w, c.y)} />))}
    </Layer>
  );
});


/** 바닥 큰 뭉게구름 하나: 제자리에서 천천히 좌우로 흔들려요 (화면 밖으로 넘친 채 · 흘러가 버리지 않아요) */
const BigCloud = memo(function BigCloud({ t, left, top, cw, seed, tone, amp }: { t: SharedValue<number>; left: number; top: number; cw: number; seed: number; tone: CloudTone; amp: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: amp * Math.sin(t.get() * Math.PI * 2) }] }));
  return (
    <Layer style={[at(left, top, cw, cw * CUMULUS_RATIO), a]}>
      <Cumulus w={cw} seed={seed} tone={tone} />
    </Layer>
  );
});

/** 구름 바닥 그림자: 날아 들어오며 나타나고, 팔로로가 위로 뜨면 작고 옅어져요 */
const FloorShadow = memo(function FloorShadow({ enter, bob, reach, x, y, w, k }: { enter: SharedValue<number>; bob: SharedValue<number>; reach: number; x: number; y: number; w: number; k: number }) {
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
});

/**
 * 날아 들어오는 팔로로 + 현수막 (왼쪽 아래에서 기울어진 채 → 둥실).
 * 현수막 줄은 팔로로 왼손 끝에 이어져요 (줄 끝은 손 뒤로 숨어요). 등 뒤로 바람 자국이 흘러가고, 뒤에서 은은한 햇빛.
 * 둥실 위로 오를 땐 몸이 살짝 들리고(뒤로 기울고), 내려올 땐 앞으로 숙여요.
 */
const Flyer = memo(function Flyer({ enter, bob, reach, w, k, left, top, heroW, heroH, prog }: { enter: SharedValue<number>; bob: SharedValue<number>; reach: number; w: number; k: number; left: number; top: number; heroW: number; heroH: number; prog: SceneProgress }) {
  const inA = useAnimatedStyle(() => {
    const e = FLY_IN(enter.get());
    return { transform: [{ translateX: -(1 - e) * w * 0.95 * reach }, { translateY: (1 - e) * 130 * k * reach }, { rotate: `${-16 * (1 - e) * reach}deg` }] };
  });
  const bobA = useAnimatedStyle(() => {
    const c = 0.5 - 0.5 * Math.cos(bob.get() * Math.PI * 2);
    const v = Math.sin(bob.get() * Math.PI * 2);
    return { transform: [{ translateY: -14 * k * c }, { rotate: `${-4 * v}deg` }] };
  });
  return (
    <Layer style={[at(left, top, heroW, heroH), inA]}>
      <Layer style={[StyleSheet.absoluteFill, bobA]}>
        <Glow w={heroW * 1.5} h={heroH * 1.45} color="#FFF8DC" opacity={0.7} style={at(-heroW * 0.25, -heroH * 0.22)} />
        {/* 'COMPLETE!' 현수막 대신 종이비행기를 타요 (사용자 요청 2026-12-01) — 먼 날개 → 팔로로 → 가까운 날개 순서라 팔로로가 비행기에 올라탄 것처럼 보여요 */}
        <RidePlane w={heroW} h={heroH} part="back" />
        <DressedHero hero="yellowBody" w={heroW} prog={prog} popDelay={1500} style={{ transform: [{ rotate: `${TILT}deg` }] }} />
        <RidePlane w={heroW} h={heroH} part="front" />
      </Layer>
    </Layer>
  );
});

/**
 * 팔로로가 타는 종이비행기 (상황 맵 종이비행기와 같은 그림 · viewBox 80 × 30 · 코가 오른쪽).
 * 몸 아래쪽에 대고 살짝 기울여요. part: back 먼 쪽 날개(몸 뒤) · front 가까운 날개 + 몸통(몸 앞 · 다리가 날개 뒤로 들어가요).
 */
const RidePlane = memo(function RidePlane({ w, h, part }: { w: number; h: number; part: 'back' | 'front' }) {
  const pw = w * 1.36;
  const ph = (pw * 30) / 80;
  // 그림이 80 단위로 늘어나서 선도 같이 굵어져요 → 화면에서 앱 선 굵기(LINE)로 보이게 줄여요
  const u = 80 / pw;
  return (
    <View pointerEvents="none" style={[at(-w * 0.26, h * 0.53, pw, ph), { transform: [{ rotate: '-8deg' }] }]}>
      <Svg width={pw} height={ph} viewBox="0 0 80 30">
        {part === 'back' ? (
          <Path d="M10 4 L80 13 L40 12 Z" fill="#EEF2FB" stroke={INK} strokeWidth={2.6 * u} strokeLinejoin="round" />
        ) : (
          <>
            <Path d="M2 9 L80 13 L32 16 Z" fill="#FFFFFF" />
            <Path d="M32 16 L80 13 L24 28 Z" fill="#DCE3F4" />
            <Path d="M2 9 L80 13 L24 28 L32 16 Z" fill="none" stroke={INK} strokeWidth={LINE * 1.35 * u} strokeLinejoin="round" />
            <Path d="M32 16 L80 13" stroke={INK} strokeWidth={2.2 * u} strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
});


/**
 * 구름 바다 (복습 · 과 완료 — 높이 올라 땅이 안 보일 때): 뭉게구름을 세 줄로 겹쳐 쌓아요.
 * 뒤 줄은 작고 옅게(윤곽 없이) · 가운데 줄은 옅은 파란 윤곽 · 앞 줄은 크게 잉크 윤곽. 앞 줄 아래는 구름 몸 색으로 채워 틈이 없어요.
 */
const CloudSea = memo(function CloudSea({ w, top, height, k, tones }: { w: number; top: number; height: number; k: number; tones: { far: CloudTone; mid: CloudTone; near: CloudTone } }) {
  const rows = [
    { tone: tones.far, cw: w * 0.46, step: 0.36, y: 0, shift: 0.1, seed: 101 },
    { tone: tones.mid, cw: w * 0.58, step: 0.42, y: 34 * k, shift: -0.18, seed: 131 },
    { tone: tones.near, cw: w * 0.74, step: 0.5, y: 78 * k, shift: 0.05, seed: 161 },
  ];
  const front = rows[2];
  const fillTop = front.y + front.cw * CUMULUS_RATIO * 0.62;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top, height: height + 4 }]}>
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
        // 앞 줄 바로 뒤에 아래 채움을 깔아요 (구름 몸 색 → 아래로 옅은 그늘빛) — 앞 줄 구름이 그 위를 덮어 경계선이 안 보여요
        if (ri < 2) return clouds;
        return [
          <View key="fill" style={{ position: 'absolute', left: 0, right: 0, top: fillTop, bottom: 0, backgroundColor: tones.near.white }} />,
          <View key="fillShade" style={{ position: 'absolute', left: 0, right: 0, top: fillTop + (height - fillTop) * 0.55, bottom: 0, backgroundColor: tones.near.shade, opacity: 0.3 }} />,
          ...clouds,
        ];
      })}
      {/* 구름 바다 아래에서 은은하게 올라오는 빛 (밤엔 달빛 크림 · 노을엔 살구빛) */}
      <Svg width={w} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="seaGlow" cx="50%" cy="100%" rx="75%" ry="70%">
            <Stop offset="0" stopColor="#FFF1C9" stopOpacity={0.75} />
            <Stop offset="0.45" stopColor="#FFE6C2" stopOpacity={0.32} />
            <Stop offset="1" stopColor="#FFE6C2" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={height} fill="url(#seaGlow)" />
      </Svg>
    </View>
  );
});
