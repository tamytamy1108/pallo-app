import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type AnimatedStyle } from 'react-native-reanimated';

import { Pressable } from '@/components/ui/pressable';
import { LayerModal } from '@/components/ui/sheet-stack';
import { Colors } from '@/constants/theme';

/** 팝업 움직임 시간(ms) */
export type PopupMotion = {
  /** 바탕이 어두워지는 시간 */
  dimInMs: number;
  /** 카드가 톡 커지며 나타나는 시간 */
  popMs: number;
  /** 닫힐 때 바탕 · 카드가 사라지는 시간 */
  outMs: number;
};

/** 팝업 움직임 기본값 — 프로토타입 .np-m(바탕 .2초) · .np-c(cubic-bezier(.3, 1.4, .5, 1) .25초로 톡) */
export const POPUP_MOTION: PopupMotion = { dimInMs: 200, popMs: 250, outMs: 200 };

/** 가운데 팝업 바탕 — 바텀 시트(.45)보다 조금 진하게 (사용자 결정 2026-12-09) */
export const POPUP_DIM = 'rgba(30,26,43,0.5)';

const POP = Easing.bezierFn(0.3, 1.4, 0.5, 1);

/**
 * 가운데 팝업 (단계 시작 창 · 공지 · 연동 반려). 바탕 · 카드 틀 · 그림자 · 움직임 · 뒤로 키를 맡고, 안 내용만 받아요.
 * - look 'start': 단계 시작 창 (흰 카드 · 테두리 2.5 · 모서리 28 · 그림자 아래로 6 · 폭 320 — 프로토타입 .np-c)
 * - look 'notice': 알림 창 (테두리 2 · 모서리 24 · 그림자 오른쪽 아래 5 · 폭 330 — 프로토타입 .pop-c)
 * 닫기(바깥 누르기 · 뒤로 키 · children 에 넘긴 close)는 사라지는 움직임이 끝난 뒤 onClose 를 불러요.
 * 부모가 팝업을 바로 지우면(그리지 않으면) 움직임 없이 사라져요.
 */
export function Popup({
  onClose,
  dismissOnDim = true,
  look = 'start',
  label,
  cardStyle,
  outerStyle,
  onCardLayout,
  overlay,
  motion,
  children,
}: {
  /** 닫힌 뒤 (사라지는 움직임이 끝나면) */
  onClose: () => void;
  /** 바깥을 누르면 닫을지 (false: 꼭 안의 버튼으로 — 연동 반려) */
  dismissOnDim?: boolean;
  look?: 'start' | 'notice';
  /** 읽어 주기 이름 */
  label: string;
  /** 카드 안쪽 여백 · 바탕색 등 */
  cardStyle?: StyleProp<ViewStyle>;
  /** 카드 바깥 움직임 (시작 효과 useStartBurst().cardStyle) */
  outerStyle?: StyleProp<AnimatedStyle<ViewStyle>>;
  onCardLayout?: (height: number) => void;
  /** 카드 위에 덮어 그릴 것 (시작 효과 useStartBurst().layer) */
  overlay?: ReactNode;
  /** 움직임 시간 바꾸기 — 안 넘긴 값은 POPUP_MOTION 그대로 (움직임 줄이기 설정이면 모두 0) */
  motion?: Partial<PopupMotion>;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const still = useReducedMotion();
  const ms = (k: keyof PopupMotion) => (still ? 0 : (motion?.[k] ?? POPUP_MOTION[k]));
  const dimInMs = ms('dimInMs');
  const popMs = ms('popMs');
  const outMs = ms('outMs');
  const dim = useSharedValue(still ? 1 : 0);
  const pop = useSharedValue(still ? 1 : 0);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    dim.set(withTiming(1, { duration: dimInMs }));
    pop.set(withTiming(1, { duration: popMs }));
  }, [dim, pop, dimInMs, popMs]);

  // 사라지는 동안 부모가 팝업을 내려도(공지 팝업: 다른 화면이 위로 열림) onClose 는 불러요 — 안 그러면 닫았던 팝업이 다시 떠요
  const close = () => {
    if (closing) return;
    setClosing(true);
    dim.set(withTiming(0, { duration: outMs }));
    pop.set(withTiming(0, { duration: outMs }));
    setTimeout(onClose, outMs);
  };

  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.get() }));
  const cardAnim = useAnimatedStyle(() => ({ opacity: Math.min(pop.get() * 1.7, 1), transform: [{ scale: 0.9 + 0.1 * POP(pop.get()) }] }));
  const frame = FRAMES[look];

  return (
    <LayerModal visible transparent animationType="none" onRequestClose={close} statusBarTranslucent>
      <View style={[styles.root, frame.root]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dimStyle]}>
          {dismissOnDim ? <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="닫기" /> : null}
        </Animated.View>
        <Animated.View style={[frame.box, outerStyle]}>
          <Animated.View style={[frame.box, cardAnim]} accessibilityViewIsModal accessibilityLabel={label}>
            <View pointerEvents="none" style={frame.shadow} />
            <View style={[frame.card, cardStyle]} onLayout={onCardLayout ? (e) => onCardLayout(e.nativeEvent.layout.height) : undefined}>
              {typeof children === 'function' ? children(close) : children}
            </View>
          </Animated.View>
        </Animated.View>
        {overlay}
      </View>
    </LayerModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dim: { backgroundColor: POPUP_DIM },
});

const FRAMES = {
  start: StyleSheet.create({
    root: { padding: 24 },
    box: { width: '100%', maxWidth: 320 },
    shadow: { position: 'absolute', left: 0, right: 0, top: 6, bottom: -6, borderRadius: 28, backgroundColor: Colors.ink },
    card: { borderWidth: 2.5, borderColor: Colors.ink, borderRadius: 28, backgroundColor: Colors.white },
  }),
  notice: StyleSheet.create({
    root: { padding: 28 },
    box: { width: '100%', maxWidth: 330 },
    shadow: { position: 'absolute', left: 5, top: 5, right: -5, bottom: -5, borderRadius: 24, backgroundColor: Colors.ink },
    card: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 24, backgroundColor: Colors.white },
  }),
};
