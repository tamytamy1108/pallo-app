import { Platform, StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';

import { PText } from './text';

/**
 * 가리기: 문장 자리는 그대로 두고 글자를 안 보이게 해요.
 * 웹만 '투명 글자 + 흐린 그림자'로 흐리게 보여요. 폰은 그 방식이 안 돼요 — 안드로이드는 그림자를 글자 모양 그대로 그려서 다 읽혔고
 * (테스트 앱 2026-12-10 '영어 가리기 눌렀을 때 영어 안 가려짐'), 일본어 요미가나 줄은 따로 그려져서 그대로 보였어요.
 * 그래서 폰은 글자를 아예 안 그리고(opacity 0 — 요미가나 포함) 그 자리에 반투명 막대를 덮어요.
 */
export function BlindText({ hidden, style, webBlur, cover, children }: { hidden: boolean; style: TextStyle; webBlur: TextStyle; cover: ViewStyle; children: string }) {
  if (!hidden) return <PText style={style}>{children}</PText>;
  if (Platform.OS === 'web') return <PText style={[style, webBlur]}>{children}</PText>;
  return (
    <View testID="listen-blind">
      <View style={{ opacity: 0 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <PText style={style}>{children}</PText>
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, cover]} />
    </View>
  );
}
