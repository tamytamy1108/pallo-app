import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

const PINK_INK = '#C2416B';
const WATER = Colors.yellow;
const WATER_LOW = Colors.rosePink;
const H = 46;
/** 물결 한 칸 너비 — 이 너비만큼 옆으로 흘러가면 처음 모양과 같아져요 */
const WAVE_W = 60;
const fmtS = (n: number) => `${Math.floor(Math.max(n, 0) / 60)}:${String(Math.max(n, 0) % 60).padStart(2, '0')}`;
/** 물결 윗면: 60 너비마다 한 번 오르내려요 (넉넉히 12칸 = 720) */
const WAVE_D = `M0 8 ${Array.from({ length: 12 }, (_, i) => `Q ${i * WAVE_W + 15} 0 ${i * WAVE_W + 30} 4 T ${i * WAVE_W + 60} 4`).join(' ')} V 8 Z`;

/** 모든 문제 시계는 최대 30초 — 어디든 30초가 지나면 끝 (사용자 결정 2026-12-02) */
export const MAX_SEC = 30;
export const capSec = (sec: number) => Math.min(sec, MAX_SEC);

/**
 * 제한 시간 · 긴 물결 알약 (레벨 0~4 · 상황 맵 모든 문제 시계 같은 모양):
 * 가로로 긴 알약 안에 노란 물이 출렁이며 아래로 내려가요. 숫자는 알약 안 왼쪽 (이름 글씨는 없어요 · 화면 읽기에만 label).
 * 3초 남으면 물이 분홍으로 바뀌고 숫자가 분홍으로 흔들려요. trailing = 알약 오른쪽 바깥 (짝 맞추기 콤보).
 */
export function TimeBar({ left: rawLeft, total: rawTotal, label, trailing }: { left: number; total: number; label?: string; color?: string; trailing?: ReactNode }) {
  // 시계는 최대 30초 (부르는 쪽이 더 길게 줘도 30초로 보여요)
  const total = capSec(rawTotal);
  const left = Math.min(rawLeft, total);
  const still = useReducedMotion();
  const ratio = Math.max(0, Math.min(1, Math.max(0, left) / Math.max(1, total)));
  const level = useSharedValue(ratio);
  const wave = useSharedValue(0);
  const shake = useSharedValue(0);
  const low = left <= 3 && total > 3;
  useEffect(() => {
    level.set(still ? ratio : withTiming(ratio, { duration: 1000, easing: Easing.linear }));
  }, [ratio, still, level]);
  useEffect(() => {
    if (still) return;
    wave.set(withRepeat(withTiming(-WAVE_W, { duration: 1400, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(wave);
  }, [still, wave]);
  useEffect(() => {
    if (!low || still) return;
    shake.set(withSequence(withTiming(-4, { duration: 80 }), withTiming(4, { duration: 80 }), withTiming(-3, { duration: 80 }), withTiming(0, { duration: 80 })));
  }, [low, left, still, shake]);
  const water = useAnimatedStyle(() => ({ height: `${level.get() * 100}%` }));
  const waveMove = useAnimatedStyle(() => ({ transform: [{ translateX: wave.get() }] }));
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));
  const color = low ? WATER_LOW : WATER;
  return (
    <View style={styles.wrap} accessibilityRole="timer" accessibilityLabel={`${label ?? '남은 시간'} ${fmtS(left)}`}>
      <View style={styles.pill}>
        <Animated.View style={[styles.water, { backgroundColor: color }, water]}>
          {/* 물 윗면 물결 (옆으로 흘러가요) */}
          <Animated.View style={[styles.wave, waveMove]}>
            <Svg width={WAVE_W * 12} height={8} viewBox={`0 0 ${WAVE_W * 12} 8`}>
              <Path d={WAVE_D} fill={color} />
            </Svg>
          </Animated.View>
        </Animated.View>
        <View style={styles.text}>
          <Animated.View style={move}>
            <PText style={styles.t} color={low ? PINK_INK : Colors.ink}>
              {fmtS(left)}
            </PText>
          </Animated.View>
        </View>
      </View>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  pill: { flex: 1, height: H, borderRadius: H / 2, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.white, overflow: 'hidden', justifyContent: 'center' },
  water: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  wave: { position: 'absolute', left: 0, top: -7, height: 8 },
  text: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  t: { fontFamily: Font.display, fontSize: 20, lineHeight: 26, fontVariant: ['tabular-nums'] },
});
