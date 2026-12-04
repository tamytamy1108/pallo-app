import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { holdSfx, sfx } from '@/lib/feedback';

/*
 * 짝 맞추기(타임어택) 결과 카드 · 'B 결승선 달리기'
 * 위 절반 하늘 + 아래 절반 빨간 트랙. 맞힌 짝 수(nDone)만큼 깃발이 노랗게 켜지며 팔로로가 달려와 멈춰요.
 * 다 맞히면 결승선을 넘고 '골인!', 시간이 끝나면 숨을 몰아쉬며 땀 한 방울 + '헉헉, 아깝다!' 같은 한마디(5개 중 하나).
 * Lv.0·1·2 (match-task) · Lv.3·4 (lesson34 match) · 상황 맵 Word Bank 가 같이 써요.
 */

// ── 색 ────────────────────────────────────────────
const SKY = '#CFE0F7';
const TRACK = '#E8836B';
const LANE = 'rgba(255,255,255,0.85)';
const SHADOW = 'rgba(30,26,43,0.22)';
const DROP = '#8FA6DC';

// ── 크기 (카드 높이 300 기준) ──────────────────────
const H = 300;
const MID = H / 2; // 하늘 · 트랙 경계
const LINE = 2.5;
const EDGE = 6; // 캐릭터는 테두리 안쪽으로 6pt 이상 (검은 선에 잘리지 않게)
const RW = 84; // 달리는 캐릭터 폭 (그림 480×306)
const RH = Math.round((RW * 306) / 480);
const RUN_BOTTOM = 30; // 트랙 바닥에서 캐릭터 발까지
const POLE_H = 34;
const CLOTH_W = 18;
const CLOTH_H = 13;
const FINISH_W = 18;
const FINISH_RIGHT = 14;
const CHECK = 6; // 체크무늬 한 칸

// ── 시간 ──────────────────────────────────────────
const RUN_DELAY = 200;
const RUN_MIN_MS = 500;
const RUN_MAX_MS = 1300;
const RUN_EASE = Easing.bezier(0.25, 0.6, 0.35, 1);
const HOP_MS = 100; // 한 번 폴짝 = 위 100 + 아래 100
const PANT_MS = 600;
const AWW_MS = 900; // '뿌-우' 효과음 길이 (assets/sfx/aww.wav)
const DRIP_MS = 1400;
const POP_SPRING = { damping: 9, stiffness: 260, mass: 0.6 };
const FLAG_POP = { up: 130, spring: { damping: 8, stiffness: 300, mass: 0.5 } };

/** 시간이 끝났을 때 팔로로 한마디 (그때마다 하나 골라요) */
const TIRED = ['헉헉, 아깝다!', '조금만 더 갈걸!', '다음엔 골인할래!', '숨 좀 고르고…', '거의 다 왔는데!'];

const IMG_SCENE = require('@/assets/characters/c-upright-purple.png');
/**
 * 레벨마다 달리는 팔로로 색 (단계 완료 화면과 같은 몸 색 · 사용자 결정 2026-11-29).
 * Lv.0 노랑 · Lv.1 보라 · Lv.2 분홍 · Lv.3 초록 · Lv.4 코랄 — 상황 Word Bank(레벨 없음)는 보라.
 */
const IMG_BY_LV = [
  require('@/assets/characters/c-upright-yellow.png'),
  require('@/assets/characters/av/body-purple.png'),
  require('@/assets/characters/av/body-pink.png'),
  require('@/assets/characters/av/body-green.png'),
  require('@/assets/characters/av/body-coral.png'),
];
function useRunnerImg() {
  const { lv } = useLocalSearchParams<{ lv?: string }>();
  const n = lv === undefined ? NaN : Number(lv);
  return IMG_BY_LV[n] ?? IMG_SCENE;
}

type Geo = { startC: number; endC: number; flagX: number[]; runMs: number };

function geometry(W: number, N: number, nDone: number, all: boolean): Geo {
  const startC = EDGE + RW / 2;
  const maxC = W - EDGE - RW / 2;
  const first = startC + 14;
  const last = W - FINISH_RIGHT - FINISH_W - 18;
  const flagX = Array.from({ length: N }, (_, i) => (N <= 1 ? last : first + ((last - first) * i) / (N - 1)));
  const raw = all ? maxC : nDone > 0 ? flagX[nDone - 1] + 6 : startC;
  const endC = Math.min(maxC, Math.max(startC, raw));
  const span = Math.max(1, maxC - startC);
  const runMs = endC === startC ? 0 : Math.round(RUN_MIN_MS + (RUN_MAX_MS - RUN_MIN_MS) * ((endC - startC) / span));
  return { startC, endC, flagX, runMs };
}

export function RaceCard({ nDone, N, all, timeUp }: { nDone: number; N: number; all: boolean; timeUp: boolean }) {
  const [W, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== W) setW(w);
  };
  const sub = all ? '짝을 다 맞혔어요' : '시간이 끝났어요';
  return (
    <View style={styles.card} onLayout={onLayout} accessible accessibilityRole="header" accessibilityLabel={`${nDone} / ${N} 짝 · ${sub}`}>
      <View style={styles.sky} />
      <View style={[styles.lane, { top: H * 0.68 }]} />
      <View style={[styles.lane, { top: H * 0.86 }]} />
      <View style={styles.finish}>
        <Svg width={FINISH_W - 4} height={H - MID}>
          <Defs>
            <Pattern id="chk" x={0} y={0} width={CHECK * 2} height={CHECK * 2} patternUnits="userSpaceOnUse">
              <Rect x={0} y={0} width={CHECK * 2} height={CHECK * 2} fill={Colors.white} />
              <Rect x={0} y={0} width={CHECK} height={CHECK} fill={Colors.ink} />
              <Rect x={CHECK} y={CHECK} width={CHECK} height={CHECK} fill={Colors.ink} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={FINISH_W - 4} height={H - MID} fill="url(#chk)" />
        </Svg>
      </View>
      {W > 0 ? <Scene W={W} N={N} nDone={Math.max(0, Math.min(N, nDone))} all={all} timeUp={timeUp} /> : null}
      <Animated.View entering={FadeInDown.delay(200).duration(380)} style={styles.words} pointerEvents="none">
        <PText style={styles.title} color={Colors.ink}>
          {`${nDone} / ${N}`}
        </PText>
        <PText style={styles.sub} color={Colors.ink}>
          {sub}
        </PText>
      </Animated.View>
    </View>
  );
}

function Scene({ W, N, nDone, all, timeUp }: { W: number; N: number; nDone: number; all: boolean; timeUp: boolean }) {
  const still = useReducedMotion();
  const img = useRunnerImg();
  const [tired] = useState(() => TIRED[Math.floor(Math.random() * TIRED.length)]);
  const g = geometry(W, N, nDone, all);
  // 달리는 시간은 처음 폭으로 한 번만 정해요 (폭이 바뀌어도 진행값 p 로 자리만 다시 계산해요)
  const [runMs] = useState(g.runMs);

  const p = useSharedValue(still ? 1 : 0); // 달리기 진행 0→1
  const fade = useSharedValue(still ? 1 : 0);
  const hop = useSharedValue(0);
  const pant = useSharedValue(0);
  const lines = useSharedValue(0);
  const drip = useSharedValue(still ? 0.3 : 0);
  const pop = useSharedValue(still ? 1 : 0);
  const cloud = useSharedValue(0);

  // 시간이 끝나 멈춘 순간 귀여운 아쉬움 소리 (사용자 요청 2026-12-03 · 움직임 줄이기면 바로)
  useEffect(() => {
    if (!timeUp || all) return;
    const at = still ? 0 : RUN_DELAY + runMs;
    const t = setTimeout(() => sfx('aww'), at);
    // 'Time's up!' 리액션 읽기가 '뿌-우' 뒤에 나오게 자리를 미리 잡아요 (lesson/react-voice)
    holdSfx(at + AWW_MS);
    return () => clearTimeout(t);
  }, [timeUp, all, still, runMs]);

  useEffect(() => {
    if (still) return;
    const arrive = RUN_DELAY + runMs;
    fade.set(withTiming(1, { duration: 180 }));
    p.set(withDelay(RUN_DELAY, withTiming(1, { duration: Math.max(1, runMs), easing: RUN_EASE })));
    const hops = Math.max(0, Math.round(runMs / (HOP_MS * 2)));
    if (hops) {
      hop.set(withDelay(RUN_DELAY, withRepeat(withSequence(withTiming(1, { duration: HOP_MS, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: HOP_MS, easing: Easing.in(Easing.quad) })), hops)));
      lines.set(withDelay(RUN_DELAY, withSequence(withTiming(1, { duration: 120 }), withDelay(Math.max(0, runMs * 0.8 - 120), withTiming(0, { duration: 220 })))));
    }
    pant.set(withDelay(arrive, withRepeat(withTiming(1, { duration: PANT_MS, easing: Easing.inOut(Easing.sin) }), -1, true)));
    if (timeUp) drip.set(withDelay(arrive + 150, withRepeat(withTiming(1, { duration: DRIP_MS, easing: Easing.in(Easing.quad) }), -1, false)));
    pop.set(withDelay(arrive + 80, withSpring(1, POP_SPRING)));
    cloud.set(withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => {
      [p, fade, hop, pant, lines, drip, pop, cloud].forEach((v) => cancelAnimation(v));
    };
  }, [still, runMs, timeUp, p, fade, hop, pant, lines, drip, pop, cloud]);

  const runnerX = useAnimatedStyle(() => ({
    opacity: fade.get(),
    transform: [{ translateX: g.startC + (g.endC - g.startC) * p.get() - RW / 2 }],
  }));
  const body = useAnimatedStyle(() => {
    const h = hop.get();
    const s = pant.get();
    return {
      transform: [{ translateY: -7 * h }, { rotate: `${-4 * h}deg` }, { scaleX: 1 + 0.04 * s }, { scaleY: 1 - 0.06 * s }],
    };
  });
  const shadow = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 - 0.18 * hop.get() }], opacity: 1 - 0.3 * hop.get() }));
  const speed = useAnimatedStyle(() => ({ opacity: lines.get(), transform: [{ translateX: -6 * (1 - lines.get()) }] }));
  const drop = useAnimatedStyle(() => {
    const d = drip.get();
    return { opacity: interpolate(d, [0, 0.2, 0.85, 1], [0, 1, 1, 0]), transform: [{ translateY: 14 * d }] };
  });
  const cloudA = useAnimatedStyle(() => ({ transform: [{ translateX: -14 * cloud.get() }] }));
  const cloudB = useAnimatedStyle(() => ({ transform: [{ translateX: 10 * cloud.get() }] }));

  // 말풍선: 캐릭터 머리 오른쪽, 자리가 없으면 왼쪽
  const [bw, setBw] = useState(all ? 64 : 100);
  const right = g.endC + 14 + bw <= W - 10;
  const bubbleLeft = right ? g.endC + 14 : Math.max(10, g.endC - 14 - bw);
  const bubble = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.get() * 3), transform: [{ scale: 0.3 + 0.7 * pop.get() }] }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[styles.cloud, { left: W * 0.62, top: 26, width: 44 }, cloudA]} />
      <Animated.View style={[styles.cloud, { left: W * 0.82, top: 58, width: 32 }, cloudB]} />

      {g.flagX.map((x, i) => (
        <Flag key={i} n={i + 1} x={x} on={i < nDone} p={p} startC={g.startC} endC={g.endC} still={still} />
      ))}

      <Animated.View style={[styles.runner, runnerX]}>
        <Animated.View style={[styles.shadow, shadow]} />
        <Animated.View style={[styles.speed, speed]}>
          <View style={[styles.spd, { top: 12, width: 34 }]} />
          <View style={[styles.spd, { top: 24, width: 22, marginRight: 5 }]} />
          <View style={[styles.spd, { top: 36, width: 30 }]} />
        </Animated.View>
        <Animated.View style={[styles.body, body]}>
          <Image source={img} style={styles.img} contentFit="contain" />
        </Animated.View>
        {timeUp ? <Animated.View style={[styles.drop, drop]} /> : null}
      </Animated.View>

      <Animated.View
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w && w !== bw) setBw(w);
        }}
        style={[styles.bubble, { left: bubbleLeft, transformOrigin: right ? 'left bottom' : 'right bottom' }, bubble]}>
        <PText style={styles.bubbleText} color={Colors.ink}>
          {all ? '골인!' : tired}
        </PText>
        <View style={[styles.tail, right ? { left: 12 } : { right: 12 }]} />
      </Animated.View>
    </View>
  );
}

/** 깃발 하나: 캐릭터가 지나가면(맞힌 짝까지만) 노랗게 톡 켜져요 */
function Flag({ n, x, on, p, startC, endC, still }: { n: number; x: number; on: boolean; p: SharedValue<number>; startC: number; endC: number; still: boolean }) {
  const lit = useSharedValue(on && still ? 1 : 0);
  const pop = useSharedValue(1);
  useAnimatedReaction(
    // 달리기가 끝나면(p = 1) 지나온 깃발은 다 올라가 있게 — 마지막 깃발이 소수점 차이로 안 켜지던 것 막기
    () => on && (startC + (endC - startC) * p.get() >= x - 1 || p.get() >= 1),
    (passed, was) => {
      if (passed && !was && lit.get() === 0) {
        lit.set(withTiming(1, { duration: 110 }));
        pop.set(withSequence(withTiming(1.45, { duration: FLAG_POP.up, easing: Easing.out(Easing.quad) }), withSpring(1, FLAG_POP.spring)));
      }
    },
  );
  const cloth = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(lit.get(), [0, 1], [Colors.white, Colors.yellow]),
    transform: [{ scale: pop.get() }],
  }));
  return (
    <View style={[styles.flag, { left: x - LINE / 2 }]}>
      <View style={styles.knob} />
      <Animated.View style={[styles.cloth, cloth]} />
      <PText style={styles.flagNum} color={Colors.white}>
        {n}
      </PText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: H,
    alignSelf: 'stretch',
    borderRadius: 24,
    borderWidth: LINE,
    borderColor: Colors.ink,
    backgroundColor: TRACK,
    overflow: 'hidden',
  },
  sky: { position: 'absolute', left: 0, right: 0, top: 0, height: MID, backgroundColor: SKY, borderBottomWidth: LINE, borderColor: Colors.ink },
  lane: { position: 'absolute', left: 0, right: 0, height: 3, backgroundColor: LANE },
  finish: {
    position: 'absolute',
    right: FINISH_RIGHT,
    top: MID,
    bottom: 0,
    width: FINISH_W,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: Colors.ink,
    overflow: 'hidden',
  },
  cloud: { position: 'absolute', height: 16, borderRadius: 9, backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.ink },

  flag: { position: 'absolute', top: MID - POLE_H, width: LINE, height: POLE_H, backgroundColor: Colors.ink, borderTopLeftRadius: 1, borderTopRightRadius: 1 },
  knob: { position: 'absolute', left: -1.5, top: -4, width: 5.5, height: 5.5, borderRadius: 3, backgroundColor: Colors.ink },
  cloth: {
    position: 'absolute',
    left: LINE - 0.5,
    top: 1,
    width: CLOTH_W,
    height: CLOTH_H,
    borderWidth: 2,
    borderLeftWidth: 0,
    borderColor: Colors.ink,
    borderTopRightRadius: 5,
    borderBottomRightRadius: 5,
    borderBottomLeftRadius: 1,
    transformOrigin: 'left center',
  },
  flagNum: { position: 'absolute', top: POLE_H + 5, left: -8, width: 18, textAlign: 'center', fontFamily: Font.display, fontSize: 10, lineHeight: 13 },

  runner: { position: 'absolute', left: 0, bottom: RUN_BOTTOM, width: RW, height: RH },
  shadow: { position: 'absolute', left: RW * 0.12, right: RW * 0.12, bottom: -7, height: 11, borderRadius: 6, backgroundColor: SHADOW },
  speed: { position: 'absolute', right: RW - 6, top: 0, width: 40, height: RH, alignItems: 'flex-end' },
  spd: { position: 'absolute', right: 0, height: 4, borderRadius: 2, backgroundColor: Colors.white },
  body: { width: RW, height: RH, transformOrigin: 'center bottom' },
  img: { width: RW, height: RH },
  // 땀방울: 캐릭터 왼쪽 눈 바로 옆에서 떨어져요 (눈 왼쪽 끝 ≈ 폭의 44% · 사용자 요청 2026-12-04)
  drop: {
    position: 'absolute',
    left: Math.round(RW * 0.44) - 13,
    top: 0,
    width: 10,
    height: 14,
    backgroundColor: DROP,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },

  bubble: {
    position: 'absolute',
    top: H - RUN_BOTTOM - RH - 40,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: LINE,
    borderColor: Colors.ink,
    backgroundColor: Colors.white,
  },
  bubbleText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  tail: {
    position: 'absolute',
    bottom: -6.5,
    width: 11,
    height: 11,
    backgroundColor: Colors.white,
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: Colors.ink,
    transform: [{ rotate: '45deg' }],
  },

  words: { position: 'absolute', left: 18, top: 14, gap: 2 },
  title: { fontFamily: Font.display, fontSize: 34, lineHeight: 42, letterSpacing: -1 },
  sub: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20, opacity: 0.85 },
});
