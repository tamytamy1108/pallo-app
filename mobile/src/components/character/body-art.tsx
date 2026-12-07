import { Image } from 'expo-image';
import { useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, View } from 'react-native';

import { useCanvasRect, usePalloloArt } from '@/state/av-catalog';

/*
 * 팔로로 몸 그림 — 서버 에셋 카탈로그(GET /asset-catalog 의 pallolos, app-hub '에셋 관리 › 팔로로')의 그림으로 그려요.
 * 서버 그림은 공통 캔버스(680 × 580) 한 장이라, 몸 상자(520 × 332) 자리에 맞춰 캔버스를 바깥으로 넓혀 놓아요.
 * 모르는 몸 code(예: 예전 유료 그라데이션 몸 'g-sunset' · 저장된 모습에 남아 있어요)는 서버 기본 팔로로 그림으로 그려요.
 *
 * 캐릭터는 무조건 보여야 해요 (사용자 2026-12-07): 서버 그림이 없거나(가짜 서버 · 카탈로그 받기 전 · 받기 실패) 그림을 못 불러오면
 * 앱에 든 같은 색 몸 그림(눈 · 입 포함 · 몸 상자 520 × 332 크기)으로 그려요 — 모르는 색이면 노랑.
 * 예전에 '캐릭터가 안 보여요'(수정 메모 #24 · 25 · 28)로 고친 대비책을 12-07 서버 카탈로그 전환 뒤 다시 둔 거예요.
 */
const LOCAL_BODY: Record<string, number> = {
  yellow: require('@/assets/characters/av/body-yellow.png'),
  purple: require('@/assets/characters/av/body-purple.png'),
  'purple-lash': require('@/assets/characters/av/body-purple-lash.png'),
  pink: require('@/assets/characters/av/body-pink.png'),
  sky: require('@/assets/characters/av/body-sky.png'),
  green: require('@/assets/characters/av/body-green.png'),
  coral: require('@/assets/characters/av/body-coral.png'),
};

/** 서버 그림이 없을 때 그릴 앱 몸 그림 (모르는 code · 빈 code 는 노랑) */
export const localBodyOf = (code: string): number => LOCAL_BODY[code] ?? LOCAL_BODY.yellow;

/**
 * 몸 그림 한 장 — 부모(몸 상자 비율 520:332 칸)를 꽉 채워요. 캔버스 그림은 몸 상자 밖으로 삐져나와요(투명한 여백).
 */
export function BodyArt({ code, style }: { code: string; style?: StyleProp<ViewStyle> }) {
  const art = usePalloloArt(code);
  const [x, y, w, h] = useCanvasRect();
  // 못 불러온 서버 그림 주소 — 같은 주소면 다시 시도하지 않고 앱 몸 그림으로 (다른 주소가 오면 다시 서버 그림)
  const [failed, setFailed] = useState<string | null>(null);
  if (art?.imageUrl && failed !== art.imageUrl) {
    const box = { position: 'absolute' as const, left: `${x * 100}%` as const, top: `${y * 100}%` as const, width: `${w * 100}%` as const, height: `${h * 100}%` as const };
    const url = art.imageUrl;
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
        <Image source={{ uri: url }} style={box} contentFit="fill" cachePolicy="memory-disk" transition={0} accessible={false} accessibilityIgnoresInvertColors onError={() => setFailed(url)} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]} testID="body-local">
      <Image source={localBodyOf(code)} style={StyleSheet.absoluteFill} contentFit="fill" cachePolicy="memory-disk" transition={0} accessible={false} accessibilityIgnoresInvertColors />
    </View>
  );
}
