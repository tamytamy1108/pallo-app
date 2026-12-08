import { Children, Fragment, isValidElement, useContext, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { KeyboardLiftContext } from '@/lib/keyboard';

/**
 * 아래 고정 버튼 줄 규칙 — 앱 전체 하나예요 (디자인 기준 '아래 고정 버튼' · 2026-12-08 APK 폰 테스트로 정함).
 * - 버튼 아래 → 안전 영역(아이폰 홈 바 · 안드로이드 내비게이션 바) 위 18. 전체 화면 · 시트 · 학습 화면 모두 같아요.
 * - 키보드가 올라와 있으면 버튼 아래 → 키보드 위 18 (내비게이션 바 위와 같게 · 키보드와 같은 프레임에 내려와요).
 * - 버튼 위: 위 선(화면 2 잉크 · 시트 1.5 연한 선) 아래 12.
 * - 양옆: 그 화면 본문 양옆과 같게 (하위 화면 16 · 시트 18 · 학습 화면 20 · 온보딩 22). 버튼이 여럿이면 칸을 똑같이 나누고 사이 10.
 * - 바탕(크림)이 내비게이션 바 뒤까지 이어져요 — 아래에 다른 색 띠가 생기지 않게 버튼 줄이 화면 맨 아래 끝까지 칠해요.
 * 전엔 화면마다 12 · 16 · 18 · 22 · 26 · 40 으로 제각각이었어요 (알림 상세는 40 이라 버튼이 붕 떠 보였어요).
 */
export const FOOT = {
  /** 위 선 → 버튼 */
  top: 12,
  /** 버튼 → 안전 영역 위 */
  bottom: 18,
  /** 키보드가 올라와 있을 때 버튼 → 키보드 위 */
  keyboard: 18,
  /** 버튼 사이 */
  gap: 10,
} as const;

/** 버튼 줄 아래 여백 (키보드가 없을 때) = 18 + 안전 영역. 따로 그리는 아래 칸(학습 화면 · 온보딩 등)도 이 값을 써요 */
export function useFootBottom() {
  const insets = useSafeAreaInsets();
  return FOOT.bottom + insets.bottom;
}

/**
 * 따로 그리는 아래 칸(학습 화면 · 리액션 띠가 있는 칸)의 아래 여백 — Foot 과 같은 규칙: 안전 영역 위 18,
 * 키보드만큼 올라간 칸 안이면 키보드가 올라오는 만큼 같은 프레임에 접혀 키보드 위 18.
 * lift: 그 칸을 올리는 useKeyboardLift 의 lift (안 주면 KeyboardLiftContext)
 */
export function useFootPadStyle(lift?: SharedValue<number> | null) {
  const insets = useSafeAreaInsets();
  const ctx = useContext(KeyboardLiftContext);
  const by = lift === undefined ? ctx : lift;
  const rest = FOOT.bottom + insets.bottom;
  return useAnimatedStyle(() => ({ paddingBottom: by ? Math.max(FOOT.keyboard, rest - by.value) : rest }));
}

type Kind = 'screen' | 'sheet';

type Props = {
  children: ReactNode;
  /** screen: 하위 화면 (양옆 16 · 위 잉크 선 2) · sheet: 시트 (양옆 18 · 위 연한 선 1.5) */
  kind?: Kind;
  /** false 면 칸을 나누지 않고 안을 직접 배치해요 (찜 + 참여하기 · 안내 줄 + 버튼) */
  split?: boolean;
  /** 안전 영역 아래 값을 직접 줄 때 (시트 창 안에서 잰 값) */
  inset?: number;
  /** 키보드가 올라와 있는지 — 키보드만큼 올라간 칸(KeyboardLiftContext) 밖에서만 봐요 (안드로이드 시트) */
  keyboardUp?: boolean;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: LayoutChangeEvent) => void;
};

/**
 * 아래 고정 버튼 줄. 키보드만큼 올라간 칸(useKeyboardLift · KeyboardLiftView · 시트) 안이면 키보드가 올라오는 만큼
 * 안전 영역 여백을 같은 프레임에 접어서, 버튼이 키보드 위 18 에 붙어 같이 올라가요 (중간에 툭 튀지 않아요).
 */
export function Foot({ children, kind = 'screen', split = true, inset, keyboardUp = false, style, onLayout }: Props) {
  const insets = useSafeAreaInsets();
  const lift = useContext(KeyboardLiftContext);
  const rest = FOOT.bottom + (inset ?? insets.bottom);
  const up = keyboardUp;
  const pad = useAnimatedStyle(() => ({
    paddingBottom: lift ? Math.max(FOOT.keyboard, rest - lift.value) : up ? FOOT.keyboard : rest,
  }));
  const items = split
    ? footItems(children, kind === 'sheet').map((child, i) => (
        <View key={i} style={styles.slot}>
          {child}
        </View>
      ))
    : children;
  return (
    <Animated.View onLayout={onLayout} style={[styles.base, kind === 'sheet' ? styles.sheet : styles.screen, split && styles.row, style, pad]}>
      {items}
    </Animated.View>
  );
}

/**
 * 아래 버튼 줄이 없는 화면의 맨 아래 안전 영역 자리. 키보드만큼 올라간 칸 안이면 키보드가 올라오는 만큼 같은 프레임에 접혀요
 * (키보드가 홈 바 · 내비게이션 바 자리를 덮으니까 — 그대로 두면 키보드 위에 빈 띠가 떠요).
 */
export function InsetBottom() {
  const insets = useSafeAreaInsets();
  const lift = useContext(KeyboardLiftContext);
  const inset = insets.bottom;
  const st = useAnimatedStyle(() => ({ height: lift ? Math.max(0, inset - lift.value) : inset }));
  return <Animated.View pointerEvents="none" style={st} />;
}

/** 버튼 칸 나누기. 시트는 <>…</> 로 묶어 넘겨도 버튼마다 한 칸씩 (프로토타입 .lg-sbtns) */
function footItems(children: ReactNode, flatten: boolean): ReactNode[] {
  const list = Children.toArray(children);
  if (!flatten) return list;
  return list.flatMap((child) =>
    isValidElement(child) && child.type === Fragment ? Children.toArray((child as ReactElement<{ children?: ReactNode }>).props.children) : [child],
  );
}

const styles = StyleSheet.create({
  base: { paddingTop: FOOT.top, backgroundColor: Colors.cream },
  row: { flexDirection: 'row', gap: FOOT.gap },
  slot: { flex: 1 },
  // 하위 화면 (프로토타입 .lg-dcta: 크림 · 위 잉크 선)
  screen: { paddingHorizontal: 16, borderTopWidth: 2, borderColor: Colors.ink },
  // 시트 (프로토타입 .lg-sfoot: 위 연한 선)
  sheet: { paddingHorizontal: 18, borderTopWidth: 1.5, borderColor: Colors.line },
});
