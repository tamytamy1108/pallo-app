/**
 * 퀘스트 시작 확인 창 — 화면 가운데 바로 떠요 (라이브러리 상황 맵 아래 카드에서 난이도를 누르면 · 사용자 요청 2026-12-05).
 * 퀘스트 화면의 단계 시작 창(hub StepPopup)과 같은 모양: 위 선 위에 선 팔로 · 작은 윗줄 · 큰 제목 · 설명 · [시작하기!] · 오른쪽 위 ✕.
 */
import { Image } from 'expo-image';
import { useRef } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { WideButton } from '@/components/home/parts';
import { LayerModal } from '@/components/ui/sheet-stack';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { StartShine, useStartBurst } from '@/components/ui/start-burst';

import { XMark } from './icons';
import { Drop, SUB } from './parts';

export function QuestStartPopup({ open, kicker, title, level, onGo, onClose }: { open: boolean; kicker: string; title: string; /** 고른 난이도 (초급 · 중급 · 고급) — 노랑 알약으로 크게 */ level: string; onGo: () => void; onClose: () => void }) {
  // 시작 효과: 스터디 맵 · 퀘스트 단계 창과 같은 burst (팔로 콩 · 반짝 · 노랑이 화면을 덮으며 시작 · 사용자 요청 2026-12-05)
  const burst = useStartBurst();
  const goRef = useRef<ViewInstance>(null);
  const charRef = useRef<ViewInstance>(null);
  return (
    <LayerModal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.dim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="닫기" />
        <Animated.View style={[styles.wrap, burst.cardStyle]}>
        <Drop dy={6} radius={28} style={styles.wrap}>
          <View style={styles.card} accessibilityLabel={`${title} 시작`}>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="닫기" style={styles.x} hitSlop={6}>
              <XMark size={18} w={2.8} />
            </Pressable>
            <Animated.View ref={charRef} style={[styles.imgWrap, burst.charStyle]}>
              <Image source={require('@/assets/characters/c-upright-yellow.png')} style={styles.img} contentFit="contain" />
            </Animated.View>
            <PText style={styles.k} color={SUB}>
              {kicker}
            </PText>
            <PText style={styles.t}>{title}</PText>
            {/* 난이도는 설명 글 없이 이름만 크게 (사용자 요청 2026-12-05) */}
            {/* 난이도 고르기(TierPick)의 고른 칸과 같은 노랑 형광펜 — 알약 대신 (사용자 요청 2026-12-05) */}
            <View style={styles.lv}>
              <View style={styles.lvMark} />
              <PText style={styles.lvT}>{level}</PText>
            </View>
            <View ref={goRef} collapsable={false}>
              <WideButton
                label="시작하기!"
                onPress={() => {
                  sfx('tap');
                  burst.start(goRef, onGo, charRef);
                }}
                style={styles.btn}
              />
              <StartShine />
            </View>
          </View>
        </Drop>
        </Animated.View>
        {burst.layer}
      </View>
    </LayerModal>
  );
}

// 퀘스트 화면 단계 창(hub np*)과 같은 값
const styles = StyleSheet.create({
  dim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(30,26,43,0.5)' },
  wrap: { width: '100%', maxWidth: 320 },
  card: { alignItems: 'stretch', gap: 6, paddingHorizontal: 20, paddingBottom: 20, borderWidth: 2.5, borderColor: Colors.ink, borderRadius: 28, backgroundColor: Colors.white },
  x: { position: 'absolute', top: 12, right: 12, width: 34, height: 34, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  imgWrap: { alignSelf: 'center', marginTop: -92, marginBottom: 2 },
  img: { width: 112, height: 100 },
  k: { textAlign: 'center', fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  t: { textAlign: 'center', fontFamily: Font.body900, fontSize: 21, lineHeight: 29 },
  lv: { alignSelf: 'center', marginTop: 2, marginBottom: 14, paddingHorizontal: 4 },
  lvMark: { position: 'absolute', left: 0, right: 0, top: '52%', height: '34%', borderRadius: 2, backgroundColor: Colors.yellow },
  lvT: { fontFamily: Font.body900, fontSize: 20, lineHeight: 26 },
  btn: { marginRight: 4 },
});
