import { Image } from 'expo-image';
import { useEffect, useId, useState, type ComponentProps } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BodyArt } from '@/components/character/body-art';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { kf, kfc, SPRING } from '@/lib/motion';

import { OUT, POP, usePulse } from './fx-motion';
import { SparkBurst } from './fx-spark';

/** 첫 화면 포스터 색 (YOUR FIRST STAGE · (auth)/index.tsx 와 같은 값) */
export const STAGE = { bg: '#333033', yellow: '#E0D121', pink: '#DE7593', pinkLight: '#F2A3B8' } as const;

type Box = { l: number; t?: number; w: number; b: number; h?: number };
type Layout = {
  /** 프로토타입 카드 폭 · 높이 (폰 300px 시안 기준) */
  w: number;
  h: number;
  glow: Box;
  beam: Box;
  floor: Box;
  hero: Box & { ratio: number };
  /** 글씨 칸: 오른쪽 여백 · 최대 폭 · 한 줄일 때 · 두 줄일 때 글자 크기 */
  text: { r: number; max: number; big: number; small: number };
};

/**
 * 프로토타입 onboarding-options.html 의 .h4b (닉네임 · B 작은 무대) 와 .ch-st (캐릭터 고르기) 를 그대로 옮긴 자리 값.
 * 실제 폰에서는 카드 폭에 맞춰 같은 비율로 키워요.
 */
const LAYOUTS = {
  nickname: {
    w: 264,
    h: 132,
    glow: { l: -26, t: -10, w: 190, b: 10 },
    beam: { l: 14, t: -10, w: 110, b: 22 },
    floor: { l: 10, w: 118, h: 28, b: 8 },
    hero: { l: 14, w: 94, b: 22, ratio: 275 / 380 },
    text: { r: 14, max: 112, big: 30, small: 18 },
  },
  character: {
    w: 272,
    h: 176,
    glow: { l: -40, t: -10, w: 224, b: 12 },
    beam: { l: 6, t: -10, w: 132, b: 26 },
    floor: { l: 2, w: 140, h: 34, b: 9 },
    hero: { l: 12, w: 136, b: 24, ratio: 332 / 520 },
    text: { r: 16, max: 100, big: 30, small: 17 },
  },
} satisfies Record<string, Layout>;

export type StageKind = keyof typeof LAYOUTS;

/** 등장(enter): 조명이 옆에서 내려와 자리 잡을 때까지 기다림 · 바닥에서 튀어 오르는 시간 · 내려와 닿는 시간 (ms) */
export const ENTER = { delay: 520, up: 240, down: 220 } as const;
/** 무대에 처음 닿는 때 (통 소리 · 스파크 타이밍) */
export const ENTER_LAND = ENTER.delay + ENTER.up + ENTER.down;

/** 한글 1칸 · 영문 · 숫자 0.62칸 (spec: 글자 수가 아니라 글자 폭으로 크기를 정해요) — 한 줄 · 두 줄 나누기에 써요 */
const unitsOf = (s: string) => [...s].reduce((w, ch) => w + (/[\u0000-ɏ]/.test(ch) ? 0.62 : 1), 0);
/**
 * 글자 크기를 정할 땐 영문을 넉넉히(0.8칸) 잡아요 — Noto Sans Black 의 m · w · M 은 0.62칸보다 훨씬 넓어서
 * 'Tammy!' 가 칸을 넘어 'Tam…' 으로 잘렸어요 (웹은 adjustsFontSizeToFit 가 줄여 주지 않아요).
 */
const fitUnitsOf = (s: string) => [...s].reduce((w, ch) => w + (/[\u0000-ɏ]/.test(ch) ? (/[mwMW]/.test(ch) ? 0.95 : 0.78) : 1), 0);

/** 영문 · 숫자 · 기호만 (라틴 글자) */
const isLatin = (s: string) => /^[\u0000-\u024F]+$/.test(s);
/** 영문 이름은 이 글자 수까지 한 줄로 두고 칸에 맞게 줄여요 (단어 중간에서 끊지 않게) */
const LATIN_ONE_LINE = 8;

/**
 * 무대 위 닉네임 줄 나누기 (닉네임은 10자까지): 폭 4칸까지는 한 줄로 크게, 그보다 길면 두 줄로 작게.
 * - 띄어쓰기가 있으면 거기서 나눠요 ('Kim Seo' → Kim / Seo!)
 * - 영문은 8자까지 한 줄 (Christ/opher 처럼 단어 중간에서 끊지 않게)
 * - 나머지(한글 · 일본어 · 중국어 · 긴 영문)는 반씩 고르게 (たなか / はなこ! · 한 글자만 남는 줄 없이)
 * 마지막 줄 끝에 '!' 를 붙여요. 실제 폭은 그린 뒤 재서 칸에 맞게 더 줄여요 (NameStage).
 */
function nameLines(name: string) {
  if (unitsOf(name) <= 4) return { lines: [`${name}!`], big: true };
  const words = name.split(/\s+/);
  let lines: string[];
  if (words.length === 2) lines = words;
  else if (isLatin(name) && [...name].length <= LATIN_ONE_LINE) lines = [name];
  else {
    const chars = [...name];
    const half = Math.ceil(chars.length / 2);
    lines = [chars.slice(0, half).join(''), chars.slice(half).join('')];
  }
  lines[lines.length - 1] += '!';
  return { lines, big: false };
}

/** 조명 흔들기 · 팔로로 숨쉬기: 0 ↔ 1 을 왕복 (CSS animation … ease-in-out infinite alternate) */
function useSwing(ms: number, still: boolean) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) {
      t.set(0);
      return;
    }
    t.set(withRepeat(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [ms, still, t]);
  return t;
}

/**
 * 작은 무대 카드 (닉네임 · 캐릭터 화면 위): 어두운 무대 · 흔들리는 노란 조명 · 분홍 무대 · 팔로로 + 분홍 'HELLO,' + 흰 닉네임.
 * 노란 글씨는 노란 조명 위에 두지 않아요 (닉네임은 흰색). 움직임 줄이기를 켜면 멈춰 있어요.
 * swapKey 가 바뀌면 (캐릭터 색을 바꾸면) 팔로로가 통 뛰며 뿅 커졌다 돌아오고, 조명이 휙 흔들리며 tint 색으로 물들어요.
 * cheer 가 켜지는 순간 (쓸 수 있는 닉네임이 되면) 닉네임이 톡 튀고 스파크가 터져요.
 * 처음 나타날 때 'HELLO,' 가 네온사인처럼 깜빡이며 켜져요.
 */
export function NameStage({
  kind,
  name,
  hero,
  body,
  label,
  swapKey,
  tint,
  cheer,
  greet = 'HELLO,',
  enter,
}: {
  kind: StageKind;
  name: string;
  /** 무대 위 그림 (닉네임 무대). 팔로로 무대는 body 로 */
  hero?: ComponentProps<typeof Image>['source'];
  /** 팔로로 code — 서버 팔로로 그림으로 그려요 (components/character/body-art) */
  body?: string;
  label: string;
  swapKey?: string;
  /** 조명 색 (고른 팔로로 색). 없으면 무대 노랑 그대로 */
  tint?: string;
  cheer?: boolean;
  /** 닉네임 위 분홍 한 줄 (기본 'HELLO,' · 단계 완료 화면은 축하 한마디) */
  greet?: string;
  /** 처음 뜰 때 팔로로가 무대 위에서 툭 떨어져 등장해요 (단계 완료 화면) — 닿는 순간 납작했다가 통 */
  enter?: boolean;
}) {
  const L: Layout = LAYOUTS[kind];
  const { width: winW } = useWindowDimensions();
  // 처음엔 OnbScreen 좌우 여백(22)으로 어림잡고, 그린 뒤 실제 폭으로 맞춰요
  const [cardW, setCardW] = useState(winW - 44);
  const k = Math.min(cardW / L.w, 1.6);
  const s = (n: number) => n * k;
  // 그라데이션 이름은 카드마다 달라야 해요 (웹: 뒤에 쌓인 화면의 같은 이름을 가리키면 안 보여요)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const glowId = `onbGlow${uid}`;
  const floorId = `onbFloor${uid}`;

  const still = useReducedMotion();
  const sway = useSwing(2800, still);
  const bob = useSwing(2600, still);
  const pop = useSharedValue(1);
  useEffect(() => {
    if (still || swapKey === undefined) return;
    pop.set(withSequence(withTiming(0.86, { duration: 90 }), withTiming(1, { duration: 380, easing: SPRING })));
  }, [swapKey, still, pop]);
  // 등장: 무대 바닥에서 작게 '뿅' 튀어 오르며 커지고(위로 길쭉) → 내려와 닿으면 납작 · 통 →
  //       신나서 한 번 더 깡충 (도착할 때 부르르 떨기 · 좌우 흔들기는 없어요 · 사용자 요청)
  const on = enter && !still;
  const ey = useSharedValue(on ? s(30) : 0);
  const esx = useSharedValue(on ? 0.3 : 1);
  const esy = useSharedValue(on ? 0.3 : 1);
  const eop = useSharedValue(on ? 0 : 1);
  useEffect(() => {
    if (!on) return;
    const D = ENTER.delay;
    const out = Easing.out(Easing.quad);
    const inn = Easing.in(Easing.quad);
    eop.set(withDelay(D, withTiming(1, { duration: 120 })));
    ey.set(
      withDelay(
        D,
        withSequence(
          withTiming(-s(36), { duration: ENTER.up, easing: out }),
          withTiming(0, { duration: ENTER.down, easing: inn }),
          withDelay(260, withSequence(withTiming(-s(14), { duration: 170, easing: out }), withTiming(0, { duration: 150, easing: inn }))),
        ),
      ),
    );
    // 크기 · 찌그러짐: 올라갈 때 길쭉 → 닿으면 납작 → 통 (두 번째 깡충도 살짝)
    esx.set(
      withDelay(
        D,
        withSequence(
          withTiming(0.9, { duration: ENTER.up, easing: out }),
          withTiming(1, { duration: ENTER.down }),
          withTiming(1.2, { duration: 70 }),
          withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) }),
          withDelay(330, withSequence(withTiming(1.1, { duration: 60 }), withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }))),
        ),
      ),
    );
    esy.set(
      withDelay(
        D,
        withSequence(
          withTiming(1.14, { duration: ENTER.up, easing: out }),
          withTiming(1, { duration: ENTER.down }),
          withTiming(0.78, { duration: 70 }),
          withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) }),
          withDelay(330, withSequence(withTiming(0.9, { duration: 60 }), withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }))),
        ),
      ),
    );
    // 처음 뜰 때 한 번만 (카드 폭이 다시 재져도 다시 틀지 않아요)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ey, esx, esy, eop]);
  const dropStyle = useAnimatedStyle(() => ({
    opacity: eop.get(),
    transform: [{ translateY: ey.get() }, { scaleX: esx.get() }, { scaleY: esy.get() }],
  }));
  // 색을 바꾸면: 팔로로가 통 뛰고, 조명이 휙 쓸고 지나가요
  const hop = usePulse(swapKey, { duration: 560 });
  const sweep = usePulse(swapKey, { duration: 760 });
  const cheerP = usePulse(cheer, { duration: 520, fire: !!cheer });
  // 'HELLO,' 네온: 켜졌다 꺼졌다 몇 번 하다 켜져요 (처음 한 번)
  const neon = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) neon.set(withDelay(320, withTiming(1, { duration: 900, easing: Easing.linear })));
  }, [still, neon]);

  // 등장(enter): 조명이 옆(오른쪽 위)에서 휙 내려와 팔로로를 비춰요 — 캐릭터 고르는 화면의 조명 쓸기처럼, 살짝 지나쳤다 돌아와요
  const lightIn = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    if (!on) return;
    lightIn.set(withDelay(60, withSequence(withTiming(-0.14, { duration: 560, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: 380, easing: Easing.inOut(Easing.quad) }))));
  }, [on, lightIn]);
  const swayStyle = useAnimatedStyle(() =>
    still
      ? {}
      : {
          opacity: 1 - Math.max(0, lightIn.get()) * 0.85,
          transform: [{ rotate: `${-1.6 + 3.2 * sway.get() + kfc(sweep.get(), [0, 28, 100], [0, 11, 0], OUT) - 48 * lightIn.get()}deg` }],
        },
  );
  const heroStyle = useAnimatedStyle(() => {
    if (still) return {};
    const h = hop.get();
    return {
      transform: [
        { translateY: -6 * k * bob.get() + kfc(h, [0, 40, 75, 100], [0, -16 * k, 0, 0], POP) },
        { rotate: `${-2 * bob.get()}deg` },
        { scale: pop.get() },
        { scaleX: kf(h, [0, 75, 86, 100], [1, 1, 1.08, 1]) },
        { scaleY: kf(h, [0, 75, 86, 100], [1, 1, 0.9, 1]) },
      ],
    };
  });
  const helloStyle = useAnimatedStyle(() => ({ opacity: kf(neon.get(), [0, 8, 14, 26, 32, 44, 50, 70, 100], [0.08, 1, 0.2, 0.9, 0.3, 1, 0.55, 1, 1]) }));
  const nameStyle = useAnimatedStyle(() => ({ transform: [{ scale: kfc(cheerP.get(), [0, 20, 58, 100], [1, 0.9, 1.2, 1], OUT) }] }));

  // 닉네임 글자 크기: 시안 크기를 넘지 않고, 글씨 칸 폭에도 맞게 (한글 10자 · 영문 10자 모두 칸 안에)
  const display = name.trim() ? nameLines(name.trim()) : { lines: ['…'], big: true };
  const maxW = s(L.text.max);
  const widest = Math.max(...display.lines.map(fitUnitsOf));
  const guessSize = Math.min(s(display.big ? L.text.big : L.text.small), (maxW / (widest + 0.15)) * 0.98);
  // 어림 폭(영문 0.62칸)은 m · w 처럼 넓은 글자에서 모자라요 → 칸 제한 없이 그린 실제 폭을 재서 칸에 맞게 줄여요
  // (웹은 adjustsFontSizeToFit 이 안 돼서 'Tam…' 처럼 잘렸어요)
  const [widths, setWidths] = useState<Record<string, number>>({});
  const natural = Math.max(0, ...display.lines.map((line) => widths[`${guessSize}:${line}`] ?? 0));
  const nameSize = natural > maxW ? guessSize * (maxW / natural) * 0.98 : guessSize;
  const nameStyleOf = (size: number) => [styles.name, { fontSize: size, lineHeight: size * (display.big ? 1.08 : 1.18), letterSpacing: display.big ? -1 : -0.5 }];
  const helloSize = s(24);

  const box = (b: Box) => ({ left: s(b.l), top: b.t !== undefined ? s(b.t) : undefined, width: s(b.w), bottom: s(b.b), height: b.h !== undefined ? s(b.h) : undefined });
  const heroW = s(L.hero.w);

  return (
    <View
      style={[styles.card, { height: s(L.h), borderRadius: s(22) }]}
      onLayout={(e: LayoutChangeEvent) => setCardW(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}>
      {/* 조명 번짐 (.h4b-glow) */}
      <Animated.View pointerEvents="none" style={[styles.abs, box(L.glow), swayStyle, styles.topOrigin]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={glowId} cx="50%" cy="0%" rx="34%" ry="100%" gradientUnits="objectBoundingBox">
              <Stop offset="0" stopColor={STAGE.yellow} stopOpacity={0.42} />
              <Stop offset="0.55" stopColor={STAGE.yellow} stopOpacity={0.18} />
              <Stop offset="0.82" stopColor={STAGE.yellow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={100} height={100} fill={`url(#${glowId})`} />
        </Svg>
      </Animated.View>
      {/* 노란 조명 줄기 (.h4b-beam: 위가 좁은 사다리꼴) */}
      <Animated.View pointerEvents="none" style={[styles.abs, box(L.beam), swayStyle, styles.topOrigin]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Polygon points="42,0 58,0 88,100 12,100" fill={STAGE.yellow} />
        </Svg>
        {tint ? <BeamTint color={tint} /> : null}
      </Animated.View>
      {/* 분홍 무대 (.h4b-floor) */}
      <View pointerEvents="none" style={[styles.abs, box(L.floor)]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={floorId} cx="50%" cy="38%" rx="60%" ry="70%">
              <Stop offset="0" stopColor={STAGE.pinkLight} />
              <Stop offset="0.7" stopColor={STAGE.pink} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={50} cy={50} rx={50} ry={50} fill={`url(#${floorId})`} />
        </Svg>
      </View>
      {/* 팔로로 (숨 쉬듯 위아래 · 발끝 기준) */}
      <Animated.View pointerEvents="none" style={[styles.abs, { left: s(L.hero.l), bottom: s(L.hero.b), width: heroW, height: heroW * L.hero.ratio }, dropStyle, styles.bottomOrigin]}>
        <Animated.View style={[StyleSheet.absoluteFill, heroStyle, styles.bottomOrigin]}>
          {body ? <BodyArt code={body} /> : <Image source={hero} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} accessibilityIgnoresInvertColors />}
        </Animated.View>
      </Animated.View>
      {/* HELLO, 닉네임! */}
      <View pointerEvents="none" style={[styles.text, { right: s(L.text.r), maxWidth: maxW }]}>
        <Animated.View style={helloStyle}>
          <PText style={[styles.hello, { fontSize: helloSize, lineHeight: helloSize * 1.5, marginVertical: -helloSize * 0.24 }]}>{greet}</PText>
        </Animated.View>
        <Animated.View style={[styles.nameBox, nameStyle]}>
          {/* 폭 재기용 (안 보임): 칸 제한 없이 어림 크기로 그려 줄마다 실제 폭을 재요 */}
          <View style={styles.measure} pointerEvents="none" aria-hidden>
            {display.lines.map((line, i) => (
              <PText
                key={i}
                numberOfLines={1}
                style={nameStyleOf(guessSize)}
                onLayout={(e: LayoutChangeEvent) => {
                  const w = e.nativeEvent.layout.width;
                  setWidths((m) => ({ ...m, [`${guessSize}:${line}`]: w }));
                }}>
                {line}
              </PText>
            ))}
          </View>
          {display.lines.map((line, i) => (
            <PText key={i} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={nameStyleOf(nameSize)}>
              {line}
            </PText>
          ))}
          <SparkBurst trigger={cheer} fire={!!cheer} count={7} radius={s(40)} size={s(11)} style={styles.nameBurst} />
        </Animated.View>
      </View>
    </View>
  );
}

/**
 * 조명 줄기 위에 고른 색을 옅게 덮어요. 색이 바뀌면 새 색이 스르르 덮이고 앞 색은 스르르 빠져요 (두 겹만 남겨요).
 */
function BeamTint({ color }: { color: string }) {
  const [layers, setLayers] = useState(() => [{ color, id: 0, instant: true }]);
  if (layers[layers.length - 1].color !== color) {
    const last = layers[layers.length - 1];
    setLayers([last, { color, id: last.id + 1, instant: false }]);
  }
  return (
    <>
      {layers.map((l, i) => (
        <TintLayer key={l.id} color={l.color} active={i === layers.length - 1} instant={l.instant} />
      ))}
    </>
  );
}

const TINT = 0.82;

function TintLayer({ color, active, instant }: { color: string; active: boolean; instant: boolean }) {
  const still = useReducedMotion();
  const o = useSharedValue(instant || still ? TINT : 0);
  useEffect(() => {
    if (still) {
      o.set(active ? TINT : 0);
      return;
    }
    o.set(withTiming(active ? TINT : 0, { duration: 480, easing: Easing.out(Easing.quad) }));
  }, [active, still, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.get() }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, anim]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Polygon points="42,0 58,0 88,100 12,100" fill={color} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // 웹: 두 번 누르면 글자가 파랗게 선택돼요 — 그림 카드라 선택을 막아요
  card: { position: 'relative', borderWidth: 2, borderColor: Colors.ink, backgroundColor: STAGE.bg, overflow: 'hidden', userSelect: 'none' },
  abs: { position: 'absolute' },
  topOrigin: { transformOrigin: '50% 0%' },
  bottomOrigin: { transformOrigin: '50% 100%' },
  text: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  hello: { fontFamily: Font.poster, color: STAGE.pink, letterSpacing: 0.2 },
  nameBox: { transformOrigin: '30% 50%' },
  measure: { position: 'absolute', left: 0, top: 0, width: 1000, alignItems: 'flex-start', opacity: 0 },
  nameBurst: { left: '45%', top: '50%' },
  name: { marginTop: 2, fontFamily: Font.body900, color: Colors.white },
});
