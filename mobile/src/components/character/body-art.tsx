import { Image } from 'expo-image';
import { useSyncExternalStore } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { AppState, StyleSheet, View } from 'react-native';

import type { BUNDLED_BODY_CODES } from '@/data/my';
import { onPalloloArtChange, useCanvasRect, usePalloloArt, type PalloloArt } from '@/state/av-catalog';

/*
 * 팔로로 몸 그림 — 서버 에셋 카탈로그(GET /asset-catalog 의 pallolos, app-hub '에셋 관리 › 팔로로')의 그림으로 그려요.
 * 서버 그림은 공통 캔버스(680 × 580) 한 장이라, 몸 상자(520 × 332) 자리에 맞춰 캔버스를 바깥으로 넓혀 놓아요.
 * 모르는 몸 code(예: 예전 유료 그라데이션 몸 'g-sunset' · 저장된 모습에 남아 있어요)는 서버 기본 팔로로 그림으로 그려요.
 *
 * 캐릭터는 무조건 보여야 해요 (사용자 2026-12-07): 서버 그림이 없거나(가짜 서버 · 카탈로그 받기 전 · 받기 실패) 그림을 못 불러오면
 * 앱에 든 같은 색 몸 그림(눈 · 입 포함 · 몸 상자 520 × 332 크기)으로 그려요 — 모르는 색이면 노랑.
 * 예전에 '캐릭터가 안 보여요'(수정 메모 #24 · 25 · 28)로 고친 대비책을 12-07 서버 카탈로그 전환 뒤 다시 둔 거예요.
 */

/** 앱 몸 그림 표 하나 (그림 + 살빛) — 멤버 색 목록(data/my BUNDLED_BODY_CODES)과 칸이 하나라도 어긋나면 타입 검사가 막아요 */
type BundledBody = (typeof BUNDLED_BODY_CODES)[number];
type LocalBody = { art: number; shade: string };
const LOCAL_BODIES = {
  yellow: { art: require('@/assets/characters/av/body-yellow.png'), shade: '#FFE200' },
  purple: { art: require('@/assets/characters/av/body-purple.png'), shade: '#472D89' },
  'purple-lash': { art: require('@/assets/characters/av/body-purple-lash.png'), shade: '#6547D3' },
  pink: { art: require('@/assets/characters/av/body-pink.png'), shade: '#F68AB3' },
  sky: { art: require('@/assets/characters/av/body-sky.png'), shade: '#7CA9EC' },
  green: { art: require('@/assets/characters/av/body-green.png'), shade: '#59C288' },
  coral: { art: require('@/assets/characters/av/body-coral.png'), shade: '#FF7251' },
} satisfies Record<BundledBody, LocalBody>;

const isBundled = (code: string): code is BundledBody => Object.prototype.hasOwnProperty.call(LOCAL_BODIES, code);
const localBody = (code: string): LocalBody => (isBundled(code) ? LOCAL_BODIES[code] : LOCAL_BODIES.yellow);

/** 서버 그림이 없을 때 그릴 앱 몸 그림 (모르는 code · 빈 code 는 노랑) */
export const localBodyOf = (code: string): number => localBody(code).art;

/**
 * 앱 몸 그림의 몸 빛깔 (눈 둘레 살빛을 그림에서 뽑았어요) — 앱 몸 그림을 그릴 때 깜빡이는 눈꺼풀을 이 색으로 칠해요.
 * 서버 그림이 없을 때 눈꺼풀이 모두 노랑(#FFE200)이라 코랄 · 핑크 · 보라 팔로로 눈이 노랗게 깜빡였어요 (사용자 2026-12-07)
 */
export const localShadeOf = (code: string): string => localBody(code).shade;

/*
 * 못 불러온 서버 몸 그림 주소 — 앱 전체가 함께 기억해요. 몸 그림과 눈꺼풀이 같은 걸 보고 정해야
 * 몸은 앱 그림인데 눈꺼풀만 서버 색으로 깜빡이는 일이 없어요. 같은 주소를 캐릭터마다 다시 불러 보지도 않아요 (다른 주소가 오면 다시 서버 그림).
 * 새 카탈로그를 받거나 앱으로 돌아오면 뒤에서 다시 받아 보고, 받아지면 그때 서버 그림으로 바꿔요 — 잠깐 끊긴 탓에 앱을 끌 때까지 앱 그림이지 않게.
 * 주소를 그냥 잊으면 다시 받는 동안 몸이 비어 보여요 (캐릭터는 무조건 보여야 해요).
 */
const failedUrls = new Set<string>();
const failListeners = new Set<() => void>();
const subscribeFailed = (fn: () => void) => {
  failListeners.add(fn);
  return () => {
    failListeners.delete(fn);
  };
};
const markFailed = (url: string) => {
  if (failedUrls.has(url)) return;
  failedUrls.add(url);
  failListeners.forEach((fn) => fn());
};
const retrying = new Set<string>();
const retryFailed = () => {
  for (const url of failedUrls) {
    if (retrying.has(url)) continue;
    retrying.add(url);
    void Image.prefetch(url, { cachePolicy: 'memory-disk' })
      .catch(() => false)
      .then((ok) => {
        retrying.delete(url);
        if (ok && failedUrls.delete(url)) failListeners.forEach((fn) => fn());
      });
  }
};
onPalloloArtChange(retryFailed);
AppState.addEventListener('change', (state) => {
  if (state === 'active') retryFailed();
});

/** 그릴 서버 팔로로 그림 — 서버 그림이 없거나 못 불러온 주소면 undefined (그땐 앱 몸 그림) */
function useServerBody(code: string): PalloloArt | undefined {
  const art = usePalloloArt(code);
  const url = art?.imageUrl;
  const failed = useSyncExternalStore(subscribeFailed, () => !!url && failedUrls.has(url));
  return url && !failed ? art : undefined;
}

/**
 * 몸과 같은 빛깔 (깜빡임 눈꺼풀) — 그리는 몸 그림을 따라가요: 서버 그림이면 서버 조명 색(tint · 카탈로그에 몸 빛깔 칸이 따로 없어 어림해요),
 * 앱 몸 그림이면 그 그림의 살빛 (localShadeOf)
 */
export function useBodyShade(code: string): string {
  return useServerBody(code)?.tint ?? localShadeOf(code);
}

/**
 * 몸 그림 한 장 — 부모(몸 상자 비율 520:332 칸)를 꽉 채워요. 캔버스 그림은 몸 상자 밖으로 삐져나와요(투명한 여백).
 */
export function BodyArt({ code, style }: { code: string; style?: StyleProp<ViewStyle> }) {
  const art = useServerBody(code);
  const [x, y, w, h] = useCanvasRect();
  if (art) {
    const box = { position: 'absolute' as const, left: `${x * 100}%` as const, top: `${y * 100}%` as const, width: `${w * 100}%` as const, height: `${h * 100}%` as const };
    const url = art.imageUrl;
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
        <Image source={{ uri: url }} style={box} contentFit="fill" cachePolicy="memory-disk" transition={0} accessible={false} accessibilityIgnoresInvertColors onError={() => markFailed(url)} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]} testID="body-local">
      <Image source={localBodyOf(code)} style={StyleSheet.absoluteFill} contentFit="fill" cachePolicy="memory-disk" transition={0} accessible={false} accessibilityIgnoresInvertColors />
    </View>
  );
}
