import { useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { useKeyboardLift } from '@/components/ui/end-on-keyboard';
import { KeyboardLiftContext } from '@/lib/keyboard';

/**
 * 키보드가 올라오는 화면의 공통 바깥 칸 (KeyboardAvoidingView 자리에 그대로 써요): 키보드가 올라오면 안쪽 아래 칸(쓰기 칸 · 버튼)이
 * 키보드와 같은 프레임에 따라 올라가고, 스크롤 칸은 키보드 위끝까지 줄어요 (아이폰 · 안드로이드 · UI 스레드).
 * KeyboardAvoidingView 는 조금씩 늦게 따라왔고 (2026-12-04 폰 테스트), 안드로이드에선 아예 안 올라갔어요 (2026-12-08 APK).
 * 안의 아래 버튼 줄(ui/foot Foot)은 키보드가 올라오는 만큼 안전 영역 여백을 접어 키보드 위 10 에 붙어요.
 *
 * iosScrollInsets: 안쪽 ScrollView 가 아이폰에서 automaticallyAdjustKeyboardInsets 로 스스로 비키는 화면 (스크롤 칸만 감싸요).
 *   그 기능은 아이폰에만 있어서 안드로이드에선 칸이 키보드 밑에 남았어요 → 안드로이드에서만 이 칸이 키보드만큼 줄여요 (두 번 올라가지 않게).
 *   칸 아래 끝이 화면 아래에서 떨어진 만큼(아래 버튼 줄 등)은 빼고 줄여요 — 아래 버튼 줄은 아이폰처럼 키보드 뒤에 남아요.
 */
export function KeyboardLiftView({ children, iosScrollInsets = false }: { children: ReactNode; iosScrollInsets?: boolean }) {
  const box = useRef<ViewInstance>(null);
  const kb = useKeyboardLift(box);
  const on = !(iosScrollInsets && Platform.OS === 'ios');
  return (
    <View ref={box} onLayout={kb.onLayout} style={styles.flex}>
      <Animated.View style={[styles.flex, on && kb.style]}>
        <KeyboardLiftContext.Provider value={on ? kb.lift : null}>{children}</KeyboardLiftContext.Provider>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
});
