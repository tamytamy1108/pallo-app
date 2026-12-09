/**
 * 퀘스트 시작 확인 창 — 화면 가운데 바로 떠요 (라이브러리 상황 맵 아래 카드에서 난이도를 누르면 · 사용자 요청 2026-12-05).
 * 퀘스트 화면의 단계 시작 창(hub StepPopup)과 같은 모양: 위 선 위에 선 팔로 · 작은 윗줄 · 큰 제목 · 설명 · [시작하기!] · 오른쪽 위 ✕.
 */
import { Image } from 'expo-image';
import { useRef } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { WideButton } from '@/components/home/parts';
import { Popup } from '@/components/ui/popup';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { sfx } from '@/lib/feedback';
import { StartShine, useStartBurst } from '@/components/ui/start-burst';

import { XMark } from './icons';
import { TierPick } from './tier-pick';
import type { QuizLevel, SceneTier } from '@/data/situation';
import { SUB } from './parts';

export function QuestStartPopup({ open, kicker, title, level, onLevel, onGo, onClose }: { open: boolean; kicker: string; title: string; /** 고른 난이도 — 초급 · 중급 · 고급 세 칸 중 고른 칸에 노랑 형광펜 (창 안에서 바꿀 수도 있어요) */ level: QuizLevel; onLevel: (t: SceneTier) => void; onGo: () => void; onClose: () => void }) {
  // 시작 효과: 스터디 맵 · 퀘스트 단계 창과 같은 burst (팔로 콩 · 반짝 · 노랑이 화면을 덮으며 시작 · 사용자 요청 2026-12-05)
  const burst = useStartBurst();
  const goRef = useRef<ViewInstance>(null);
  const charRef = useRef<ViewInstance>(null);
  if (!open) return null;
  return (
    <Popup look="start" label={`${title} 시작`} onClose={onClose} cardStyle={styles.card} outerStyle={burst.cardStyle} overlay={burst.layer}>
      {(close) => (
          <>
            <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="닫기" style={styles.x} hitSlop={6}>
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
            {/* 시안 C (사용자 결정 2026-12-05): 초급 · 중급 · 고급 세 칸을 다 보여 주고 고른 칸만 형광펜 — 아래 카드의 난이도 고르기와 같은 모양 */}
            <View style={styles.lv}>
              <TierPick value={level} onPick={onLevel} />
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
          </>
      )}
    </Popup>
  );
}

// 퀘스트 화면 단계 창(hub np*)과 같은 값
const styles = StyleSheet.create({
  // 틀(테두리 · 모서리 · 그림자 · 바탕)은 공통 Popup look='start'
  card: { alignItems: 'stretch', gap: 6, paddingHorizontal: 20, paddingBottom: 20 },
  x: { position: 'absolute', top: 12, right: 12, width: 34, height: 34, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  imgWrap: { alignSelf: 'center', marginTop: -92, marginBottom: 2 },
  img: { width: 112, height: 100 },
  k: { textAlign: 'center', fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  t: { textAlign: 'center', fontFamily: Font.body900, fontSize: 21, lineHeight: 29 },
  lv: { alignSelf: 'center', marginBottom: 10 },
  btn: { marginRight: 4 },
});
