import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { Cumulus, TONE } from './cumulus';
import { at, buildTrack, DressedHero, Firework, HeroImg, HERO, INK, Layer, legOf, LINE, mixPalettes, rng, trackAt, turnAt, useClock, useFrame, useSceneSound, type HeroKey, type SceneBox, type SceneProgress } from './kit';

/** 하늘 (위 · 가운데 · 아래): 과마다 옅은 아침 → 진한 한낮 → 금빛 오후 → 분홍 노을 */
const COASTER_SKY = [
  ['#B4D2F4', '#DDEAFA', '#F6F9FE'],
  ['#3F86E2', '#8CBDF0', '#DCEBFB'],
  ['#F0B85A', '#F9DA9A', '#FFF1D2'],
  ['#E77F9C', '#F6AE98', '#FFDDBE'],
];

/** 언덕 하나 넘고 · 고리 한 바퀴 · 화면 밖으로 (시안 좌표 · 땅 높이 300) */
const TRACK_D = 'M -70 300 L 10 300 C 52 300 72 120 128 120 C 184 120 182 300 226 300 C 274 300 352 296 352 222 C 352 146 236 146 236 222 C 236 292 304 300 430 300';
/** 차 그림(viewBox 66 × 58)을 무대에서 몇 배로 (팔로로가 주인공으로 보이게 크게) */
const CAR_SCALE = 1.36;
/** 팔로로 폭 (차 그림 단위) · 몸 아래 25%만 차 앞판(윗선 y 28) 뒤로 */
const RIDER_VB_W = 46;
const TUB_TOP = 28;
const FLAGS = ['#FFE200', '#F28CB1', '#8FA6DC', '#5CBF8A'];
const CONFETTI = ['#FFE200', '#F28CB1', '#7FA7E8', '#5CBF8A', '#493087', '#FF7A59'];
/** 한 바퀴 5초 중 앞 88% 동안 달리고, 나머지는 화면 밖에서 쉬어요 */
const RIDE = 0.88;
/** 기차 칸 (앞에서부터): 팔로로 · 친구들이 과마다 한 칸씩 더 타요 */
const CARS: { hero: HeroKey; body: string }[] = [
  { hero: 'green', body: '#F28CB1' },
  { hero: 'pink', body: '#8FA6DC' },
  { hero: 'coral', body: '#5CBF8A' },
  { hero: 'lashBody', body: '#FFB36B' },
];
/** 기차 칸 수: 첫 과 1칸 → 마지막 과 4칸 */
export const trainCarsOf = (p: number) => 1 + Math.round(p * (CARS.length - 1));

/**
 * 롤러코스터 (Lv.3 회차 완료): 맑은 하늘 · 초록 언덕 · 삼각 깃발 줄.
 * 팔로로를 태운 차가 언덕을 넘고(꼭대기에선 느리게 · 내리막은 빠르게) 고리를 한 바퀴 돌아 계속 달려요. 처음에 색종이 팡.
 * 진도: 과마다 친구가 탄 칸이 하나씩 늘어 기차가 길어져요. 색종이는 큰 장면에서만 · 마지막 과는 불꽃도.
 */
export function CoasterScene({ box, prog }: { box: SceneBox; prog: SceneProgress }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  const groundY = Y(316);
  const sky = useMemo(() => mixPalettes(prog.p, [0, 0.33, 0.66, 1], COASTER_SKY), [prog.p]);

  const track = useMemo(() => {
    const map = (p: [number, number]): [number, number] => [X(p[0]), Y(p[1])];
    const top = Y(120);
    // 높은 곳일수록 느리게 (에너지 보존 흉내 · 꼭대기에서도 멈추진 않아요)
    return buildTrack(TRACK_D, map, 220, (_x, y) => Math.sqrt(46 * F.k + (y - top)));
  }, [F, X, Y]);
  // 기차: 칸마다 앞 칸에서 한 칸 길이만큼 뒤 (길 따라 잰 거리로) · 마지막 칸까지 화면 밖으로 나가게 조금 더 달려요
  const cars = trainCarsOf(prog.p);
  const gap = 66 * CAR_SCALE * F.k * 1.06;
  const train = useMemo(() => {
    const dist = [0];
    for (let i = 1; i < track.x.length; i++) dist.push(dist[i - 1] + Math.hypot(track.x[i] - track.x[i - 1], track.y[i] - track.y[i - 1]));
    const n = dist.length - 1;
    const endSpeed = (dist[n] - dist[n - 1]) * n || 1;
    return { dist, endSpeed, extra: ((cars - 1) * gap) / endSpeed };
  }, [track, cars, gap]);
  // 움직임 줄이기: 언덕 꼭대기에 멈춘 장면
  const crest = useMemo(() => {
    let best = 0;
    track.y.forEach((y, i) => {
      if (track.x[i] < X(230) && y < track.y[best]) best = i;
    });
    return (best / (track.x.length - 1) / (1 + train.extra)) * RIDE;
  }, [track, X, train]);
  const ride = useClock(5000, { delay: prog.short ? 0 : 300, rest: crest });
  const last = prog.i >= prog.n;
  const show = useClock(3400, { rest: 0.4 });
  const drift = useClock(46000, { rest: 0 });
  const flutter = useClock(2600, { rest: 0 });
  const pop = useClock(2200, { delay: 250, loop: false, rest: 1 });
  // 첫 내리막에서 '휙'
  useSceneSound([['whoosh', (prog.short ? 0 : 300) + 1500]]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="clearBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={sky[0]} />
            <Stop offset="0.6" stopColor={sky[1]} />
            <Stop offset="1" stopColor={sky[2]} />
          </LinearGradient>
          <RadialGradient id="clearSun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF6B0" stopOpacity={0.8} />
            <Stop offset="1" stopColor="#FFF6B0" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#clearBg)" />
        <Circle cx={X(318)} cy={Y(66)} r={S(54)} fill="url(#clearSun)" />
        <Circle cx={X(318)} cy={Y(66)} r={S(20)} fill={Colors.yellow} stroke={INK} strokeWidth={LINE} />
      </Svg>

      <Drift t={drift} w={w} top={Y(70)} k={F.k} />
      <Bunting t={flutter} w={w} top={Y(4)} k={F.k} />

      <Hills w={w} h={h} groundY={groundY} k={F.k} X={X} Y={Y} leg={legOf(prog)} />
      <Rails track={track} w={w} h={h} groundY={groundY} k={F.k} X={X} />
      {last
        ? [
            { x: 52, y: 60, c: '#F28CB1', s: 40, ph: 0 },
            { x: 300, y: 150, c: '#493087', s: 34, ph: 0.35 },
            { x: 150, y: 30, c: '#FF7A59', s: 36, ph: 0.68 },
          ].map((f) => <Firework key={f.x} t={show} phase={f.ph} x={X(f.x)} y={Y(f.y)} size={S(f.s)} rise={S(100)} color={f.c} />)
        : null}
      {CARS.slice(0, cars)
        .map((c, j) => <Car key={c.hero} t={ride} j={j} gap={gap} train={train} track={track} k={F.k} hero={c.hero} body={c.body} prog={j === 0 ? prog : undefined} />)
        .reverse()}
      {prog.short ? null : <Confetti t={pop} x={X(180)} y={Y(318)} k={F.k} />}
    </View>
  );
}

/** 구름 두 조각이 아주 천천히 왼쪽으로 */
function Drift({ t, w, top, k }: { t: SharedValue<number>; w: number; top: number; k: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -w * t.get() }] }));
  return (
    <Layer style={[at(0, top, w, 70 * k), a]}>
      {[-1, 0, 1].flatMap((o) => [
        <Cumulus key={`a${o}`} w={92 * k} seed={34} tone={TONE.near} style={at(w * 0.06 + o * w, 0)} />,
        <Cumulus key={`b${o}`} w={64 * k} seed={27} tone={TONE.mid} style={at(w * 0.58 + o * w, 34 * k)} />,
      ])}
    </Layer>
  );
}

/** 삼각 깃발 줄 (가운데가 처진 줄 · 바람에 살랑) */
function Bunting({ t, w, top, k }: { t: SharedValue<number>; w: number; top: number; k: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.sin(t.get() * Math.PI * 2) * 1.2}deg` }, { translateY: Math.sin(t.get() * Math.PI * 4) * 1.5 * k }] }));
  const art = useMemo(() => {
    const sag = 20 * k;
    const yAt = (x: number) => 6 * k + sag * 4 * (x / w) * (1 - x / w);
    const n = 11;
    const flags = Array.from({ length: n }, (_, i) => {
      const x0 = ((i + 0.25) / n) * w;
      const x1 = ((i + 0.85) / n) * w;
      const y0 = yAt(x0);
      const y1 = yAt(x1);
      const mx = (x0 + x1) / 2;
      return { d: `M${x0} ${y0} L${x1} ${y1} L${mx} ${(y0 + y1) / 2 + 20 * k} Z`, c: FLAGS[i % 4] };
    });
    return (
      <Svg width={w} height={50 * k}>
        <Path d={`M-4 ${6 * k} Q${w / 2} ${6 * k + sag * 2} ${w + 4} ${6 * k}`} fill="none" stroke={INK} strokeWidth={2} />
        {flags.map((f, i) => (
          <Path key={i} d={f.d} fill={f.c} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        ))}
      </Svg>
    );
  }, [w, k]);
  return <Layer style={[at(0, top, w, 50 * k), styles.topOrigin, a]}>{art}</Layer>;
}

/**
 * 언덕 (여정): 구간마다 다른 땅을 달려요. 0 초록 들판 · 1 소나무 숲 · 2 모래 언덕과 선인장 · 3 눈 언덕 · 4 사탕 나라 도착 (분홍 언덕 · 결승 문).
 */
const ZONES = [
  { far: '#B5E3C2', near: '#8FD3A8' },
  { far: '#9ED0A6', near: '#6FBF86' },
  { far: '#F6D9A0', near: '#EFC27A' },
  { far: '#EAF2FB', near: '#FFFFFF' },
  { far: '#F9C6DA', near: '#F4A6C4' },
] as const;
function Hills({ w, h, groundY, k, X, Y, leg }: { w: number; h: number; groundY: number; k: number; X: (x: number) => number; Y: (y: number) => number; leg: number }) {
  const z = ZONES[leg] ?? ZONES[0];
  const tree = (x: number, base: number, r: number) => (
    <G key={x}>
      <Rect x={x - 2.5 * k} y={base - r * 1.2} width={5 * k} height={r * 1.2} fill="#B9773F" stroke={INK} strokeWidth={1.8} />
      <Circle cx={x} cy={base - r * 1.5} r={r} fill="#5CBF8A" stroke={INK} strokeWidth={2.2} />
      <Circle cx={x - r * 0.35} cy={base - r * 1.85} r={r * 0.28} fill="#FFFFFF" opacity={0.35} />
    </G>
  );
  const pine = (x: number, base: number, r: number, snow: boolean) => (
    <G key={x}>
      <Rect x={x - 2.5 * k} y={base - r * 0.6} width={5 * k} height={r * 0.6} fill="#B9773F" stroke={INK} strokeWidth={1.8} />
      <Path d={`M${x - r} ${base - r * 0.5} L${x} ${base - r * 2.6} L${x + r} ${base - r * 0.5} Z`} fill={snow ? '#7FB89A' : '#3E9B62'} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
      {snow ? <Path d={`M${x - r * 0.42} ${base - r * 1.7} L${x} ${base - r * 2.6} L${x + r * 0.42} ${base - r * 1.7} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={1.4} strokeLinejoin="round" /> : null}
    </G>
  );
  const cactus = (x: number, base: number, r: number) => (
    <G key={x}>
      <Rect x={x - r * 0.3} y={base - r * 2.2} width={r * 0.6} height={r * 2.2} rx={r * 0.3} fill="#5CBF8A" stroke={INK} strokeWidth={2} />
      <Path d={`M${x - r * 0.3} ${base - r * 1.2} h${-r * 0.5} v${-r * 0.6}`} fill="none" stroke={INK} strokeWidth={r * 0.5} strokeLinecap="round" />
      <Path d={`M${x - r * 0.3} ${base - r * 1.2} h${-r * 0.5} v${-r * 0.6}`} fill="none" stroke="#5CBF8A" strokeWidth={r * 0.3} strokeLinecap="round" />
    </G>
  );
  const lolly = (x: number, base: number, r: number, c: string) => (
    <G key={x}>
      <Line x1={x} y1={base} x2={x} y2={base - r * 2.4} stroke={Colors.cream} strokeWidth={3 * k} />
      <Circle cx={x} cy={base - r * 2.6} r={r} fill={c} stroke={INK} strokeWidth={2} />
      <Path d={`M${x - r * 0.5} ${base - r * 2.6} a${r * 0.5} ${r * 0.5} 0 1 1 ${r * 0.5} ${r * 0.5}`} fill="none" stroke="#FFFFFF" strokeWidth={2 * k} />
    </G>
  );
  const props = (x: number, base: number, r: number) =>
    leg === 1 ? pine(x, base, r, false) : leg === 2 ? cactus(x, base, r) : leg === 3 ? pine(x, base, r, true) : leg === 4 ? lolly(x, base, r, x > w / 2 ? '#8FA6DC' : '#FFE200') : tree(x, base, r);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={`M-4 ${Y(250)} C${X(40)} ${Y(206)} ${X(120)} ${Y(214)} ${X(176)} ${Y(246)} C${X(230)} ${Y(206)} ${X(320)} ${Y(198)} ${w + 4} ${Y(236)} V${h + 4} H-4 Z`} fill={z.far} stroke={INK} strokeWidth={LINE} />
      {props(X(26), Y(236), 9 * k)}
      {props(X(204), Y(232), 8 * k)}
      {props(X(350), Y(226), 10 * k)}
      <Path d={`M-4 ${groundY} C${w * 0.3} ${groundY - 10 * k} ${w * 0.7} ${groundY - 10 * k} ${w + 4} ${groundY} V${h + 4} H-4 Z`} fill={z.near} stroke={INK} strokeWidth={LINE} />
      {leg === 4 ? (
        <G>
          {/* 결승 문: 기둥 둘 + 체크무늬 현수막 */}
          {[X(276), X(344)].map((x) => (
            <Rect key={x} x={x - 3 * k} y={Y(250)} width={6 * k} height={groundY - Y(250)} fill={Colors.cream} stroke={INK} strokeWidth={2} />
          ))}
          <Rect x={X(270)} y={Y(240)} width={X(350) - X(270)} height={14 * k} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
          {Array.from({ length: 8 }, (_, j) => (
            <Rect key={j} x={X(270) + ((X(350) - X(270)) / 8) * j} y={Y(240) + (j % 2 ? 7 * k : 0)} width={(X(350) - X(270)) / 8} height={7 * k} fill={INK} />
          ))}
        </G>
      ) : null}
    </Svg>
  );
}

/** 레일: 받침 기둥(엇갈린 버팀대) · 침목 · 테두리 있는 두꺼운 레일 + 반짝 줄 */
function Rails({ track, w, h, groundY, k, X }: { track: ReturnType<typeof buildTrack>; w: number; h: number; groundY: number; k: number; X: (x: number) => number }) {
  return useMemo(() => {
    // 언덕 아래 기둥: 그 x 에서 레일 높이를 찾아 땅까지
    const yAt = (x: number) => {
      let best = 0;
      track.x.forEach((tx, i) => {
        if (tx < X(232) && Math.abs(tx - x) < Math.abs(track.x[best] - x)) best = i;
      });
      return track.y[best];
    };
    const posts = [44, 66, 90, 112, 128, 146, 168, 190].map((x) => ({ x: X(x), y: yAt(X(x)) + 5 * k }));
    let braces = '';
    for (let i = 0; i < posts.length - 1; i++) {
      const a = posts[i];
      const b = posts[i + 1];
      braces += `M${a.x} ${a.y + 4 * k} L${b.x} ${groundY} M${b.x} ${b.y + 4 * k} L${a.x} ${groundY} `;
    }
    return (
      <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path d={braces} stroke={INK} strokeWidth={1.4} opacity={0.35} />
        {posts.map((p) => (
          <G key={p.x}>
            <Line x1={p.x} y1={p.y} x2={p.x} y2={groundY + 3} stroke={INK} strokeWidth={5 * k} />
            <Line x1={p.x} y1={p.y} x2={p.x} y2={groundY + 3} stroke={Colors.cream} strokeWidth={2 * k} />
          </G>
        ))}
        <Path d={track.d} fill="none" stroke={INK} strokeWidth={15 * k} strokeDasharray={`${2.5 * k} ${9 * k}`} opacity={0.55} />
        <Path d={track.d} fill="none" stroke={INK} strokeWidth={10.5 * k} strokeLinecap="round" strokeLinejoin="round" />
        <Path d={track.d} fill="none" stroke="#FF7A59" strokeWidth={6 * k} strokeLinecap="round" strokeLinejoin="round" />
        <Path d={track.d} fill="none" stroke="#FFFFFF" strokeWidth={1.4 * k} strokeLinecap="round" opacity={0.6} />
      </Svg>
    );
  }, [track, w, h, groundY, k, X]);
}

/**
 * 코스터 차: 길 위 점에 바퀴 밑을 대고 진행 방향으로 기울어요 (고리에선 거꾸로 돌아요).
 * 등받이 → 팔로로 → 차 앞판(통 · 줄무늬 · 바퀴) 순서로 그려 팔로로가 차 안에 앉아 있어요.
 * 팔로로는 꺾이는 반대쪽으로 몸이 쏠리고, 언덕 꼭대기를 넘을 땐 엉덩이가 살짝 떠요 (붕 뜨는 느낌).
 * j: 앞에서 몇 번째 칸 (0 = 맨 앞) — 맨 앞 칸에서 j × gap 만큼 길 따라 뒤에 있어요.
 */
function Car({ t, j, gap, train, track, k, hero, body, prog }: { t: SharedValue<number>; j: number; gap: number; train: { dist: number[]; endSpeed: number; extra: number }; track: ReturnType<typeof buildTrack>; k: number; hero: HeroKey; body: string; prog?: SceneProgress }) {
  const cs = CAR_SCALE * k;
  const cw = 66 * cs;
  const ch = 58 * cs;
  const xs = track.x;
  const ys = track.y;
  const as = track.a;
  const { dist, endSpeed, extra } = train;
  const back = j * gap;
  const a = useAnimatedStyle(() => {
    const p = carParam(t.get(), dist, endSpeed, extra, back);
    const q = trackAt(xs, ys, as, Math.max(0, p));
    return {
      opacity: t.get() > RIDE || p < 0 ? 0 : 1,
      transform: [{ translateX: q.x - cw / 2 }, { translateY: q.y - ch }, { rotate: `${q.a}rad` }, { translateY: -4 * k }],
    };
  });
  const riderA = useAnimatedStyle(() => {
    const p = Math.max(0, carParam(t.get(), dist, endSpeed, extra, back));
    const turn = (turnAt(as, p) * 180) / Math.PI;
    const lean = Math.max(-14, Math.min(14, -turn * 0.9));
    // 꼭대기 넘을 때(아래로 꺾일 때) 붕 · 골짜기에선 꾹 눌려요
    const air = Math.max(-1, Math.min(1, turn / 8));
    return { transform: [{ translateY: -3.5 * k * Math.max(0, air) }, { rotate: `${lean}deg` }, { scaleY: 1 - 0.06 * Math.max(0, -air) }] };
  });
  const riderW = RIDER_VB_W * cs;
  const riderH = riderW * HERO[hero].ratio;
  const riderBottom = TUB_TOP * cs + riderH * 0.25;
  return (
    <Layer style={[at(0, 0, cw, ch), styles.bottomOrigin, a]}>
      <Svg width={cw} height={ch} viewBox="0 0 66 58">
        {/* 등받이 (팔로로 뒤) */}
        <Path d="M4 30 L4 13 Q4 9 8 9 L11 9 Q15 9 15 13 L15 30 Z" fill="#D0798E" stroke={INK} strokeWidth={2.2 / CAR_SCALE} strokeLinejoin="round" />
      </Svg>
      <Layer style={[at(34 * cs - riderW / 2, riderBottom - riderH, riderW, riderH), styles.bottomOrigin, riderA]}>
        {/* 맨 앞 칸 팔로로만 5과마다 받은 소품을 입어요 */}
        {prog ? <DressedHero hero={hero} w={riderW} prog={prog} popDelay={prog.short ? 500 : 1200} /> : <HeroImg hero={hero} w={riderW} />}
      </Layer>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={cw} height={ch} viewBox="0 0 66 58">
          <Circle cx={17} cy={50} r={6.5} fill={INK} />
          <Circle cx={17} cy={50} r={2.4} fill={Colors.cream} />
          <Circle cx={49} cy={50} r={6.5} fill={INK} />
          <Circle cx={49} cy={50} r={2.4} fill={Colors.cream} />
          <Path d="M4 33 Q4 28 9 28 L50 28 Q61 28 63 38 L61.5 43 Q60.5 46 57 46 L9 46 Q4 46 4 41 Z" fill={body} stroke={INK} strokeWidth={LINE / CAR_SCALE} strokeLinejoin="round" />
          <Path d="M8 31 L54 31" stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" opacity={0.5} />
          <Path d="M9 38 L57 38" stroke={Colors.yellow} strokeWidth={3} strokeLinecap="round" />
          <Circle cx={55} cy={33.5} r={2.6} fill={Colors.yellow} stroke={INK} strokeWidth={1.4} />
        </Svg>
      </View>
    </Layer>
  );
}

/**
 * 시계 → 이 칸의 길 위 자리 (0 ~ 1 · 길 밖이면 −1). 맨 앞 칸은 시간 기준 자리 그대로 (꼭대기에선 느리게),
 * 뒤 칸은 맨 앞 칸에서 길 따라 back 만큼 뒤. 길 끝을 지나면 마지막 빠르기로 계속 가요.
 */
function carParam(t: number, dist: number[], endSpeed: number, extra: number, back: number) {
  'worklet';
  const n = dist.length - 1;
  const lead = Math.min(1, t / RIDE) * (1 + extra);
  const f = Math.min(lead, 1) * n;
  const i0 = Math.min(Math.floor(f), n - 1);
  const leadD = lead > 1 ? dist[n] + (lead - 1) * endSpeed : dist[i0] + (dist[i0 + 1] - dist[i0]) * (f - i0);
  const d = leadD - back;
  if (d < 0 || d > dist[n]) return -1;
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] <= d) lo = mid;
    else hi = mid;
  }
  const span = dist[hi] - dist[lo] || 1;
  return (lo + (d - dist[lo]) / span) / n;
}

/** 처음 한 번 색종이 팡 (가운데 아래에서 위로 터져 떨어져요) */
function Confetti({ t, x, y, k }: { t: SharedValue<number>; x: number; y: number; k: number }) {
  const bits = useMemo(() => {
    const r = rng(19);
    return Array.from({ length: 26 }, () => {
      const dot = r() < 0.3;
      return { vx: (r() - 0.5) * 320 * k, vy: -(150 + r() * 220) * k, w: dot ? 8 : 6 + r() * 6, h: dot ? 8 : 4 + r() * 3, dot, c: CONFETTI[Math.floor(r() * 6)], spin: (r() - 0.5) * 900 };
    });
  }, [k]);
  return (
    <>
      {bits.map((b, i) => (
        <Bit key={i} t={t} x={x} y={y} b={b} />
      ))}
    </>
  );
}

function Bit({ t, x, y, b }: { t: SharedValue<number>; x: number; y: number; b: { vx: number; vy: number; w: number; h: number; dot: boolean; c: string; spin: number } }) {
  const a = useAnimatedStyle(() => {
    const p = t.get();
    const s = p * 2.2;
    return {
      opacity: p >= 1 ? 0 : kf(p, [0, 4, 75, 100], [0, 1, 1, 0]),
      transform: [{ translateX: x + b.vx * s * 0.9 }, { translateY: y + b.vy * s + 260 * s * s }, { rotate: `${b.spin * p}deg` }],
    };
  });
  return <Layer style={[at(-b.w / 2, -b.h / 2, b.w, b.h), styles.bit, { backgroundColor: b.c, borderRadius: b.dot ? b.h / 2 : 1 }, a]} />;
}

const styles = StyleSheet.create({
  topOrigin: { transformOrigin: '50% 0%' },
  bottomOrigin: { transformOrigin: '50% 100%' },
  bit: { borderWidth: 1, borderColor: INK },
});
