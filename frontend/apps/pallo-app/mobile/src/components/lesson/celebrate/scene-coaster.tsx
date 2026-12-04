import { memo, useCallback, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { kf } from '@/lib/motion';

import { Cumulus, TONE } from './cumulus';
import { at, buildTrack, DressedHero, Firework, HeroImg, HERO, INK, Layer, legOf, LINE, mixPalettes, rng, trackAt, turnAt, Twinkle, useClock, useFrame, useSceneSound, type HeroKey, type SceneBox, type SceneProgress } from './kit';

/** 하늘 (위 · 가운데 · 아래): 과마다 옅은 아침 → 진한 한낮 → 금빛 오후 → 분홍 노을 */
/** 하늘: 오전(맑은 아침빛) → 한낮(진한 파랑) → 해 질 녘 → 밤 (사용자 결정 2026-12-01: 예습 오전 · 본학습 낮 · 복습 밤) */
const COASTER_SKY = [
  ['#9CC4F2', '#CFE2F8', '#FFF1DC'],
  ['#3F86E2', '#8CBDF0', '#DCEBFB'],
  ['#E9876E', '#F4B183', '#FFDDB0'],
  // 밤: 너무 어둡다고 해서(2026-12-01) 남색 → 밝은 보랏빛 저녁 하늘로
  ['#2E3A8C', '#5866BC', '#9A88D2'],
];
/** 이 하늘 시간부터 밤 (해 대신 달 · 별 · 언덕이 어두워져요) */
const NIGHT_FROM = 0.62;
const NIGHT_FULL = 0.85;

/** 언덕 하나 넘고 · 고리 한 바퀴 · 화면 밖으로 (시안 좌표 · 땅 높이 300) */
const TRACK_D = 'M -70 300 L 10 300 C 52 300 72 120 128 120 C 184 120 182 300 226 300 C 274 300 352 296 352 222 C 352 146 236 146 236 222 C 236 292 304 300 430 300';
/** 구역 완료용 길: 왼쪽에 평평한 출발 승강장 → 곧게 오르는 큰 언덕(체인 오르막) → 꼭대기 → 내리막 → 고리 */
const ZONE_TRACK_D =
  'M -70 300 L 54 300 C 66 300 72 297 80 290 L 152 206 C 162 194 170 182 190 182 C 212 182 218 222 226 256 C 232 282 238 300 252 300 C 296 300 356 296 356 230 C 356 166 264 166 264 230 C 264 292 316 300 430 300';
/** 구역마다 맨 앞 칸이 멈추는 자리 (시안 x): 예습 승강장 · 본학습 오르막 한가운데 · 과 완료는 꼭대기 (꼭대기는 y 가 가장 낮은 점) */
const ZONE_STOP_X = [48, 136] as const;
/** 구역 완료 장면: 예습(아침 tod 0.04) 0 · 본학습(한낮 0.35) 1 · 과 완료(노을 0.9) 2 */
const zoneOf = (tod?: number) => (tod == null ? null : tod < 0.2 ? 0 : tod < 0.62 ? 1 : 2);
const ZONE_MS = [2200, 3200, 2600] as const;
/** 꼭대기에서 멈춰 있는 시간 · 내리막 출발해 화면 밖까지 */
const TOP_HOLD = 1100;
const DASH_MS = 1500;
/** 과 완료: 화면 밖으로 사라졌다가 잠깐 뒤 왼쪽에서 다시 들어와 한 바퀴 슝 (사용자 요청 2026-12-02) */
const LAP_GAP = 700;
const LAP_MS = 3200;
const LAP_AT = 200 + ZONE_MS[2] + TOP_HOLD + DASH_MS + LAP_GAP;
/** 밤하늘 별 (화면 폭 비율 · 무대 y) */
const STARS = Array.from({ length: 34 }, (_, i) => ({ x: ((i * 0.6180339) % 1), y: 8 + ((i * 37) % 150), r: i % 5 === 0 ? 1.6 : 1, o: 0.5 + ((i * 13) % 5) / 10 }));
const STATION_RED = '#E5484D';
const STATION_GREEN = '#3CC27A';
/** 언덕 아래 받침 기둥 자리 (시안 x · 그 x 에서 레일 높이까지) */
const POSTS = { xs: [44, 66, 90, 112, 128, 146, 168, 190], until: 232 };
const ZONE_POSTS = { xs: [94, 110, 126, 142, 160, 178, 196, 212], until: 236 };
/** 불꽃 (시안 좌표): 마지막 과 · 과 완료 */
const FIREWORKS = [
  { x: 52, y: 60, c: '#F28CB1', s: 40, ph: 0 },
  { x: 300, y: 150, c: '#493087', s: 34, ph: 0.35 },
  { x: 150, y: 30, c: '#FF7A59', s: 36, ph: 0.68 },
];
const ZONE_FIREWORKS = [
  { x: 46, y: 84, c: '#F28CB1', s: 38, ph: 0 },
  { x: 300, y: 118, c: '#493087', s: 32, ph: 0.35 },
  { x: 262, y: 46, c: '#FF7A59', s: 34, ph: 0.68 },
  { x: 104, y: 40, c: '#5CBF8A', s: 28, ph: 0.18 },
];
/** 차 그림(viewBox 66 × 58)을 무대에서 몇 배로 (팔로로가 주인공으로 보이게 크게) */
const CAR_SCALE = 1.36;
/** 팔로로 폭 (차 그림 단위) · 몸 아래 25%만 차 앞판(윗선 y 28) 뒤로 */
const RIDER_VB_W = 46;
const TUB_TOP = 28;
const FLAGS = ['#FFE200', '#F28CB1', '#8FA6DC', '#5CBF8A'];
const CONFETTI = ['#FFE200', '#F28CB1', '#7FA7E8', '#5CBF8A', '#493087', '#FF7A59'];
/** 한 바퀴 5초 중 앞 88% 동안 달리고, 나머지는 화면 밖에서 쉬어요 */
const RIDE = 0.88;
/** 차 한 칸: 팔로로 혼자 타요 (사용자 결정 2026-12-01 — 친구 칸이 늘어나던 기차는 뺐어요) */
const CARS: { hero: HeroKey; body: string }[] = [{ hero: 'green', body: '#F28CB1' }];
/** 출발 전 뒤로 살짝 물러났다가(추진력) 앞으로 — 물러나는 거리(시안 px) · 그 시간(구간 시계의 앞쪽 비율) */
const WINDUP_PX = 16;
const WINDUP = 0.22;
/** 땅 · 레일 · 기차를 올리는 만큼 (무대 단위) */
const LIFT = 26;

/**
 * 롤러코스터 (Lv.3 회차 완료): 맑은 하늘 · 초록 언덕 · 삼각 깃발 줄.
 * 팔로로를 태운 차가 언덕을 넘고(꼭대기에선 느리게 · 내리막은 빠르게) 고리를 한 바퀴 돌아 계속 달려요. 처음에 색종이 팡.
 * 팔로로 혼자 한 칸에 타요. 구간 완료는 출발 전에 뒤로 살짝 물러났다가 올라가요. 색종이는 큰 장면에서만 · 마지막 과는 불꽃도.
 */
export function CoasterScene({ box, prog }: { box: SceneBox; prog: SceneProgress }) {
  const { w, h } = box;
  const F = useFrame(box);
  const { S, X, Y } = F;
  // 땅 · 레일 · 기차는 조금 위로 (아래 점수 줄과 사이를 넉넉히 · 사용자 요청 2026-12-02) — 하늘 · 해 · 깃발 줄은 그대로
  const GY = useCallback((y: number) => Y(y) - LIFT * F.k, [Y, F.k]);
  const groundY = GY(316);
  const sky = useMemo(() => mixPalettes(prog.sky ?? prog.tod ?? prog.p, [0, 0.33, 0.66, 1], COASTER_SKY), [prog.sky, prog.tod, prog.p]);

  // 하늘이 바뀌는 동안(구역 완료 · 0.05초마다 prog.sky 만 바뀌어요) 언덕 · 레일 · 기차는 다시 그리지 않아요 —
  // 장면 전체가 초당 20번 다시 그려져서 휴대폰에서 끊기던 원인이에요 (2026-12-02). 하늘 그림만 새 색으로.
  const heroProg = useMemo(() => ({ i: prog.i, n: prog.n, p: prog.p, short: prog.short, tod: prog.tod }), [prog.i, prog.n, prog.p, prog.short, prog.tod]);
  const zone = zoneOf(prog.tod);
  const skyT = prog.sky ?? prog.tod ?? prog.p;
  const night = Math.max(0, Math.min(1, (skyT - NIGHT_FROM) / (NIGHT_FULL - NIGHT_FROM)));
  const zoned = zone != null;
  const track = useMemo(() => {
    const map = (p: [number, number]): [number, number] => [X(p[0]), GY(p[1])];
    const top = GY(zoned ? 182 : 120);
    // 높은 곳일수록 느리게 (에너지 보존 흉내 · 꼭대기에서도 멈추진 않아요)
    return buildTrack(zoned ? ZONE_TRACK_D : TRACK_D, map, 220, (_x, y) => Math.sqrt(46 * F.k + (y - top)));
  }, [F, X, GY, zoned]);
  // 기차: 칸마다 앞 칸에서 한 칸 길이만큼 뒤 (길 따라 잰 거리로) · 마지막 칸까지 화면 밖으로 나가게 조금 더 달려요
  const cars = CARS.length;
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
  // 구역 완료: 기차가 (길 따라 잰 거리로) from → to 까지 가서 멈춰요. 멈춘 자리가 곧 정지 화면 (움직임 줄이기도 같은 자리)
  const stop = useMemo(() => {
    if (zone == null) return null;
    const { dist } = train;
    const firstPast = (x: number) => Math.max(0, track.x.findIndex((tx) => tx >= X(x)));
    let top = 0;
    track.y.forEach((y, i) => {
      if (track.x[i] < X(230) && y < track.y[top]) top = i;
    });
    const at3 = [dist[firstPast(ZONE_STOP_X[0])], dist[firstPast(ZONE_STOP_X[1])], dist[top]];
    const to = at3[zone];
    const from = zone === 0 ? Math.max(0, to - 170 * F.k) : at3[zone - 1];
    return { from, to };
  }, [zone, train, track, X, F.k]);
  const ride = useClock(zone == null ? 5000 : ZONE_MS[zone], zone == null ? { delay: prog.short ? 0 : 300, rest: crest } : { delay: 200, loop: false, rest: 1 });
  // 복습(과 완료): 꼭대기에 잠깐 멈췄다가 빠르게 내리막으로 출발 (사용자 요청 2026-12-01)
  const dash = useClock(DASH_MS, { delay: 200 + ZONE_MS[2] + TOP_HOLD, loop: false, rest: 0 });
  // 사라졌다가 다시 돌아와서 처음부터 끝까지 슝 (움직임 줄이기면 꼭대기에 멈춘 그대로)
  const lap = useClock(LAP_MS, { delay: LAP_AT, loop: false, rest: 0 });
  const last = prog.i >= prog.n;
  const party = zone === 2 || (zone == null && last);
  const show = useClock(3400, { rest: 0.4 });
  const drift = useClock(46000, { rest: 0 });
  const flutter = useClock(2600, { rest: 0 });
  const pop = useClock(2200, { delay: 250, loop: false, rest: 1 });
  // 색종이 비: 세 번만 팡 (끝없이 돌면 조각 하나하나가 매 프레임 움직여서 끊겨요 · 2026-12-02)
  const rain = useClock(2800, { delay: 600, rest: 0.32, times: 3 });
  // 첫 내리막에서 '휙' (구역 완료는 내리막 없이 멈춰요)
  useSceneSound(zone === 2 ? [['whoosh', 200 + ZONE_MS[2] + TOP_HOLD + 150], ['whoosh', LAP_AT + 1100]] : zoned ? [] : [['whoosh', (prog.short ? 0 : 300) + 1500]]);
  const crestPt = useMemo(() => {
    let top = 0;
    track.y.forEach((y, i) => {
      if (track.x[i] < X(230) && y < track.y[top]) top = i;
    });
    return { x: track.x[top], y: track.y[top] };
  }, [track, X]);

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
            <Stop offset="0" stopColor="#FFF6B0" stopOpacity={0.85} />
            <Stop offset="0.45" stopColor="#FFF1A8" stopOpacity={0.32} />
            <Stop offset="1" stopColor="#FFF6B0" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#clearBg)" />
        {/* 햇살: 해에서 퍼지는 옅은 빛줄기 (밤이면 사라지고 달 · 별) */}
        <G opacity={1 - night}>
          {[-30, 0, 30, 60, 90, 120, 150].map((deg) => (
            <Rect key={deg} x={X(318) - S(3)} y={Y(66)} width={S(6)} height={S(92)} fill="#FFFFFF" opacity={0.13} transform={`rotate(${deg + 90} ${X(318)} ${Y(66)})`} />
          ))}
          <Circle cx={X(318)} cy={Y(66)} r={S(64)} fill="url(#clearSun)" />
          <Circle cx={X(318)} cy={Y(66)} r={S(20)} fill={Colors.yellow} stroke={INK} strokeWidth={LINE} />
          <Circle cx={X(318)} cy={Y(66)} r={S(14)} fill="#FFF27A" opacity={0.75} />
          <Circle cx={X(312)} cy={Y(60)} r={S(4)} fill="#FFFFFF" opacity={0.6} />
        </G>
        {night > 0 ? (
          <G opacity={night}>
            {STARS.map((st, i) => (
              <Circle key={i} cx={st.x * w} cy={Y(st.y)} r={S(st.r)} fill="#FFFFFF" opacity={st.o} />
            ))}
            <Circle cx={X(318)} cy={Y(66)} r={S(40)} fill="#FFF6D0" opacity={0.12} />
            <Path d={`M${X(326)} ${Y(48)} A${S(19)} ${S(19)} 0 1 0 ${X(326)} ${Y(84)} A${S(15)} ${S(15)} 0 1 1 ${X(326)} ${Y(48)} Z`} fill="#FFF3B8" stroke={INK} strokeWidth={LINE} />
          </G>
        ) : null}
        {/* 길게 깔린 옅은 구름 줄 */}
        <Rect x={-S(16)} y={Y(108)} width={S(120)} height={S(7)} rx={S(3.5)} fill="#FFFFFF" opacity={0.4} />
        <Rect x={X(200)} y={Y(132)} width={S(110)} height={S(6)} rx={S(3)} fill="#FFFFFF" opacity={0.32} />
        <Rect x={X(20)} y={Y(160)} width={S(80)} height={S(5)} rx={S(2.5)} fill="#FFFFFF" opacity={0.28} />
      </Svg>

      <Drift t={drift} w={w} top={Y(70)} k={F.k} />
      <Bunting t={flutter} w={w} top={Y(4)} k={F.k} bulbs={zone == null ? undefined : zone === 2} />

      <Hills w={w} h={h} groundY={groundY} k={F.k} X={X} Y={GY} leg={legOf(prog)} />
      {zone == null ? null : <Station t={flutter} w={w} h={h} groundY={groundY} k={F.k} X={X} Y={GY} go={zone > 0} />}
      <Rails track={track} w={w} h={h} groundY={groundY} k={F.k} X={X} posts={zoned ? ZONE_POSTS : POSTS} chain={zoned} />
      {/* 밤: 언덕 · 레일을 어둡게 (기차 · 불꽃은 밝게 그대로) */}
      {night > 0 ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#141A48', opacity: 0.12 * night }]} /> : null}
      {party
        ? (zoned ? ZONE_FIREWORKS : FIREWORKS).map((f) => <Firework key={f.x} t={show} phase={f.ph} x={X(f.x)} y={GY(f.y)} size={S(f.s)} rise={S(100)} color={f.c} />)
        : null}
      {zone === 2
        ? [
            { dx: -64, dy: -96, s: 18, ph: 0 },
            { dx: 58, dy: -108, s: 22, ph: 0.4 },
            { dx: 74, dy: -40, s: 14, ph: 0.7 },
            { dx: -78, dy: -30, s: 15, ph: 0.25 },
          ].map((s) => <Twinkle key={s.dx} t={flutter} phase={s.ph} x={crestPt.x + S(s.dx)} y={crestPt.y + S(s.dy)} size={S(s.s)} color={Colors.yellow} line={INK} />)
        : null}
      {/* 과 완료: 꼭대기 기차 뒤에서 색종이가 거듭 팡 */}
      {zone === 2 ? <Confetti t={rain} x={crestPt.x} y={crestPt.y - S(30)} k={F.k} n={16} /> : null}
      {CARS.slice(0, cars)
        .map((c, j) => <Car key={c.hero} t={ride} j={j} gap={gap} train={train} track={track} k={F.k} hero={c.hero} body={c.body} prog={j === 0 ? heroProg : undefined} stop={stop} dash={zone === 2 ? dash : undefined} lap={zone === 2 ? lap : undefined} />)
        .reverse()}
      {zoned || prog.short ? null : <Confetti t={pop} x={X(180)} y={GY(318)} k={F.k} />}
    </View>
  );
}

/** 구름 두 조각이 아주 천천히 왼쪽으로 */
const Drift = memo(function Drift({ t, w, top, k }: { t: SharedValue<number>; w: number; top: number; k: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -w * t.get() }] }));
  return (
    <Layer style={[at(0, top, w, 70 * k), a]}>
      {[-1, 0, 1].flatMap((o) => [
        <Cumulus key={`a${o}`} w={92 * k} seed={34} tone={TONE.near} style={at(w * 0.06 + o * w, 0)} />,
        <Cumulus key={`b${o}`} w={64 * k} seed={27} tone={TONE.mid} style={at(w * 0.58 + o * w, 34 * k)} />,
      ])}
    </Layer>
  );
});

/** 삼각 깃발 줄 (가운데가 처진 줄 · 바람에 살랑) · bulbs: 깃발 사이 전구 (false 꺼짐 · true 켜져 빛나요 · 없으면 전구 없이) */
const Bunting = memo(function Bunting({ t, w, top, k, bulbs }: { t: SharedValue<number>; w: number; top: number; k: number; bulbs?: boolean }) {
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
    const lamps = bulbs == null ? [] : Array.from({ length: n - 1 }, (_, i) => ({ x: ((i + 1.05) / n) * w, y: yAt(((i + 1.05) / n) * w) }));
    return (
      <Svg width={w} height={50 * k}>
        <Path d={`M-4 ${6 * k} Q${w / 2} ${6 * k + sag * 2} ${w + 4} ${6 * k}`} fill="none" stroke={INK} strokeWidth={2} />
        {flags.map((f, i) => (
          <Path key={i} d={f.d} fill={f.c} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        ))}
        {lamps.map((l) => (
          <G key={l.x}>
            {bulbs ? <Circle cx={l.x} cy={l.y + 3.4 * k} r={7.5 * k} fill="#FFF3A0" opacity={0.6} /> : null}
            <Circle cx={l.x} cy={l.y + 3.4 * k} r={3.4 * k} fill={bulbs ? Colors.yellow : '#E4E0EA'} stroke={INK} strokeWidth={1.3} />
            {bulbs ? <Circle cx={l.x - 1 * k} cy={l.y + 2.4 * k} r={1.1 * k} fill="#FFFFFF" /> : null}
          </G>
        ))}
      </Svg>
    );
  }, [w, k, bulbs]);
  return <Layer style={[at(0, top, w, 50 * k), styles.topOrigin, a]}>{art}</Layer>;
});

/**
 * 언덕 (여정): 구간마다 다른 땅을 달려요. 0 초록 들판 · 1 소나무 숲 · 2 모래 언덕과 선인장 · 3 눈 언덕 · 4 사탕 나라 도착 (분홍 언덕 · 결승 문).
 * 겹: 먼 산등성이(옅은 안개빛 · 놀이공원 실루엣) → 안개 띠 → 가운데 언덕(나무 · 덤불) → 앞 땅(풀 · 꽃 · 돌 · 모래 물결 · 눈 더미 · 사탕).
 */
const ZONES = [
  { ridge: '#CFE5E3', ridgeLine: '#A3C4C6', far: '#B5E3C2', farHi: '#CDEFD6', near: '#8FD3A8', nearLo: '#7CC497', tuft: '#5FAF83', bush: '#5CBF8A' },
  { ridge: '#BCD1E4', ridgeLine: '#93AFC8', far: '#9ED0A6', farHi: '#B8DEBD', near: '#6FBF86', nearLo: '#5FB078', tuft: '#4C9E68', bush: '#58B27A' },
  { ridge: '#F3D2B5', ridgeLine: '#D6AA88', far: '#F6D9A0', farHi: '#FBE7BE', near: '#EFC27A', nearLo: '#E8B56B', tuft: '#D39B58', bush: '#9CCB8A' },
  { ridge: '#D6E0F3', ridgeLine: '#A9BADB', far: '#EAF2FB', farHi: '#FFFFFF', near: '#FFFFFF', nearLo: '#EAF1FA', tuft: '#B9CBE6', bush: '#FFFFFF' },
  { ridge: '#EFD3EA', ridgeLine: '#CDA5C8', far: '#F9C6DA', farHi: '#FCDCE8', near: '#F4A6C4', nearLo: '#EE95B7', tuft: '#E07CA4', bush: '#FFD6E5' },
] as const;
const CANDY = ['#FFE200', '#8FA6DC', '#5CBF8A', '#FFFFFF', '#FF7A59', '#B9A2E8'];
const BLOOM = ['#F28CB1', '#FFFFFF', '#FFE200', '#B9A2E8'];

type Pt2 = [number, number];
/** 가운데 언덕 윗선 (시안 좌표 · 세 번 이은 곡선) — 나무 밑동을 언덕 위에 딱 맞춰 세우려고 y 를 셈해요 */
const MID_HILL: [Pt2, Pt2, Pt2, Pt2][] = [
  [[-4, 250], [40, 206], [120, 214], [176, 246]],
  [[176, 246], [230, 206], [320, 198], [364, 236]],
];
function midHillY(x: number) {
  for (const [a, b, c, d] of MID_HILL) {
    if (x < a[0] || x > d[0]) continue;
    // x 로 t 를 이분 탐색 (곡선이 x 방향으로 늘 커져요)
    let lo = 0;
    let hi = 1;
    const at3 = (t: number, i: 0 | 1) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i];
    for (let n = 0; n < 24; n++) {
      const m = (lo + hi) / 2;
      if (at3(m, 0) < x) lo = m;
      else hi = m;
    }
    return at3(lo, 1);
  }
  return 240;
}

const Hills = memo(function Hills({ w, h, groundY, k, X, Y, leg }: { w: number; h: number; groundY: number; k: number; X: (x: number) => number; Y: (y: number) => number; leg: number }) {
  return useMemo(() => {
    const z = ZONES[leg] ?? ZONES[0];
    const s = (n: number) => n * k;
    const shadow = (x: number, base: number, rx: number, key?: string) => <Ellipse key={key} cx={x} cy={base + s(1)} rx={rx} ry={s(2.4)} fill={INK} opacity={0.13} />;

    // ── 가운데 언덕 소품 (두 톤 · 밑 그늘 · 하이라이트) ──
    const tree = (x: number, base: number, r: number) => (
      <G key={`t${x}`}>
        {shadow(x, base, r * 0.95)}
        <Rect x={x - s(2.5)} y={base - r * 1.25} width={s(5)} height={r * 1.25} fill="#B9773F" stroke={INK} strokeWidth={1.8} />
        <Circle cx={x + r * 0.45} cy={base - r * 1.2} r={r * 0.68} fill="#4FAE7B" stroke={INK} strokeWidth={2} />
        <Circle cx={x} cy={base - r * 1.55} r={r} fill="#5CBF8A" stroke={INK} strokeWidth={2.2} />
        <Path d={`M${x + r * 0.2} ${base - r * 0.67} A${r} ${r} 0 0 0 ${x + r * 0.98} ${base - r * 1.35}`} fill="none" stroke="#3E9B62" strokeWidth={s(2.2)} strokeLinecap="round" opacity={0.6} />
        <Circle cx={x - r * 0.35} cy={base - r * 1.9} r={r * 0.28} fill="#FFFFFF" opacity={0.4} />
      </G>
    );
    const pine = (x: number, base: number, r: number, snow: boolean) => {
      const c = snow ? '#7FB89A' : '#3E9B62';
      const dark = snow ? '#5E9C7E' : '#2F8350';
      // 두 층 삼각 (아래층이 넓어요) · 오른쪽 반은 그늘
      const tiers = [
        { top: base - r * 1.9, bot: base - r * 0.45, half: r },
        { top: base - r * 2.75, bot: base - r * 1.35, half: r * 0.74 },
      ];
      return (
        <G key={`p${x}`}>
          {shadow(x, base, r * 0.9)}
          <Rect x={x - s(2.2)} y={base - r * 0.6} width={s(4.4)} height={r * 0.6} fill="#B9773F" stroke={INK} strokeWidth={1.6} />
          {tiers.map((t, j) => (
            <G key={j}>
              <Path d={`M${x - t.half} ${t.bot} L${x} ${t.top} L${x + t.half} ${t.bot} Q${x} ${t.bot + r * 0.18} ${x - t.half} ${t.bot} Z`} fill={c} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
              <Path d={`M${x} ${t.top + 1.5} L${x + t.half - 1.5} ${t.bot - 0.5} Q${x + t.half * 0.5} ${t.bot + r * 0.1} ${x} ${t.bot + r * 0.08} Z`} fill={dark} opacity={0.55} />
              {snow ? <Path d={`M${x - t.half * 0.45} ${t.top + (t.bot - t.top) * 0.45} L${x} ${t.top} L${x + t.half * 0.45} ${t.top + (t.bot - t.top) * 0.45} Q${x + t.half * 0.2} ${t.top + (t.bot - t.top) * 0.36} ${x} ${t.top + (t.bot - t.top) * 0.5} Q${x - t.half * 0.2} ${t.top + (t.bot - t.top) * 0.36} ${x - t.half * 0.45} ${t.top + (t.bot - t.top) * 0.45} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={1.3} strokeLinejoin="round" /> : null}
            </G>
          ))}
        </G>
      );
    };
    const cactus = (x: number, base: number, r: number, flower: boolean) => {
      const bw = r * 0.62;
      const arm = (dir: -1 | 1, y0: number, up: number) => {
        const d = `M${x + (dir * bw) / 2} ${y0} h${dir * r * 0.45} q${dir * r * 0.18} 0 ${dir * r * 0.18} ${-r * 0.18} v${-up}`;
        return (
          <G key={dir}>
            <Path d={d} fill="none" stroke={INK} strokeWidth={r * 0.42 + 4} strokeLinecap="round" strokeLinejoin="round" />
            <Path d={d} fill="none" stroke="#5CBF8A" strokeWidth={r * 0.42} strokeLinecap="round" strokeLinejoin="round" />
          </G>
        );
      };
      return (
        <G key={`c${x}`}>
          {shadow(x, base, r * 0.9)}
          {arm(-1, base - r * 1.1, r * 0.55)}
          {arm(1, base - r * 1.5, r * 0.45)}
          <Rect x={x - bw / 2} y={base - r * 2.3} width={bw} height={r * 2.3} rx={bw / 2} fill="#5CBF8A" stroke={INK} strokeWidth={2} />
          <Rect x={x + bw * 0.08} y={base - r * 2.2} width={bw * 0.36} height={r * 2.15} rx={bw * 0.18} fill="#47A874" opacity={0.7} />
          <Path d={`M${x - bw * 0.15} ${base - r * 2} V${base - r * 0.3}`} stroke="#FFFFFF" strokeWidth={s(1.2)} strokeLinecap="round" opacity={0.5} />
          {flower ? <Circle cx={x} cy={base - r * 2.32} r={s(2.6)} fill="#F28CB1" stroke={INK} strokeWidth={1.2} /> : null}
        </G>
      );
    };
    const lolly = (x: number, base: number, r: number, c: string) => (
      <G key={`l${x}`}>
        {shadow(x, base, r * 0.7)}
        <Line x1={x} y1={base} x2={x} y2={base - r * 2.4} stroke={INK} strokeWidth={3 * k + 3} strokeLinecap="round" />
        <Line x1={x} y1={base} x2={x} y2={base - r * 2.4} stroke={Colors.cream} strokeWidth={3 * k} strokeLinecap="round" />
        <Circle cx={x} cy={base - r * 2.6} r={r} fill={c} stroke={INK} strokeWidth={2} />
        <Path d={`M${x - r * 0.5} ${base - r * 2.6} a${r * 0.5} ${r * 0.5} 0 1 1 ${r * 0.5} ${r * 0.5} a${r * 0.25} ${r * 0.25} 0 0 1 ${-r * 0.25} ${-r * 0.25}`} fill="none" stroke="#FFFFFF" strokeWidth={2 * k} strokeLinecap="round" />
        <Circle cx={x - r * 0.45} cy={base - r * 3.05} r={r * 0.2} fill="#FFFFFF" opacity={0.55} />
      </G>
    );
    const bush = (x: number, base: number, r: number) => (
      <G key={`b${x}`}>
        {shadow(x, base, r * 1.4)}
        <Path d={`M${x - r * 1.4} ${base} a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 0.9} ${-r * 0.7} a${r * 0.8} ${r * 0.8} 0 0 1 ${r * 1.2} ${-r * 0.1} a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 0.6} ${r * 0.8} Z`} fill={z.bush} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Circle cx={x - r * 0.55} cy={base - r * 0.55} r={r * 0.16} fill="#FFFFFF" opacity={0.45} />
      </G>
    );
    const gumdrop = (x: number, base: number, r: number, c: string) => (
      <G key={`g${x}`}>
        {shadow(x, base, r * 1.1)}
        <Path d={`M${x - r} ${base} Q${x - r} ${base - r * 1.5} ${x} ${base - r * 1.5} Q${x + r} ${base - r * 1.5} ${x + r} ${base} Z`} fill={c} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        {[-0.45, 0.1, 0.5].map((f, j) => (
          <Circle key={j} cx={x + r * f} cy={base - r * (0.5 + 0.35 * (j % 2))} r={s(1.2)} fill="#FFFFFF" opacity={0.8} />
        ))}
      </G>
    );
    const midProp = (x: number, r: number, j: number) => {
      const base = Y(midHillY(x)) + s(2);
      if (leg === 1) return pine(X(x), base, r, false);
      if (leg === 2) return cactus(X(x), base, r, j % 2 === 0);
      if (leg === 3) return pine(X(x), base, r, true);
      if (leg === 4) return lolly(X(x), base, r, ['#FFE200', '#8FA6DC', '#5CBF8A'][j % 3]);
      return tree(X(x), base, r);
    };
    const midSmall = (x: number, r: number, j: number) => {
      const base = Y(midHillY(x)) + s(3);
      if (leg === 1 || leg === 3) return pine(X(x), base, r * 0.85, leg === 3);
      if (leg === 2) return <G key={`r${x}`}>{rock(X(x), base, r * 0.9)}</G>;
      if (leg === 4) return gumdrop(X(x), base, r * 0.8, CANDY[j % CANDY.length]);
      return bush(X(x), base, r);
    };

    // ── 앞 땅 무늬 ──
    const rock = (x: number, y: number, r: number) => (
        <G>
          <Path d={`M${x - r} ${y} Q${x - r * 0.95} ${y - r * 0.8} ${x - r * 0.2} ${y - r * 0.85} Q${x + r * 0.6} ${y - r * 0.9} ${x + r} ${y} Z`} fill={leg === 3 ? '#C9D3E6' : '#CFC6D9'} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
          <Path d={`M${x + r * 0.1} ${y - r * 0.8} Q${x + r * 0.7} ${y - r * 0.7} ${x + r * 0.92} ${y - r * 0.05} L${x + r * 0.2} ${y - r * 0.05} Z`} fill={INK} opacity={0.12} />
          <Circle cx={x - r * 0.45} cy={y - r * 0.5} r={r * 0.16} fill="#FFFFFF" opacity={0.6} />
        </G>
    );
    const tuft = (x: number, y: number, sc: number, c: string) => (
      <Path d={`M${x - s(4) * sc} ${y} l${s(2) * sc} ${-s(5) * sc} l${s(2) * sc} ${s(5) * sc} l${s(2) * sc} ${-s(6.5) * sc} l${s(2) * sc} ${s(6.5) * sc}`} fill="none" stroke={c} strokeWidth={s(1.6)} strokeLinecap="round" strokeLinejoin="round" />
    );
    const flower = (x: number, y: number, sc: number, c: string) => {
      const r = s(2.1) * sc;
      return (
        <G>
          <Path d={`M${x} ${y} V${y - s(5) * sc}`} stroke="#4C9E68" strokeWidth={s(1.3)} strokeLinecap="round" />
          {[0, 72, 144, 216, 288].map((deg) => (
            <Circle key={deg} cx={x + Math.cos((deg * Math.PI) / 180) * r * 1.1} cy={y - s(6) * sc + Math.sin((deg * Math.PI) / 180) * r * 1.1} r={r} fill={c} stroke={INK} strokeWidth={0.9} />
          ))}
          <Circle cx={x} cy={y - s(6) * sc} r={r * 0.8} fill={Colors.yellow} stroke={INK} strokeWidth={0.9} />
        </G>
      );
    };
    const mushroom = (x: number, y: number, sc: number) => {
      const r = s(5) * sc;
      return (
        <G>
          <Rect x={x - r * 0.3} y={y - r * 1.1} width={r * 0.6} height={r * 1.1} rx={r * 0.2} fill={Colors.cream} stroke={INK} strokeWidth={1.2} />
          <Path d={`M${x - r} ${y - r * 0.9} Q${x - r} ${y - r * 1.9} ${x} ${y - r * 1.9} Q${x + r} ${y - r * 1.9} ${x + r} ${y - r * 0.9} Z`} fill="#FF7A59" stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
          <Circle cx={x - r * 0.4} cy={y - r * 1.35} r={r * 0.18} fill="#FFFFFF" />
          <Circle cx={x + r * 0.35} cy={y - r * 1.55} r={r * 0.14} fill="#FFFFFF" />
        </G>
      );
    };
    const ripple = (x: number, y: number, sc: number) => (
      <Path d={`M${x - s(16) * sc} ${y} q${s(8) * sc} ${-s(4) * sc} ${s(16) * sc} 0 t${s(16) * sc} 0`} fill="none" stroke="#D39B58" strokeWidth={s(1.8)} strokeLinecap="round" opacity={0.45} />
    );
    const drift = (x: number, y: number, sc: number) => {
      const r = s(14) * sc;
      return (
        <G>
          <Path d={`M${x - r} ${y} Q${x - r * 0.6} ${y - r * 0.55} ${x} ${y - r * 0.5} Q${x + r * 0.7} ${y - r * 0.45} ${x + r} ${y} Z`} fill="#FFFFFF" stroke="#AFC0DE" strokeWidth={1.4} strokeLinejoin="round" />
          <Path d={`M${x - r * 0.1} ${y - r * 0.1} Q${x + r * 0.5} ${y - r * 0.2} ${x + r * 0.9} ${y - r * 0.02}`} fill="none" stroke="#C7D5EE" strokeWidth={s(2)} strokeLinecap="round" />
        </G>
      );
    };
    const sparkle = (x: number, y: number, sc: number, c: string) => {
      const r = s(3.2) * sc;
      return <Path d={`M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`} fill={c} />;
    };
    const sprinkle = (x: number, y: number, sc: number, c: string, ang: number) => (
      <Line x1={x - s(2.6) * sc * Math.cos(ang)} y1={y - s(2.6) * sc * Math.sin(ang)} x2={x + s(2.6) * sc * Math.cos(ang)} y2={y + s(2.6) * sc * Math.sin(ang)} stroke={c} strokeWidth={s(2.2) * sc} strokeLinecap="round" />
    );

    // 앞 땅에 흩뿌리기: 아래(가까이)일수록 조금 크게 · 맨 위 띠(레일 기둥 발치)는 비워요
    const r = rng(41 + leg * 7);
    const y0 = groundY + s(16);
    const span = Math.max(s(60), Math.min(h - y0 - s(6), s(300)));
    const cols = 8;
    const rows = 7;
    const bits: ReactNode[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = ((col + 0.15 + r() * 0.7 + (row % 2) * 0.5) / cols) * w;
        const y = y0 + ((row + 0.2 + r() * 0.6) / rows) * span;
        const sc = 1.05 + 0.6 * ((y - y0) / span);
        const roll = r();
        const key = `${row}-${col}`;
        let el: ReactNode = null;
        if (leg === 0) el = roll < 0.3 ? flower(x, y, sc, BLOOM[Math.floor(r() * BLOOM.length)]) : roll < 0.4 ? rock(x, y, s(5) * sc) : tuft(x, y, sc, z.tuft);
        else if (leg === 1) el = roll < 0.14 ? mushroom(x, y, sc) : roll < 0.3 ? rock(x, y, s(6) * sc) : roll < 0.4 ? flower(x, y, sc, '#FFFFFF') : tuft(x, y, sc, z.tuft);
        else if (leg === 2) el = roll < 0.6 ? ripple(x, y, sc) : roll < 0.78 ? rock(x, y, s(5.5) * sc) : tuft(x, y, sc * 0.8, '#9CCB8A');
        else if (leg === 3) el = roll < 0.45 ? drift(x, y, sc) : roll < 0.75 ? sparkle(x, y - s(4), sc, '#A9C6F0') : rock(x, y, s(5) * sc);
        else el = roll < 0.7 ? sprinkle(x, y, sc, CANDY[Math.floor(r() * CANDY.length)], r() * Math.PI) : roll < 0.85 ? gumdrop(x, y, s(6) * sc, CANDY[Math.floor(r() * CANDY.length)]) : sparkle(x, y - s(3), sc, '#FFFFFF');
        bits.push(<G key={key}>{el}</G>);
      }
    }

    // ── 먼 산등성이 (구간마다 모양이 달라요) ──
    const P = (x: number, y: number) => `${X(x)} ${Y(y)}`;
    const ridgeD =
      leg === 1 || leg === 3
        ? `M-4 ${Y(206)} L${P(26, 176)} L${P(58, 196)} L${P(98, 164)} L${P(140, 194)} L${P(186, 172)} L${P(222, 198)} L${P(268, 162)} L${P(310, 190)} L${P(344, 170)} L${w + 4} ${Y(194)} V${h + 4} H-4 Z`
        : leg === 2
          ? `M-4 ${Y(210)} L${P(20, 210)} L${P(30, 182)} L${P(86, 182)} L${P(96, 206)} L${P(198, 206)} L${P(210, 172)} L${P(252, 172)} L${P(264, 202)} L${P(298, 202)} L${P(306, 188)} L${P(340, 188)} L${P(350, 206)} L${w + 4} ${Y(206)} V${h + 4} H-4 Z`
          : `M-4 ${Y(212)} C${P(40, 186)} ${P(90, 184)} ${P(130, 200)} C${P(170, 180)} ${P(236, 174)} ${P(290, 196)} C${P(320, 182)} ${P(350, 180)} ${w + 4} ${Y(190)} V${h + 4} H-4 Z`;
    const peaks: Pt2[] = [[26, 176], [98, 164], [186, 172], [268, 162], [344, 170]];
    const ferris = (cx: number, cy: number, rr: number) => {
      const R = s(rr);
      return (
        <G key="ferris">
          <Path d={`M${X(cx) - R * 0.55} ${Y(cy) + R * 1.3} L${X(cx)} ${Y(cy)} L${X(cx) + R * 0.55} ${Y(cy) + R * 1.3}`} fill="none" stroke={z.ridgeLine} strokeWidth={s(2)} strokeLinejoin="round" />
          <Circle cx={X(cx)} cy={Y(cy)} r={R} fill="none" stroke={z.ridgeLine} strokeWidth={s(1.8)} />
          <Circle cx={X(cx)} cy={Y(cy)} r={R * 0.25} fill={z.ridgeLine} />
          {Array.from({ length: 8 }, (_, j) => {
            const a = (j / 8) * Math.PI * 2;
            return (
              <G key={j}>
                <Line x1={X(cx)} y1={Y(cy)} x2={X(cx) + Math.cos(a) * R} y2={Y(cy) + Math.sin(a) * R} stroke={z.ridgeLine} strokeWidth={s(0.9)} />
                <Rect x={X(cx) + Math.cos(a) * R - s(2.6)} y={Y(cy) + Math.sin(a) * R} width={s(5.2)} height={s(4.4)} rx={s(1.2)} fill={z.ridgeLine} />
              </G>
            );
          })}
        </G>
      );
    };
    const tent = (cx: number, base: number, tw: number, key: string) => {
      const x = X(cx);
      const b = Y(base);
      const W = s(tw);
      return (
        <G key={key}>
          <Rect x={x - W * 0.42} y={b - W * 0.42} width={W * 0.84} height={W * 0.42} fill={z.ridge} stroke={z.ridgeLine} strokeWidth={1.3} />
          <Path d={`M${x - W / 2} ${b - W * 0.4} Q${x - W * 0.2} ${b - W * 0.6} ${x} ${b - W * 0.95} Q${x + W * 0.2} ${b - W * 0.6} ${x + W / 2} ${b - W * 0.4} Z`} fill={z.ridgeLine} opacity={0.75} />
          {[-0.25, 0.25].map((f) => (
            <Path key={f} d={`M${x} ${b - W * 0.95} L${x + W * f * 1.4} ${b - W * 0.42}`} stroke={z.ridge} strokeWidth={s(2)} />
          ))}
          <Path d={`M${x} ${b - W * 0.95} V${b - W * 1.15} l${s(5)} ${s(2)} l${-s(5)} ${s(2)}`} fill={z.ridgeLine} stroke={z.ridgeLine} strokeWidth={1} />
        </G>
      );
    };
    const castle = (cx: number, base: number) => {
      const x = X(cx);
      const b = Y(base);
      const tower = (dx: number, tw: number, th: number) => (
        <G key={dx}>
          <Rect x={x + s(dx) - s(tw) / 2} y={b - s(th)} width={s(tw)} height={s(th)} fill={z.ridge} stroke={z.ridgeLine} strokeWidth={1.3} />
          <Path d={`M${x + s(dx) - s(tw) / 2 - s(2)} ${b - s(th)} L${x + s(dx)} ${b - s(th) - s(tw) * 1.2} L${x + s(dx) + s(tw) / 2 + s(2)} ${b - s(th)} Z`} fill={z.ridgeLine} opacity={0.8} />
        </G>
      );
      return (
        <G key="castle">
          <Rect x={x - s(18)} y={b - s(16)} width={s(36)} height={s(16)} fill={z.ridge} stroke={z.ridgeLine} strokeWidth={1.3} />
          {tower(-18, 9, 26)}
          {tower(0, 11, 34)}
          {tower(18, 9, 24)}
        </G>
      );
    };
    const skyline =
      leg === 0 ? (
        <>
          {ferris(50, 166, 22)}
          {tent(206, 206, 30, 'tentA')}
          {tent(330, 196, 22, 'tentB')}
        </>
      ) : leg === 4 ? (
        <>
          {ferris(50, 166, 22)}
          {castle(210, 206)}
        </>
      ) : leg === 2 ? (
        <>
          {[
            [30, 86, 194],
            [210, 252, 188],
            [306, 340, 198],
          ].map(([a, b, y]) => (
            <Path key={a} d={`M${X(a) + s(2)} ${Y(y)} H${X(b) - s(2)}`} stroke={z.ridgeLine} strokeWidth={s(1.6)} opacity={0.7} />
          ))}
        </>
      ) : (
        <>
          {peaks.map(([px, py]) => (
            <Path key={px} d={`M${X(px - 9)} ${Y(py + 10)} L${X(px)} ${Y(py)} L${X(px + 9)} ${Y(py + 10)} L${X(px + 4)} ${Y(py + 7)} L${X(px)} ${Y(py + 11)} L${X(px - 4)} ${Y(py + 7)} Z`} fill="#FFFFFF" stroke={z.ridgeLine} strokeWidth={1.1} strokeLinejoin="round" opacity={leg === 3 ? 1 : 0.85} />
          ))}
        </>
      );

    const midTop = `M-4 ${Y(250)} C${X(40)} ${Y(206)} ${X(120)} ${Y(214)} ${X(176)} ${Y(246)} C${X(230)} ${Y(206)} ${X(320)} ${Y(198)} ${w + 4} ${Y(236)}`;
    const nearTop = `M-4 ${groundY} C${w * 0.3} ${groundY - 10 * k} ${w * 0.7} ${groundY - 10 * k} ${w + 4} ${groundY}`;
    /** 가운데 언덕 소품: [x, 크기, 작은 것(덤불 · 돌 · 젤리)인지] */
    const mids: [number, number, boolean][] = [
      [26, 11, false],
      [64, 8, true],
      [100, 7, true],
      [150, 9, false],
      [204, 10, false],
      [244, 7.5, true],
      [278, 8, false],
      [316, 8, true],
      [350, 12, false],
    ];
    return (
      <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="cstHaze" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.7" stopColor="#FFFFFF" stopOpacity={0.42} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.3} />
          </LinearGradient>
          <LinearGradient id="cstMid" gradientUnits="userSpaceOnUse" x1="0" y1={Y(198)} x2="0" y2={groundY}>
            <Stop offset="0" stopColor={z.farHi} />
            <Stop offset="1" stopColor={z.far} />
          </LinearGradient>
          <LinearGradient id="cstNear" gradientUnits="userSpaceOnUse" x1="0" y1={groundY} x2="0" y2={groundY + s(260)}>
            <Stop offset="0" stopColor={z.near} />
            <Stop offset="1" stopColor={z.nearLo} />
          </LinearGradient>
        </Defs>
        {/* 먼 산등성이 + 놀이공원 실루엣 (옅은 안개빛 · 윤곽 얇게) */}
        <Path d={ridgeD} fill={z.ridge} stroke={z.ridgeLine} strokeWidth={1.4} strokeLinejoin="round" />
        {skyline}
        <Rect x={0} y={Y(140)} width={w} height={Y(250) - Y(140)} fill="url(#cstHaze)" />

        {/* 가운데 언덕: 위가 밝은 그러데이션 + 윗선 안쪽 밝은 띠 */}
        <Path d={`${midTop} V${h + 4} H-4 Z`} fill="url(#cstMid)" stroke={INK} strokeWidth={LINE} />
        <Path d={midTop} fill="none" stroke="#FFFFFF" strokeWidth={s(3)} opacity={0.35} transform={`translate(0 ${s(3.5)})`} />
        {mids.map(([x, rr, small], j) => (small ? midSmall(x, s(rr), j) : midProp(x, s(rr), j)))}

        {/* 앞 땅: 그러데이션 · 윗선 안쪽 밝은 띠 · 레일 아래 그림자 · 땅 무늬 */}
        <Path d={`${nearTop} V${h + 4} H-4 Z`} fill="url(#cstNear)" stroke={INK} strokeWidth={LINE} />
        <Path d={nearTop} fill="none" stroke="#FFFFFF" strokeWidth={s(3)} opacity={0.4} transform={`translate(0 ${s(4)})`} />
        <Ellipse cx={X(128)} cy={groundY + s(3)} rx={s(92)} ry={s(5)} fill={INK} opacity={0.08} />
        <Ellipse cx={X(296)} cy={groundY + s(2)} rx={s(70)} ry={s(4)} fill={INK} opacity={0.08} />
        {bits}
        {leg === 4 ? (
          <G>
            {/* 결승 문: 기둥 둘 + 체크무늬 현수막 */}
            {[X(276), X(344)].map((x) => (
              <G key={x}>
                <Ellipse cx={x} cy={groundY + s(1)} rx={s(8)} ry={s(2.4)} fill={INK} opacity={0.15} />
                <Rect x={x - 3 * k} y={Y(250)} width={6 * k} height={groundY - Y(250)} fill={Colors.cream} stroke={INK} strokeWidth={2} />
                <Rect x={x + 0.6 * k} y={Y(250) + 1} width={1.8 * k} height={groundY - Y(250) - 2} fill="#E8DCC0" />
              </G>
            ))}
            <Rect x={X(270)} y={Y(240)} width={X(350) - X(270)} height={14 * k} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
            {Array.from({ length: 8 }, (_, j) => (
              <Rect key={j} x={X(270) + ((X(350) - X(270)) / 8) * j} y={Y(240) + (j % 2 ? 7 * k : 0)} width={(X(350) - X(270)) / 8} height={7 * k} fill={INK} />
            ))}
          </G>
        ) : null}
      </Svg>
    );
  }, [w, h, groundY, k, X, Y, leg]);
});

/** 레일: 받침 기둥(두 톤 · 받침돌) · 층층이 엇갈린 버팀대 · 침목 · 테두리 있는 두꺼운 레일(아랫면 그늘 + 반짝 줄) */
const Rails = memo(function Rails({ track, w, h, groundY, k, X, posts: at, chain }: { track: ReturnType<typeof buildTrack>; w: number; h: number; groundY: number; k: number; X: (x: number) => number; posts: { xs: number[]; until: number }; chain?: boolean }) {
  return useMemo(() => {
    // 언덕 아래 기둥: 그 x 에서 레일 높이를 찾아 땅까지
    const nearest = (x: number) => {
      let best = 0;
      track.x.forEach((tx, i) => {
        if (tx < X(at.until) && Math.abs(tx - x) < Math.abs(track.x[best] - x)) best = i;
      });
      return best;
    };
    const posts = at.xs.map((x) => ({ x: X(x), y: track.y[nearest(X(x))] + 5 * k }));
    // 체인 오르막: 곧은 오르막 구간 (가장 가파른 곳 둘레)에만 노란 톱니 줄
    let chainD = '';
    if (chain) {
      const i0 = nearest(X(86));
      const i1 = nearest(X(146));
      chainD = `M${track.x[i0]} ${track.y[i0]} L${track.x[i1]} ${track.y[i1]}`;
    }
    // 기둥 사이: 40 단위마다 가로 버팀대 + 칸마다 X 자
    let braces = '';
    for (let i = 0; i < posts.length - 1; i++) {
      const a = posts[i];
      const b = posts[i + 1];
      const top = Math.max(a.y, b.y) + 4 * k;
      const levels = Math.max(1, Math.round((groundY - top) / (40 * k)));
      const step = (groundY - top) / levels;
      for (let l = 0; l < levels; l++) {
        const y1 = top + step * l;
        const y2 = y1 + step;
        braces += `M${a.x} ${y1} L${b.x} ${y2} M${b.x} ${y1} L${a.x} ${y2} `;
        if (l > 0) braces += `M${a.x} ${y1} L${b.x} ${y1} `;
      }
    }
    const shade = `translate(0 ${1.2 * k})`;
    const lift = `translate(0 ${-0.9 * k})`;
    return (
      <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path d={braces} stroke={INK} strokeWidth={1.5} opacity={0.42} />
        {posts.map((p) => (
          <G key={p.x}>
            <Line x1={p.x} y1={p.y} x2={p.x} y2={groundY + 1} stroke={INK} strokeWidth={6 * k} />
            <Line x1={p.x} y1={p.y} x2={p.x} y2={groundY + 1} stroke={Colors.cream} strokeWidth={3 * k} />
            <Line x1={p.x + 0.8 * k} y1={p.y + 2} x2={p.x + 0.8 * k} y2={groundY} stroke="#DCCDAA" strokeWidth={1.2 * k} />
            {/* 받침돌 */}
            <Rect x={p.x - 5 * k} y={groundY - 3 * k} width={10 * k} height={6 * k} rx={1.5 * k} fill="#D9D2E4" stroke={INK} strokeWidth={1.6} />
          </G>
        ))}
        <Path d={track.d} fill="none" stroke={INK} strokeWidth={15 * k} strokeDasharray={`${2.5 * k} ${9 * k}`} opacity={0.55} />
        <Path d={track.d} fill="none" stroke={INK} strokeWidth={10.5 * k} strokeLinecap="round" strokeLinejoin="round" />
        <Path d={track.d} fill="none" stroke="#D9573A" strokeWidth={6 * k} strokeLinecap="round" strokeLinejoin="round" />
        <Path d={track.d} fill="none" stroke="#FF7A59" strokeWidth={3.8 * k} strokeLinecap="round" strokeLinejoin="round" transform={lift} />
        <Path d={track.d} fill="none" stroke="#FFFFFF" strokeWidth={1.4 * k} strokeLinecap="round" opacity={0.6} transform={`translate(0 ${-1.6 * k})`} />
        <Path d={track.d} fill="none" stroke={INK} strokeWidth={0.8} opacity={0.15} transform={shade} />
        {chainD ? <Path d={chainD} fill="none" stroke={Colors.yellow} strokeWidth={2.6 * k} strokeDasharray={`${3 * k} ${3 * k}`} strokeLinecap="butt" /> : null}
      </Svg>
    );
  }, [track, w, h, groundY, k, X, at, chain]);
});

/**
 * 출발 승강장 (구역 완료에서만): 나무 마루 · 기둥 둘 · 줄무늬 차양 · 꼭대기 깃발 · 신호등.
 * go: 신호등 (false 빨강 = 출발 기다려요 · true 초록 = 출발했어요). 깃발은 바람에 살랑.
 */
const Station = memo(function Station({ t, w, h, groundY, k, X, Y, go }: { t: SharedValue<number>; w: number; h: number; groundY: number; k: number; X: (x: number) => number; Y: (y: number) => number; go: boolean }) {
  const art = useMemo(() => {
    const s = (n: number) => n * k;
    const left = X(-4);
    const right = X(92);
    const roofY = Y(162);
    const roofB = Y(178);
    const deckY = Y(305);
    const stripes = 8;
    const bx = (i: number) => left - s(4) + ((right - left + s(8)) * i) / stripes;
    const tx = (i: number) => left + s(6) + ((right - left - s(12)) * i) / stripes;
    const sw = (right - left + s(8)) / stripes;
    const scallops = Array.from({ length: stripes }, (_, i) => `M${bx(i)} ${roofB} q${sw / 2} ${s(9)} ${sw} 0`).join(' ');
    const lamp = { x: X(74), y: Y(130) };
    return (
      <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
        {/* 마루 (레일 아래 · 땅 위) */}
        <Rect x={X(-20)} y={deckY} width={X(80) - X(-20)} height={groundY - deckY + s(2)} fill="#E7C49A" stroke={INK} strokeWidth={2} />
        {[0, 1, 2, 3].map((i) => (
          <Line key={i} x1={X(-20) + ((X(80) - X(-20)) / 4) * i} y1={deckY + s(2)} x2={X(-20) + ((X(80) - X(-20)) / 4) * i} y2={groundY} stroke={INK} strokeWidth={1.2} opacity={0.35} />
        ))}
        {/* 기둥 */}
        {[X(6), X(80)].map((x) => (
          <G key={x}>
            <Rect x={x - s(3)} y={roofB} width={s(6)} height={deckY - roofB} fill={Colors.cream} stroke={INK} strokeWidth={2} />
            <Rect x={x + s(0.6)} y={roofB + 2} width={s(1.6)} height={deckY - roofB - 4} fill="#DCCDAA" />
          </G>
        ))}
        {/* 신호등 (지붕 오른쪽 위 · 짧은 기둥) */}
        <Line x1={lamp.x} y1={lamp.y + s(20)} x2={lamp.x} y2={roofY + 1} stroke={INK} strokeWidth={s(3)} strokeLinecap="round" />
        <Rect x={lamp.x - s(7)} y={lamp.y} width={s(14)} height={s(26)} rx={s(4)} fill="#3A3450" stroke={INK} strokeWidth={2} />
        {go ? null : <Circle cx={lamp.x} cy={lamp.y + s(7.5)} r={s(8)} fill={STATION_RED} opacity={0.3} />}
        {go ? <Circle cx={lamp.x} cy={lamp.y + s(18.5)} r={s(8)} fill={STATION_GREEN} opacity={0.3} /> : null}
        <Circle cx={lamp.x} cy={lamp.y + s(7.5)} r={s(4)} fill={go ? '#7A5560' : STATION_RED} stroke={INK} strokeWidth={1.2} />
        <Circle cx={lamp.x} cy={lamp.y + s(18.5)} r={s(4)} fill={go ? STATION_GREEN : '#4E6B5C'} stroke={INK} strokeWidth={1.2} />
        {/* 깃대 */}
        <Line x1={X(30)} y1={roofY} x2={X(30)} y2={Y(118)} stroke={INK} strokeWidth={s(2.6)} strokeLinecap="round" />
        <Circle cx={X(30)} cy={Y(117)} r={s(2.8)} fill={Colors.yellow} stroke={INK} strokeWidth={1.2} />
        {/* 줄무늬 차양: 지붕 띠 + 아래 물결 */}
        <Path d={`M${left - s(4)} ${roofB} L${left + s(6)} ${roofY} L${right - s(6)} ${roofY} L${right + s(4)} ${roofB} Z`} fill={Colors.cream} stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        {Array.from({ length: stripes }, (_, i) =>
          i % 2 ? null : <Path key={i} d={`M${bx(i)} ${roofB} L${tx(i)} ${roofY} L${tx(i + 1)} ${roofY} L${bx(i + 1)} ${roofB} Z`} fill="#FF7A59" />,
        )}
        <Path d={scallops} fill="#FF7A59" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d={`M${left - s(4)} ${roofB} L${left + s(6)} ${roofY} L${right - s(6)} ${roofY} L${right + s(4)} ${roofB} Z`} fill="none" stroke={INK} strokeWidth={LINE} strokeLinejoin="round" />
        <Line x1={left + s(8)} y1={roofY + s(3)} x2={right - s(8)} y2={roofY + s(3)} stroke="#FFFFFF" strokeWidth={s(1.6)} strokeLinecap="round" opacity={0.6} />
      </Svg>
    );
  }, [w, h, groundY, k, X, Y, go]);
  // 깃발: 깃대 끝에 붙어 살랑 (왼쪽 끝 기준으로 위아래로 조금 접혀요)
  const fw = 30 * k;
  const fh = 20 * k;
  const flag = useAnimatedStyle(() => ({ transform: [{ scaleY: 1 - 0.12 * Math.sin(t.get() * Math.PI * 2) }, { skewY: `${Math.sin(t.get() * Math.PI * 2 + 1) * 6}deg` }] }));
  return (
    <>
      {art}
      <Layer style={[at(X(30), Y(120), fw + 4, fh + 4), styles.leftOrigin, flag]}>
        <Svg width={fw + 4} height={fh + 4} viewBox={`-2 -2 ${fw + 4} ${fh + 4}`}>
          <Path d={`M0 0 Q${fw * 0.5} ${fh * 0.15} ${fw} ${fh * 0.5} Q${fw * 0.5} ${fh * 0.85} 0 ${fh} Z`} fill={go ? STATION_GREEN : Colors.yellow} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        </Svg>
      </Layer>
    </>
  );
});

/**
 * 코스터 차: 길 위 점에 바퀴 밑을 대고 진행 방향으로 기울어요 (고리에선 거꾸로 돌아요).
 * 등받이 → 팔로로 → 차 앞판(통 · 줄무늬 · 바퀴) 순서로 그려 팔로로가 차 안에 앉아 있어요.
 * 팔로로는 꺾이는 반대쪽으로 몸이 쏠리고, 언덕 꼭대기를 넘을 땐 엉덩이가 살짝 떠요 (붕 뜨는 느낌).
 * j: 앞에서 몇 번째 칸 (0 = 맨 앞) — 맨 앞 칸에서 j × gap 만큼 길 따라 뒤에 있어요.
 */
const Car = memo(function Car({ t, j, gap, train, track, k, hero, body, prog, stop, dash, lap }: { t: SharedValue<number>; j: number; gap: number; train: { dist: number[]; endSpeed: number; extra: number }; track: ReturnType<typeof buildTrack>; k: number; hero: HeroKey; body: string; prog?: SceneProgress; stop: { from: number; to: number } | null; dash?: SharedValue<number>; lap?: SharedValue<number> }) {
  const cs = CAR_SCALE * k;
  const cw = 66 * cs;
  const ch = 58 * cs;
  const xs = track.x;
  const ys = track.y;
  const as = track.a;
  const { dist, endSpeed, extra } = train;
  const back = j * gap;
  const from = stop?.from ?? 0;
  const to = stop?.to ?? -1;
  // 꼭대기에서 출발: 끝까지(화면 밖) 점점 빨라지며 (가속)
  const endD = dist[dist.length - 1] + back + 40 * k;
  // 출발 전 뒤로 살짝 (길 처음보다 더 뒤로는 안 가요)
  const windup = Math.min(WINDUP_PX * k, from);
  const stopAt = (tv: number, dv: number) => {
    'worklet';
    // 앞으로 가는 건 조금 늦게 시작 · 그 사이 뒤로 물러났다 돌아와요 (사인 반 바퀴)
    const u = Math.max(0, (tv - WINDUP * 0.45) / (1 - WINDUP * 0.45));
    const wind = tv < WINDUP ? Math.sin((Math.PI * tv) / WINDUP) * windup : 0;
    return from + (to - from) * (1 - (1 - u) ** 3) - wind + (endD - to) * dv * dv - back;
  };
  // 길 위 자리: 다시 돌아온 한 바퀴(lap) → 구역 완료 멈춤 · 출발(stop · dash) → 계속 도는 장면
  const posOf = () => {
    'worklet';
    if (lap && lap.get() > 0) return carParam(lap.get() * RIDE, dist, endSpeed, extra, back);
    return to < 0 ? carParam(t.get(), dist, endSpeed, extra, back) : paramAt(dist, stopAt(t.get(), dash ? dash.get() : 0));
  };
  const a = useAnimatedStyle(() => {
    const p = posOf();
    const q = trackAt(xs, ys, as, Math.max(0, p));
    return {
      opacity: (to < 0 && t.get() > RIDE) || p < 0 || (lap != null && lap.get() >= 1) ? 0 : 1,
      transform: [{ translateX: q.x - cw / 2 }, { translateY: q.y - ch }, { rotate: `${q.a}rad` }, { translateY: -4 * k }],
    };
  });
  // 신나게 타요: 칸마다 박자를 엇갈려 통통 뛰고 · 좌우로 몸을 흔들어요 (멈춰 있을 때도)
  const cheer = useClock(1400);
  const riderA = useAnimatedStyle(() => {
    const p = Math.max(0, posOf());
    const turn = (turnAt(as, p) * 180) / Math.PI;
    const lean = Math.max(-14, Math.min(14, -turn * 0.9));
    // 꼭대기 넘을 때(아래로 꺾일 때) 붕 · 골짜기에선 꾹 눌려요
    const air = Math.max(-1, Math.min(1, turn / 8));
    const c = (cheer.get() + j * 0.37) * Math.PI * 2;
    const hopUp = Math.abs(Math.sin(c * 2));
    const sway = Math.sin(c) * 9;
    return {
      transform: [
        { translateY: -3.5 * k * Math.max(0, air) - 7 * k * hopUp },
        { rotate: `${lean + sway}deg` },
        { scaleX: 1 + 0.06 * (1 - hopUp) },
        { scaleY: 1 - 0.06 * Math.max(0, -air) - 0.07 * (1 - hopUp) },
      ],
    };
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
});

/** 길 따라 잰 거리 d → 길 위 자리 (0 ~ 1 · 길 밖이면 −1) */
function paramAt(dist: number[], d: number) {
  'worklet';
  const n = dist.length - 1;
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
  return paramAt(dist, leadD - back);
}

/** 처음 한 번 색종이 팡 (가운데 아래에서 위로 터져 떨어져요) */
const Confetti = memo(function Confetti({ t, x, y, k, n = 26 }: { t: SharedValue<number>; x: number; y: number; k: number; /** 조각 수 */ n?: number }) {
  const bits = useMemo(() => {
    const r = rng(19);
    return Array.from({ length: n }, () => {
      const dot = r() < 0.3;
      return { vx: (r() - 0.5) * 320 * k, vy: -(150 + r() * 220) * k, w: dot ? 8 : 6 + r() * 6, h: dot ? 8 : 4 + r() * 3, dot, c: CONFETTI[Math.floor(r() * 6)], spin: (r() - 0.5) * 900 };
    });
  }, [k, n]);
  return (
    <>
      {bits.map((b, i) => (
        <Bit key={i} t={t} x={x} y={y} b={b} />
      ))}
    </>
  );
});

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
  leftOrigin: { transformOrigin: '0% 50%' },
  bit: { borderWidth: 1, borderColor: INK },
});
