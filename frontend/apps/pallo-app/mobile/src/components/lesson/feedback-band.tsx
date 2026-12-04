import { Image } from 'expo-image';
import { useContext, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSayReaction } from '@/components/lesson/react-voice';
import { SceneLang } from '@/components/scene/scene-store';
import { Appear } from '@/components/ui/appear';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { getStudyLang, isJaText } from '@/lib/study-lang';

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
 * 일본어 맵 · 일본어 교재에서는 리액션 제목이 무조건 일본어예요 (사용자 요청 2026-12-04 · 오답 띠가 영어로 나왔어요).
 * 화면마다 고치지 않고 띠가 영어 제목을 같은 뜻의 일본어로 바꿔요 — 초급도 읽게 쉬운 가나 위주 · 정답 칭찬은 REACT_GOOD_JA 와 같은 말.
 * 요미가나 · 로마자는 PText 가 맵 난이도대로 달아요 (정답 리액션과 같은 모양). 한국어 줄은 그대로.
 */
const REACT_JA: Record<string, string> = {
  // 정답
  'Nailed it!': '完璧！',
  'Spot on!': 'その通り！',
  'You got it!': '正解です！',
  'Way to go!': 'よくできました！',
  "That's exactly right!": 'すごい！',
  'Perfect order!': '完璧！',
  'Great job!': 'よくできました！',
  'Nice try!': 'いいね！',
  // 오답 · 다시 · 시간 끝
  'Next time!': 'ドンマイ！',
  'Good try!': 'ざんねん！',
  'Almost there!': 'もう すこし！',
  'Keep going!': 'がんばろう！',
  'Not quite!': 'おしい！',
  'Almost!': 'もう すこし！',
  'So close!': 'おしい！',
  "Time's up!": 'じかんぎれ！',
  "Let's try it like this!": 'こう いって みよう！',
  "Here's the order": 'じゅんばんは こう！',
};
const JA_MAP_LANG = 1;

/** 띠 제목: 일본어 화면이면 일본어로 (이미 일본어 · 한국어('첫 기록!')는 그대로 · 모르는 영어는 정답 いいね！ · 오답 おしい！) */
export const reactTitleJa = (en: string, kind: 'good' | 'bad' | 'retry') => {
  if (isJaText(en) || !/[A-Za-z]/.test(en) || /[가-힣]/.test(en)) return en;
  return REACT_JA[en] ?? (kind === 'good' ? 'いいね！' : 'おしい！');
};

/** 일본어 상황 맵 장면 안이거나 일본어 교재(/lessonja)를 하는 중인지 */
const useJaBand = () => useContext(SceneLang) === JA_MAP_LANG || getStudyLang() === 'ja';

/**
 * 정답 · 오답 띠 (프로토타입 #lesson .ls-fb · .ls-react): 바탕 그대로 + 팔로(정답 노랑 · 오답 보라)가 통 튀어 오르고
 * 큰 글씨 리액션(정답 보라 · 오답 분홍)이 톡 튀어나오고(reactWord) + 한국어 한 줄. 아래 버튼은 children 으로 받아 띠에 붙여요.
 * 모든 레벨 · 상황 맵 리액션이 같은 모양 · 움직임 (제목 25 · 팔로 통통 · 제목만 톡 · 스피커 없음). 제목은 소리로도 한 번 읽어요 (lesson/react-voice).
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
  const ja = useJaBand();
  const title = ja ? reactTitleJa(en, kind) : en;
  // 큰 글씨 리액션을 소리로 (영어는 영어 목소리 · 일본어 띠는 일본어 목소리 · 효과음 · 읽던 문장 뒤에 한 번 · 사용자 요청 2026-12-04)
  useSayReaction(title);
  const line = fullKo ? ko : ko && ko.length <= BAND_KO_MAX ? ko : BAND_KO[kind];
  return (
    // 버튼을 안에 안 넣고 바로 아래 둘 때도 같은 간격 (리액션 ↔ 버튼 18)
    <View style={[styles.wrap, !children && styles.alone]} accessibilityLiveRegion="polite" accessibilityLabel={line ? `${title}. ${line}` : title}>
      <View style={styles.row}>
        <Appear kind="reactHop">
          <Image source={good ? require('@/assets/characters/c-upright-yellow.png') : require('@/assets/characters/c-upright-purple.png')} style={styles.char} contentFit="contain" />
        </Appear>
        <View style={styles.t}>
          <Appear kind="reactWord" delay={100} style={styles.wordOrigin}>
            <PText style={styles.en} color={good ? Colors.purple : '#C2416B'}>
              {title}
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
