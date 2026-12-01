import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/**
 * 문제 줄 (한국어 뜻 · 질문) — 모든 문제가 같은 크기. 줄바꿈 뒤(힌트 · 읽기)는 아래에 작은 회색 글자로 떼어 그려요.
 * 따라 말하기 · 카드 문장 만들기 · 고르기가 같이 써요.
 */
export const PROMPT_TEXT: TextStyle = { fontFamily: Font.body900, fontSize: 22, lineHeight: 30, letterSpacing: -0.3 };

export function Prompt({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const [main, ...rest] = text.split('\n');
  return (
    <View style={styles.box}>
      <PText style={StyleSheet.flatten([PROMPT_TEXT, style])}>{main}</PText>
      {rest.length ? (
        <PText style={styles.sub} color={Colors.inkSub}>
          {rest.join('\n')}
        </PText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexShrink: 1, gap: 4 },
  sub: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20 },
});
