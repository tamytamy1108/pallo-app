import { memo, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { at, DressedHero, Firework, Glow, HERO, INK, Layer, LINE, mixHex, mixPalettes, rng, Twinkle, useClock, useFrame, useSceneSound, type SceneBox, type SceneProgress } from './kit';

/** 우주 하늘 (위 · 가운데 · 아래): 과마다 남색 → 보라 성운 → 청록 은하 → 자홍 성운 */
/** 구역마다 확 다른 하늘 (사용자 요청 2026-12-01: 본학습 · 복습 차이가 안 보여요)
 *  예습 발사대 밤 남색 → 본학습 지구 위 파란 성층권 → 복습(과 완료) 보라 · 자홍 성운 깊은 우주 */
const SPACE_SKY = [
  ['#110E24', '#272150', '#3B3561'],
  ['#041A3F', '#0C3F86', '#2A73C4'],
  ['#1E0B3A', '#45187A', '#7A2E9A'],
  ['#2A0626', '#6B1458', '#B2387A'],
];

const LIFT = Easing.bezierFn(0.45, 0, 0.3, 1);
const OUT = Easing.bezierFn(0.16, 1, 0.3, 1);
/** 팔로로 그림(몸 520 × 332)에서 두 발끝 자리 (폭 · 높이 비율) — 불꽃이 여기서 나와요 */
const FEET = [
  { x: 0.3, y: 0.88, tilt: 16 },
  { x: 0.66, y: 0.84, tilt: -16 },
];
/** 발사 시계(2.4초) 안에서: 0 ~ 30% 덜덜 · 30% 쿵 웅크렸다 · 그 뒤 슝 */
const SHAKE = 0.3;
/** 행성 길 (무대 좌표 · 2차 곡선): 왼쪽 아래 첫 행성 → 오른쪽 큰 행성 */
const ROUTE = { x0: 28, y0: 296, cx: 170, cy: 218, x1: 318, y1: 258 };
const PLANET_C = ['#F28CB1', '#8FA6DC', '#5CBF8A', '#C9A8F0', '#FFB36B'];
const POP = Easing.bezierFn(0.3, 1.6, 0.5, 1);
/** 구역 높이: -1 구역 아님 (예전 발사) · 0 예습 발사대 · 1 본학습 이륙 · 2 과 완료 깊은 우주 */
type Zone = -1 | 0 | 1 | 2;

/** 발 불꽃 세기 (구역 · 발사 시계) */
function thrustOf(zone: Zone, p: number) {
  'worklet';
  if (zone === 0) return 0.5;
  if (zone === 1) return kf(p, [0, 40, 100], [1.35, 1.25, 1.05]);
  if (zone === 2) return 0.75;
  return kf(p, [0, 28, 34, 70, 100], [0.45, 0.6, 1.35, 1.1, 0.9]);
}

/**
 * 우주 (Lv.4 회차 완료): 밤하늘 · 성운 · 달 · 고리 행성 · 별똥별.
 * 팔로로가 두 발에서 불꽃을 뿜으며 덜덜 떨다가 슝 날아올라 둥실 떠 있어요 (시안 F). 발사대엔 연기 뭉치가 퍼지고, 날아오르면 별이 아래로 흘러가요.
 * 진도: 점선 길 위에 이 레벨의 과만큼 행성이 있고, 끝낸 과의 행성마다 작은 깃발이 꽂혀요 (이번 과 깃발은 톡 꽂혀요). 마지막 과는 큰 행성에 닿아요.
 * short: 발사를 짧게 (0.9초).
 */
export function SpaceScene({ box, prog }: { box: SceneBox; prog: SceneProgress }) {
  // 하늘이 바뀌는 동안(구역 완료 · 0.05초마다 prog.sky 만 바뀌어요) 땅 · 구름 · 주인공은 다시 그리지 않아요 (끊김 원인 · 2026-12-02)
  const heroProg = useMemo(() => ({ i: prog.i, n: prog.n, p: prog.p, short: prog.short, tod: prog.tod }), [prog.i, prog.n, prog.p, prog.short, prog.tod]);
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const launch = useClock(prog.short ? 900 : 2400, { delay: prog.short ? 0 : 200, loop: false });
  const hover = useClock(2600, { delay: prog.short ? 1000 : 2600, rest: 0 });
  const plant = useClock(520, { delay: prog.short ? 500 : 2300, loop: false });
  const flick = useClock(170, { rest: 0.5 });
  const rush = useClock(1100, { rest: 0 });
  const tw = useClock(2400, { rest: 0 });
  const shoot = useClock(5200, { rest: 0.9 });
  const float = useClock(6000, { rest: 0 });
  const count = useClock(3000, { rest: 0.95 });
  const fw = useClock(2600, { rest: 0 });
  // 구역 높이: 예습은 발사대 위 (카운트다운) · 본학습은 막 이륙 (땅은 아래 둥근 지평선만) · 과 완료는 행성들 사이 깊은 우주 (땅 없음). 구역이 아니면 예전 발사 장면 그대로
  const zone: Zone = prog.tod == null ? -1 : prog.tod < 0.2 ? 0 : prog.tod < 0.5 ? 1 : 2;
  // 덜덜 떨다 '슝' 발사 · 예습은 똑딱 카운트다운 · 본학습은 막 이륙이라 로켓 불 소리(launch · 사용자 요청: 로켓 불 소리 유지) · 과 완료는 반짝
  useSceneSound(
    zone === 0
      ? [
          ['tick', 300],
          ['tick', 1300],
          ['tick-hi', 2300],
        ]
      : zone === 1
        ? [['launch', 0]]
        : zone === 2
          ? [['sparkle', 300]]
          : [['launch', prog.short ? 0 : 200]],
  );

  const padY = Y(366);
  // 구역 확대(장면 틀: 본학습 1.1 · 과 완료 1.2배)에도 양옆 그림이 잘리지 않게 가운데 쪽으로 당겨요
  const squash = zone === 2 ? 0.84 : zone === 1 ? 0.9 : 1;
  const XI = useMemo(() => (x: number) => X(180 + (x - 180) * squash), [X, squash]);
  // 본학습: 멀어진 별 땅의 둥근 지평선 (큰 원의 윗부분만 아래에 보여요)
  // 지구가 아래 보상 · 버튼에 가려지지 않게 화면 아래 1/4 쯤까지 올라와요
  const limbTop = Math.max(Y(372), h - S(210));
  const limbR = w * 0.78;
  const limbY = (x: number) => limbTop + limbR - Math.sqrt(Math.max(0, limbR * limbR - (x - w / 2) * (x - w / 2)));
  const sky = useMemo(() => mixPalettes(prog.sky ?? prog.tod ?? prog.p, [0, 0.33, 0.66, 1], SPACE_SKY), [prog.sky, prog.tod, prog.p]);
  const heroW = S(120);
  const heroH = heroW * HERO.coral.ratio;
  const hoverTop = Y(110);
  // 처음엔 발끝이 발사대 위에 (발끝 = 그림 높이의 88%)
  const drop = padY - (hoverTop + heroH * 0.88) - S(2);
  const stars = useMemo(() => {
    const r = rng(9);
    const tint = () => (r() < 0.18 ? '#FFE9A8' : r() < 0.3 ? '#C9DAFF' : '#FFFFFF');
    // 작은 별 · 보통 별 · 밝은 별 (밝은 별은 둥근 빛 + 십자 반짝)
    // 별이 뜨는 높이: 땅 위까지 (깊은 우주는 화면 끝까지)
    const yMax = zone === 2 ? h : zone === 1 ? limbTop - S(8) : padY - S(14);
    const more = zone === 2 ? 1.8 : 1;
    const pick = (n: number, size: number, o0: number, o1: number) => Array.from({ length: Math.round(n * more) }, () => ({ x: r() * w, y: r() * yMax, s: size * (0.75 + r() * 0.5), o: o0 + r() * (o1 - o0), c: tint() }));
    // 은하수 띠: 대각선 띠 안에 촘촘한 잔별 (띠 좌표 → 아래에서 같이 돌려요)
    const band = Array.from({ length: 70 }, () => {
      const g = (r() + r() + r()) / 3 - 0.5;
      return { x: (r() - 0.5) * w * 1.6, y: g * S(150), s: 0.5 + r() * 0.6, o: 0.25 + r() * 0.45 };
    });
    return { tiny: pick(60, 0.8, 0.25, 0.6), mid: pick(24, 1.3, 0.5, 0.85), big: pick(7, 1.9, 0.85, 1), band };
  }, [w, h, padY, limbTop, zone, S]);
  const land = useMemo(() => {
    // 땅 곡선 위 한 점 (왼쪽 -10 ~ 오른쪽 w+10 · 가운데가 S(44)만큼 솟은 2차 곡선)
    const surf = (x: number) => {
      const t = (x + 10) / (w + 20);
      return padY + S(24) - 2 * t * (1 - t) * S(44);
    };
    const ridge = mixHex(sky[2], '#8E7FD0', 0.42);
    const ridgeFar = mixHex(sky[2], '#7A6EBE', 0.26);
    return { surf, ridge, ridgeFar };
  }, [w, padY, S, sky]);
  const { surf } = land;
  const horizon = `M-10 ${padY + S(24)} Q${w / 2} ${padY - S(20)} ${w + 10} ${padY + S(24)}`;
  // 분화구 (가장자리 둔덕 · 그늘진 안쪽 벽 · 아래 밝은 테)
  const crater = (cx: number, cy: number, rx: number) => {
    const ry = rx * 0.32;
    return (
      <G key={`c${cx}`}>
        <Ellipse cx={cx} cy={cy} rx={rx * 1.18} ry={ry * 1.5} fill="#8073BE" opacity={0.55} />
        <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#43397A" stroke={INK} strokeWidth={1.8} />
        <Path d={`M${cx - rx * 0.92} ${cy - ry * 0.1} A${rx} ${ry} 0 0 1 ${cx + rx * 0.92} ${cy - ry * 0.1} Q${cx} ${cy + ry * 0.25} ${cx - rx * 0.92} ${cy - ry * 0.1} Z`} fill={INK} opacity={0.32} />
        <Path d={`M${cx - rx * 0.7} ${cy + ry * 0.62} Q${cx} ${cy + ry * 1.05} ${cx + rx * 0.7} ${cy + ry * 0.62}`} fill="none" stroke="#B4A8EA" strokeWidth={1.4} strokeLinecap="round" opacity={0.75} />
      </G>
    );
  };
  // 바위 (각진 덩이 · 위 밝은 면 · 발밑 그림자)
  const rock = (cx: number, base: number, rw: number, tone: string) => {
    const rh = rw * 0.62;
    return (
      <G key={`r${cx}`}>
        <Ellipse cx={cx + rw * 0.08} cy={base + 1} rx={rw * 0.62} ry={rw * 0.12} fill={INK} opacity={0.28} />
        <Path d={`M${cx - rw / 2} ${base} L${cx - rw * 0.42} ${base - rh * 0.6} L${cx - rw * 0.12} ${base - rh} L${cx + rw * 0.26} ${base - rh * 0.9} L${cx + rw / 2} ${base - rh * 0.35} L${cx + rw * 0.46} ${base} Z`} fill={tone} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        <Path d={`M${cx - rw * 0.38} ${base - rh * 0.6} L${cx - rw * 0.12} ${base - rh * 0.94} L${cx + rw * 0.22} ${base - rh * 0.84} L${cx - rw * 0.04} ${base - rh * 0.6} Z`} fill="#FFFFFF" opacity={0.22} />
        <Path d={`M${cx + rw * 0.1} ${base} L${cx + rw * 0.2} ${base - rh * 0.5} L${cx + rw * 0.46} ${base - rh * 0.33} L${cx + rw * 0.44} ${base} Z`} fill={INK} opacity={0.2} />
      </G>
    );
  };

  // 반짝 수정 무더기 (뾰족 기둥 세 개 · 밝은 면 · 발밑 그림자)
  const crystals = (cx: number, base: number, k: number, tone: string, lit: string) => (
    <G key={`x${cx}`}>
      <Ellipse cx={cx} cy={base + 1} rx={k * 14} ry={k * 2.6} fill={INK} opacity={0.28} />
      {[
        [-7, 14, 4, -14],
        [7, 12, 3.6, 12],
        [0, 22, 5, 0],
      ].map(([dx, ch, cw, tilt]) => (
        <G key={dx} transform={`rotate(${tilt} ${cx + dx * k} ${base})`}>
          <Path d={`M${cx + (dx - cw) * k} ${base} L${cx + (dx - cw) * k} ${base - ch * 0.7 * k} L${cx + dx * k} ${base - ch * k} L${cx + (dx + cw) * k} ${base - ch * 0.7 * k} L${cx + (dx + cw) * k} ${base} Z`} fill={tone} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
          <Path d={`M${cx + (dx - cw) * k} ${base - ch * 0.7 * k} L${cx + dx * k} ${base - ch * k} L${cx + dx * k} ${base} L${cx + (dx - cw) * k} ${base} Z`} fill={lit} opacity={0.7} />
        </G>
      ))}
    </G>
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="spaceBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={mixHex(sky[0], '#000000', 0.25)} />
            <Stop offset="0.3" stopColor={sky[0]} />
            <Stop offset="0.65" stopColor={sky[1]} />
            <Stop offset="1" stopColor={sky[2]} />
          </LinearGradient>
          <RadialGradient id="nebPink" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#F28CB1" stopOpacity={0.3} />
            <Stop offset="0.55" stopColor="#F28CB1" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#F28CB1" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="nebViolet" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#B48CF0" stopOpacity={0.26} />
            <Stop offset="0.6" stopColor="#B48CF0" stopOpacity={0.1} />
            <Stop offset="1" stopColor="#B48CF0" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="nebBlue" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#7FA7E8" stopOpacity={0.26} />
            <Stop offset="0.6" stopColor="#7FA7E8" stopOpacity={0.1} />
            <Stop offset="1" stopColor="#7FA7E8" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="nebTeal" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#6FE0C8" stopOpacity={0.18} />
            <Stop offset="1" stopColor="#6FE0C8" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="milky" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF4E6" stopOpacity={0.13} />
            <Stop offset="0.5" stopColor="#FFF4E6" stopOpacity={0.06} />
            <Stop offset="1" stopColor="#FFF4E6" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="starHalo" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0.4" stopColor="#FFF6DA" stopOpacity={0.28} />
            <Stop offset="0.7" stopColor="#FFF6DA" stopOpacity={0.08} />
            <Stop offset="1" stopColor="#FFF6DA" stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="moonFace" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFFDF4" />
            <Stop offset="1" stopColor="#E9DDC2" />
          </LinearGradient>
          <LinearGradient id="cometTail" x1="1" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
            <Stop offset="0.35" stopColor="#BFE8FF" stopOpacity={0.45} />
            <Stop offset="1" stopColor="#BFE8FF" stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id="horizonGlow" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#C9B8FF" stopOpacity={0} />
            <Stop offset="1" stopColor="#C9B8FF" stopOpacity={0.32} />
          </LinearGradient>
          <LinearGradient id="groundFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#6D60AA" />
            <Stop offset="0.35" stopColor="#5B4F92" />
            <Stop offset="1" stopColor="#40366F" />
          </LinearGradient>
          <LinearGradient id="tealPlanet" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#9FEBD8" />
            <Stop offset="1" stopColor="#4FB6A2" />
          </LinearGradient>
          <ClipPath id="moonBody">
            <Circle cx={X(312)} cy={Y(34)} r={S(30)} />
          </ClipPath>
          <ClipPath id="tealBody">
            <Circle cx={X(256)} cy={Y(70)} r={S(10)} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#spaceBg)" />
        {/* 성운: 색 덩이 여러 겹을 엇갈려 겹쳐 몽글몽글한 구름처럼 */}
        <Ellipse cx={w * 0.16} cy={Y(110)} rx={S(180)} ry={S(110)} fill="url(#nebPink)" />
        <Ellipse cx={w * 0.34} cy={Y(60)} rx={S(120)} ry={S(80)} fill="url(#nebViolet)" />
        <Ellipse cx={w * 0.05} cy={Y(190)} rx={S(110)} ry={S(70)} fill="url(#nebViolet)" />
        <Ellipse cx={w * 0.86} cy={Y(250)} rx={S(170)} ry={S(120)} fill="url(#nebBlue)" />
        <Ellipse cx={w * 0.7} cy={Y(170)} rx={S(100)} ry={S(70)} fill="url(#nebTeal)" />
        <Ellipse cx={w * 0.95} cy={Y(-40)} rx={S(130)} ry={S(90)} fill="url(#nebPink)" />
        {/* 은하수: 비스듬한 옅은 빛 띠 + 촘촘한 잔별 */}
        <G transform={`rotate(-24 ${w / 2} ${Y(120)})`}>
          <Ellipse cx={w / 2} cy={Y(120)} rx={w * 0.95} ry={S(80)} fill="url(#milky)" />
          {stars.band.map((s, i) => (
            <Circle key={`b${i}`} cx={w / 2 + s.x} cy={Y(120) + s.y} r={s.s} fill="#FFFFFF" opacity={s.o} />
          ))}
        </G>
        {stars.tiny.map((s, i) => (
          <Circle key={`t${i}`} cx={s.x} cy={s.y} r={s.s} fill={s.c} opacity={s.o} />
        ))}
        {stars.mid.map((s, i) => (
          <Circle key={`m${i}`} cx={s.x} cy={s.y} r={s.s} fill={s.c} opacity={s.o} />
        ))}
        {stars.big.map((s, i) => (
          <G key={`g${i}`}>
            <Circle cx={s.x} cy={s.y} r={s.s * 4} fill="url(#starHalo)" />
            <Path d={`M${s.x} ${s.y - s.s * 3.2} V${s.y + s.s * 3.2} M${s.x - s.s * 3.2} ${s.y} H${s.x + s.s * 3.2}`} stroke={s.c} strokeWidth={0.8} strokeLinecap="round" opacity={0.7} />
            <Circle cx={s.x} cy={s.y} r={s.s} fill={s.c} />
          </G>
        ))}
        {/* 꼬리별: 푸른 빛 꼬리 두 갈래 + 머리 */}
        <Path d={`M${X(112)} ${Y(86)} L${X(30)} ${Y(44)} L${X(36)} ${Y(34)} Z`} fill="url(#cometTail)" />
        <Path d={`M${X(112)} ${Y(86)} L${X(48)} ${Y(62)} L${X(50)} ${Y(56)} Z`} fill="url(#cometTail)" opacity={0.6} />
        <Circle cx={X(112)} cy={Y(86)} r={S(7)} fill="url(#starHalo)" />
        <Circle cx={X(112)} cy={Y(86)} r={S(2.6)} fill="#FFFFFF" stroke={INK} strokeWidth={1.2} />
        {/* 먼 청록 행성 (줄무늬 · 그늘) */}
        <Circle cx={X(256)} cy={Y(70)} r={S(10)} fill="url(#tealPlanet)" />
        <G clipPath="url(#tealBody)">
          <Path d={`M${X(244)} ${Y(66)} Q${X(256)} ${Y(63)} ${X(268)} ${Y(66)}`} stroke="#3E9C8A" strokeWidth={S(2)} fill="none" opacity={0.6} />
          <Path d={`M${X(244)} ${Y(74)} Q${X(256)} ${Y(71)} ${X(268)} ${Y(74)}`} stroke="#E8FFF8" strokeWidth={S(1.4)} fill="none" opacity={0.5} />
          <Circle cx={X(262)} cy={Y(75)} r={S(10)} fill={INK} opacity={0.22} />
        </G>
        <Circle cx={X(256)} cy={Y(70)} r={S(10)} fill="none" stroke={INK} strokeWidth={1.8} />
        <Circle cx={X(252)} cy={Y(66)} r={S(2)} fill="#FFFFFF" opacity={0.6} />
        {/* 과 완료: 달은 멀리 두고 왔어요 → 그 자리에 소용돌이 은하 */}
        {zone === 2 ? <Galaxy x={XI(306)} y={Y(40)} s={S(1)} /> : null}
        {/* 달 (두 겹 번진 빛 · 그늘진 반쪽 · 테 두른 분화구) */}
        {zone === 2 ? null : (
          <G transform={`translate(${XI(312) - X(312)} 0)`}>
            <Circle cx={X(312)} cy={Y(34)} r={S(64)} fill="url(#moonGlow)" />
            <Circle cx={X(312)} cy={Y(34)} r={S(30)} fill="url(#moonFace)" />
            <G clipPath="url(#moonBody)">
              {[
                [300, 22, 7],
                [323, 45, 5.5],
                [319, 19, 3],
                [296, 44, 3.5],
                [330, 30, 2.5],
              ].map(([cx, cy, r]) => (
                <G key={`mc${cx}`}>
                  <Circle cx={X(cx)} cy={Y(cy)} r={S(r)} fill="#D9CBAA" opacity={0.7} />
                  <Path d={`M${X(cx - r)} ${Y(cy)} A${S(r)} ${S(r)} 0 0 1 ${X(cx + r)} ${Y(cy)}`} fill="none" stroke="#B9A985" strokeWidth={1.4} opacity={0.8} />
                  <Path d={`M${X(cx - r * 0.7)} ${Y(cy + r * 0.75)} A${S(r)} ${S(r)} 0 0 0 ${X(cx + r * 0.7)} ${Y(cy + r * 0.75)}`} fill="none" stroke="#FFFFFF" strokeWidth={1.2} opacity={0.8} />
                </G>
              ))}
              <Circle cx={X(330)} cy={Y(50)} r={S(32)} fill="#7C6A9E" opacity={0.2} />
            </G>
            <Path d={`M${X(312 - 24)} ${Y(34 - 12)} A${S(26)} ${S(26)} 0 0 1 ${X(312 - 6)} ${Y(34 - 25)}`} fill="none" stroke="#FFFFFF" strokeWidth={S(2)} strokeLinecap="round" opacity={0.85} />
            <Circle cx={X(312)} cy={Y(34)} r={S(30)} fill="none" stroke={INK} strokeWidth={LINE} />
          </G>
        )}

        {/* 본학습: 아래 둥근 지평선 (대기 빛 테 · 작은 분화구 · 멀어진 발사대) · 연기 꼬리는 없어요 (발 불꽃만) */}
        {zone === 1 ? (
          <>
            <Rect x={0} y={limbTop - S(90)} width={w} height={h - limbTop + S(90)} fill="url(#horizonGlow)" />
            {/* 막 떠나온 지구: 파란 바다 · 초록 땅 · 흰 구름 · 하늘색 대기 테 (복습의 깊은 우주와 확 달라 보이게) */}
            <Circle cx={w / 2} cy={limbTop + limbR} r={limbR + S(14)} fill="#7FD3FF" opacity={0.14} />
            <Circle cx={w / 2} cy={limbTop + limbR} r={limbR + S(6)} fill="#9BE0FF" opacity={0.3} />
            <Defs>
              <ClipPath id="earthClip">
                <Circle cx={w / 2} cy={limbTop + limbR} r={limbR} />
              </ClipPath>
            </Defs>
            <Circle cx={w / 2} cy={limbTop + limbR} r={limbR} fill="#2F74C8" />
            <G clipPath="url(#earthClip)">
              <Ellipse cx={X(70)} cy={limbY(X(70)) + S(30)} rx={S(58)} ry={S(26)} fill="#5CBF8A" stroke={INK} strokeWidth={1.6} />
              <Ellipse cx={X(250)} cy={limbY(X(250)) + S(22)} rx={S(42)} ry={S(16)} fill="#5CBF8A" stroke={INK} strokeWidth={1.6} />
              <Ellipse cx={X(330)} cy={limbY(X(330)) + S(52)} rx={S(30)} ry={S(20)} fill="#7ACB8E" stroke={INK} strokeWidth={1.6} />
              <Ellipse cx={X(150)} cy={limbY(X(150)) + S(12)} rx={S(34)} ry={S(6)} fill="#FFFFFF" opacity={0.85} />
              <Ellipse cx={X(290)} cy={limbY(X(290)) + S(40)} rx={S(26)} ry={S(5)} fill="#FFFFFF" opacity={0.8} />
              <Ellipse cx={X(40)} cy={limbY(X(40)) + S(58)} rx={S(30)} ry={S(5)} fill="#FFFFFF" opacity={0.75} />
            </G>
            <Circle cx={w / 2} cy={limbTop + limbR} r={limbR - S(5)} fill="none" stroke="#BDEBFF" strokeWidth={S(3)} opacity={0.55} />
            <Circle cx={w / 2} cy={limbTop + limbR} r={limbR} fill="none" stroke={INK} strokeWidth={LINE} />
          </>
        ) : null}

        {zone <= 0 ? (
          <>
            {/* 지평선 위 옅은 대기 빛 */}
            <Rect x={0} y={padY - S(110)} width={w} height={S(130)} fill="url(#horizonGlow)" />
            {/* 먼 산등성이 두 겹 (가까울수록 진하게) */}
            <Path
              d={`M-10 ${padY + S(10)} L-10 ${padY - S(34)} Q${X(10)} ${padY - S(50)} ${X(40)} ${padY - S(36)} L${X(62)} ${padY - S(46)} Q${X(80)} ${padY - S(52)} ${X(96)} ${padY - S(38)} Q${X(130)} ${padY - S(26)} ${X(160)} ${padY - S(30)} L${X(230)} ${padY - S(30)} Q${X(262)} ${padY - S(58)} ${X(290)} ${padY - S(56)} L${X(304)} ${padY - S(44)} Q${X(330)} ${padY - S(44)} ${X(350)} ${padY - S(60)} Q${w - S(4)} ${padY - S(70)} ${w + 10} ${padY - S(48)} L${w + 10} ${padY + S(10)} Z`}
              fill={land.ridgeFar}
              stroke={INK}
              strokeWidth={1.4}
              strokeOpacity={0.5}
              strokeLinejoin="round"
            />
            <Path
              d={`M-10 ${padY + S(14)} L-10 ${padY - S(10)} Q${X(14)} ${padY - S(28)} ${X(44)} ${padY - S(16)} Q${X(70)} ${padY - S(8)} ${X(100)} ${padY - S(2)} L${X(260)} ${padY - S(2)} Q${X(290)} ${padY - S(10)} ${X(318)} ${padY - S(28)} Q${X(336)} ${padY - S(36)} ${w + 10} ${padY - S(16)} L${w + 10} ${padY + S(14)} Z`}
              fill={land.ridge}
              stroke={INK}
              strokeWidth={1.8}
              strokeOpacity={0.75}
              strokeLinejoin="round"
            />
            {/* 발사대가 있는 작은 별 땅 (위가 밝은 빛 테 · 아래로 어두워져요) */}
            <Path d={`${horizon} V${h + 4} H-10 Z`} fill="url(#groundFill)" />
            {[
              [70, 50, 70, 16],
              [250, 30, 60, 12],
              [300, 120, 80, 18],
              [40, 150, 60, 14],
              [180, 70, 50, 10],
            ].map(([x, dy, rx, ry]) => (
              <Ellipse key={`d${x}`} cx={X(x)} cy={surf(X(x)) + S(dy)} rx={S(rx)} ry={S(ry)} fill="#8578C4" opacity={0.18} />
            ))}
            <Path d={horizon} transform={`translate(0 ${S(5)})`} fill="none" stroke="#A497E0" strokeWidth={S(3)} opacity={0.45} />
            <Path d={horizon} fill="none" stroke={INK} strokeWidth={LINE} />
            {/* 땅 위 무늬: 분화구 · 바위 · 자갈 (뒤 → 앞) */}
            {crater(X(62), surf(X(62)) + S(14), S(18))}
            {crater(X(300), surf(X(300)) + S(18), S(14))}
            {crater(X(110), surf(X(110)) + S(58), S(26))}
            {crater(X(262), surf(X(262)) + S(72), S(32))}
            {crater(X(14), surf(X(14)) + S(96), S(22))}
            {crater(X(350), surf(X(350)) + S(110), S(24))}
            {crater(X(170), surf(X(170)) + S(130), S(36))}
            {rock(X(22), surf(X(22)) + S(8), S(22), '#7569B2')}
            {rock(X(336), surf(X(336)) + S(10), S(18), '#7A6EB8')}
            {rock(X(226), surf(X(226)) + S(30), S(13), '#6F63AC')}
            {rock(X(84), surf(X(84)) + S(84), S(26), '#7065AE')}
            {rock(X(318), surf(X(318)) + S(64), S(16), '#7569B2')}
            {crystals(X(44), surf(X(44)) + S(46), S(1), '#8FDDF0', '#E6FBFF')}
            {crystals(X(296), surf(X(296)) + S(124), S(1.2), '#F49CC4', '#FFE1EE')}
            {[
              [40, 26, 2.4],
              [140, 18, 1.8],
              [206, 46, 2.2],
              [286, 38, 1.8],
              [56, 64, 2],
              [196, 92, 2.6],
              [330, 92, 2],
              [30, 140, 2.4],
              [240, 160, 2],
            ].map(([x, dy, r]) => (
              <Ellipse key={`p${x}`} cx={X(x)} cy={surf(X(x)) + S(dy)} rx={S(r)} ry={S(r * 0.6)} fill="#8C80C6" stroke={INK} strokeWidth={1.1} />
            ))}
            {/* 발사대: 다리 · 그림자 · 노랑 줄무늬 앞판 · 양 끝 불빛 */}
            <Ellipse cx={X(180)} cy={padY + S(12)} rx={S(52)} ry={S(5)} fill={INK} opacity={0.3} />
            <Path d={`M${X(152)} ${padY + S(6)} L${X(146)} ${padY + S(14)} M${X(208)} ${padY + S(6)} L${X(214)} ${padY + S(14)}`} stroke={INK} strokeWidth={S(3.4)} strokeLinecap="round" />
            <Path d={`M${X(152)} ${padY + S(6)} L${X(146)} ${padY + S(14)} M${X(208)} ${padY + S(6)} L${X(214)} ${padY + S(14)}`} stroke="#B9C6EA" strokeWidth={S(1.6)} strokeLinecap="round" />
            <Rect x={X(180) - S(40)} y={padY - S(3)} width={S(80)} height={S(10)} rx={S(4)} fill="#8FA6DC" />
            <Rect x={X(180) - S(36)} y={padY + S(2.5)} width={S(72)} height={S(3.5)} fill="#FFE200" />
            {[-30, -18, -6, 6, 18, 30].map((dx) => (
              <Path key={`hz${dx}`} d={`M${X(180 + dx)} ${padY + S(6)} L${X(180 + dx + 4)} ${padY + S(2.5)}`} stroke={INK} strokeWidth={S(2)} />
            ))}
            <Rect x={X(180) - S(38)} y={padY - S(1.5)} width={S(76)} height={S(2)} rx={S(1)} fill="#FFFFFF" opacity={0.55} />
            <Rect x={X(180) - S(40)} y={padY - S(3)} width={S(80)} height={S(10)} rx={S(4)} fill="none" stroke={INK} strokeWidth={LINE} />
            <Circle cx={X(180) - S(44)} cy={padY + S(1)} r={S(5)} fill="url(#starHalo)" />
            <Circle cx={X(180) + S(44)} cy={padY + S(1)} r={S(5)} fill="url(#starHalo)" />
            <Circle cx={X(180) - S(44)} cy={padY + S(1)} r={S(2.2)} fill="#FF8FB1" stroke={INK} strokeWidth={1.2} />
            <Circle cx={X(180) + S(44)} cy={padY + S(1)} r={S(2.2)} fill={Colors.yellow} stroke={INK} strokeWidth={1.2} />
            {zone === 0 ? <Tower x={X(262)} base={padY + S(7)} top={Y(300)} S={S} /> : null}
          </>
        ) : null}

        {/* 과 완료: 아래 왼쪽 작은 회색 위성 (분화구 두 개) */}
        {zone === 2 ? (
          <G>
            <Circle cx={X(58)} cy={Y(350)} r={S(15)} fill="#C9C2DE" />
            <Circle cx={X(53)} cy={Y(345)} r={S(4)} fill="#A79FC4" stroke={INK} strokeWidth={1.2} />
            <Circle cx={X(64)} cy={Y(356)} r={S(2.6)} fill="#A79FC4" stroke={INK} strokeWidth={1.2} />
            <Path d={`M${X(58) + S(15) * 0.3} ${Y(350) - S(15) * 0.95} A${S(15)} ${S(15)} 0 1 1 ${X(58) - S(15) * 0.5} ${Y(350) + S(15) * 0.87} Q${X(58) + S(15) * 0.5} ${Y(350) + S(15) * 0.3} ${X(58) + S(15) * 0.3} ${Y(350) - S(15) * 0.95} Z`} fill={INK} opacity={0.18} />
            <Circle cx={X(58)} cy={Y(350)} r={S(15)} fill="none" stroke={INK} strokeWidth={1.8} />
          </G>
        ) : null}
      </Svg>

      {[
        [30, 10, 0],
        [128, 30, 0.35],
        [250, 96, 0.7],
        [20, 236, 0.2],
        [344, 200, 0.55],
        [96, 300, 0.85],
      ].map(([x, y, ph]) => (
        <Twinkle key={`${x}-${y}`} t={tw} phase={ph} x={X(x)} y={Y(y)} size={S(ph > 0.5 ? 9 : 12)} color={ph > 0.6 ? Colors.yellow : '#FFFFFF'} />
      ))}
      <ShootingStar t={shoot} phase={0} x={X(330)} y={Y(-10)} len={S(150)} />
      <ShootingStar t={shoot} phase={0.5} x={X(220)} y={Y(140)} len={S(110)} />

      <Planet t={float} x={XI(46)} y={Y(150)} r={S(20)} />
      {/* 과 완료: 가까이 다가온 큰 고리 행성 */}
      {zone === 2 ? <Planet t={float} x={XI(272)} y={Y(342)} r={S(34)} /> : null}
      <Route prog={heroProg} zone={zone} plant={plant} X={XI} Y={Y} S={S} />

      {/* 예습: 발사탑 카운트다운 (3 · 2 · 1 + 불빛 셋) */}
      {zone === 0 ? <Countdown t={count} x={X(262)} top={Y(300)} S={S} /> : null}

      {/* 날아오를 때 별 줄기 (예습은 아직 땅 위 · 과 완료는 둥실 떠 있어 없어요) */}
      {zone === -1 || zone === 1
        ? [
            [40, 0],
            [92, 0.4],
            [140, 0.75],
            [236, 0.2],
            [282, 0.55],
            [326, 0.9],
            [190, 0.62],
          ].map(([x, ph]) => <Rush key={x} t={rush} gate={launch} phase={ph} x={X(x)} top={Y(-20)} dist={S(320)} len={S(18)} />)
        : null}

      {zone === -1
        ? [
            [-46, 30, 0],
            [-24, 40, 0.04],
            [0, 46, 0.02],
            [26, 38, 0.06],
            [48, 30, 0.03],
            [-6, 34, 0.09],
          ].map(([dx, s, d]) => <Puff key={dx} t={launch} delay={d} x={X(180)} y={padY} dx={S(dx)} size={S(s)} />)
        : null}
      {/* 과 완료: 축하 불꽃 + 팔로로 둘레 반짝 */}
      {zone === 2
        ? [
            { x: 70, y: 70, s: 34, ph: 0.35, c: Colors.yellow },
            { x: 300, y: 150, s: 30, ph: 0.5, c: '#FF8FB1' },
            { x: 150, y: 40, s: 26, ph: 0.62, c: '#8FE3D0' },
          ].map((f) => <Firework key={f.x} t={fw} phase={f.ph} x={X(f.x)} y={Y(f.y)} size={S(f.s)} rise={S(90)} color={f.c} />)
        : null}
      {zone === 2
        ? [
            [96, 108, 0.1, 16],
            [270, 92, 0.6, 14],
            [84, 204, 0.4, 13],
            [282, 210, 0.85, 16],
            [136, 64, 0.75, 11],
            [228, 56, 0.25, 12],
            [24, 370, 0.5, 10],
            [140, 376, 0.2, 9],
            [200, 330, 0.7, 10],
          ].map(([x, y, ph, s]) => <Twinkle key={`c${x}`} t={tw} phase={ph} x={X(x)} y={Y(y)} size={S(s)} color={ph > 0.5 ? '#FF8FB1' : Colors.yellow} line={INK} />)
        : null}

      <Jetter zone={zone} launch={launch} hover={hover} flick={flick} left={X(180) - heroW / 2} top={hoverTop} w={heroW} h={heroH} k={F.k} drop={drop} prog={heroProg} />
    </View>
  );
}

/** 별똥별: 꼬리를 끌며 왼쪽 아래로 휙 (한 바퀴의 앞 22% 동안만) */
const ShootingStar = memo(function ShootingStar({ t, phase, x, y, len }: { t: SharedValue<number>; phase: number; x: number; y: number; len: number }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    const q = Math.min(1, p / 0.22);
    return { opacity: p > 0.22 ? 0 : kf(q, [0, 15, 70, 100], [0, 1, 1, 0]), transform: [{ translateX: -len * 1.6 * q }, { translateY: len * 0.8 * q }, { rotate: '-26.5deg' }] };
  });
  return (
    <Layer style={[at(x, y, len, 6), styles.leftOrigin, a]}>
      <Svg width={len} height={6}>
        <Defs>
          <LinearGradient id="shootTail" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={1.5} width={len} height={3} rx={1.5} fill="url(#shootTail)" />
        <Circle cx={3} cy={3} r={3} fill="#FFFFFF" />
      </Svg>
    </Layer>
  );
});

/** 고리 행성: 고리 뒤쪽 → 행성 → 고리 앞쪽 순서로 그려 고리가 행성을 감싸요. 아주 천천히 둥실 */
const Planet = memo(function Planet({ t, x, y, r }: { t: SharedValue<number>; x: number; y: number; r: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.sin(t.get() * Math.PI * 2) * r * 0.25 }] }));
  const s = r * 4;
  const c = s / 2;
  const R = r * 1.72;
  const back = `M${c - R} ${c} A${R} ${r * 0.48} 0 0 1 ${c + R} ${c}`;
  const front = `M${c - R} ${c} A${R} ${r * 0.48} 0 0 0 ${c + R} ${c}`;
  // 고리: 잉크 테 · 노랑 · 안쪽 옅은 띠 (고리 전체가 그림 칸 안에 들어와요: 1.72r · 기울기 -18°)
  const ring = (d: string) => (
    <>
      <Path d={d} fill="none" stroke={INK} strokeWidth={r * 0.34} strokeLinecap="round" />
      <Path d={d} fill="none" stroke={Colors.yellow} strokeWidth={r * 0.18} strokeLinecap="round" />
      <Path d={d} fill="none" stroke="#FFF6B8" strokeWidth={r * 0.05} opacity={0.9} />
    </>
  );
  return (
    <Layer style={[at(x - c, y - c, s, s), a]}>
      <Svg width={s} height={s}>
        <Defs>
          <ClipPath id="planetBody">
            <Circle cx={c} cy={c} r={r} />
          </ClipPath>
          <LinearGradient id="planetFace" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFB3CC" />
            <Stop offset="1" stopColor="#E0779C" />
          </LinearGradient>
        </Defs>
        <G transform={`rotate(-18 ${c} ${c})`}>{ring(back)}</G>
        <Circle cx={c} cy={c} r={r} fill="url(#planetFace)" />
        <G clipPath="url(#planetBody)">
          <G transform={`rotate(-18 ${c} ${c})`}>
            <Path d={`M${c - r} ${c - r * 0.5} Q${c} ${c - r * 0.62} ${c + r} ${c - r * 0.5} V${c - r * 0.3} Q${c} ${c - r * 0.42} ${c - r} ${c - r * 0.3} Z`} fill="#FFFFFF" opacity={0.35} />
            <Path d={`M${c - r} ${c + r * 0.12} Q${c} ${c - r * 0.02} ${c + r} ${c + r * 0.12} V${c + r * 0.36} Q${c} ${c + r * 0.22} ${c - r} ${c + r * 0.36} Z`} fill="#C9688C" opacity={0.8} />
            <Path d={`M${c - r} ${c + r * 0.58} Q${c} ${c + r * 0.46} ${c + r} ${c + r * 0.58} V${c + r * 0.7} Q${c} ${c + r * 0.6} ${c - r} ${c + r * 0.7} Z`} fill="#FFD0DF" opacity={0.55} />
            <Ellipse cx={c + r * 0.3} cy={c + r * 0.24} rx={r * 0.2} ry={r * 0.11} fill="#FFE3EC" stroke="#B85B80" strokeWidth={1} />
            {/* 고리 그림자가 몸에 떨어져요 */}
            <Path d={front} transform={`translate(0 ${r * 0.2})`} fill="none" stroke={INK} strokeWidth={r * 0.14} opacity={0.18} />
          </G>
          <Circle cx={c + r * 0.6} cy={c + r * 0.45} r={r * 1.05} fill={INK} opacity={0.2} />
        </G>
        <Path d={`M${c - r * 0.78} ${c - r * 0.3} A${r * 0.84} ${r * 0.84} 0 0 1 ${c - r * 0.2} ${c - r * 0.8}`} fill="none" stroke="#FFFFFF" strokeWidth={r * 0.12} strokeLinecap="round" opacity={0.8} />
        <Circle cx={c} cy={c} r={r} fill="none" stroke={INK} strokeWidth={LINE} />
        <G transform={`rotate(-18 ${c} ${c})`}>{ring(front)}</G>
      </Svg>
    </Layer>
  );
});

/** 2차 곡선 위 한 점 (u 0 ~ 1 · 무대 좌표) */
const routeAt = (u: number) => {
  const v = 1 - u;
  return { x: v * v * ROUTE.x0 + 2 * v * u * ROUTE.cx + u * u * ROUTE.x1, y: v * v * ROUTE.y0 + 2 * v * u * ROUTE.cy + u * u * ROUTE.y1 };
};

/** 구역마다 행성 길이 채워지는 만큼 (예습 1/3 · 본학습 2/3 · 과 완료 끝까지) */
const ZONE_FILL = [1 / 3, 2 / 3, 1];

/**
 * 행성 길: 점선(지나온 길은 노랑 · 남은 길은 옅은 테) + 과마다 행성 하나 (마지막은 큰 행성).
 * 구역이 있으면 길이 구역만큼 (1/3 · 2/3 · 끝까지) 채워지고, 과 완료엔 끝 행성까지 색이 들어요. 회차 진도가 더 앞서면 그만큼 더 채워요.
 * 깃발은 끝낸 과의 행성에만 꽂혀요. 이번 과 깃발은 plant 시계에 맞춰 톡 솟아요.
 */
const Route = memo(function Route({ prog, zone, plant, X, Y, S }: { prog: SceneProgress; zone: Zone; plant: SharedValue<number>; X: (x: number) => number; Y: (y: number) => number; S: (n: number) => number }) {
  const { i, n } = prog;
  const art = useMemo(() => {
    const at1 = (j: number) => (n > 1 ? j / (n - 1) : 1);
    const reach = Math.max(at1(i - 1), zone < 0 ? 0 : ZONE_FILL[zone]);
    const dots = Array.from({ length: 30 }, (_, d) => {
      const u = d / 29;
      const q = routeAt(u);
      return { x: X(q.x), y: Y(q.y), on: u <= reach + 0.001 };
    });
    const small = S(n > 10 ? 5.5 : n > 5 ? 7 : 9);
    const planets = Array.from({ length: n }, (_, j) => {
      const q = routeAt(at1(j));
      const big = j === n - 1;
      return { x: X(q.x), y: Y(q.y), r: big ? S(20) : small, big, done: at1(j) <= reach + 0.001, flag: j < i, now: j === i - 1, c: big ? '#FFB36B' : PLANET_C[j % PLANET_C.length] };
    });
    return { dots, planets };
  }, [i, n, zone, X, Y, S]);
  return (
    <>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
        {art.dots.map((d, k) =>
          d.on ? (
            <Circle key={k} cx={d.x} cy={d.y} r={S(2.4)} fill={Colors.yellow} stroke={INK} strokeWidth={1.2} />
          ) : (
            <Circle key={k} cx={d.x} cy={d.y} r={S(1.6)} fill="none" stroke="#FFFFFF" strokeWidth={1} opacity={0.4} />
          ),
        )}
        {art.planets.map((pl, k) => (
          <G key={k} opacity={pl.done ? 1 : 0.5}>
            {pl.big && pl.done ? <Circle cx={pl.x} cy={pl.y} r={pl.r * 1.7} fill={Colors.yellow} opacity={0.14} /> : null}
            <Circle cx={pl.x} cy={pl.y} r={pl.r} fill={pl.done ? pl.c : '#4A4380'} />
            {pl.big ? <Rect x={pl.x - pl.r * 0.86} y={pl.y + pl.r * 0.12} width={pl.r * 1.72} height={pl.r * 0.26} fill={INK} opacity={0.14} /> : null}
            {pl.big ? <Rect x={pl.x - pl.r * 0.94} y={pl.y - pl.r * 0.42} width={pl.r * 1.88} height={pl.r * 0.16} fill="#FFFFFF" opacity={0.22} /> : null}
            {/* 그늘진 오른쪽 아래 (초승달 모양) */}
            <Path d={`M${pl.x + pl.r * 0.2} ${pl.y - pl.r * 0.98} A${pl.r} ${pl.r} 0 1 1 ${pl.x - pl.r * 0.6} ${pl.y + pl.r * 0.8} Q${pl.x + pl.r * 0.45} ${pl.y + pl.r * 0.3} ${pl.x + pl.r * 0.2} ${pl.y - pl.r * 0.98} Z`} fill={INK} opacity={0.2} />
            <Circle cx={pl.x} cy={pl.y} r={pl.r} fill="none" stroke={INK} strokeWidth={pl.big ? LINE : 1.8} />
            <Circle cx={pl.x - pl.r * 0.35} cy={pl.y - pl.r * 0.35} r={pl.r * 0.25} fill="#FFFFFF" opacity={pl.done ? 0.45 : 0.15} />
            {pl.flag && !pl.now ? <Flag x={pl.x} y={pl.y - pl.r + 1} s={S(pl.big ? 1.3 : 1)} /> : null}
          </G>
        ))}
      </Svg>
      {art.planets
        .filter((pl) => pl.now)
        .map((pl) => (
          <PlantFlag key="now" t={plant} x={pl.x} y={pl.y - pl.r + 1} s={S(pl.big ? 1.3 : 1)} />
        ))}
    </>
  );
});

/** 작은 깃발 (기둥 + 노란 삼각기) · 아래 끝이 (x, y) */
const Flag = memo(function Flag({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <G>
      <Line x1={x} y1={y} x2={x} y2={y - 16 * s} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
      <Path d={`M${x} ${y - 16 * s} L${x + 11 * s} ${y - 12.5 * s} L${x} ${y - 9 * s} Z`} fill={Colors.yellow} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
    </G>
  );
});

/** 이번 과 깃발: 행성 위로 톡 솟아 꽂혀요 */
const PlantFlag = memo(function PlantFlag({ t, x, y, s }: { t: SharedValue<number>; x: number; y: number; s: number }) {
  const fw = 14 * s;
  const fh = 18 * s;
  const a = useAnimatedStyle(() => ({ opacity: Math.min(1, t.get() * 3), transform: [{ scaleY: POP(t.get()) }] }));
  return (
    <Layer style={[at(x - 2, y - fh, fw, fh), styles.bottomLeftOrigin, a]}>
      <Svg width={fw} height={fh}>
        <Flag x={2} y={fh} s={s} />
      </Svg>
    </Layer>
  );
});

/** 날아오르면 별 줄기가 아래로 휙휙 (발사 전엔 안 보여요) */
const Rush = memo(function Rush({ t, gate, phase, x, top, dist, len }: { t: SharedValue<number>; gate: SharedValue<number>; phase: number; x: number; top: number; dist: number; len: number }) {
  const a = useAnimatedStyle(() => {
    const p = (t.get() + phase) % 1;
    const on = kf(gate.get(), [35, 50], [0, 1]);
    return { opacity: on * kf(p, [0, 20, 100], [0, 0.75, 0]), transform: [{ translateY: top + dist * p }] };
  });
  return <Layer style={[at(x, 0, 2, len), styles.rush, a]} />;
});

/** 연기 뭉치: 발사 순간 발사대에서 몽글 퍼지며 옆으로 흩어져 사라져요 (한 번) */
const Puff = memo(function Puff({ t, delay, x, y, dx, size }: { t: SharedValue<number>; delay: number; x: number; y: number; dx: number; size: number }) {
  const a = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, (t.get() - (SHAKE - 0.06) - delay) / 0.62));
    const e = OUT(p);
    return { opacity: p <= 0.001 || p >= 0.999 ? 0 : kf(p, [0, 12, 60, 100], [0, 1, 0.9, 0]), transform: [{ translateX: dx * (0.3 + e) }, { translateY: -size * 0.5 * e }, { scale: 0.3 + 1.1 * e }] };
  });
  return (
    <Layer style={[at(x - size / 2, y - size * 0.75, size, size), a]}>
      <Svg width={size} height={size} viewBox="-2 -2 44 44">
        <Defs>
          <LinearGradient id="puffShade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.35" stopColor="#FBF6EA" />
            <Stop offset="1" stopColor="#D6CCE8" />
          </LinearGradient>
        </Defs>
        <Circle cx={20} cy={20} r={19} fill="url(#puffShade)" stroke={INK} strokeWidth={(LINE * 44) / size} />
      </Svg>
    </Layer>
  );
});

/**
 * 발 불꽃 팔로로: 덜덜 → 쿵 웅크림 → 슝 (2.4초) → 둥실.
 * 두 발끝에서 불꽃이 다리 방향으로 뿜어져요 (떨 때 작게 · 발사 순간 크게 · 떠 있을 땐 보통, 두 불꽃이 엇갈려 깜빡).
 * 불꽃 빛이 몸 아래쪽을 따뜻하게 비추고, 슝 오를 땐 몸이 위로 늘어났다 돌아와요.
 */
const Jetter = memo(function Jetter({ zone, launch, hover, flick, left, top, w, h, k, drop, prog }: { zone: Zone; launch: SharedValue<number>; hover: SharedValue<number>; flick: SharedValue<number>; left: number; top: number; w: number; h: number; k: number; drop: number; prog: SceneProgress }) {
  const go = useAnimatedStyle(() => {
    const p = launch.get();
    // 예습: 발사대 위에서 부르르 (시동) · 숨 고르듯 살짝 웅크렸다 펴요
    if (zone === 0) {
      const c = 0.5 - 0.5 * Math.cos(hover.get() * Math.PI * 2);
      const sq0 = 1 - 0.04 * c;
      return { transform: [{ translateX: Math.sin(flick.get() * Math.PI * 2) * 0.7 * k }, { translateY: drop }, { scaleY: sq0 }, { scaleX: 2 - sq0 }] };
    }
    // 본학습: 아래에서 힘차게 솟아올라 와요 · 과 완료: 살짝 떠올라 둥실
    if (zone === 1 || zone === 2) {
      const e = OUT(p);
      const st = zone === 1 ? kf(p, [0, 40, 100], [1.1, 1.04, 1]) : 1;
      return { transform: [{ translateY: drop * (zone === 1 ? 0.5 : 0.12) * (1 - e) }, { scaleY: st }, { scaleX: 2 - st }] };
    }
    const jit = kf(p, [0, 4, 8, 12, 16, 20, 24, 28, 30], [0, -2, 2, -2, 2, -2, 1.5, -1, 0]) * k;
    const lift = p <= SHAKE ? 0 : LIFT((p - SHAKE) / (1 - SHAKE));
    const sq = kf(p, [0, 24, 30, 38, 55, 70], [1, 1, 0.86, 1.1, 0.97, 1]);
    return { transform: [{ translateX: jit }, { translateY: drop * (1 - lift) }, { scaleY: sq }, { scaleX: 2 - sq }] };
  });
  const bob = useAnimatedStyle(() => {
    if (zone === 0) return { transform: [] };
    const c = 0.5 - 0.5 * Math.cos(hover.get() * Math.PI * 2);
    return { transform: [{ translateY: -10 * k * c }, { rotate: `${Math.sin(hover.get() * Math.PI * 2) * 3}deg` }] };
  });
  const glow = useAnimatedStyle(() => {
    const thrust = thrustOf(zone, launch.get());
    return { opacity: 0.45 + 0.4 * thrust * (0.85 + 0.15 * Math.sin(flick.get() * Math.PI)), transform: [{ scale: 0.8 + 0.3 * thrust }] };
  });
  const fw = w * 0.2;
  const fh = w * 0.46;
  // 불꽃 · 빛은 팔로로 그림이 뜬 뒤에 같이 보여요 (그림이 늦게 떠서 불만 먼저 보이던 것 · 사용자 요청 2026-12-01)
  const [ready, setReady] = useState(false);
  return (
    <Layer style={[at(left, top, w, h), styles.bottomOrigin, go]}>
      <Layer style={[StyleSheet.absoluteFill, styles.bottomOrigin, bob]}>
        {ready ? (
          <>
            {/* 불꽃 빛 (발밑 · 몸 아래쪽을 따뜻하게) */}
            <Layer style={[at(w * 0.08, h * 0.45, w * 0.84, h * 0.9), glow]}>
              <Glow w={w * 0.84} h={h * 0.9} color="#FFB36B" opacity={0.6} />
            </Layer>
            {FEET.map((f, i) => (
              <FootFlame key={i} zone={zone} launch={launch} flick={flick} phase={i * 0.5} x={w * f.x} y={h * f.y} fw={fw} fh={fh} tilt={f.tilt} />
            ))}
          </>
        ) : null}
        <DressedHero hero="coral" w={w} prog={prog} popDelay={prog.short ? 1000 : 2700} onLoad={() => setReady(true)} />
      </Layer>
    </Layer>
  );
});

/** 발 불꽃 하나: 바깥 주황 + 안 노랑 + 흰 심지. 발끝(위 가운데)을 축으로 다리 방향으로 기울고 깜빡여요 */
const FootFlame = memo(function FootFlame({ zone, launch, flick, phase, x, y, fw, fh, tilt }: { zone: Zone; launch: SharedValue<number>; flick: SharedValue<number>; phase: number; x: number; y: number; fw: number; fh: number; tilt: number }) {
  const a = useAnimatedStyle(() => {
    const thrust = thrustOf(zone, launch.get());
    const f = Math.abs(Math.sin((flick.get() + phase) * Math.PI));
    return { transform: [{ rotate: `${tilt}deg` }, { scaleY: thrust * (0.84 + 0.24 * f) }, { scaleX: 1 - 0.1 * f }] };
  });
  return (
    <Layer style={[at(x - fw / 2, y - fh * 0.12, fw, fh), styles.topOrigin, a]}>
      <Svg width={fw} height={fh} viewBox="0 0 24 56">
        <Path d="M3 2 L21 2 C23 18 20 34 12 54 C4 34 1 18 3 2 Z" fill="#FF7A59" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d="M7 3 L17 3 C18 14 16 25 12 38 C8 25 6 14 7 3 Z" fill={Colors.yellow} />
        <Path d="M10 3 L14 3 C14.5 9 13.5 14 12 21 C10.5 14 9.5 9 10 3 Z" fill="#FFFFFF" />
      </Svg>
    </Layer>
  );
});

/** 소용돌이 은하 (과 완료 · 달 자리): 번진 빛 + 두 갈래 팔 + 밝은 심 */
const Galaxy = memo(function Galaxy({ x, y, s }: { x: number; y: number; s: number }) {
  const arm = (k: number) => `M${x} ${y} Q${x + 22 * s * k} ${y - 4 * s * k} ${x + 26 * s * k} ${y + 8 * s * k} Q${x + 24 * s * k} ${y + 18 * s * k} ${x + 8 * s * k} ${y + 16 * s * k}`;
  return (
    <G transform={`rotate(-22 ${x} ${y}) translate(${x} ${y}) scale(1 0.5) translate(${-x} ${-y})`}>
      <Circle cx={x} cy={y} r={46 * s} fill="url(#nebViolet)" />
      <Circle cx={x} cy={y} r={30 * s} fill="url(#milky)" />
      <Path d={arm(1)} fill="none" stroke="#E6D8FF" strokeWidth={5 * s} strokeLinecap="round" opacity={0.55} />
      <Path d={arm(-1)} fill="none" stroke="#E6D8FF" strokeWidth={5 * s} strokeLinecap="round" opacity={0.55} />
      <Path d={arm(1)} fill="none" stroke="#FFFFFF" strokeWidth={1.6 * s} strokeLinecap="round" opacity={0.8} />
      <Path d={arm(-1)} fill="none" stroke="#FFFFFF" strokeWidth={1.6 * s} strokeLinecap="round" opacity={0.8} />
      <Circle cx={x} cy={y} r={9 * s} fill="url(#starHalo)" />
      <Circle cx={x} cy={y} r={3.6 * s} fill="#FFF4D6" stroke={INK} strokeWidth={1.2} />
    </G>
  );
});

/** 발사탑 (예습): 두 기둥 + 엇갈린 버팀대 + 위 카운트다운 판 자리 · 불빛 세 개 자리 */
const Tower = memo(function Tower({ x, base, top, S }: { x: number; base: number; top: number; S: (n: number) => number }) {
  const l = x - S(9);
  const r = x + S(9);
  const railTop = top + S(18);
  const n = 4;
  const step = (base - railTop) / n;
  const zig = Array.from({ length: n }, (_, j) => `M${l} ${railTop + step * j} L${r} ${railTop + step * (j + 1)} M${r} ${railTop + step * j} L${l} ${railTop + step * (j + 1)}`).join(' ');
  return (
    <G>
      <Ellipse cx={x} cy={base + S(1)} rx={S(20)} ry={S(3)} fill={INK} opacity={0.3} />
      <Path d={zig} stroke={INK} strokeWidth={S(1.6)} strokeLinecap="round" opacity={0.85} />
      {[l, r].map((rx) => (
        <Rect key={rx} x={rx - S(2.5)} y={railTop} width={S(5)} height={base - railTop} rx={S(1.5)} fill="#8FA6DC" stroke={INK} strokeWidth={1.6} />
      ))}
      <Rect x={l - S(6)} y={base - S(4)} width={r - l + S(12)} height={S(6)} rx={S(2)} fill="#6F63AC" stroke={INK} strokeWidth={1.6} />
      {/* 카운트다운 판 */}
      <Rect x={x - S(17)} y={top} width={S(34)} height={S(20)} rx={S(4)} fill="#231C45" stroke={INK} strokeWidth={LINE} />
      <Rect x={x - S(14)} y={top + S(2.5)} width={S(28)} height={S(2)} rx={S(1)} fill="#FFFFFF" opacity={0.18} />
      {/* 불빛 자리 (꺼진 불) */}
      {[0, 1, 2].map((j) => (
        <Circle key={j} cx={x} cy={railTop + S(10) + j * S(12)} r={S(3.6)} fill="#3B335F" stroke={INK} strokeWidth={1.4} />
      ))}
    </G>
  );
});

const LAMP_C = ['#FF7A59', Colors.yellow, '#7BE0A0'];

/** 카운트다운: 판에 3 → 2 → 1, 그 사이 불빛이 빨강 · 노랑 · 초록 차례로 켜져요 (멈추면 1 · 불빛 셋 모두) */
const Countdown = memo(function Countdown({ t, x, top, S }: { t: SharedValue<number>; x: number; top: number; S: (n: number) => number }) {
  const railTop = top + S(18);
  return (
    <>
      {[3, 2, 1].map((d, j) => (
        <Digit key={d} t={t} j={j} d={d} x={x} top={top} S={S} />
      ))}
      {LAMP_C.map((c, j) => (
        <Lamp key={c} t={t} j={j} x={x} y={railTop + S(10) + j * S(12)} r={S(3.6)} color={c} />
      ))}
    </>
  );
});

const Digit = memo(function Digit({ t, j, d, x, top, S }: { t: SharedValue<number>; j: number; d: number; x: number; top: number; S: (n: number) => number }) {
  const a = useAnimatedStyle(() => {
    const k = Math.min(2, Math.floor(t.get() * 3));
    const local = t.get() * 3 - j;
    return { opacity: k === j ? 1 : 0, transform: [{ scale: k === j ? kf(Math.min(1, local), [0, 12, 30], [1.35, 0.95, 1]) : 1 }] };
  });
  const bw = S(34);
  const bh = S(20);
  return (
    <Layer style={[at(x - bw / 2, top, bw, bh), a]}>
      <Svg width={bw} height={bh}>
        <SvgText x={bw / 2} y={bh / 2 + S(5.5)} fontSize={S(16)} fontWeight="900" fill={j === 2 ? '#7BE0A0' : Colors.yellow} textAnchor="middle">
          {d}
        </SvgText>
      </Svg>
    </Layer>
  );
});

const Lamp = memo(function Lamp({ t, j, x, y, r, color }: { t: SharedValue<number>; j: number; x: number; y: number; r: number; color: string }) {
  const a = useAnimatedStyle(() => ({ opacity: t.get() >= j / 3 + 0.03 ? 1 : 0 }));
  const s = r * 5;
  return (
    <Layer style={[at(x - s / 2, y - s / 2, s, s), a]}>
      <Svg width={s} height={s}>
        <Defs>
          <RadialGradient id={`lampHalo${j}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.55} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={s / 2} cy={s / 2} r={s / 2} fill={`url(#lampHalo${j})`} />
        <Circle cx={s / 2} cy={s / 2} r={r} fill={color} stroke={INK} strokeWidth={1.4} />
        <Circle cx={s / 2 - r * 0.35} cy={s / 2 - r * 0.35} r={r * 0.3} fill="#FFFFFF" opacity={0.8} />
      </Svg>
    </Layer>
  );
});

const styles = StyleSheet.create({ leftOrigin: { transformOrigin: '0% 50%' }, topOrigin: { transformOrigin: '50% 0%' }, bottomOrigin: { transformOrigin: '50% 100%' }, bottomLeftOrigin: { transformOrigin: '0% 100%' }, rush: { borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.8)' } });
