import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedKeyboard, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '@/components/ui/pressable';
import { Colors, Radius } from '@/constants/theme';
import { dismissKeyboardBehind, KEYBOARD_COVERS, KeyboardLiftContext, useKeyboardFillStyle, useKeyboardShown } from '@/lib/keyboard';
import { EASE } from '@/lib/motion';

import { ScrollHostContext } from './field-jump';
import { FOOT, Foot } from './foot';
import { FormScrollContext, KeepVisibleContext, useFormScroll, useShowFocusedOnKeyboard } from './form-scroll';
import { NestedSheets, useSheetLayer } from './sheet-stack';
import { PText } from './text';
import { ToastView, useToastLayer } from './toast';

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** 아래 고정 행동 버튼 자리 (신청하기 · 보내기 등). 버튼이 여럿이면 칸을 똑같이 나눠요 (프로토타입 .lg-sfoot · .lg-sbtns) */
  footer?: ReactNode;
  /** 키 큰 시트: 화면 84% 높이로 고정 (프로토타입 #lgSheet.tall — 댓글 창 · 긴 만들기 시트) */
  tall?: boolean;
  /** false 면 children 을 스크롤 없이 그대로 둬요 (안쪽 목록이 따로 스크롤하고 아래 입력칸이 붙는 시트) */
  scroll?: boolean;
  /** 내용 칸 사이 간격 (기본 12 — #lgSheet { gap: 12px }) */
  gap?: number;
  /** 닫히는 움직임이 다 끝난 뒤 (다음 시트를 이어서 열 때) */
  onClosed?: () => void;
  /** 화면 읽기 이름 (없으면 title) */
  label?: string;
  /** false 면 바깥 누르기 · 끌어내리기 · 뒤로 가기로 안 닫혀요 */
  dismissible?: boolean;
  /** 내용 칸 스타일 덧붙이기 */
  contentStyle?: StyleProp<ViewStyle>;
  /** 이 값이 바뀌면 내용을 맨 위로 (같은 시트에서 단계를 넘길 때 — 체험 신청) */
  scrollKey?: string | number;
  /** 바깥 누르기 · 끌어내리기 · 뒤로 가기로 닫기 전에 — false 면 안 닫고 제자리로 (적던 폼 확인 창 · ui/leave-guard hold) */
  beforeClose?: () => boolean;
  /** 움직임 시간 바꾸기 — 안 넘긴 값은 SHEET_MOTION 그대로 (움직임 줄이기 설정이면 모두 0) */
  motion?: Partial<SheetMotion>;
};

/** 시트 움직임 시간(ms) */
export type SheetMotion = {
  /** 시트가 올라오는 시간 */
  enterMs: number;
  /** 시트가 내려가는 시간 */
  exitMs: number;
  /** 바탕이 어두워지는 시간 */
  dimInMs: number;
  /** 바탕이 밝아지는 시간 */
  dimOutMs: number;
};

/** 시트 움직임 기본값 — 프로토타입 .55초는 폰에서 느려서 짧게 (2026-11-26) */
export const SHEET_MOTION: SheetMotion = { enterMs: 380, exitMs: 280, dimInMs: 220, dimOutMs: 220 };

/** 시트 손잡이 막대 — 공통 Sheet 와 시트 모양 화면(event/sheet-page)이 같이 써요 */
export function SheetGrab({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.grab, style]} />;
}

const CLOSE_DRAG = 110;

/** 아래 고정 칸 안인지 (칸 안 버튼은 비활성일 때 흐리게 — .lg-sfoot .lg-btn:disabled { opacity: .45 }) */
export const SheetFooterContext = createContext(false);

/**
 * 아래에서 올라오는 시트 (프로토타입 .sheet + #lgSheet: 크림 · 잉크 2px · 위 모서리 28px · 연한 손잡이 · 최대 92%).
 * 움직임: 바탕은 제자리에서 어두워지고, 시트만 --ease 로 올라와요 (시간은 SHEET_MOTION · motion 으로 바꿔요). 손잡이를 아래로 끌면 닫혀요.
 * 시트가 떠 있는 동안 토스트는 시트 안에 그려요 (네이티브 Modal 위로 보이게).
 * 담당: 공통 부품. props 는 바꾸지 않아요(늘리기만).
 */
/** 시트가 다 닫힌 뒤에 할 일 (다른 화면으로 가기 등). 시트를 닫는 onClose() 바로 다음에 불러요 */
const afterClose: (() => void)[] = [];
const IOS = Platform.OS === 'ios';
/** 아이폰 Modal 신호(onShow · onDismiss)가 안 올 때 기다리는 시간 */
const SHOW_FALLBACK_MS = 400;
const DISMISS_FALLBACK_MS = 500;
export function runAfterSheetClose(fn: () => void) {
  afterClose.push(fn);
}
function flushAfterClose() {
  afterClose.splice(0).forEach((fn) => fn());
}

export function Sheet({ open, onClose, title, children, footer, tall = false, scroll = true, gap = 12, onClosed, label, dismissible = true, contentStyle, scrollKey, beforeClose, motion }: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const still = useReducedMotion();
  // 움직임 시간 — 넘긴 값만 기본값 위에 (움직임 줄이기면 0)
  const ms = (k: keyof SheetMotion) => (still ? 0 : (motion?.[k] ?? SHEET_MOTION[k]));
  const enterMs = ms('enterMs');
  const exitMs = ms('exitMs');
  const dimInMs = ms('dimInMs');
  const dimOutMs = ms('dimOutMs');
  // 닫히는 움직임 동안에도 Modal 을 남겨 둬요 (열릴 땐 그리는 중에 바로 켜요).
  // 아이폰: 처음부터 열린 채로 그려지는 시트(챌린지 열기 등 겹쳐 뜨는 화면)는 화면이 자리 잡은 다음 프레임에 Modal 을 띄워요.
  // 같은 커밋에 띄우면 아이폰이 Modal 을 못 띄우고, 투명한 겹친 화면만 남아 화면이 멈춘 것처럼 돼요
  const [ready, setReady] = useState(!IOS);
  useEffect(() => {
    if (ready) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [ready]);
  const [mounted, setMounted] = useState(open && ready);
  if (open && ready && !mounted) setMounted(true);
  // 떠 있는 동안만 키보드를 지켜봐요 (닫힌 시트는 키보드가 오르내려도 다시 그리지 않게)
  const kb = useKeyboardShown(mounted);
  const showToastHere = useToastLayer(mounted);
  const layerId = useId();

  const shown = useSharedValue(0);
  const dim = useSharedValue(0);
  const sheetH = useSharedValue(winH);
  const drag = useSharedValue(0);

  // 닫힌 뒤 부를 함수는 최신 것을 써요
  const closedRef = useRef(onClosed);
  useEffect(() => {
    closedRef.current = onClosed;
  }, [onClosed]);
  // 아이폰은 Modal 이 실제로 내려간 뒤(onDismiss)에 알려요 — 그 전에 다른 화면 · 시트를 열면 막혀서 아무 일도 안 일어나요.
  // onDismiss 가 안 오는 경우를 대비해 잠깐 뒤에는 그냥 알려요 (두 번은 안 불러요)
  const closing = useRef(false);
  // Modal 이 지금 떠 있는지 (아이폰 onShow) · 최신 open
  const presented = useRef(false);
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  const closed = useCallback(() => {
    if (!closing.current) return;
    closing.current = false;
    closedRef.current?.();
    flushAfterClose();
  }, []);
  const finishClose = useCallback(() => {
    closing.current = true;
    presented.current = false;
    setMounted(false);
    if (!IOS) closed();
    else setTimeout(closed, DISMISS_FALLBACK_MS);
  }, [closed]);
  const onDismiss = closed;

  // 올라오는 움직임: 아이폰은 Modal 이 실제로 뜬 뒤(onShow)에 시작해요 (뜨기 전에 움직이면 시트가 화면 밖에 남을 수 있어요)
  const enter = useCallback(() => {
    drag.set(0);
    shown.set(withTiming(1, { duration: enterMs, easing: EASE }));
    dim.set(withTiming(1, { duration: dimInMs }));
  }, [drag, shown, dim, enterMs, dimInMs]);
  const onShow = useCallback(() => {
    presented.current = true;
    if (openRef.current) enter();
  }, [enter]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      // 뒤 화면에서 쓰던 키보드가 남아 있으면 내려요 — 안 그러면 시트 아래 버튼(확인 · 신청하기)을 덮어요
      if (!wasOpen.current) dismissKeyboardBehind();
      wasOpen.current = true;
      if (!IOS || presented.current) {
        enter();
        return;
      }
      // onShow 가 안 오는 경우를 대비해 잠깐 뒤에는 그냥 올려요
      const t = setTimeout(() => {
        if (openRef.current && !presented.current) enter();
      }, SHOW_FALLBACK_MS);
      return () => clearTimeout(t);
    } else if (wasOpen.current) {
      wasOpen.current = false;
      // 키보드도 지금 같이 내려요 — 전에는 시트가 다 내려가 Modal 이 사라진 뒤에야 입력칸이 없어져 키보드가 따로 내려갔어요.
      // 시트를 키보드 위로 올려 둔 여백(KeyboardLift)은 키보드와 같은 프레임에 줄어서, 시트 · 키보드가 함께 내려가요 (2026-11-26)
      if (Keyboard.isVisible()) Keyboard.dismiss();
      dim.set(withTiming(0, { duration: dimOutMs }));
      shown.set(
        withTiming(0, { duration: exitMs, easing: EASE }, (done) => {
          if (done) runOnJS(finishClose)();
        }),
      );
    }
  }, [open, shown, dim, enter, finishClose, exitMs, dimOutMs]);

  // 하나 고르면 다음 칸이 보이게 올려 줘요 (ui/form-scroll)
  // 길게 쓰는 칸이 늘어나면 쓰는 줄이 아래 버튼 · 키보드에 가리지 않게 따라 내려가요 (keepCaret)
  const [scrollRef, formBox, onFormScroll, revealNext, keepCaret, showFocused] = useFormScroll();
  // 빠진 칸으로 데려가기 (ui/field-jump)
  const scrollY = useRef(0);
  const host = useMemo(() => ({ scroll: scrollRef, box: formBox, y: scrollY }), [scrollRef, formBox]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    onFormScroll(e);
    scrollY.current = e.nativeEvent.contentOffset.y;
  };
  // 칸을 눌러 키보드가 올라오면 그 칸이 키보드 · 아래 버튼 위로 보이게
  useShowFocusedOnKeyboard(formBox, showFocused);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey, scrollRef]);

  // 바깥을 누르거나 끌어 닫을 때: 키보드는 누른 그 순간 내려요. 부모가 open=false 로 다시 그린 뒤(effect)에 내리면
  // 무거운 화면(피드 · 상세)에선 그 사이만큼 키보드가 늦게 내려가기 시작했어요 (2026-11-27)
  const requestClose = useCallback(() => {
    if (!dismissible) return;
    Keyboard.dismiss();
    if (beforeClose && !beforeClose()) {
      drag.set(withTiming(0, { duration: 250, easing: EASE }));
      return;
    }
    onClose();
  }, [dismissible, onClose, beforeClose, drag]);

  // 손잡이를 아래로 끌면 따라 내려오고, 충분히 끌었거나 빨리 튕기면 닫아요
  const pan = Gesture.Pan()
    .enabled(dismissible)
    .activeOffsetY([-8, 8])
    .onUpdate((e) => {
      drag.set(e.translationY > 0 ? e.translationY : e.translationY / 4);
    })
    .onEnd((e) => {
      if (e.translationY > CLOSE_DRAG || e.velocityY > 900) runOnJS(requestClose)();
      else drag.set(withTiming(0, { duration: 250, easing: EASE }));
    });

  const sheetAnim = useAnimatedStyle(() => ({
    transform: [{ translateY: drag.get() + (1 - shown.get()) * sheetH.get() * 1.1 }],
  }));
  const dimAnim = useAnimatedStyle(() => ({ opacity: dim.get() }));

  // 아래 여백: 버튼 칸이 있으면 그 칸이, 키 큰 시트는 스크롤 안쪽이 안전 영역까지 챙겨요.
  // 안드로이드: 시트 창(Modal)은 내비게이션 바 뒤까지 그려서, 앱 화면의 안전 영역(0일 수 있어요)이 아니라
  // 시트 창 안에서 잰 값을 써요 (안 그러면 아래 버튼이 내비게이션 바에 가려져요)
  const bottomOf = (modal: { bottom: number } | null) => (kb ? 0 : Math.max(insets.bottom, modal?.bottom ?? 0));
  const body = (
    <>
      {title ? (
        <PText variant="title" accessibilityRole="header">
          {title}
        </PText>
      ) : null}
      {children}
    </>
  );

  const node = (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={requestClose} onShow={IOS ? onShow : undefined} onDismiss={IOS ? onDismiss : undefined} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>
        <SafeAreaInsetsContext.Consumer>
          {(modalInsets) => {
            const bottom = bottomOf(modalInsets);
            const padBottom = footer || tall ? 0 : 30 + bottom;
            const scrollPadBottom = footer ? 12 : tall ? 30 + bottom : 0;
            // 시트 위로 늘 빈 곳을 남겨요 (상태 바 + 72) → 바깥을 눌러 닫을 수 있게 (키보드가 올라와도)
            const topGap = Math.max(insets.top, modalInsets?.top ?? 0) + 72;
            return (
              <GestureHandlerRootView style={styles.fill}>
                <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dimAnim]}>
                  <Pressable style={styles.fill} onPress={requestClose} accessibilityRole="button" accessibilityLabel="닫기" />
                </Animated.View>
                <KeyboardFill />
                <KeyboardLift style={[styles.root, { paddingTop: topGap }]}>
                  <Animated.View
                    accessibilityViewIsModal
                    accessibilityLabel={label ?? title}
                    onLayout={(e) => sheetH.set(e.nativeEvent.layout.height)}
                    style={[styles.sheet, tall ? styles.tall : styles.auto, { maxHeight: tall ? '84%' : '100%', paddingBottom: padBottom }, sheetAnim]}>
                    <GestureDetector gesture={pan}>
                      <View style={[styles.grabZone, { paddingBottom: 4 + gap }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <SheetGrab />
                      </View>
                    </GestureDetector>
                    {scroll ? (
                      <View ref={formBox} collapsable={false} style={tall ? styles.fill : styles.shrink}>
                        <ScrollView
                          ref={scrollRef}
                          onScroll={onScroll}
                          scrollEventThrottle={32}
                          bounces={false}
                          keyboardShouldPersistTaps="handled"
                          showsVerticalScrollIndicator={false}
                          style={tall ? styles.fill : styles.shrink}
                          contentContainerStyle={[{ gap, paddingHorizontal: 18, paddingBottom: scrollPadBottom }, contentStyle]}>
                          <ScrollHostContext.Provider value={host}>
                            <FormScrollContext.Provider value={revealNext}>
                              <KeepVisibleContext.Provider value={keepCaret}>{body}</KeepVisibleContext.Provider>
                            </FormScrollContext.Provider>
                          </ScrollHostContext.Provider>
                        </ScrollView>
                      </View>
                    ) : (
                      <View style={[tall ? styles.fill : styles.shrink, { gap, paddingHorizontal: 18 }, contentStyle]}>{body}</View>
                    )}
                    {footer ? (
                      <SheetFooterContext.Provider value>
                        {/* 앱 전체 아래 버튼 줄 규칙 (ui/foot): 안전 영역 위 18 · 키보드가 올라오면 키보드 위 10 */}
                        <Foot kind="sheet" inset={Math.max(insets.bottom, modalInsets?.bottom ?? 0)} keyboardUp={kb}>
                          {footer}
                        </Foot>
                      </SheetFooterContext.Provider>
                    ) : null}
                  </Animated.View>
                </KeyboardLift>
                {showToastHere ? <ToastView /> : null}
                {/* 이 시트가 떠 있는 동안 연 다른 시트 (아이폰은 여기 안에 그려야 떠요) */}
                <NestedSheets id={layerId} />
              </GestureHandlerRootView>
            );
          }}
        </SafeAreaInsetsContext.Consumer>
      </SafeAreaProvider>
    </Modal>
  );
  const inParent = useSheetLayer(layerId, mounted, open, node);
  // 웹에서는 열려 있을 때만 Modal 을 그려요 (아이폰은 닫힘 onDismiss 를 받아야 해서 그대로 둬요): 웹(react-native-web)은 Modal 을 처음 그릴 때 body 맨 끝에 자리를 만들어서,
  // 앱 시작 때부터 그려 두면 나중에 연 시트(댓글 등) 밑에 깔려요. 열 때 새로 그려야 늘 맨 위에 떠요
  if (!mounted && Platform.OS === 'web') return null;
  return inParent ? null : node;
}

/**
 * 시트 안 맨 아래 칸(댓글 입력 줄 등)의 아래 여백: base + 홈 바 · 내비게이션 바 자리.
 * 시트 창 안에서 재야 맞아서 (안드로이드는 앱 화면 값이 0일 수 있어요) 이 칸을 시트 안에 그려요.
 * 키보드가 올라오면 base 만 — 키보드만큼 올라간 칸(KeyboardLift) 안이면 안전 영역 여백을 키보드와 같은 프레임에 접어요.
 */
export function SheetBottom({ base, style, children }: { base: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const lift = useContext(KeyboardLiftContext);
  const kb = useKeyboardShown(!lift);
  const inset = insets.bottom;
  const pad = useAnimatedStyle(() => ({ paddingBottom: base + (lift ? Math.max(0, inset - lift.value) : kb ? 0 : inset) }));
  return <Animated.View style={[style, pad]}>{children}</Animated.View>;
}

/** 키보드가 떠 있을 때 아래 버튼 밑 여백 (앱 전체 아래 버튼 줄 규칙 ui/foot FOOT.keyboard) */
export const KB_FOOT_PAD = FOOT.keyboard;

/**
 * 키보드가 올라오는 동안을 키보드와 같은 프레임에 움직일 수 있는지 (reanimated useAnimatedKeyboard).
 * 아이폰: 어디서나. 안드로이드: 앱 화면에서만 — 시트(네이티브 Modal)는 따로 뜬 창이라 움직임이 안 오고 키보드 알림만 와요.
 */
const animatedHere = (screen: boolean) => IOS || (Platform.OS === 'android' && screen);

/**
 * 키보드 뒤(둥근 모서리 · 옆 틈)까지 시트 크림 바탕이 이어지게 — 시트 아래 끝과 키보드가 따로 떠 보이지 않게.
 * 시트(KeyboardLift) 바로 앞에 그려요. screen: 시트 모양 화면(SheetPage — 네이티브 Modal 이 아닌 앱 화면).
 * 안드로이드 시트(Modal)는 키보드 알림 뒤에 한 번에 올라가서 (KeyboardAvoidingView) 틈이 안 생겨요.
 */
const KB_FILL_OVERLAP = 48;
export function KeyboardFill({ screen = false }: { screen?: boolean }) {
  if (!animatedHere(screen)) return null;
  return <KeyboardFillAnimated />;
}
function KeyboardFillAnimated() {
  // 키보드 위끝보다 조금 더 올려 시트 뒤로 겹쳐 둬요 — 키보드 둥근 모서리 · 시트 아래 끝 사이에 1px 틈도 안 생기게 (겹친 부분은 시트가 덮어요)
  // 키보드와 같은 프레임에 움직여요 (UI 스레드)
  const st = useKeyboardFillStyle(KB_FILL_OVERLAP);
  return <Animated.View pointerEvents="none" style={[styles.kbFill, st]} />;
}

/**
 * 키보드만큼 아래 여백을 줘서 시트를 키보드 위로 올려요 (화면 아래 끝에 붙은 맨 바깥 칸).
 * 아이폰 · 안드로이드 앱 화면(screen — SheetPage): 키보드 움직임과 같은 프레임에 (UI 스레드) — KeyboardAvoidingView 는 JS 알림을 기다려서 늦게 따라왔어요.
 *   올라간 만큼을 KeyboardLiftContext 로 넘겨서, 아래 버튼 줄(Foot)이 안전 영역 여백을 같은 프레임에 접어요.
 * 안드로이드 시트(Modal): KeyboardAvoidingView(padding) — 키보드 알림이 오면 한 번에 올려요 · 웹: 그냥 칸.
 * 전엔 안드로이드 앱 화면(SheetPage)이 '창이 줄어요'로 보고 안 올려서 번개 열기 · 이벤트 제안 칸이 키보드에 가렸어요 (2026-12-08).
 */
export function KeyboardLift({ style, screen = false, children }: { style: StyleProp<ViewStyle>; screen?: boolean; children: ReactNode }) {
  if (animatedHere(screen)) return <KeyboardLiftAnimated style={style}>{children}</KeyboardLiftAnimated>;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'android' ? 'padding' : undefined} style={style} pointerEvents="box-none">
      {/* 바깥 화면이 키보드만큼 올라간 값은 이 창 안에선 안 써요 */}
      <KeyboardLiftContext.Provider value={null}>{children}</KeyboardLiftContext.Provider>
    </KeyboardAvoidingView>
  );
}
function KeyboardLiftAnimated({ style, children }: { style: StyleProp<ViewStyle>; children: ReactNode }) {
  const kb = useAnimatedKeyboard();
  const lift = useDerivedValue(() => (KEYBOARD_COVERS ? Math.max(0, kb.height.value) : 0));
  const st = useAnimatedStyle(() => ({ paddingBottom: lift.value }));
  return (
    <Animated.View style={[style, st]} pointerEvents="box-none">
      <KeyboardLiftContext.Provider value={lift}>{children}</KeyboardLiftContext.Provider>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexGrow: 0, flexShrink: 1 },
  dim: { backgroundColor: 'rgba(30,26,43,0.45)' },
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.cream,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: Colors.ink,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    overflow: 'hidden',
  },
  auto: { flexShrink: 1 },
  tall: { height: '84%' },
  // 손잡이: 위 12px + 막대 5px + 아래 4px(+ 내용 간격) — 이 칸 전체를 끌 수 있어요
  grabZone: { paddingTop: 12, alignItems: 'center' },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#CFC6B4' },
  kbFill: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: Colors.cream, borderLeftWidth: 2, borderRightWidth: 2, borderColor: Colors.ink },
});
