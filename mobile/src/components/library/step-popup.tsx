import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Pressable } from '@/components/ui/pressable';
import { Button } from '@/components/ui/button';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { LayerModal } from '@/components/ui/sheet-stack';
import { StartShine, useStartBurst } from '@/components/ui/start-burst';

export type StepPopupInfo = {
  /** '예습 · 1' */
  kick: string;
  title: string;
  xp: number;
  done: boolean;
  /** 멈춘 곳 (useSavedPos) — 있으면 '이어서 하기 / 처음부터 하기' */
  pos?: number;
};

/**
 * 단계 시작 창 (프로토타입 stepPopup · .np-m): 캐릭터가 위로 빼꼼 · 단계 이름 · +P.
 * 멈춘 곳이 있으면 [이어서 하기] [처음부터 하기], 끝낸 단계면 [다시 하기].
 */
export function StepPopup({ info, onClose, onGo }: { info: StepPopupInfo | null; onClose: () => void; onGo: (mode: 'start' | 'resume' | 'restart') => void }) {
  const still = useReducedMotion();
  const p = useSharedValue(0);
  const bob = useSharedValue(0);
  const burst = useStartBurst();
  const goRef = useRef<ViewInstance>(null);
  const restartRef = useRef<ViewInstance>(null);
  const charRef = useRef<ViewInstance>(null);
  useEffect(() => {
    if (!info) return;
    p.set(0);
    p.set(still ? 1 : withTiming(1, { duration: 250, easing: Easing.bezier(0.3, 1.4, 0.5, 1) }));
    if (!still) bob.set(withRepeat(withSequence(withTiming(-2, { duration: 900, easing: Easing.inOut(Easing.ease) }), withTiming(0, { duration: 900, easing: Easing.inOut(Easing.ease) })), -1));
  }, [info, p, bob, still]);
  const dim = useAnimatedStyle(() => ({ backgroundColor: `rgba(30,26,43,${0.5 * Math.min(1, p.value * 1.6)})` }));
  const card = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 1.7), transform: [{ scale: 0.9 + 0.1 * p.value }] }));
  const pt = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  if (!info) return null;
  const resume = info.pos !== undefined;
  const tilted = info.done && !resume;
  return (
    <LayerModal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[styles.m, dim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="닫기" />
        <Animated.View style={[styles.cw, burst.cardStyle]}>
        <Animated.View style={[styles.c, card]} accessibilityViewIsModal accessibilityLabel={info.title}>
          <Animated.View ref={charRef} style={[styles.imgWrap, burst.charStyle]}>
            <Image source={tilted ? require('@/assets/characters/c-tilted-yellow.png') : require('@/assets/characters/c-upright-yellow.png')} style={[styles.img, { height: 112 * (tilted ? 350 / 480 : 306 / 480) }]} contentFit="contain" />
          </Animated.View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="닫기" style={styles.x} hitSlop={6}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={Colors.ink} strokeWidth={2.8} strokeLinecap="round">
              <Path d="M6 6l12 12M18 6 6 18" />
            </Svg>
          </Pressable>
          <PText style={styles.k}>{info.kick}</PText>
          <PText style={styles.b}>{info.title}</PText>
          {resume ? (
            <PText style={styles.small}>하던 곳이 있어요</PText>
          ) : info.done ? (
            <PText style={styles.small}>완료했어요</PText>
          ) : (
            <Animated.View style={[styles.pt, pt]} accessibilityLabel={`포인트 ${info.xp}점`}>
              <PText style={styles.ptText}>+{info.xp}P</PText>
            </Animated.View>
          )}
          <View style={styles.btns}>
            {resume ? (
              <>
                <View ref={goRef} collapsable={false}>
                  <Button wide label="이어서 하기" onPress={() => burst.start(goRef, () => onGo('resume'), charRef)} />
                  <StartShine />
                </View>
                <View ref={restartRef} collapsable={false}>
                  <Pressable onPress={() => burst.start(restartRef, () => onGo('restart'), charRef)} accessibilityRole="button" style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
                    <PText style={styles.skipText}>처음부터 하기</PText>
                  </Pressable>
                </View>
              </>
            ) : (
              <View ref={goRef} collapsable={false}>
                <Button wide label={info.done ? '다시 하기' : '시작하기!'} onPress={() => burst.start(goRef, () => onGo('start'), charRef)} />
                <StartShine />
              </View>
            )}
          </View>
        </Animated.View>
        </Animated.View>
        {burst.layer}
      </Animated.View>
    </LayerModal>
  );
}

const styles = StyleSheet.create({
  m: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  c: { width: '100%', maxWidth: 320, gap: 6, paddingHorizontal: 20, paddingBottom: 16, borderWidth: 2.5, borderColor: Colors.ink, borderRadius: 28, backgroundColor: Colors.white, boxShadow: `0 6px 0 ${Colors.ink}`, alignItems: 'stretch' },
  cw: { width: '100%', maxWidth: 320 },
  imgWrap: { marginTop: -54, marginBottom: 2, alignSelf: 'center' },
  img: { width: 112 },
  x: { position: 'absolute', top: 12, right: 12, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  k: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17, color: Colors.inkSub, textAlign: 'center' },
  b: { fontFamily: Font.body900, fontSize: 21, lineHeight: 28, textAlign: 'center' },
  small: { marginBottom: 8, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19, color: Colors.inkSub, textAlign: 'center' },
  pt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 2, marginBottom: 10 },
  ptText: { fontFamily: Font.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  btns: { gap: 6 },
  skip: { height: 60, borderRadius: 30, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontFamily: Font.body800, fontSize: 15, lineHeight: 20 },
  pressed: { transform: [{ scale: 0.98 }] },
});
