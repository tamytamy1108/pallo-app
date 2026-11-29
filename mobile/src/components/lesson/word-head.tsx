import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/**
 * 문제 위 머리 (모든 레벨 같은 모양 · Lv.1 오늘의 패턴 기준): 큰 디스플레이 글꼴 + 노란 형광펜 · 아래 뜻 · 점선.
 * - hl: 형광펜 칠할 앞부분 글자 수. 'all' 이면 전부 (단어 · 표현), 0 이면 형광펜 없이 (긴 질문 · 주장).
 *   패턴 'I'd like to + 동사' 는 ' + ' 앞까지만 칠해요.
 * - 낱말마다 따로 칠해서 두 줄로 꺾여도 형광펜이 글자를 따라가요.
 * - right: 제목 줄 오른쪽 끝 버튼 (저장 · 듣기)
 * - 긴 질문(60자 넘게)은 한 단계 작은 글씨 (사용자 결정 2026-11-29: Lv.4 FREE TALK 준비 질문이 너무 커요)
 */
export function WordHead({ title, meaning, hl = 'all', hlFrom, right, label }: { title: string; meaning?: string; hl?: 'all' | number; hlFrom?: number; right?: ReactNode; label?: string }) {
  // hlFrom: 이 글자부터 끝까지 칠해요 (일본어 패턴 '동사 + ている' 는 뒤의 일본어 부분)
  const cut = hlFrom != null ? title.length : hl === 'all' ? title.length : Math.max(0, Math.min(hl, title.length));
  const from = hlFrom != null ? Math.max(0, Math.min(hlFrom, title.length)) : 0;
  const before = title.slice(0, from).trim();
  const lit = title.slice(from, cut).trim();
  const rest = title.slice(cut).trim();
  const long = title.length > 60;
  const words = [
    ...(before ? before.split(/\s+/).map((w) => ({ w, on: false })) : []),
    ...(lit ? lit.split(/\s+/).map((w) => ({ w, on: true })) : []),
    ...(rest ? rest.split(/\s+/).map((w) => ({ w, on: false })) : []),
  ];
  return (
    <View accessible accessibilityLabel={label ?? (meaning ? `${title}, ${meaning}` : title)}>
      <View style={styles.row}>
        <View style={StyleSheet.flatten([styles.words, long && styles.wordsLong])}>
          {words.map((x, i) => (
            <View key={i}>
              {/* 다음 낱말도 칠하면 사이 빈칸까지 이어 칠해요 (columnGap 7) */}
              {x.on ? <View style={StyleSheet.flatten([styles.marker, words[i + 1]?.on && styles.markerJoin])} /> : null}
              <PText style={StyleSheet.flatten([styles.title, long && styles.titleLong])}>{x.w}</PText>
            </View>
          ))}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {meaning ? (
        <PText style={styles.meaning} color={Colors.inkSub}>
          {meaning}
        </PText>
      ) : null}
      <Svg height={2} width="100%" style={styles.dash}>
        <Line x1={0} y1={1} x2="100%" y2={1} stroke="#D6CEBF" strokeWidth={2} strokeDasharray="6 5" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  words: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 7 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 },
  marker: { position: 'absolute', left: -2, right: -2, bottom: 1, height: 11, backgroundColor: Colors.yellow },
  markerJoin: { right: -9 },
  title: { fontFamily: Font.display, fontSize: 23, lineHeight: 30, letterSpacing: -0.5 },
  wordsLong: { columnGap: 5 },
  titleLong: { fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
  meaning: { marginTop: 2, fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19 },
  dash: { marginTop: 14 },
});
