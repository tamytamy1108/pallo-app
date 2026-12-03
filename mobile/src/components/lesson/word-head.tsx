import { useState, type ReactNode } from 'react';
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
 * - 패턴 · 표현은 한 줄로: 줄보다 길면 두 줄로 꺾지 않고 글자를 줄여요 ('I'm not in the mood for + 명사').
 *   웹은 adjustsFontSizeToFit 이 안 돼서 줄 너비와 본래 너비를 재서 맞춰요 (ui/fit-text 와 같은 방법).
 *   FIT_MIN 까지 줄여도 안 들어가는 긴 질문 · 주장은 전처럼 여러 줄로.
 */
export function WordHead({ title, meaning, hl = 'all', hlFrom, right, label }: { title: string; meaning?: string; hl?: 'all' | number; hlFrom?: number; right?: ReactNode; label?: string }) {
  // hlFrom: 이 글자부터 끝까지 칠해요 (일본어 패턴 '동사 + ている' 는 뒤의 일본어 부분)
  const cut = hlFrom != null ? title.length : hl === 'all' ? title.length : Math.max(0, Math.min(hl, title.length));
  const from = hlFrom != null ? Math.max(0, Math.min(hlFrom, title.length)) : 0;
  const before = title.slice(0, from).trim();
  const lit = title.slice(from, cut).trim();
  const rest = title.slice(cut).trim();
  const long = title.length > 60;
  const [box, setBox] = useState(0);
  const [natural, setNatural] = useState(0);
  const wrap = long || (box > 0 && natural * FIT_MIN > box);
  // 글꼴을 비율대로 줄여도 너비가 딱 비례하지 않아서 4% 여유 (ui/fit-text 와 같아요)
  const scale = !wrap && box > 0 && natural > box ? (box / natural) * 0.96 : 1;
  const fit = scale < 1 ? { title: { fontSize: TITLE_SIZE * scale, letterSpacing: TITLE_LS * scale }, gap: GAP * scale } : null;
  const words = [
    ...(before ? before.split(/\s+/).map((w) => ({ w, on: false })) : []),
    ...(lit ? lit.split(/\s+/).map((w) => ({ w, on: true })) : []),
    ...(rest ? rest.split(/\s+/).map((w) => ({ w, on: false })) : []),
  ];
  return (
    <View accessible accessibilityLabel={label ?? (meaning ? `${title}, ${meaning}` : title)}>
      <View style={styles.row}>
        <View style={StyleSheet.flatten([styles.words, long && styles.wordsLong, !wrap && styles.oneLine, fit && { columnGap: fit.gap }])} onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
          {words.map((x, i) => (
            <View key={i}>
              {/* 다음 낱말도 칠하면 사이 빈칸까지 이어 칠해요 (columnGap 7) */}
              {x.on ? <View style={StyleSheet.flatten([styles.marker, words[i + 1]?.on && (fit ? { right: -(fit.gap + 2) } : styles.markerJoin)])} /> : null}
              <PText style={StyleSheet.flatten([styles.title, long && styles.titleLong, fit?.title])}>{x.w}</PText>
            </View>
          ))}
          {/* 본래 크기 한 줄 너비만 재요 (안 보이고 자리도 안 차지해요) */}
          {!long ? (
            <View style={styles.measure} pointerEvents="none" aria-hidden>
              <View style={styles.measureRow} onLayout={(e) => setNatural(e.nativeEvent.layout.width)}>
                {words.map((x, i) => (
                  <PText key={i} style={styles.title}>
                    {x.w}
                  </PText>
                ))}
              </View>
            </View>
          ) : null}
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

const TITLE_SIZE = 23;
const TITLE_LS = -0.5;
const GAP = 7;
/** 한 줄로 줄일 때 이보다 작게는 줄이지 않아요 (더 길면 여러 줄로) */
const FIT_MIN = 0.7;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  words: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: GAP },
  oneLine: { flexWrap: 'nowrap' },
  measure: { position: 'absolute', left: 0, top: 0, width: 4000, flexDirection: 'row', alignItems: 'flex-start', opacity: 0 },
  measureRow: { flexDirection: 'row', columnGap: GAP },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 },
  marker: { position: 'absolute', left: -2, right: -2, bottom: 1, height: 11, backgroundColor: Colors.yellow },
  markerJoin: { right: -9 },
  title: { fontFamily: Font.display, fontSize: TITLE_SIZE, lineHeight: 30, letterSpacing: TITLE_LS },
  wordsLong: { columnGap: 5 },
  titleLong: { fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
  meaning: { marginTop: 2, fontFamily: Font.body800, fontSize: 13.5, lineHeight: 19 },
  dash: { marginTop: 14 },
});
