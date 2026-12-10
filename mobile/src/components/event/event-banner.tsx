import { useFocusEffect } from 'expo-router';
import { router } from '@/lib/router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { usePrefetchEvent } from '@/api/use-events';
import { Pressable } from '@/components/ui/pressable';
import { Poster, posterSlides } from '@/components/meet/poster';
import { Shadowed } from '@/components/meet/parts';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import type { EventItem } from '@/data/events';
import { dday, monthDay } from '@/data/meet';
import { joinDots } from '@/lib/join-dots';

import { feeText } from './event-model';

/**
 * 이벤트 배너 (프로토타입 lgEvBanner · lgEvAuto): 다가오는 이벤트 5개를 4:5 세로 카드로 옆으로 넘겨요 — 다음 카드가 옆에 살짝 보여요.
 * 지점이 올리는 이벤트 포스터(세로)가 잘리지 않게 (2026-12-08 사용자: 가로 배너 188 → 세로 카드).
 * 카드 = 위 포스터(상세 맨 위와 같은 4:5 를 줄여서) + 아래 종류 · 지점 · D-day / 제목 / 날짜 · 금액.
 * 2초마다 다음 카드로, 손으로 넘기면 4초 멈춤, 상세가 열려 있으면(화면이 가려지면) 멈춤.
 */
export function EventBanner({ list }: { list: EventItem[] }) {
  const { width: screenW } = useWindowDimensions();
  const [i, setI] = useState(0);
  const ref = useRef<ScrollViewInstance>(null);
  const hold = useRef(0);
  const still = useReducedMotion();
  // 누르기 시작하면 상세를 미리 받아요 — 손을 떼고 화면이 열릴 때쯤 와 있게
  const prefetch = usePrefetchEvent();
  const n = list.length;
  // 카드 폭: 화면 안쪽 폭의 60% (360 → 196 · 390 → 214 · 430 → 238) · 다음 카드가 옆에 보여요
  const cw = Math.min(240, Math.floor((screenW - SIDE * 2) * 0.6));
  const step = cw + GAP;
  // 줄이 더 갈 수 없는 끝 (마지막 카드가 오른쪽 여백에 붙는 자리) — 마지막 카드는 여기로 넘겨요
  const maxX = Math.max(0, SIDE * 2 + n * cw + (n - 1) * GAP - screenW);
  const xOf = (k: number) => Math.min(k * step, maxX);

  useFocusEffect(
    useCallback(() => {
      if (n < 2) return;
      const t = setInterval(() => {
        if (Date.now() < hold.current) return;
        setI((cur) => {
          const next = (cur + 1) % n;
          ref.current?.scrollTo({ x: xOf(next), animated: !still });
          return next;
        });
      }, 2000);
      return () => clearInterval(t);
    }, [n, step, maxX, still]),
  );

  if (!n) return null;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    // 끝까지 갔으면 마지막 카드 (끝 자리는 카드 칸에 딱 맞지 않아요)
    const k = x >= maxX - 2 ? n - 1 : Math.max(0, Math.min(n - 1, Math.round(x / step)));
    if (k !== i) setI(k);
  };
  const touch = () => {
    hold.current = Date.now() + 4000;
  };
  const inner = cw - 4;

  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={step}
      decelerationRate="fast"
      disableIntervalMomentum
      onScroll={onScroll}
      scrollEventThrottle={32}
      onTouchStart={touch}
      onScrollBeginDrag={touch}
      style={styles.strip}
      contentContainerStyle={styles.stripIn}
      accessibilityLabel="이벤트 소식">
      {list.map((e, k) => (
        <Shadowed key={e.id} radius={18} offset={3} style={{ width: cw }}>
          <Pressable onPress={() => router.push(`/events/${e.id}`)} onPressIn={() => prefetch(e.id)} accessibilityRole="button" accessibilityLabel={`${k + 1} / ${n} ${e.title}`} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
            <View style={{ width: inner, height: inner * 1.25, overflow: 'hidden' }}>
              <View style={[styles.pIn, { transform: [{ scale: inner / POSTER_W }] }]}>
                <Poster id={e.id} slide={posterSlides(e.id, false, e.posters, e.card)[0]} height={POSTER_W * 1.25} wordSize={54} wordStyle={styles.pw} />
              </View>
            </View>
            <View style={styles.info}>
              <PText numberOfLines={1} style={styles.k}>
                {joinDots(e.kind, e.br || '전 지점', dday(e))}
              </PText>
              <PText numberOfLines={1} style={styles.b}>
                {e.title}
              </PText>
              <PText numberOfLines={1} style={styles.m}>
                {monthDay(e)} {e.wd}
              </PText>
              <PText numberOfLines={1} style={styles.em}>
                {feeText(e)}
              </PText>
            </View>
          </Pressable>
        </Shadowed>
      ))}
    </ScrollView>
  );
}

/** 상세 포스터를 그리는 폭 (detail-frame · 4:5) — 카드는 이걸 줄여서 같은 모양으로 */
const POSTER_W = 390;
/** 이벤트 탭 피드 좌우 여백 (event.tsx feedWrap) — 줄은 화면 끝까지 넘어가게 */
const SIDE = 16;
const GAP = 12;

const styles = StyleSheet.create({
  // 피드 여백(16)을 뚫고 화면 끝까지 넘기고, 카드 그림자(오른쪽 · 아래 3) 자리를 남겨요
  strip: { marginHorizontal: -SIDE },
  stripIn: { paddingHorizontal: SIDE, paddingBottom: 3, gap: GAP },
  card: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, overflow: 'hidden', backgroundColor: Colors.white },
  pressed: { transform: [{ scale: 0.98 }] },
  pIn: { position: 'absolute', left: 0, top: 0, width: POSTER_W, height: POSTER_W * 1.25, transformOrigin: 'left top' },
  pw: { left: 20, bottom: 22 },
  info: { borderTopWidth: 2, borderTopColor: Colors.ink, paddingHorizontal: 12, paddingTop: 9, paddingBottom: 11, gap: 1 },
  k: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.purple },
  b: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21, color: Colors.ink },
  m: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  em: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.ink },
});
