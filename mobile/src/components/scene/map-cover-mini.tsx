import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';
import type { SituationMap } from '@/data/situation';

/*
 * 상황 맵 표지 색 조합 · 작은 표지 — 퀘스트 화면(hub)과 홈 상황 맵 '다음 맵' 표지판이 같이 써요.
 * hub 에서 떼어 냈어요: 홈이 작은 표지 하나 때문에 퀘스트 화면 전체(듣기 · 단계 카드 · 목소리 …)를 끌어오지 않게 (2026-12-09 속도 점검).
 */

/**
 * 상황 맵 교재 표지 아래 색 조합 (사용자 요청 2026-12-04: 아래 흰색 대신 두 색 조합).
 * 위 띠는 맵 색(map.c) 그대로, 아래 바탕 · 시리즈 글자 · 언어 알약만 시리즈별로 정해요.
 * 시리즈 이름으로 찾아서 같은 맵의 일본어 교재도 같은 조합이에요 (언어는 알약 글자로만 달라요).
 * 시리즈 글자 대비는 모두 4.5:1 이상 — 밝은 바탕엔 잉크 글자 · 어두운 바탕엔 크림 글자.
 */
type CoverTone = { body: string; ink: string; pill: string; pillInk: string };
const COVER_TONES: Record<string, CoverTone> = {
  TRAVEL: { body: Colors.sky, ink: Colors.ink, pill: Colors.ink, pillInk: Colors.white }, // 로즈 핑크 + 하늘 (노을 바다) · 7.0:1
  BUSINESS: { body: Colors.pastelPink, ink: Colors.ink, pill: Colors.ink, pillInk: Colors.white }, // 보라 + 핑크 · 8.1:1
  CAFÉ: { body: Colors.cocoa, ink: Colors.cream, pill: Colors.cream, pillInk: Colors.ink }, // 청록 + 커피 갈색 · 7.8:1
  CAMPUS: { body: Colors.pastelGold, ink: Colors.ink, pill: Colors.ink, pillInk: Colors.white }, // 초록 + 금빛 노랑 · 9.1:1
};
/** 표에 없는 새 시리즈는 예전처럼 흰 바탕 */
const COVER_TONE_DEFAULT: CoverTone = { body: Colors.white, ink: Colors.ink, pill: Colors.ink, pillInk: Colors.white };
export const coverToneOf = (series: string) => COVER_TONES[series] ?? COVER_TONE_DEFAULT;

/** 작은 상황 맵 표지 (홈 '다음 맵' 표지판 · 위 표지와 같은 두 색 · 글자 없이 위 띠 + 알약 자리만) */
export function MapCoverMini({ map, width = 30 }: { map: Pick<SituationMap, 'c' | 'series'>; width?: number }) {
  const tone = coverToneOf(map.series);
  const h = Math.round(width * (102 / 76));
  return (
    <View style={[styles.mini, { width, height: h, backgroundColor: tone.body }]}>
      <View style={[styles.miniBand, { height: Math.round(h * (36 / 102)), backgroundColor: map.c }]} />
      <View style={styles.miniMid}>
        <View style={[styles.miniLine, { backgroundColor: tone.ink, width: width * 0.5 }]} />
        <View style={[styles.miniPill, { backgroundColor: tone.pill, width: width * 0.36 }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mini: { borderRadius: 5, borderWidth: 2, borderColor: Colors.ink, overflow: 'hidden' },
  miniBand: { borderBottomWidth: 2, borderColor: Colors.ink },
  miniMid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  miniLine: { height: 3, borderRadius: 2 },
  miniPill: { height: 4, borderRadius: 2 },
});
