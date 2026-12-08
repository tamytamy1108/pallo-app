import { BAND_FADE_H, BandFade } from '@/components/lesson/band-fade';
import { BODY_GAP, BODY_TOP } from '@/components/lesson/lesson-ui';
import { useCallback, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type ScrollViewInstance, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardLift, useKeyboardPinEnd } from '@/components/ui/end-on-keyboard';
import { useFootPadStyle } from '@/components/ui/foot';
import { CARET_ROOM, keepInView, useShowFocusedOnKeyboard } from '@/components/ui/form-scroll';
import { Colors, ScrollEnd } from '@/constants/theme';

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
  const footPad = useFootPadStyle(kb.lift);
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
  useShowFocusedOnKeyboard(bodyBox, (target) => keepInView(target, bodyBox.current, pinRef.current, { current: pin.offset.value }, CARET_ROOM + BAND_FADE_H, true));
  return (
    <View ref={kbBox} onLayout={kb.onLayout} style={styles.flex}>
    <Animated.View style={[styles.flex, kb.style]}>
      <View ref={bodyBox} style={styles.flex}>
        <Animated.ScrollView
          ref={setScroll}
          style={styles.flex}
          contentContainerStyle={[styles.body, !foot && { paddingBottom: ScrollEnd + insets.bottom }, bodyStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={(w, h) => {
            pin.onContentSizeChange(w, h);
            onContentSize?.(h);
          }}>
          {children}
        </Animated.ScrollView>
      </View>
      {/* 아래 칸 자리: 앱 전체 아래 버튼 줄 규칙 (ui/foot) — 안전 영역 위 18 · 키보드가 올라오면 같은 프레임에 접혀 키보드 위 10 */}
      {foot ? (
        <Animated.View style={[styles.foot, footPad]} onLayout={(e) => onFootH?.(e.nativeEvent.layout.height)}>
          {/* 리액션 띠 위 흐림 (모든 문제 같은 BandFade) */}
          <BandFade />
          {foot}
        </Animated.View>
      ) : null}
    </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd 40 — 아래 칸 위 흐림(34)에 마지막 칸이 덮이지 않게 (2026-12-07)
  body: { paddingHorizontal: 20, paddingTop: BODY_TOP, paddingBottom: ScrollEnd, gap: BODY_GAP },
  foot: { paddingHorizontal: 20, paddingTop: 10, gap: 10, backgroundColor: Colors.cream },
});
