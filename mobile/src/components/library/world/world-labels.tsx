import { StyleSheet, View } from 'react-native';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

import { MAP_GLASS } from './map-glass';
import type { LabelSpec } from './stage';

/** 이름표를 가운데 맞추려고 두는 상자 너비 (프로토타입 translate(-50%)) */
export const BOX = 240;
export const HERE_H = 20;
const SUB = '#5A5366';
const SOON_LINE = '#9A93A6';
const SOON_INK = '#6F6880';

/** 지도 이름표 (프로토타입 .m3-lv · .m3-tag · .m3-here) — 3D 지도 · 2D 지도가 같이 써요 */
export function LabelBody({ spec, zoomed }: { spec: LabelSpec; zoomed: boolean }) {
  if (spec.kind === 'lv') {
    const soon = spec.st === 'soon';
    return (
      <View style={[styles.lv, spec.st === 'cur' && styles.lvCur, soon && styles.lvSoon]}>
        <PText style={[styles.lvTitle, soon && { color: SOON_INK }]} numberOfLines={1}>
          {spec.title}
        </PText>
        {spec.sub ? (
          <PText style={[styles.lvSub, soon && { color: SOON_INK }]} numberOfLines={1}>
            {spec.sub}
          </PText>
        ) : null}
      </View>
    );
  }
  // '지금'은 전체 보기에서만 — 확대하면 지금 퀘스트는 노란 이름표로 보이고, '지금'이 옆 퀘스트 이름표에 붙어 '지금 호텔 체크인'처럼 읽혀요
  if (spec.kind === 'here')
    return zoomed ? null : (
      <View style={styles.here}>
        <PText style={styles.hereText}>{spec.text}</PText>
      </View>
    );
  // 지금 할 퀘스트: 지도 위엔 노란 번호만 — 이름은 지도 왼쪽 아래 (library-world CurQuest · 사용자 요청 2026-12-03)
  if (spec.kind === 'tag')
    return spec.no != null ? (
      <View style={[styles.min, styles.curNo]}>
        <PText style={styles.minText}>{spec.no}</PText>
      </View>
    ) : (
      <View style={styles.tag}>
        <PText style={styles.tagText} numberOfLines={1}>
          {spec.text}
        </PText>
      </View>
    );
  // 정류장 번호: 멀리서는 동그라미 번호, 확대하면 장면 이름 (.m3-tag.min)
  return zoomed ? (
    <View style={[styles.tag, spec.soon && styles.tagSoon]}>
      <PText style={[styles.tagText, spec.soon && { color: SOON_INK }]} numberOfLines={1}>
        {spec.text}
      </PText>
    </View>
  ) : (
    <View style={[styles.min, spec.soon && styles.tagSoon]}>
      <PText style={[styles.minText, spec.soon && { color: SOON_INK }]}>{spec.num}</PText>
    </View>
  );
}

const styles = StyleSheet.create({
  lv: { paddingTop: 4, paddingBottom: 5, paddingHorizontal: 10, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', boxShadow: `2px 2px 0 ${Colors.ink}` },
  lvCur: { backgroundColor: Colors.yellow },
  lvSoon: { borderStyle: 'dashed', borderColor: SOON_LINE, backgroundColor: 'rgba(255,255,255,0.9)', boxShadow: 'none' },
  lvTitle: { fontFamily: Font.display, fontSize: 10, lineHeight: 11.5 },   // 11 → 10 (교재 이름이 커 보였어요 · 2026-12-03)
  lvSub: { fontFamily: Font.body800, fontSize: 10, lineHeight: 11.5, color: SUB },
  // 확대했을 때 퀘스트 이름표: 유리 (번호 동그라미와 같은 바탕 · 2026-12-09 사용자 "글라시로") — 커밍순은 점선 그대로
  tag: { paddingTop: 2, paddingBottom: 3, paddingHorizontal: 8, borderRadius: 11, borderWidth: 2, borderColor: Colors.ink, ...MAP_GLASS },
  tagSoon: { borderStyle: 'dashed', borderColor: SOON_LINE, backgroundColor: 'rgba(255,255,255,0.88)' },
  tagText: { fontFamily: Font.body900, fontSize: 11, lineHeight: 14.3 },
  // 정류장 번호 동그라미: 유리 (아래 카드 · 이름 알약과 같은 바탕 · 2026-12-09 사용자 "숫자들도 글라시로") — 지금 퀘스트는 노랑(curNo) · 커밍순은 점선 그대로
  min: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.ink, ...MAP_GLASS, alignItems: 'center', justifyContent: 'center' },
  minText: { fontFamily: Font.display, fontSize: 10, lineHeight: 12 },
  curNo: { width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.yellow, boxShadow: `1px 2px 0 ${Colors.ink}` },
  here: { height: HERE_H, paddingHorizontal: 9, borderRadius: 10, backgroundColor: Colors.ink, justifyContent: 'center' },
  hereText: { fontFamily: Font.body900, fontSize: 10, lineHeight: 12, color: Colors.yellow },
});
