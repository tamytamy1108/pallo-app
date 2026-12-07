import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { PText } from '@/components/ui/text';

type Props = { children: string; style: StyleProp<TextStyle>; color?: string; /** 이보다 작게는 줄이지 않아요 (원래 크기의 비율) */ min?: number };

/**
 * 한 줄 글자 — 칸보다 길면 줄바꿈 대신 글자를 줄여요 (폰 · 웹 같게).
 * adjustsFontSizeToFit 는 웹에서 안 돼서, 칸 너비와 글자 본래 너비를 재서 크기를 정해요.
 */
export function FitText({ children, style, color, min = 0.55 }: Props) {
  const [box, setBox] = useState(0);
  const [natural, setNatural] = useState(0);
  const flat = StyleSheet.flatten(style) ?? {};
  const size = flat.fontSize ?? 14;
  // 글꼴 크기를 비율대로 줄여도 너비가 딱 비례하지는 않아서 (반올림 · 글자 간격) 4% 여유를 둬요.
  // 칸에 '거의 딱' 맞는 글도 줄여요 — onLayout 너비는 반올림돼서 48.27 인 글이 48 칸에 맞는 걸로 잡혀 'BO…' 로 잘렸어요 (2026-12-07)
  const scale = box && natural > box * 0.96 ? Math.max(min, Math.min(1, (box / natural) * 0.96)) : 1;
  const fit: TextStyle = scale < 1 ? { fontSize: size * scale, letterSpacing: (flat.letterSpacing ?? 0) * scale } : {};
  return (
    <View style={styles.box} onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
      <PText style={[style, fit]} color={color} numberOfLines={1}>
        {children}
      </PText>
      {/* 본래 크기로 한 번 더 그려 너비만 재요 (안 보이고 자리도 안 차지해요) */}
      <View style={styles.measure} pointerEvents="none" aria-hidden>
        <PText style={[style, styles.noWrap]} color={color} numberOfLines={1} onLayout={(e) => setNatural(e.nativeEvent.layout.width)}>
          {children}
        </PText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', minWidth: 0 },
  measure: { position: 'absolute', left: 0, top: 0, width: 4000, flexDirection: 'row', alignItems: 'flex-start', opacity: 0 },
  noWrap: { flexShrink: 0 },
});
