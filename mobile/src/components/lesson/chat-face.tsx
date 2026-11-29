import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';

/** AI 대화 · 질문 말풍선의 얼굴 크기 (모든 레벨 같아요) */
export const CHAT_FACE = 40;

/**
 * 팔로로 프사: 연노랑 동그라미 안에 노랑 팔로로 (AI 대화 · 질문 말풍선 모두 같은 모양 · 사용자 결정 2026-11-29).
 * 인물은 같은 크기 동그란 사진 (lesson-ui Avatar · size CHAT_FACE).
 */
export function PalloFace({ size = CHAT_FACE }: { size?: number }) {
  return (
    <View style={StyleSheet.flatten([styles.face, { width: size, height: size, borderRadius: size / 2 }])}>
      <Image source={require('@/assets/characters/c-upright-yellow.png')} style={{ width: size * 0.85, height: size * 0.75 }} contentFit="contain" accessibilityIgnoresInvertColors />
    </View>
  );
}

const styles = StyleSheet.create({
  face: { borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#FFF6BF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
