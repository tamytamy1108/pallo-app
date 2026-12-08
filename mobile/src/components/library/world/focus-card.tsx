import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { useQuizLevel } from '@/components/scene/scene-store';
import { TierPick } from '@/components/scene/tier-pick';
import { QuestStartPopup } from '@/components/scene/quest-start-popup';
import type { QuizLevel, SceneTier } from '@/data/situation';

import { MAP_GLASS, mapGlass } from './map-glass';
import { useRevealAboveTabs } from './reveal';
import type { FocusInfo } from './stage';

const SOON_LINE = '#9A93A6';
/** 테두리 안쪽 칸 아래 끝 → 카드 그림자 아래 끝 (테두리 2 + 그림자 4) */
const EDGE_BELOW = 6;


/** 아래 카드에 필요한 것만 (3D 지도 · 2D 지도가 같이 써요) */
export type CardInfo = Pick<FocusInfo, 'n' | 'st' | 'no' | 'k' | 'goT' | 'soonT'>;

/**
 * 카드 바탕: 상황 맵 · 스터디 맵 섬 카드 모두 반투명 유리 (2026-12-09 사용자 "상황 맵도 글라시로 맞춰줘").
 * (2026-12-04 수정 메모 3 #65 로 상황 맵만 흰색이었다가 다시 유리로 맞췄어요 — 글자가 읽히게 폰 62% · 웹 45% + 흐림)
 */

const ZP_EASE = Easing.bezier(0.2, 0.9, 0.3, 1.2);

/**
 * 눌러서 확대했을 때 아래 카드 (프로토타입 .m3-zp).
 * 상황 장면: '퀘스트 열기' 대신 난이도 글자 탭 초급 · 중급 · 고급 (퀘스트 화면과 같은 모양 · 마지막에 고른 난이도에 노란 형광펜 · 2026-12-03) — 고르면 그 난이도로: 처음 하는 퀘스트는 미션 익히기가 바로, 하던 퀘스트는 이어서 할 단계 시작 창이 열려요 (onGo 의 lv).
 * 스터디 맵 섬(goT 있음) · 곧 열릴 장면은 버튼 하나.
 */
/** onClose: 화면을 누르면 닫혀요 (부르는 쪽이 처리) — 카드 안 ✕ 는 없어요 */
export function FocusCard({ info, onGo }: { info: CardInfo | null; onGo: (no: number, lv?: QuizLevel) => void; onClose?: () => void }) {
  const [shown, setShown] = useState<CardInfo | null>(info);
  const lv = useQuizLevel();
  // 난이도를 누르면 바로 넘어가지 않고 확인 창 (사용자 요청 2026-12-05) — [시작하기!] 를 눌러야 퀘스트가 열려요
  const [ask, setAsk] = useState<SceneTier | null>(null);
  const p = useSharedValue(0);
  const reduced = useReducedMotion();
  // 닫히는 동안에도 마지막 카드를 보여 줘요 (그리는 중에 바로 기억)
  if (info && info !== shown) setShown(info);
  // 띠가 떠 있는 동안 왼쪽 아래 이름 알약을 숨겨요 (이 카드가 연 것만 이 카드가 닫아요)
  const mine = useRef(false);
  useEffect(() => {
    if (info) {
      mine.current = true;
      mapGlass.set((s) => ({ ...s, open: true }));
    } else if (mine.current) {
      mine.current = false;
      mapGlass.set((s) => ({ ...s, open: false }));
    }
  }, [info]);
  useEffect(
    () => () => {
      if (mine.current) mapGlass.set((s) => ({ ...s, open: false }));
    },
    [],
  );
  useEffect(() => {
    p.set(reduced ? (info ? 1 : 0) : withTiming(info ? 1 : 0, { duration: 350, easing: ZP_EASE }));
  }, [info, p, reduced]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.value) * 170 }] }));
  // 카드가 떠 있는 탭 바에 가리면 화면을 올려 줘요 — 올라오는 움직임(350ms)이 끝난 뒤 카드 자리를 재요 (사용자 요청 2026-12-07)
  const reveal = useRevealAboveTabs();
  const box = useRef<ViewInstance>(null);
  useEffect(() => {
    if (!info || !reveal) return;
    const t = setTimeout(
      () => box.current?.measureInWindow((_x, y, _w, h) => reveal(y + h + EDGE_BELOW)),
      reduced ? 0 : 380,
    );
    return () => clearTimeout(t);
  }, [info, reveal, reduced]);
  if (!shown) return null;
  const soon = shown.st === 'soon';
  const go = soon ? (shown.soonT ?? '커밍순') : (shown.goT ?? (shown.st === 'done' ? '다시 하기' : '퀘스트 열기'));
  const tiers = !soon && !shown.goT;
  const no = shown.no;
  return (
    <>
    <QuestStartPopup
      open={!!ask}
      kicker={shown.k ?? `퀘스트 ${no}`}
      title={shown.n}
      level={ask?.lv ?? lv}
      onLevel={setAsk}
      onClose={() => setAsk(null)}
      onGo={() => {
        // burst 가 화면을 덮은 뒤 불려요 — 창은 넘어간 다음에 닫혀요
        const t = ask;
        if (t) onGo(no, t.lv);
        setTimeout(() => setAsk(null), 400);
      }}
    />
    <Animated.View testID="focus-card" style={[styles.zp, styles.glass, style]} pointerEvents={info ? 'auto' : 'none'}>
      {/* 카드 자리 재기용 (테두리 안쪽 칸 — 아래 끝은 EDGE_BELOW 만큼 더) */}
      <View ref={box} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
      <View style={styles.zpRow}>
        <View style={styles.zpT}>
          {shown.k === '' ? null : (
            <PText style={styles.zpSmall} numberOfLines={1}>
              {shown.k ?? `퀘스트 ${shown.no}`}
            </PText>
          )}
          <PText style={styles.zpB} numberOfLines={1}>
            {shown.n}
          </PText>
        </View>
        {tiers ? (
          <TierPick value={lv} onPick={(t) => setAsk(t)} />
        ) : (
          <Pressable onPress={() => onGo(shown.no)} accessibilityRole="button" accessibilityLabel={go} style={({ pressed }) => [styles.zpGo, soon && styles.zpGoSoon, pressed && styles.pressed]}>
            <PText style={[styles.zpGoText, soon && { color: '#8C8597' }]}>{go}</PText>
          </Pressable>
        )}
      </View>
    </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  // .m3-zp
  // 얇게 (위아래 8 · 사용자 요청 2026-12-05) — 바탕은 아래 glass · 닫기 ✕ 는 빼요: 화면 아무 데나 누르면 닫혀요
  zp: { position: 'absolute', left: 12, right: 12, bottom: 12, paddingVertical: 8, paddingRight: 8, paddingLeft: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: 'transparent', boxShadow: `3px 4px 0 ${Colors.ink}` },
  // 유리 (상황 맵 · 스터디 맵 섬 카드): 뒤 풍경이 비쳐요 — 왼쪽 아래 이름 알약과 같은 바탕 (map-glass MAP_GLASS)
  glass: MAP_GLASS,
  zpRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  zpT: { flex: 1, minWidth: 0 },
  zpSmall: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15, color: Colors.purple },
  zpB: { fontFamily: Font.body900, fontSize: 16, lineHeight: 22 },
  zpGo: { height: 36, paddingHorizontal: 16, borderRadius: 20, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, justifyContent: 'center' },
  zpGoSoon: { backgroundColor: '#EFEAE0', borderStyle: 'dashed', borderColor: SOON_LINE },
  zpGoText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  pressed: { transform: [{ scale: 0.96 }] },
});
