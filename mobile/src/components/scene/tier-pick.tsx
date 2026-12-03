import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { SCENE_TIERS, type QuizLevel, type SceneTier } from '@/data/situation';
import { haptic, sfx } from '@/lib/feedback';

/** 고르지 않은 난이도 글자 (흰 바탕에서 읽히는 옅은 잉크) */
const TAB_OFF = '#8A8494';
/** 어두운 지도 위 유리 칸에서 고르지 않은 난이도 글자 */
const TAB_OFF_LIGHT = 'rgba(255,255,255,0.72)';

/**
 * 난이도 고르기 — 레벨 고르기 화면 대신 이것만 써요.
 * 글자 탭 초급 · 중급 · 고급, 고른 난이도에 노란 형광펜 (2026-11-29 시안 C).
 * 장면 화면 미션 칸 · 퀴즈 결과 · 라이브러리 상황 맵 카드(누르면 그 난이도로 바로 열려요) 모두 이 모양 하나예요 (2026-12-03 통일)
 */
export function TierPick({ value, onPick, light = false }: { value?: QuizLevel | null; onPick: (t: SceneTier) => void; /** 어두운 지도 위 유리 칸: 고르지 않은 글자를 흰색으로 */ light?: boolean }) {
  const pick = (t: SceneTier) => {
    sfx('tap');
    haptic('tap');
    onPick(t);
  };
  return (
    <View style={styles.tabs} accessibilityRole="radiogroup" accessibilityLabel="난이도">
      {SCENE_TIERS.map((t) => {
        const on = value === t.lv;
        return (
          <Pressable key={t.t} onPress={() => pick(t)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`난이도 ${t.name} · ${t.d}`} hitSlop={{ top: 6, bottom: 6, left: 7, right: 7 }}>
            {({ pressed }) => (
              <View style={StyleSheet.flatten([styles.tab, pressed && styles.tabDown])}>
                {on ? <View style={styles.marker} /> : null}
                <PText style={styles.tabText} color={on ? Colors.ink : light ? TAB_OFF_LIGHT : TAB_OFF}>
                  {t.name}
                </PText>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // 글자 탭 (시안 C)
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tab: { minHeight: 36, paddingHorizontal: 3, justifyContent: 'center' },
  tabDown: { opacity: 0.6 },
  // 형광펜: 글자 아래쪽 절반에 노란 띠 (글자 뒤)
  marker: { position: 'absolute', left: 0, right: 0, top: '52%', height: '34%', borderRadius: 2, backgroundColor: Colors.yellow },
  tabText: { fontFamily: Font.body900, fontSize: 15, lineHeight: 20 },
});
