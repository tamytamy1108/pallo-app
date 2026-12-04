import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/**
 * Lv.3 한국어 뜻: 처음엔 숨기고 '뜻 보기'를 누르면 보여요 (2026-12-02 · 예문 · 지문 · 독해 질문 · 말풍선 · 일기 모두 같은 규칙).
 * 영어를 먼저 읽고, 막히면 눌러서 확인해요. 한 번 열면 그 화면에선 열린 채로 있어요.
 */
export function KoReveal({ text, style, color = Colors.inkSub }: { text?: string; style?: StyleProp<TextStyle>; color?: string }) {
  const [on, setOn] = useState(false);
  if (!text) return null;
  if (on) {
    return (
      <PText style={StyleSheet.flatten([st.ko, style])} color={color}>
        {text}
      </PText>
    );
  }
  return (
    <Pressable onPress={() => setOn(true)} accessibilityRole="button" accessibilityLabel="한국어 뜻 보기" hitSlop={8} style={st.pillWrap}>
      <View style={st.pill}>
        <PText style={st.pillT} color={Colors.inkSub}>
          뜻 보기
        </PText>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  ko: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  pillWrap: { alignSelf: 'flex-start' },
  pill: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999, borderWidth: 1.5, borderColor: '#D9D1BF', backgroundColor: '#FBF8F1' },
  pillT: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 17 },
});
