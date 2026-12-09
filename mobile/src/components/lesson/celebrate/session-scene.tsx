import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';

import { preloadSceneHeroes, type SceneBox, type SceneProgress } from './kit';
import { SKY_NIGHT_AT } from './sky-night';

/*
 * 장면 그림(scene-*.tsx)은 그 장면을 띄울 때 그것만 불러요 — 예전엔 앱을 켤 때 여섯 장면을 다 불러오느라
 * 첫 화면이 늦었어요 (모든 화면 파일이 앱을 켤 때 함께 읽혀요). 불러오는 건 처음 한 번이고 그리는 모습은 같아요.
 */
const skyScene = () => require('./scene-sky') as typeof import('./scene-sky');

/** 회차(과) 완료 장면: 레벨마다 하나 + 장면 연습(지도)은 종이비행기 */
export type SessionKind = 'sky' | 'balloon' | 'wheel' | 'coaster' | 'space' | 'plane';
const BY_LEVEL: SessionKind[] = ['sky', 'balloon', 'wheel', 'coaster', 'space'];

/** 레벨(0~4) · 장면 연습 → 장면. 레벨을 모르면 Lv.0 하늘 */
export const sessionKindOf = (lv: number | undefined, scene: boolean | undefined): SessionKind => (scene ? 'plane' : (BY_LEVEL[lv ?? 0] ?? 'sky'));

/**
 * 장면 위 글자 색: 밝은 하늘은 잉크, 밤하늘(관람차 · 우주)은 노란 제목 + 흰 한 줄.
 * bg 는 장면을 그리기 전 한 프레임 동안 보이는 바탕색 (장면 아래쪽 색과 맞춰요).
 */
export const SESSION_LOOK: Record<SessionKind, { bg: string; text: string; sub: string; dark: boolean }> = {
  sky: { bg: '#A7BFEC', text: Colors.ink, sub: Colors.ink, dark: false },
  balloon: { bg: '#FFD3B0', text: Colors.ink, sub: Colors.ink, dark: false },
  wheel: { bg: '#2A2442', text: Colors.yellow, sub: Colors.white, dark: true },
  coaster: { bg: '#CDE0F7', text: Colors.ink, sub: Colors.ink, dark: false },
  space: { bg: '#272150', text: Colors.yellow, sub: Colors.white, dark: true },
  plane: { bg: '#E8EEFA', text: Colors.ink, sub: Colors.ink, dark: false },
};

/** 진도까지 본 글자 색: 하늘 비행 · 롤러코스터는 밤이 되면 노란 제목 + 흰 한 줄 */
export const sessionLookOf = (kind: SessionKind, p: number) =>
  kind === 'sky' && p >= SKY_NIGHT_AT
    ? { bg: '#1E1B4C', text: Colors.yellow, sub: Colors.white, dark: true }
    : kind === 'coaster' && p >= 0.72
      ? { bg: '#2E3A8C', text: Colors.yellow, sub: Colors.white, dark: true }
      : SESSION_LOOK[kind];

/**
 * 회차 완료 장면 (화면 전체 배경). 글자(제목 · 보상)와 버튼은 Celebrate 가 위에 그려요.
 * top · bottom: 그림이 글자를 가리지 않게 비워 둘 위 · 아래 높이 (장면의 주인공은 그 사이 띠에 놓여요).
 * prog: 레벨 진도 (과마다 장면이 조금씩 자라요 · short 면 짧은 장면)
 */
/** 앞 구역 하늘 (예습 ← 없음 · 본학습 ← 예습 · 복습 ← 본학습) */
const PREV_TOD = [undefined, 0.04, 0.35] as const;
const SHIFT_HOLD = 1100; // 화면이 다 뜬 뒤에도 앞 하늘이 또렷이 보이게
const SHIFT_FADE = 1500;

/** zoom: 복습을 다 끝냈을 때만 true — 그때만 주인공 쪽으로 다가가요 */
export function SessionScene({ kind, top, bottom, prog, zoom: zoomOn = false }: { kind: SessionKind; top: number; bottom: number; prog: SceneProgress; zoom?: boolean }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s && s.w === width && s.h === height ? s : { w: width, h: height }));
  };
  const box = useMemo<SceneBox | null>(() => (size ? { w: size.w, h: size.h, top, bottom: size.h - bottom } : null), [size, top, bottom]);
  // 팔로로 그림을 다 읽은 뒤에 장면을 그려요 — 배경만 먼저 뜨고 팔로로가 늦게 나타나지 않게 (최대 0.8초만 기다려요)
  const [heroOk, setHeroOk] = useState(false);
  useEffect(() => {
    let on = true;
    void Promise.race([preloadSceneHeroes(), new Promise((r) => setTimeout(r, 800))]).then(() => on && setHeroOk(true));
    return () => {
      on = false;
    };
  }, []);
  // 줌인은 복습(마지막 구역)을 끝냈을 때만 (사용자 결정 2026-12-01): 예습 · 본학습은 그대로, 복습은 1배에서 천천히 크게.
  // tod 가 없으면(장면 연습 · 예전 결과) 확대 없이.
  const stage = prog.tod == null || prog.tod < 0.2 ? 0 : prog.tod < 0.5 ? 1 : 2;
  // 열기구는 풍선 + 바구니가 길어서 덜 확대해요 (꼭대기는 제목 · 바구니는 보상 줄에 닿지 않게)
  const zoom = !zoomOn ? 1 : kind === 'balloon' ? 1.45 : ZOOM_IN;
  const still = useReducedMotion();
  const z = useSharedValue(still || !zoomOn ? zoom : 1);
  // 구역 완료: 앞 구역 하늘에서 시작해 지금 하늘로 하늘색만 흘러가요 (해가 지고 달이 떠요 · 그동안 확대도 기다려요 · 사용자 결정 2026-12-01 모든 레벨)
  const [fromTod] = useState(() => (!still && kind !== 'plane' && prog.tod != null ? PREV_TOD[stage] : undefined));
  const shift = fromTod != null;
  const [skyTod, setSkyTod] = useState<number | undefined>(fromTod);
  useEffect(() => {
    if (still || !heroOk) return;
    const wait = shift ? SHIFT_HOLD : 0;
    if (zoomOn) z.set(withDelay(wait, withTiming(zoom, { duration: 2200, easing: Easing.out(Easing.cubic) })));
  }, [zoom, zoomOn, still, z, shift, heroOk]);
  useEffect(() => {
    if (fromTod == null || prog.tod == null || !heroOk) return;
    const to = prog.tod;
    const t0 = Date.now() + SHIFT_HOLD;
    const iv = setInterval(() => {
      const k = Math.max(0, Math.min(1, (Date.now() - t0) / SHIFT_FADE));
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      setSkyTod(fromTod + (to - fromTod) * e);
      if (k >= 1) clearInterval(iv);
    }, 50);
    return () => clearInterval(iv);
  }, [fromTod, prog.tod, heroOk]);
  const sceneProg = useMemo(() => (skyTod != null ? { ...prog, sky: skyTod } : prog), [prog, skyTod]);
  const zoomStyle = useAnimatedStyle(() => ({ transform: [{ scale: z.get() }] }));
  // 관람차는 곤돌라 자리가 구역마다 달라서(아래 → 오른쪽 → 꼭대기) 그 곤돌라 · 달이 화면 밖으로 안 밀리게 중심을 따라가요
  const [ox, oy] = kind === 'wheel' && prog.tod != null ? (prog.tod < 0.2 ? FOCUS.wheel : prog.tod < 0.5 ? WHEEL_MAIN : WHEEL_TOP) : FOCUS[kind];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `${ox * 100}% ${oy * 100}%` }, zoomStyle]}>{box && heroOk ? <Scene kind={kind} box={box} prog={sceneProg} /> : null}</Animated.View>
    </View>
  );
}

/** 구역별 확대: 복습(마지막 구역)을 끝냈을 때만 줌인 (사용자 결정 2026-12-01) */
const ZOOM_IN = 1.75;
const WHEEL_MAIN: [number, number] = [0.92, 0.45];
const WHEEL_TOP: [number, number] = [0.72, 0.12];

/** 확대 중심: 장면마다 주인공이 있는 곳 (화면 폭 · 높이 비율) */
const FOCUS: Record<SessionKind, [number, number]> = {
  sky: [0.66, 0.3], // 종이비행기 탄 팔로로(오른쪽) 쪽으로 — 비행기 코가 화면 밖으로 밀리지 않게 · 위쪽 중심이라 확대해도 비행기가 제목 쪽으로 안 올라가요
  balloon: [0.5, 0.33], // 풍선 꼭대기(제목)와 바구니(보상 줄) 사이 — 크게 확대해도 둘 다 안 덮어요
  wheel: [0.5, 0.42],
  coaster: [0.55, 0.28], // 위쪽 중심: 깃발 줄이 제목 쪽으로 안 올라가요
  space: [0.5, 0.38],
  plane: [0.5, 0.45],
};

function Scene({ kind, box, prog }: { kind: SessionKind; box: SceneBox; prog: SceneProgress }) {
  if (kind === 'balloon') {
    const { BalloonScene } = require('./scene-balloon') as typeof import('./scene-balloon');
    return <BalloonScene box={box} prog={prog} />;
  }
  if (kind === 'wheel') {
    const { WheelScene } = require('./scene-wheel') as typeof import('./scene-wheel');
    return <WheelScene box={box} prog={prog} />;
  }
  if (kind === 'coaster') {
    const { CoasterScene } = require('./scene-coaster') as typeof import('./scene-coaster');
    return <CoasterScene box={box} prog={prog} />;
  }
  if (kind === 'space') {
    const { SpaceScene } = require('./scene-space') as typeof import('./scene-space');
    return <SpaceScene box={box} prog={prog} />;
  }
  // 장면 연습 종이비행기는 진도와 상관없이 같아요
  if (kind === 'plane') {
    const { PlaneScene } = require('./scene-plane') as typeof import('./scene-plane');
    return <PlaneScene box={box} />;
  }
  const { SkyScene } = skyScene();
  return <SkyScene box={box} prog={prog} />;
}
