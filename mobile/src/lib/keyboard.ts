/**
 * 키보드 공통 (앱 전체 한 방식 · 2026-12-08 APK 폰 테스트로 다시 정함).
 *
 * 키보드는 아이폰 · 안드로이드 둘 다 화면 위를 덮어요. 안드로이드도 화면 끝까지 그리는(edge-to-edge) 앱이라
 * 키보드가 올라와도 창이 줄지 않아요 (adjustResize 가 안 먹어요). 그래서 두 폰 모두 같은 방식으로 올려요:
 * - 화면(전체 화면): 바깥 칸 아래 여백을 키보드 높이만큼 늘려요 (useKeyboardLift · KeyboardLiftView · KeyboardLift).
 *   키보드가 올라오는 움직임과 같은 프레임에 (UI 스레드 · reanimated useAnimatedKeyboard) — 스크롤 칸이 키보드 위끝까지 줄고,
 *   아래 버튼 · 입력 줄은 키보드 위에 붙어 같이 올라가요. 쓰는 칸은 form-scroll 이 키보드 위로 보이게 내려 줘요.
 * - 시트(네이티브 Modal): 아이폰은 같은 방식, 안드로이드는 KeyboardAvoidingView(padding) —
 *   안드로이드 Modal 은 따로 뜬 창이라 reanimated 키보드 움직임이 오지 않고 키보드 알림만 와요.
 * 전에는 "안드로이드는 창이 줄어요"로 보고 안드로이드에서 아무것도 안 올려서, 아래쪽 칸(번개 인사말 등)이 키보드 밑에 숨었어요.
 */
import { createContext, useEffect, useState } from 'react';
import { Dimensions, Keyboard, Platform, type KeyboardEvent } from 'react-native';
import { useAnimatedKeyboard, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/** 키보드가 화면을 덮는 폰 (아이폰 · 안드로이드). 웹은 브라우저가 알아서 해요 */
export const KEYBOARD_COVERS = Platform.OS === 'ios' || Platform.OS === 'android';

/**
 * 키보드만큼 올라간 칸 안이면 그 올라간 양 (useKeyboardLift 의 lift).
 * 아래 고정 버튼 줄(ui/foot Foot)이 이 값을 보고 안전 영역(홈 바 · 내비게이션 바) 여백을 키보드와 같은 프레임에 접어요.
 */
export const KeyboardLiftContext = createContext<SharedValue<number> | null>(null);

/**
 * 키보드가 올라와 있는지. 키보드가 있으면 아래 안전 영역(홈 바 자리) 여백은 빼요
 * — 키보드가 그 자리를 덮으니까, 그대로 두면 입력칸과 키보드 사이가 떠요.
 */
export function useKeyboardShown(active = true) {
  // 키보드가 이미 떠 있을 때 그려지는 칸(시트 등)도 처음부터 맞는 값으로
  const [shown, setShown] = useState(() => active && Keyboard.isVisible());
  useEffect(() => {
    // 안 쓰는 동안(닫힌 시트)은 듣지 않아요 — 피드 카드마다 닫힌 시트가 여러 개라, 키보드가 오르내릴 때마다
    // 수십 개가 한꺼번에 다시 그려져서 키보드가 내려가는 순간 화면이 멈칫했어요 (2026-11-26)
    if (!active) return;
    // 듣기 시작할 때 지금 상태로 한 번 맞춰요 (다음 프레임에)
    const sync = requestAnimationFrame(() => setShown(Keyboard.isVisible()));
    // iOS 는 올라오기 시작할 때(Will), 안드로이드는 다 올라온 뒤(Did)만 알려 줘요.
    // iOS 도 Did 를 한 번 더 들어요: Keyboard.isVisible() 은 Did 알림에서야 바뀌어서, 키보드가 내려가는 중(Will ~ Did)에 그려진 칸은
    // '떠 있음'으로 시작한 채 Will 알림을 놓쳐요 → 키보드가 없는데도 아래 버튼 칸이 홈 바 여백을 빼서 화면 끝에 잘렸어요 (2026-11-26)
    const on = () => setShown(true);
    const off = () => setShown(false);
    const subs =
      Platform.OS === 'ios'
        ? [Keyboard.addListener('keyboardWillShow', on), Keyboard.addListener('keyboardDidShow', on), Keyboard.addListener('keyboardWillHide', off), Keyboard.addListener('keyboardDidHide', off)]
        : [Keyboard.addListener('keyboardDidShow', on), Keyboard.addListener('keyboardDidHide', off)];
    return () => {
      cancelAnimationFrame(sync);
      subs.forEach((s) => s.remove());
    };
  }, [active]);
  return active && shown;
}

/** 키보드가 화면 아래 끝에서 덮는 높이 (안드로이드는 키보드 아래 내비게이션 바 자리까지) */
function coveredBy(e: KeyboardEvent) {
  if (Platform.OS === 'ios') return e.endCoordinates.height;
  // 안드로이드 알림의 height 는 내비게이션 바를 뺀 키보드만이라, 화면 아래 끝 ~ 키보드 위끝으로 재요
  return Math.max(0, Math.round(Dimensions.get('window').height - e.endCoordinates.screenY));
}

/**
 * 화면 맨 아래에 붙은 입력 줄을 키보드 위로 올릴 만큼 (내려가 있으면 0). 아이폰 · 안드로이드 같아요.
 * 아이폰은 올라오기 시작할 때, 안드로이드는 다 올라온 뒤에 알아요 (움직임에 맞춰 올리려면 useKeyboardLift).
 */
export function useKeyboardHeight() {
  const [h, setH] = useState(() => {
    if (!KEYBOARD_COVERS || !Keyboard.isVisible()) return 0;
    const m = Keyboard.metrics();
    if (!m) return 0;
    return Platform.OS === 'ios' ? m.height : Math.max(0, Math.round(Dimensions.get('window').height - m.screenY));
  });
  useEffect(() => {
    if (!KEYBOARD_COVERS) return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setH(coveredBy(e)));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h;
}

/**
 * 떠 있는 창(시트 · 팝업)이 열릴 때: 뒤 화면 칸에서 올라온 키보드가 있으면 내려요.
 * 아이폰은 창이 떠도 뒤 화면 키보드가 그대로 남아 창 아래(확인 버튼 등)를 덮고, 새로 뜬 창은 그 키보드를 몰라서 비켜 주지 못해요.
 * 창 안 칸이 스스로 포커스(autoFocus)하는 경우는 아직 키보드가 안 떠 있어서 건드리지 않아요.
 */
export function dismissKeyboardBehind() {
  if (Keyboard.isVisible()) Keyboard.dismiss();
}

/**
 * 키보드가 올라오는 움직임에 맞춰 같은 프레임에 따라 올라가요 (UI 스레드 · reanimated). 아이폰 · 안드로이드 같아요.
 * KeyboardAvoidingView 는 키보드 알림이 JS 로 온 다음에 움직임을 시작해서, 앱이 바쁘면 칸이 키보드보다 늦게 따라왔어요 (2026-11-26).
 * 화면 아래 끝에 붙은 맨 바깥 칸에 style 로 주면 키보드 높이만큼 아래 여백이 생겨요.
 * 안드로이드 시트(Modal) 안에서는 쓰지 않아요 — 따로 뜬 창이라 움직임이 안 와요 (ui/sheet KeyboardLift 가 나눠요).
 * base: 키보드가 없을 때도 늘 두는 아래 여백 (키보드가 오면 그 위에 더해요)
 */
export function useKeyboardLiftStyle(base = 0) {
  const kb = useAnimatedKeyboard();
  return useAnimatedStyle(() => ({ paddingBottom: base + (KEYBOARD_COVERS ? Math.max(0, kb.height.value) : 0) }));
}

/** 키보드 뒤를 채우는 판 높이 (키보드 높이 + 겹침) — useKeyboardLiftStyle 과 같은 프레임에 움직여요 */
export function useKeyboardFillStyle(overlap: number) {
  const kb = useAnimatedKeyboard();
  return useAnimatedStyle(() => ({ height: KEYBOARD_COVERS && kb.height.value > 0 ? kb.height.value + overlap : 0 }));
}

/**
 * 키보드가 올라오기 시작할 때(아이폰 Will) 알려 준 '다 올라왔을 때의 위끝'.
 * Keyboard.metrics() 는 다 올라온 뒤(Did)에야 바뀌어서, 올라오는 중에 재면 옛 값이에요.
 */
let pendingTop: number | null = null;
if (Platform.OS === 'ios') {
  Keyboard.addListener('keyboardWillShow', (e) => (pendingTop = e.endCoordinates.screenY));
  Keyboard.addListener('keyboardWillHide', () => (pendingTop = null));
}
/** 키보드 위끝 (화면 기준). 올라오는 중이면 다 올라왔을 때 값(아이폰). 없으면 Infinity */
export function keyboardTopY() {
  if (Platform.OS === 'web') return Infinity;
  if (Platform.OS === 'android' && !Keyboard.isVisible()) return Infinity;
  return pendingTop ?? Keyboard.metrics()?.screenY ?? Infinity;
}
