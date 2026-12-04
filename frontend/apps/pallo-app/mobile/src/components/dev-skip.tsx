import { StyleSheet, Text, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';

/**
 * 개발용 넘기기 단추 (개발 빌드 __DEV__ 에서만 · 실제 앱에서는 그리지 않아요).
 * 레슨을 확인할 때 문제를 하나하나 풀지 않고 [다음 ›] 다음 문제로 · [끝 ⏭] 이 단계를 바로 끝내고 축하 화면으로.
 * 점수는 그때까지 푼 것만 세요. 화면 오른쪽 위(위 줄 아래)에 작게 떠 있어요.
 */
export function DevSkip({ onNext, onFinish, top = 56 }: { onNext?: () => void; onFinish?: () => void; top?: number }) {
  if (!__DEV__ || (!onNext && !onFinish)) return null;
  return (
    <View style={[styles.wrap, { top }]} pointerEvents="box-none">
      {onNext ? (
        <Pressable onPress={onNext} accessibilityRole="button" accessibilityLabel="개발용 · 다음 문제로" hitSlop={4} style={styles.pill}>
          <Text style={styles.text}>다음 ›</Text>
        </Pressable>
      ) : null}
      {onFinish ? (
        <Pressable onPress={onFinish} accessibilityRole="button" accessibilityLabel="개발용 · 이 단계 끝내기" hitSlop={4} style={styles.pill}>
          <Text style={styles.text}>끝 ⏭</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', right: 10, zIndex: 50, flexDirection: 'row', gap: 6 },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(30,26,43,0.72)' },
  text: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
