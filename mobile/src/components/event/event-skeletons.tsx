import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Bone, SkeletonGroup } from '@/components/ui/skeleton';

/**
 * 이벤트 탭 회색 칸 — 지점 · 종류 칩을 바꿔 새로 받는 동안 배너 · 이벤트 줄 자리를 그대로 지켜요
 * (전엔 배너가 사라지고 '다가오는 이벤트 0' 에 작은 빙글빙글이라 화면이 쑥 올라갔다 내려왔어요 · 2026-12-09 속도 점검).
 * 크기는 진짜 배너(event-banner) · 줄(event-row)과 같게, 테두리 없이 (챌린지 목록 회색 칸과 같은 모양).
 */

/** 배너 줄: 세로 카드 한 장 + 옆에 살짝 보이는 다음 카드 */
export function EventBannerSkeleton() {
  const { width: screenW } = useWindowDimensions();
  // event-banner 와 같은 카드 폭 · 높이 (포스터 4:5 + 아래 글 칸 · 테두리)
  const cw = Math.min(240, Math.floor((screenW - SIDE * 2) * 0.6));
  const h = Math.round((cw - 4) * 1.25) + BANNER_INFO_H;
  return (
    <SkeletonGroup testID="skeleton-event-banner" style={styles.strip}>
      <Bone style={[styles.card, { width: cw, height: h }]} />
      <Bone style={[styles.card, { width: cw, height: h }]} />
    </SkeletonGroup>
  );
}

/** 이벤트 줄 세 개 (포스터 썸네일 + 글 세 줄) */
export function EventRowsSkeleton() {
  return (
    <SkeletonGroup testID="skeleton-event-rows" style={styles.rows}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.row}>
          <Bone style={styles.thumb} />
          <View style={styles.tx}>
            <Bone style={styles.lineS} />
            <Bone style={styles.lineL} />
            <Bone style={styles.lineM} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** 이벤트 탭 피드 좌우 여백 — 배너 줄은 화면 끝까지 넘어가요 (event-banner 와 같게) */
const SIDE = 16;
/** 배너 카드 아래 글 칸 (위 선 2 · 위아래 9 · 11 · 글 네 줄 16 + 21 + 18 + 18 · 사이 1 × 3) + 카드 테두리 4 */
const BANNER_INFO_H = 2 + 9 + 16 + 21 + 18 + 18 + 3 + 11 + 4;

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 12, marginHorizontal: -SIDE, paddingHorizontal: SIDE, paddingBottom: 3, overflow: 'hidden' },
  card: { borderRadius: 18 },
  // 이벤트 줄 사이 22 (event.tsx list) · 줄 높이 = 썸네일 120 + 위아래 10 + 테두리 2
  rows: { gap: 22 },
  row: { flexDirection: 'row', gap: 12, padding: 12, minHeight: 144 },
  thumb: { width: 96, height: 120, borderRadius: 14 },
  tx: { flex: 1, gap: 10, paddingTop: 4 },
  lineS: { width: '40%', height: 12 },
  lineL: { width: '85%', height: 16 },
  lineM: { width: '60%', height: 12 },
});
