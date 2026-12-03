import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { glossOf, readChunks, type GlossChunk, type GlossRole } from '@/data/scenes/ja-gloss';

/** 역할별 형광펜 · 뜻 글자색 (B-2 시안): 낱말 하늘 · 조사 분홍 · 서술어 민트 */
const ROLE_COLOR: Record<GlossRole, { bg: string; ink: string }> = {
  n: { bg: '#CFE2FC', ink: '#1F4F99' },
  p: { bg: '#FBD3E0', ink: '#A8325C' },
  v: { bg: '#CDEFD9', ink: '#1E6B3E' },
};

/** 초급 일본어 문장에 낱말별 뜻이 있으면 그 조각들 (초급이 아니거나 없으면 undefined) */
export const beginnerGloss = (sentence: string, lv: number) => (lv <= 1 ? glossOf(sentence) : undefined);

/**
 * 초급 일본어 문장 B-2: 조각마다 위 로마자 · 형광펜 칠한 일본어(가나) · 바로 아래 같은 색 한국어 뜻.
 * 조각 단위로만 줄을 바꿔요 (조각 하나는 안 쪼개요). 흰 카드 · 노란 카드 모두 위에서 써요.
 */
export function GlossLine({ sentence, chunks, color = Colors.ink, size = 15 }: { sentence: string; chunks: GlossChunk[]; color?: string; size?: number }) {
  const reads = useMemo(() => readChunks(sentence, chunks), [sentence, chunks]);
  // 로마자는 문장 요미가나(PText RubyText)와 같은 크기 · 흐림
  const romaSize = Math.max(8, Math.round(size * 0.5));
  return (
    <View style={styles.row} accessible accessibilityLabel={`${sentence} ${chunks.map((c) => c.ko).join(' ')}`}>
      {chunks.map((c, k) => {
        const r = reads[k];
        const tone = ROLE_COLOR[c.role];
        return (
          <View key={k} style={styles.chunk}>
            <View style={styles.jaRow}>
              {/* 가나 한 마디마다 바로 위에 로마자 (앱 다른 곳 요미가나와 같은 줄 맞춤) · 형광펜은 가나 뒤에만, 조각 양끝만 둥글게 */}
              {r.units.map(([kana, roma], u) => (
                <View key={u} style={styles.unit}>
                  <Text style={[styles.roma, styles.romaCell, { color, fontSize: romaSize, lineHeight: romaSize * 1.3 }, u === 0 && styles.padL, u === r.units.length - 1 && styles.padR]}>{roma || ' '}</Text>
                  <Text style={[styles.ja, styles.hlCell, { color, fontSize: size, lineHeight: size * 1.4, backgroundColor: tone.bg }, u === 0 && styles.hlL, u === r.units.length - 1 && styles.hlR]}>{kana}</Text>
                </View>
              ))}
              {r.punct ? <Text style={[styles.ja, { color, fontSize: size, lineHeight: size * 1.4 }]}>{r.punct}</Text> : null}
            </View>
            <Text style={[styles.ko, { color: tone.ink }]}>{c.ko}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: 4, rowGap: 6 },
  chunk: { alignItems: 'center' },
  roma: { fontFamily: Font.body700, letterSpacing: 0, opacity: 0.55 },
  jaRow: { flexDirection: 'row', alignItems: 'flex-end' },
  unit: { alignItems: 'stretch' },
  hlCell: { textAlign: 'center', paddingHorizontal: 1 },
  // 로마자는 그 가나 바로 위 가운데 (가나 칸과 같은 좌우 여백이라 중심이 같아요)
  romaCell: { textAlign: 'center', paddingHorizontal: 1 },
  padL: { paddingLeft: 4 },
  padR: { paddingRight: 4 },
  hlL: { borderTopLeftRadius: 8, borderBottomLeftRadius: 8, paddingLeft: 4, overflow: 'hidden' },
  hlR: { borderTopRightRadius: 8, borderBottomRightRadius: 8, paddingRight: 4, overflow: 'hidden' },
  ja: { fontFamily: Font.ja800 },
  ko: { marginTop: 3, fontFamily: Font.body900, fontSize: 12.5, lineHeight: 16 },
});
