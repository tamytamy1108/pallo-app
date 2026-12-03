import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { CHEER_STREAK, pickOne } from '@/data/lessons';
import { sfx } from '@/lib/feedback';
import { kfc } from '@/lib/motion';

/**
 * 보라 팔로가 오른쪽 옆에서 빼꼼 나와 한마디 하고 들어가요 (프로토타입 lsPeek · .cheer).
 * n 이 바뀔 때마다 한 번 나와요. 1.2초 뒤 들어가요 (모두 1.5초). line[1] 이 비면 한 줄 응원('잘하고 있어요!')만.
 */
const SLIDE = Easing.bezier(0.3, 1.4, 0.5, 1);
/** cheerWave 1.1s ease-in-out — 키프레임 구간마다 */
const WAVE_EASE = Easing.bezierFn(0.42, 0, 0.58, 1);

export function Peek({ n, line, bottom }: { n: number; line: [string, string] | null; bottom: number }) {
  const still = useReducedMotion();
  const x = useSharedValue(1); // 1 = 숨음(오른쪽 밖) · 0 = 보임
  const bubble = useSharedValue(0);
  const wave = useSharedValue(0);

  // 나온 동안은 자리를 고정해요: 같은 때 아래 결과 띠가 생기거나 사라져 아래 칸 높이가 바뀌어도 팔로가 위아래로 움직이지 않게.
  // 띠가 자리를 잡은 뒤(잠깐 기다린 뒤)의 높이로 정하고 나와요.
  const bottomRef = useRef(bottom);
  useEffect(() => {
    bottomRef.current = bottom;
  });
  const [fixedBottom, setFixedBottom] = useState<number | null>(null);
  useEffect(() => {
    if (!n) return;
    let hide: ReturnType<typeof setTimeout> | undefined;
    let free: ReturnType<typeof setTimeout> | undefined;
    const go = setTimeout(() => {
      setFixedBottom(bottomRef.current);
      sfx('peek');
      // 프로토타입 .cheer: transform .55s cubic-bezier(.3,1.4,.5,1) · 말풍선 .3초 뒤 · 팔은 .45초 뒤 두 번 흔들어요 (cheerWave 1.1초)
      x.set(still ? 0 : withTiming(0, { duration: 550, easing: SLIDE }));
      bubble.set(still ? 1 : withDelay(300, withTiming(1, { duration: 450, easing: SLIDE })));
      wave.set(0);
      if (!still) wave.set(withDelay(450, withRepeat(withTiming(1, { duration: 750, easing: Easing.linear }), 1, false)));
      hide = setTimeout(() => {
        x.set(still ? 1 : withTiming(1, { duration: 300 }));
        bubble.set(withTiming(0, { duration: 150 }));
        free = setTimeout(() => setFixedBottom(null), 340);
      }, 1200);   // 들어와서 나가기까지 1.5초 (머무는 1.2초 + 나가기 0.3초 · 사용자 요청 2026-12-03)
    }, 120);
    return () => {
      clearTimeout(go);
      clearTimeout(hide);
      clearTimeout(free);
    };
  }, [n, still, x, bubble, wave]);

  const wrap = useAnimatedStyle(() => ({ transform: [{ translateX: `${x.get() * 110}%` }] }));
  const arm = useAnimatedStyle(() => {
    const v = wave.get();
    // CSS 와 같은 순서: rotate(...) translateY(...)
    return { transform: [{ rotate: `${kfc(v, [0, 30, 60, 100], [-6, -16, 2, -6], WAVE_EASE)}deg` }, { translateY: kfc(v, [0, 30, 60, 100], [0, -10, 0, 0], WAVE_EASE) }] };
  });
  const bub = useAnimatedStyle(() => ({ opacity: bubble.get(), transform: [{ scale: 0.6 + bubble.get() * 0.4 }] }));

  if (!line) return null;
  return (
    <Animated.View style={[styles.wrap, { bottom: fixedBottom ?? bottom }, wrap]} pointerEvents="none" accessibilityLiveRegion="polite" accessibilityLabel={`${line[0]} ${line[1]}`}>
      <Animated.View style={[styles.bubble, bub]}>
        <PText style={line[1] ? styles.en : styles.solo}>{line[0]}</PText>
        {line[1] ? (
          <PText style={styles.ko} color={Colors.inkSub}>
            {line[1]}
          </PText>
        ) : null}
      </Animated.View>
      <Animated.View style={[styles.charBox, arm]}>
        <Image source={require('@/assets/characters/c-tilted-purple-flip.png')} style={styles.char} contentFit="contain" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', right: 0, flexDirection: 'row', alignItems: 'center', zIndex: 5 },
  bubble: {
    marginRight: -18,
    marginBottom: 34,
    maxWidth: 176,
    paddingVertical: 10,
    paddingLeft: 13,
    // 오른쪽 18pt 는 팔로 몸에 가려요 (marginRight -18) — 글자가 가려지지 않게 그만큼 더 비워요
    paddingRight: 13 + 18,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderRightWidth: 5,
    borderBottomWidth: 5,
    backgroundColor: Colors.white,
    transformOrigin: 'right bottom',
  },
  en: { fontFamily: Font.body900, fontSize: 15, lineHeight: 20 },
  ko: { marginTop: 2, fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  solo: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  charBox: { transformOrigin: '80% 100%' },
  char: { width: 120, height: 100 },
});

/** 2문제 연속 처음에 맞히면 보라 팔로 응원 (프로토타입 CHEER.streak) — Lv.1·2 · Lv.3·4 · 상황 장면 같은 규칙 */
/** 처음 틀렸을 때 말풍선 (레슨 고르기 · 상황 맵 같은 말) */
export const RETRY_CHEER = ['아깝다!', '거의 다 왔어요!', '괜찮아요!', '조금만 더!', '앗, 아쉬워요!'];

export function useStreakCheer() {
  const [peek, setPeek] = useState<{ n: number; line: [string, string] } | null>(null);
  const streak = useRef(0);
  const record = useCallback((ok: boolean) => {
    streak.current = ok ? streak.current + 1 : 0;
    if (ok && streak.current >= 2 && streak.current % 2 === 0) setTimeout(() => setPeek((p) => ({ n: (p?.n ?? 0) + 1, line: [pickOne(CHEER_STREAK), ''] })), 900);
  }, []);
  /** 처음 틀렸을 때: 레슨 고르기와 같은 '아깝다!' 말풍선 */
  const miss = useCallback(() => setPeek((p) => ({ n: (p?.n ?? 0) + 1, line: [pickOne(RETRY_CHEER), '한 번 더 해 봐요'] })), []);
  return { record, peek, miss };
}
