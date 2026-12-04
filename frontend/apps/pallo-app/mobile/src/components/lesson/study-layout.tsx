import { LinearGradient } from 'expo-linear-gradient';
import { BODY_GAP, BODY_TOP } from '@/components/lesson/lesson-ui';
import { useCallback, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type ScrollViewInstance, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardLift, useKeyboardPinEnd } from '@/components/ui/end-on-keyboard';
import { CARET_ROOM, keepInView, useShowFocusedOnKeyboard } from '@/components/ui/form-scroll';
import { Colors } from '@/constants/theme';

/**
 * 단계 화면 틀 (프로토타입 #study .st-body + .st-foot): 위는 스크롤, 아래 버튼 · 탭은 화면 맨 아래 고정.
 * onFootH: 아래 높이 (보라 팔로가 버튼 위 빈 곳에서 나오게)
 */
export function StudyLayout({
  children,
  foot,
  scrollRef,
  onFootH,
  onContentSize,
  bodyStyle,
}: {
  children: ReactNode;
  foot?: ReactNode;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  onFootH?: (h: number) => void;
  onContentSize?: (h: number) => void;
  bodyStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  // 키보드가 올라오면 아래 조작 묶음(쓰기 칸 · 버튼)이 키보드와 같은 프레임에 따라 올라가요 (UI 스레드 · 2026-12-04 상황 맵 AI 대화와 같은 고침)
  // 맨 아래를 보고 있었으면 본문도 같이 붙어 올라가요
  const kbBox = useRef<ComponentRef<typeof View>>(null);
  const kb = useKeyboardLift(kbBox);
  const pin = useKeyboardPinEnd(kb.lift);
  // 화면이 들고 있는 스크롤 ref(맨 아래로 내리기 등)에도 같은 스크롤 칸을 이어 줘요
  const pinRef = pin.ref;
  const setScroll = useCallback(
    (node: Animated.ScrollView | null) => {
      pinRef(node);
      if (scrollRef) scrollRef.current = node;
    },
    [pinRef, scrollRef],
  );
  // 본문 안 글 칸(내 문단 고치기 등)을 누르면 키보드가 올라온 뒤 그 칸이 아래 조작 묶음 위로 보이게 (예전 automaticallyAdjustKeyboardInsets 가 하던 일)
  const bodyBox = useRef<ViewInstance>(null);
  useShowFocusedOnKeyboard(bodyBox, (target) => keepInView(target, bodyBox.current, pinRef.current, { current: pin.offset.value }, CARET_ROOM + FADE_H, true));
  return (
    <View ref={kbBox} onLayout={kb.onLayout} style={styles.flex}>
    <Animated.View style={[styles.flex, kb.style]}>
      <View ref={bodyBox} style={styles.flex}>
        <Animated.ScrollView
          ref={setScroll}
          style={styles.flex}
          contentContainerStyle={[styles.body, !foot && { paddingBottom: 30 + insets.bottom }, bodyStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={(w, h) => {
            pin.onContentSizeChange(w, h);
            onContentSize?.(h);
          }}>
          {children}
        </Animated.ScrollView>
        {foot ? <LinearGradient colors={['rgba(251,246,234,0)', Colors.cream]} style={styles.fade} pointerEvents="none" /> : null}
      </View>
      {foot ? (
        <View style={StyleSheet.flatten([styles.foot, { paddingBottom: 16 + insets.bottom }])} onLayout={(e) => onFootH?.(e.nativeEvent.layout.height)}>
          {foot}
        </View>
      ) : null}
    </Animated.View>
    </View>
  );
}

/** 스크롤 칸 아래를 덮는 흐림 높이 */
const FADE_H = 18;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: 20, gap: BODY_GAP },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FADE_H },
  foot: { paddingHorizontal: 20, paddingTop: 10, gap: 10, backgroundColor: Colors.cream },
});
