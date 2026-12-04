import { Image } from 'expo-image';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, View } from 'react-native';

import { useCanvasRect, usePalloloArt } from '@/state/av-catalog';

import { AV_BODY } from './av-assets';

/*
 * 팔로로 몸 그림 — 서버 에셋 카탈로그(GET /asset-catalog 의 pallolos, app-hub '에셋 관리 › 팔로로')의 그림으로 그려요.
 * 서버 그림은 공통 캔버스(680 × 580) 한 장이라, 몸 상자(520 × 332) 자리에 맞춰 캔버스를 바깥으로 넓혀 놓아요.
 * 서버 그림이 없을 때(가짜 서버 · 카탈로그 받기 전)만 앱 번들 몸 그림을 써요. 둘 다 없으면 기본 노랑 몸이에요.
 */

/**
 * 몸 그림 한 장 — 부모(몸 상자 비율 520:332 칸)를 꽉 채워요. 캔버스 그림은 몸 상자 밖으로 삐져나와요(투명한 여백).
 */
export function BodyArt({ code, style }: { code: string; style?: StyleProp<ViewStyle> }) {
  const art = usePalloloArt(code);
  const [x, y, w, h] = useCanvasRect();
  if (art) {
    const box = { position: 'absolute' as const, left: `${x * 100}%` as const, top: `${y * 100}%` as const, width: `${w * 100}%` as const, height: `${h * 100}%` as const };
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
        <Image source={{ uri: art.imageUrl }} style={box} contentFit="fill" cachePolicy="memory-disk" transition={0} accessible={false} accessibilityIgnoresInvertColors />
      </View>
    );
  }
  // 없어진 몸 코드(예: 예전 유료 그라데이션 몸 'g-sunset' · 저장된 모습에 남아 있어요)는 기본 노랑 몸으로 — 비워 두면 몸 없이 옷만 보였어요 (2026-12-03)
  const local = AV_BODY[code] ?? AV_BODY.yellow;
  if (!local) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Image source={local} style={StyleSheet.absoluteFill} contentFit="fill" cachePolicy="memory-disk" transition={0} accessible={false} accessibilityIgnoresInvertColors />
    </View>
  );
}
