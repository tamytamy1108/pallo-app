import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/ui/appear';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/**
 * 두 번 틀려서 정답을 보여 줄 때 띠 문구 — 정답은 이미 노란 칸으로 보여서 답을 다시 쓰지 않아요.
 * 짧은 응원 한 줄만 (설명 없이 · 모든 레벨 · 상황 맵 같아요).
 */
export const FINAL_MISS: [string, string][] = [
  ['Next time!', '아쉬워요'],
  ['Good try!', '아쉬워요'],
  ['Almost there!', '아쉬워요'],
  ['Keep going!', '아쉬워요'],
];

/**
 * 띠 아래 한국어 한 줄 규칙 (사용자 결정 2026-12-01 · 모든 레벨 · 상황 맵): 짧은 말 하나만 — '정답이에요' · '아쉬워요' · '한 번 더 해 봐요'.
 * 해설 · 예문 · 정답 문장은 띠에 쓰지 않고 위쪽 문제 칸 안 카드로 보여 줘요 (Lv.0 예습 '예문' 카드처럼).
 * 그래서 길게 들어오면(16자 넘게) 이 기본 말로 바꿔요 — 새 화면이 실수로 설명을 넣어도 모양이 같게.
 */
export const BAND_KO = { good: '정답이에요', bad: '아쉬워요', retry: '한 번 더 해 봐요' } as const;
const BAND_KO_MAX = 16;
/** 문제마다 한 번 정해서 그대로 (다시 그려도 안 바뀌어요) */
export const useFinalMiss = () => useState(() => FINAL_MISS[Math.floor(Math.random() * FINAL_MISS.length)])[0];

/**
 * 정답 · 오답 띠 (프로토타입 #lesson .ls-fb · .ls-react): 바탕 그대로 + 팔로(정답 노랑 · 오답 보라)가 통 튀어 오르고
 * 큰 글씨 리액션(정답 보라 · 오답 분홍)이 톡 튀어나오고(reactWord) + 한국어 한 줄. 아래 버튼은 children 으로 받아 띠에 붙여요.
 * 모든 레벨 · 상황 맵 리액션이 같은 모양 · 움직임 (제목 25 · 팔로 통통 · 제목만 톡 · 스피커 없음).
 * 레슨 A · B가 같이 써요. 담당: 레슨 A. props 는 바꾸지 않아요(늘리기만).
 * - kind: good 정답 · bad 오답 · retry 'Not quite! 한 번 더'
 * - say · soundOff: 예전 호출과 맞추려고 받기만 해요 (리액션 띠에는 스피커를 두지 않아요)
 */
export function FeedbackBand({
  kind,
  en,
  ko,
  save,
  fullKo = false,
  children,
}: {
  kind: 'good' | 'bad' | 'retry';
  en: string;
  ko: string;
  soundOff?: boolean;
  say?: () => void;
  /** 듣기 버튼 옆 저장(책갈피) 버튼 (상황 맵이 넘겨요) */
  save?: ReactNode;
  /** 한국어 줄을 줄이지 않고 그대로 (Lv.3·4 결과 줄: '빠진 칸 · 넣어 다시 답해 봐요' 처럼 꼭 알려야 할 말) — 비어 있으면 줄이 없어요 */
  fullKo?: boolean;
  children?: ReactNode;
}) {
  const good = kind === 'good';
  const line = fullKo ? ko : ko && ko.length <= BAND_KO_MAX ? ko : BAND_KO[kind];
  return (
    // 버튼을 안에 안 넣고 바로 아래 둘 때도 같은 간격 (리액션 ↔ 버튼 18)
    <View style={[styles.wrap, !children && styles.alone]} accessibilityLiveRegion="polite" accessibilityLabel={line ? `${en}. ${line}` : en}>
      <View style={styles.row}>
        <Appear kind="reactHop">
          <Image source={good ? require('@/assets/characters/c-upright-yellow.png') : require('@/assets/characters/c-upright-purple.png')} style={styles.char} contentFit="contain" />
        </Appear>
        <View style={styles.t}>
          <Appear kind="reactWord" delay={100} style={styles.wordOrigin}>
            <PText style={styles.en} color={good ? Colors.purple : '#C2416B'}>
              {en}
            </PText>
          </Appear>
          {line ? (
            <PText style={styles.ko} color={Colors.inkSub}>
              {line}
            </PText>
          ) : null}
        </View>
        {save}
      </View>
      {children ? <View style={styles.acts}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 18, paddingTop: 8 },
  alone: { marginBottom: 18 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  char: { width: 88, height: 70, marginBottom: -2 },
  t: { flex: 1, minWidth: 0, paddingBottom: 2 },
  en: { fontFamily: Font.display, fontSize: 25, lineHeight: 30, letterSpacing: -0.4 },
  ko: { marginTop: 2, fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  acts: { gap: 10 },
  // 제목은 왼쪽 아래를 기준으로 톡 커져요
  wordOrigin: { transformOrigin: 'left bottom', alignSelf: 'flex-start' },
});
