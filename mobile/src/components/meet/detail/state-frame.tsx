import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SafeAreaView } from '@/components/ui/safe-area';
import { TopBar } from '@/components/ui/top-bar';
import { Colors } from '@/constants/theme';

/**
 * 번개 · 동아리 상세를 받는 중 · 못 찾음 · 실패일 때의 빈 화면 — 위 줄(뒤로)만 있어요.
 * 전엔 상태 바 바로 아래에 빙글빙글만 떠서 뒤로 갈 길이 없었어요 (챌린지 상세 Frame 과 같아요 · 2026-12-09 속도 점검)
 */
export function DetailStateFrame({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <TopBar fallback="/lounge" />
      <View style={styles.body}>{children}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  body: { flex: 1 },
});
