import { useRef, type ReactNode } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { useKeyboardLift } from '@/components/ui/end-on-keyboard';

/**
 * KeyboardAvoidingView(behavior padding) 자리에 그대로 써요: 키보드가 올라오면 안쪽 아래 칸(쓰기 칸 · 버튼)이
 * 키보드와 같은 프레임에 따라 올라가요 (아이폰 · UI 스레드). KeyboardAvoidingView 는 조금씩 늦게 따라왔어요 (2026-12-04 폰 테스트).
 */
export function KeyboardLiftView({ children }: { children: ReactNode }) {
  const box = useRef<ViewInstance>(null);
  const kb = useKeyboardLift(box);
  return (
    <View ref={box} onLayout={kb.onLayout} style={styles.flex}>
      <Animated.View style={[styles.flex, kb.style]}>{children}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
});
