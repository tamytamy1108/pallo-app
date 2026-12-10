import { router } from '@/lib/router';
import { Stack } from 'expo-router/js-stack';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '@/components/ui/pressable';
import { SCREEN } from '@/lib/transitions';
import { Foot } from '@/components/ui/foot';
import { KeyboardFill, KeyboardLift, SHEET_MOTION, SheetFooterContext, SheetGrab, type SheetMotion } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { EASE } from '@/lib/motion';
import { FormScrollContext, KeepVisibleContext, useFormScroll, useShowFocusedOnKeyboard } from '@/components/ui/form-scroll';
import { ScrollHostContext } from '@/components/ui/field-jump';

/**
 * 시트 모양 화면 (프로토타입 #lgSheet.tall — 이벤트 제안 · 번개 열기 · 동아리 만들기 같은 긴 폼).
 * 주소가 있는 화면(/events/propose 등)이라 공통 Sheet 대신 같은 모양을 화면으로 그려요: 어두운 바탕 · 크림 · 잉크 2px · 위 모서리 28 · 아래 고정 버튼.
 */
export function SheetPage({
  title,
  label,
  children,
  footer,
  beforeClose,
  motion,
}: {
  title: string;
  label: string;
  children: ReactNode;
  footer: ReactNode;
  /** 바깥을 눌러 닫기 전에 — false 면 안 닫아요 (적던 폼 확인 창 · ui/leave-guard hold). 확인 뒤 close 를 불러 닫아요 */
  beforeClose?: (close: () => void) => boolean;
  /** 올라오기 · 내려가기 시간 바꾸기 — 안 넘긴 값은 SHEET_MOTION 그대로 (바탕은 화면 전환이 어둡게 해요) */
  motion?: Partial<Pick<SheetMotion, 'enterMs' | 'exitMs'>>;
}) {
  const insets = useSafeAreaInsets();
  // keepCaret: 길게 쓰는 칸이 늘어나도 쓰는 줄이 아래 버튼 · 키보드에 가리지 않게
  const [formScroll, formBox, onFormScroll, revealNext, keepCaret, showFocused] = useFormScroll();
  // 칸(상세 주소 등)을 눌러 키보드가 올라오면 그 칸이 키보드 · 아래 버튼 위로 다 보이게
  useShowFocusedOnKeyboard(formBox, showFocused);
  // 빠진 칸으로 데려가기 (ui/field-jump)
  const scrollY = useRef(0);
  const host = useMemo(() => ({ scroll: formScroll, box: formBox, y: scrollY }), [formScroll, formBox]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    onFormScroll(e);
    scrollY.current = e.nativeEvent.contentOffset.y;
  };
  const still = useReducedMotion();
  const enterMs = still ? 0 : (motion?.enterMs ?? SHEET_MOTION.enterMs);
  const exitMs = still ? 0 : (motion?.exitMs ?? SHEET_MOTION.exitMs);
  const y = useSharedValue(still ? 0 : 1);
  useEffect(() => {
    y.set(withTiming(0, { duration: enterMs, easing: EASE }));
  }, [enterMs, y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: `${y.value * 100}%` }] }));
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/event'));
  // 닫을 때도 시트가 아래로 내려간 뒤 화면을 닫아요 (공통 Sheet 와 같은 시간 · SHEET_MOTION)
  const close = () => {
    if (still) return leave();
    y.set(
      withTiming(1, { duration: exitMs, easing: EASE }, (done) => {
        if (done) runOnJS(leave)();
      }),
    );
  };
  // 바깥을 누르면: 적던 폼이면 먼저 물어요 (beforeClose)
  const tryClose = () => {
    if (!beforeClose || beforeClose(close)) close();
  };
  return (
    <View style={styles.root}>
      <Stack.Screen options={SCREEN.overlayFade} />
      <Pressable style={styles.dim} onPress={tryClose} accessibilityRole="button" accessibilityLabel="닫기" />
      {/* 키보드 뒤까지 시트 바탕이 이어지게 (시트와 키보드가 따로 떠 보이지 않게) */}
      <KeyboardFill screen />
      {/* 앱 화면이라 아이폰 · 안드로이드 모두 키보드와 같은 프레임에 올라가요 (안드로이드도 창이 줄지 않아요) */}
      <KeyboardLift style={styles.kav} screen>
        <Animated.View style={[styles.sheet, { marginTop: insets.top + 72 }, st]} accessibilityLabel={label} accessibilityViewIsModal>
          <SheetGrab style={styles.grab} />
          {/* 하나 고르면 다음 칸이 보이게 올려 줘요 (ui/form-scroll) */}
          <View ref={formBox} collapsable={false} style={styles.scrollBox}>
            <ScrollView ref={formScroll} onScroll={onScroll} scrollEventThrottle={32} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
              <ScrollHostContext.Provider value={host}>
                <FormScrollContext.Provider value={revealNext}>
                  <KeepVisibleContext.Provider value={keepCaret}>
                    <PText variant="title" accessibilityRole="header">
                      {title}
                    </PText>
                    {children}
                  </KeepVisibleContext.Provider>
                </FormScrollContext.Provider>
              </ScrollHostContext.Provider>
            </ScrollView>
          </View>
          {/* 앱 전체 아래 버튼 줄 규칙 (ui/foot): 안전 영역 위 18 · 키보드가 올라오면 키보드 위 10 (같은 프레임에) */}
          <SheetFooterContext.Provider value>
            <Foot kind="sheet">{footer}</Foot>
          </SheetFooterContext.Provider>
        </Animated.View>
      </KeyboardLift>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollBox: { flex: 1 },
  root: { flex: 1, justifyContent: 'flex-end' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(30,26,43,0.45)' },
  kav: { flex: 1, justifyContent: 'flex-end' },
  sheet: { flex: 1, backgroundColor: Colors.cream, borderWidth: 2, borderBottomWidth: 0, borderColor: Colors.ink, borderTopLeftRadius: Radius.sheet, borderTopRightRadius: Radius.sheet, overflow: 'hidden' },
  grab: { alignSelf: 'center', marginTop: 12, marginBottom: 4 },
  // 공통 Sheet 와 같게: 손잡이 아래 4 + 12 = 16 뒤 제목 · 마지막 칸 → 아래 버튼 줄 12 · 버튼 줄 위 선 1.5 (전엔 8 · 20 · 1 — 간격 점검 2026-12-07)
  body: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, gap: 12 },
});
