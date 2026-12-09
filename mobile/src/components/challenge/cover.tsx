import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { isDarkBg } from '@/components/lounge/pics';
import { CardArt } from '@/components/ui/card-art';
import { PText, tightLines } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { CH_C, plainPosterFit, posterBg, posterWords, type Challenge } from '@/data/challenge';

/** 이 크기 이하 칸(순위 · 찜 · 마이 42 · 상세 58 · 동아리 썸네일 60)은 만든 카드 문구 첫 줄만 — 두 줄이면 글씨가 너무 작아요 (사용자 결정 2026-12-07 · 동아리 썸네일과 같게) */
export const SMALL_CARD_MAX = 60;
// 세 줄 이상은 멤버가 적은 문구가 아니라 예시 문구(자유 MY / CHAL / LENGE — 안 적으면 이대로 올라가요)라 다 그려요 ('MY' 만 남지 않게)
export const smallCardWords = (words: string[], size: number) => (size <= SMALL_CARD_MAX && words.length <= 2 ? words.slice(0, 1) : words);

/**
 * 챌린지 네모 칸 (핫한 챌린지 순위 · 카드 왼쪽 · 상세 위): 연 사람이 올린 대표 사진.
 * 만든 카드(pbg)가 있으면 카드(고른 색 + 카드 문구)가 대표, 없으면 사진, 둘 다 없으면 기본 배경색 + 카드 문구 (예: WALK / 30 MIN).
 * size: 칸 한 변 (px) — 문구 글씨 크기를 칸에 맞춰요. 칸 모양 · 테두리는 style 로.
 */
export function ChCover({ p, size, style, words = true }: { p: Challenge; size: number; style?: StyleProp<ViewStyle>; words?: boolean }) {
  const bg = posterBg(p);
  const w = posterWords(p);
  // 만든 카드: 고른 디자인 · 색 · 문구
  if (p.pbg)
    return (
      <View style={[styles.box, style]}>
        <CardArt design={p.pdes} color={p.pbg} words={smallCardWords(w.split('\n'), size)} />
      </View>
    );
  if (p.cover != null) {
    return (
      <View style={[styles.box, style]}>
        <Image source={typeof p.cover === 'string' ? { uri: p.cover } : p.cover} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={120} accessibilityLabel={`${p.name} 대표 사진`} />
      </View>
    );
  }
  return <PlainPoster bg={bg} words={words ? w : ''} size={size} style={style} />;
}

/**
 * 무늬 없는 포스터: 바탕색 + Unbounded 대문자 문구 (예: WALK / 30 MIN) — 사진도 만든 카드도 없을 때.
 * 만든 카드(components/ui/card-art)처럼 문구는 왼쪽 위에 왼쪽 정렬 (여백 = 카드 시안 136 폭의 11).
 * 글씨 크기는 칸 크기에 맞추고, 가장 긴 줄이 여백 뺀 칸 폭에 들어가게 (Unbounded 대문자 한 글자 ≈ 1em)
 */
export function PlainPoster({ bg, words, size, style }: { bg: string; words: string; size: number; style?: StyleProp<ViewStyle> }) {
  const { inset, lines, fontSize: fs } = plainPosterFit(words, size);
  return (
    <View style={[styles.box, style, styles.plain, { backgroundColor: bg, padding: inset }]}>
      {words ? (
        <PText testID="card-words" style={[styles.w, { ...tightLines(fs, 1.05), color: isDarkBg(bg) ? CH_C.y : Colors.ink }]} numberOfLines={lines}>
          {words}
        </PText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  plain: { alignItems: 'flex-start', justifyContent: 'flex-start' },
  w: { fontFamily: Font.display, letterSpacing: -0.3, textAlign: 'left' },
});
