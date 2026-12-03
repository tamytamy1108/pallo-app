import { useEffect, useRef, useState } from 'react';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { useQuizLevel } from '@/components/scene/scene-store';
import { TierPick } from '@/components/scene/tier-pick';
import type { QuizLevel } from '@/data/situation';

import { mapGlass, useGlassDark } from './map-glass';
import type { FocusInfo } from './stage';

const SOON_LINE = '#9A93A6';


/** 아래 카드에 필요한 것만 (3D 지도 · 2D 지도가 같이 써요) */
export type CardInfo = Pick<FocusInfo, 'n' | 'st' | 'no' | 'k' | 'goT' | 'soonT'>;

/** 카드 바탕은 지도가 비치는 유리 (탭 바와 같은 방식): 아이폰(iOS 26~)은 시스템 유리, 웹은 흐림, 안드로이드는 조금 더 진한 흰색 */
const LIQUID = isLiquidGlassAvailable();
const webBlur = Platform.OS === 'web' ? ({ backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)' } as ViewStyle) : null;

const ZP_EASE = Easing.bezier(0.2, 0.9, 0.3, 1.2);

/**
 * 눌러서 확대했을 때 아래 카드 (프로토타입 .m3-zp).
 * 상황 장면: '퀘스트 열기' 대신 난이도 글자 탭 초급 · 중급 · 고급 (퀘스트 화면과 같은 모양 · 마지막에 고른 난이도에 노란 형광펜 · 2026-12-03) — 고르면 그 난이도로: 처음 하는 퀘스트는 미션 익히기가 바로, 하던 퀘스트는 이어서 할 단계 시작 창이 열려요 (onGo 의 lv).
 * 스터디 맵 섬(goT 있음) · 곧 열릴 장면은 버튼 하나.
 */
export function FocusCard({ info, onGo, onClose }: { info: CardInfo | null; onGo: (no: number, lv?: QuizLevel) => void; onClose: () => void }) {
  const [shown, setShown] = useState<CardInfo | null>(info);
  const lv = useQuizLevel();
  const p = useSharedValue(0);
  const reduced = useReducedMotion();
  // 닫히는 동안에도 마지막 카드를 보여 줘요 (그리는 중에 바로 기억)
  if (info && info !== shown) setShown(info);
  const dark = useGlassDark();
  // 띠가 떠 있는 동안 왼쪽 아래 이름 알약을 숨겨요 (이 카드가 연 것만 이 카드가 닫아요)
  const mine = useRef(false);
  useEffect(() => {
    if (info) {
      mine.current = true;
      mapGlass.set((s) => ({ ...s, open: true }));
    } else if (mine.current) {
      mine.current = false;
      mapGlass.set((s) => ({ ...s, open: false }));
    }
  }, [info]);
  useEffect(
    () => () => {
      if (mine.current) mapGlass.set((s) => ({ ...s, open: false }));
    },
    [],
  );
  useEffect(() => {
    p.set(reduced ? (info ? 1 : 0) : withTiming(info ? 1 : 0, { duration: 350, easing: ZP_EASE }));
  }, [info, p, reduced]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.value) * 170 }] }));
  if (!shown) return null;
  const soon = shown.st === 'soon';
  const go = soon ? (shown.soonT ?? '커밍순') : (shown.goT ?? (shown.st === 'done' ? '다시 하기' : '퀘스트 열기'));
  const tiers = !soon && !shown.goT;
  return (
    <Animated.View style={[styles.zp, LIQUID ? null : [Platform.OS === 'web' ? styles.frost : styles.frostSolid, webBlur], style]} pointerEvents={info ? 'auto' : 'none'}>
      {LIQUID ? <GlassView pointerEvents="none" glassEffectStyle="regular" style={styles.glass} /> : null}
      <View style={styles.zpRow}>
        <View style={styles.zpT}>
          <PText style={[styles.zpSmall, dark && styles.zpSmallLight]} numberOfLines={1}>
            {shown.k ?? `퀘스트 ${shown.no}`}
          </PText>
          <PText style={[styles.zpB, dark && styles.lightText]} numberOfLines={1}>
            {shown.n}
          </PText>
        </View>
        {tiers ? (
          <TierPick value={lv} onPick={(t) => onGo(shown.no, t.lv)} light={dark} />
        ) : (
          <Pressable onPress={() => onGo(shown.no)} accessibilityRole="button" accessibilityLabel={go} style={({ pressed }) => [styles.zpGo, soon && styles.zpGoSoon, pressed && styles.pressed]}>
            <PText style={[styles.zpGoText, soon && { color: '#8C8597' }]}>{go}</PText>
          </Pressable>
        )}
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="전체 보기" hitSlop={6} style={({ pressed }) => [styles.zpX, pressed && styles.pressed]}>
          <Svg width={14} height={14} viewBox="0 0 14 14">
            <Path d="M2 2l10 10M12 2L2 12" stroke={Colors.ink} strokeWidth={2.4} strokeLinecap="round" />
          </Svg>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // .m3-zp
  zp: { position: 'absolute', left: 12, right: 12, bottom: 12, paddingVertical: 12, paddingRight: 12, paddingLeft: 16, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: 'transparent', boxShadow: `3px 4px 0 ${Colors.ink}` },
  // 유리: 2px 테두리 안쪽에 딱 맞게 (모서리 18 - 테두리 2)
  glass: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 16 },
  // 유리 대신: 웹은 흐림 + 비치는 흰색 · 폰(유리 없는 아이폰 · Expo Go · 안드로이드)은 흐림이 없어 뒤 지도 글자와 겹치지 않게 거의 흰색 (2026-12-03)
  frost: { backgroundColor: 'rgba(255,255,255,0.62)' },
  frostSolid: { backgroundColor: 'rgba(255,255,255,0.86)' },
  zpRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  zpT: { flex: 1, minWidth: 0 },
  zpSmall: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.purple },
  zpB: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  zpSmallLight: { color: Colors.yellow },
  lightText: { color: Colors.white },
  zpGo: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, justifyContent: 'center' },
  zpGoSoon: { backgroundColor: '#EFEAE0', borderStyle: 'dashed', borderColor: SOON_LINE },
  zpGoText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  zpX: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.96 }] },
});
