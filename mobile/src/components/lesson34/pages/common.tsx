import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FOOT } from '@/components/ui/foot';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { KEYBOARD_COVERS } from '@/lib/keyboard';

import { FootFade } from '../frame';
import { SUB } from '../ui';

/*
 * 단계 화면 공용 조각 (프로토타입 #study 의 .st-intro · .card · .st-foot · .st-stats · .st-tool).
 */

/** 회색 안내 문단 .st-intro */
export const Intro = ({ text }: { text: string }) => (
  <PText style={s.intro} color={SUB}>
    {text}
  </PText>
);

/** 흰 카드 .card (잉크 테두리 · 4px 그림자) */
export const PCard = ({ children, style, onLayout }: { children: ReactNode; style?: StyleProp<ViewStyle>; onLayout?: ViewProps['onLayout'] }) => <View style={StyleSheet.flatten([s.card, style])} onLayout={onLayout}>{children}</View>;

/** 아래 고정 칸 .st-foot — 자리는 앱 전체 아래 버튼 줄 규칙 (ui/foot): 안전 영역 위 18 · 키보드 위 10 */
export function PFoot({ children, keyboard = false }: { children: ReactNode; keyboard?: boolean }) {
  const insets = useSafeAreaInsets();
  if (keyboard && KEYBOARD_COVERS) return <PFootKeyboard bottom={FOOT.bottom + insets.bottom}>{children}</PFootKeyboard>;
  return (
    <View style={StyleSheet.flatten([s.foot, { paddingBottom: FOOT.bottom + insets.bottom }])}>
      <FootFade />
      {children}
    </View>
  );
}

/**
 * 키보드 바로 위에 붙는 아래 칸 (아이폰 · 안드로이드): 키보드가 올라오는 움직임과 같은 프레임에 따라 올라가요 (UI 스레드).
 * 내려가 있을 땐 홈 바 여백(bottom), 올라오면 키보드 위 10 — 두 값 중 큰 쪽이라 중간에 툭 튀지 않아요.
 * 안드로이드도 창이 줄지 않아서 (화면 끝까지 그리는 앱) 아이폰과 똑같이 올려요 — 전엔 안드로이드에서 쓰기 칸이 키보드에 가렸어요 (2026-12-08).
 */
function PFootKeyboard({ bottom, children }: { bottom: number; children: ReactNode }) {
  const kb = useAnimatedKeyboard();
  const st = useAnimatedStyle(() => ({ paddingBottom: Math.max(bottom, kb.height.value + FOOT.keyboard) }));
  return (
    <Animated.View style={[s.foot, st]}>
      <FootFade />
      {children}
    </Animated.View>
  );
}

/** 숫자 칸 .st-stats (큰 숫자 + 이름) */
export function Stats({ items }: { items: [string, string][] }) {
  return (
    <PCard style={s.stats}>
      {items.map(([b, l]) => (
        <View key={l} style={s.stat}>
          <PText style={s.statB}>{b}</PText>
          <PText style={s.statL} color={SUB}>
            {l}
          </PText>
        </View>
      ))}
    </PCard>
  );
}

/** 작은 알약 도구 .st-tool (전체 듣기 · 한국어) */
export function Tool({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} accessibilityLabel={label} style={StyleSheet.flatten([s.tool, on && s.toolOn])}>
      {icon}
      <PText style={s.toolT}>{label}</PText>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  intro: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 21.6, marginHorizontal: 2 },
  card: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: Colors.white, boxShadow: `4px 4px 0px ${Colors.ink}` },
  foot: { paddingHorizontal: 20, paddingTop: 10, gap: 10, backgroundColor: Colors.cream },
  stats: { flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 8 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statB: { fontFamily: Font.display, fontSize: 18, lineHeight: 24 },
  statL: { fontFamily: Font.body800, fontSize: 11.5, lineHeight: 16 },
  tool: { height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  toolOn: { backgroundColor: Colors.yellow },
  toolT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
});
