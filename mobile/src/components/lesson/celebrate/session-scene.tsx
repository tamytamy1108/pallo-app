import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Colors } from '@/constants/theme';

import type { SceneBox, SceneProgress } from './kit';
import { BalloonScene } from './scene-balloon';
import { CoasterScene } from './scene-coaster';
import { PlaneScene } from './scene-plane';
import { SKY_NIGHT_AT, SkyScene } from './scene-sky';
import { SpaceScene } from './scene-space';
import { WheelScene } from './scene-wheel';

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

/** 진도까지 본 글자 색: 하늘 비행은 밤이 되면(레벨 끝 무렵) 노란 제목 + 흰 한 줄 */
export const sessionLookOf = (kind: SessionKind, p: number) =>
  kind === 'sky' && p >= SKY_NIGHT_AT ? { bg: '#1E1B4C', text: Colors.yellow, sub: Colors.white, dark: true } : SESSION_LOOK[kind];

/**
 * 회차 완료 장면 (화면 전체 배경). 글자(제목 · 보상)와 버튼은 Celebrate 가 위에 그려요.
 * top · bottom: 그림이 글자를 가리지 않게 비워 둘 위 · 아래 높이 (장면의 주인공은 그 사이 띠에 놓여요).
 * prog: 레벨 진도 (과마다 장면이 조금씩 자라요 · short 면 짧은 장면)
 */
export function SessionScene({ kind, top, bottom, prog }: { kind: SessionKind; top: number; bottom: number; prog: SceneProgress }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s && s.w === width && s.h === height ? s : { w: width, h: height }));
  };
  const box = useMemo<SceneBox | null>(() => (size ? { w: size.w, h: size.h, top, bottom: size.h - bottom } : null), [size, top, bottom]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {box ? <Scene kind={kind} box={box} prog={prog} /> : null}
    </View>
  );
}

function Scene({ kind, box, prog }: { kind: SessionKind; box: SceneBox; prog: SceneProgress }) {
  if (kind === 'balloon') return <BalloonScene box={box} prog={prog} />;
  if (kind === 'wheel') return <WheelScene box={box} prog={prog} />;
  if (kind === 'coaster') return <CoasterScene box={box} prog={prog} />;
  if (kind === 'space') return <SpaceScene box={box} prog={prog} />;
  // 장면 연습 종이비행기는 진도와 상관없이 같아요
  if (kind === 'plane') return <PlaneScene box={box} />;
  return <SkyScene box={box} prog={prog} />;
}
