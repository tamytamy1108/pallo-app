import { useCallback, useEffect, type RefObject } from 'react';
import { Dimensions, Keyboard, Platform } from 'react-native';
import type Animated from 'react-native-reanimated';
import { measure, scrollTo, useAnimatedKeyboard, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useDerivedValue, useScrollOffset, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { KEYBOARD_COVERS } from '@/lib/keyboard';

const IOS = Platform.OS === 'ios';

/**
 * 대화 화면: 키보드가 올라오면 맨 아래(가장 최근 말)로 다시 내려가요.
 * 화면이 키보드만큼 줄어도 스크롤 자리는 그대로라, 방금 받은 질문이 쓰기 칸 · 키보드 밑으로 숨어서요 (2026-12-02).
 */
export function useEndOnKeyboard(scroll: RefObject<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>, on = true) {
  useEffect(() => {
    if (!on) return;
    const sub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), Platform.OS === 'ios' ? 120 : 40);
    });
    return () => sub.remove();
  }, [scroll, on]);
}

/**
 * 아래 입력 줄이 키보드와 같은 프레임에 오르내려요 (아이폰 · 안드로이드 · UI 스레드 · reanimated useAnimatedKeyboard).
 * 예전 KeyboardAvoidingView 는 키보드 알림이 JS 로 온 다음 따로 움직임을 시작해서, 입력 줄이 키보드보다 조금씩 늦게 따라왔어요 (2026-12-04 폰 테스트).
 * box: 화면을 채운 바깥 칸 — 그 아래 끝이 화면 아래에서 떨어진 만큼(홈 바 자리 등)은 빼고 올려요 (예전 keyboardVerticalOffset 과 같은 자리).
 * 돌려주는 onLayout 은 box 에, style 은 box 안 칸(Animated.View · flex 1)에 줘요. 그 칸의 아래 여백이 키보드만큼 늘어 스크롤 칸이 줄어들어요.
 * lift(올라간 만큼)는 useKeyboardPinEnd 와 KeyboardLiftContext(아래 버튼 줄 Foot 이 안전 영역 여백을 접어요)에 넘겨요.
 * 스크롤 칸에 automaticallyAdjustKeyboardInsets 를 같이 쓰지 않아요 (두 번 올라가며 서로 밀어요).
 * 안드로이드도 화면 끝까지 그리는 앱이라 창이 줄지 않아요 → 아이폰과 똑같이 올려요 (2026-12-08 APK: 전엔 안 올려서 입력칸이 키보드에 가려졌어요).
 * 안드로이드 키보드 높이는 내비게이션 바 자리까지 (화면 아래 끝부터) — 아이폰과 같은 기준이에요.
 */
export function useKeyboardLift(box: RefObject<{ measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null>) {
  const kb = useAnimatedKeyboard();
  // box 아래 끝 ~ 화면 아래 끝
  const below = useSharedValue(0);
  const measureBox = useCallback(() => {
    box.current?.measureInWindow((_x, y, _w, h) => below.set(Math.max(0, Math.round(Dimensions.get('window').height - (y + h)))));
  }, [box, below]);
  // 화면이 밀려 들어오는 중에 잰 값일 수 있어서, 키보드가 올라오기 시작할 때(아이폰) 한 번 더 재요
  useEffect(() => {
    if (!IOS) return;
    const sub = Keyboard.addListener('keyboardWillShow', measureBox);
    return () => sub.remove();
  }, [measureBox]);
  const lift = useDerivedValue(() => (KEYBOARD_COVERS ? Math.max(0, kb.height.value - below.value) : 0));
  const style = useAnimatedStyle(() => ({ paddingBottom: lift.value }));
  return { onLayout: measureBox, style, lift };
}

/** 맨 아래로 여길 틈 (이만큼 위면 '맨 아래를 보고 있었다') */
const END_SLACK = 24;

/**
 * useKeyboardLift 로 줄어드는 스크롤 칸: 맨 아래(최근 말 · 마지막 칸)를 보고 있었으면, 칸이 줄고 늘 때 같은 프레임에 맨 아래를 붙잡아요 (UI 스레드).
 * 예전엔 칸이 다 줄어든 뒤 scrollToEnd · automaticallyAdjustKeyboardInsets 가 따로 움직여 글이 입력 줄 뒤로 숨었다가 늦게 따라 올라왔어요 (2026-12-04).
 * 위쪽을 읽고 있었으면 그대로 둬요. ref 는 Animated.ScrollView 에, onContentSizeChange 는 그 스크롤 칸에 줘요.
 */
export function useKeyboardPinEnd(lift: SharedValue<number>) {
  const ref = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(ref);
  const contentH = useSharedValue(0);
  useAnimatedReaction(
    () => lift.value,
    (now, prev) => {
      if (prev == null || now === prev) return;
      const m = measure(ref);
      if (!m) return;
      // 지금 칸 높이는 바로 앞 프레임(prev) 기준이에요
      if (offset.value < contentH.value - m.height - END_SLACK) return;
      scrollTo(ref, 0, Math.max(0, contentH.value - (m.height - (now - prev))), false);
    },
  );
  const onContentSizeChange = useCallback((_w: number, h: number) => contentH.set(h), [contentH]);
  return { ref, offset, onContentSizeChange };
}
