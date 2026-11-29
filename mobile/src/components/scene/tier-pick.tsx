import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { SCENE_TIERS, type QuizLevel, type SceneTier } from '@/data/situation';
import { haptic, sfx } from '@/lib/feedback';

/** 막대 안 채운 칸 (크림보다 조금 진한 베이지) */
const BAR_OFF = '#DCD3BF';
const BAR_H = [7, 11, 15];
/** 고르지 않은 난이도 글자 (흰 바탕에서 읽히는 옅은 잉크) */
const TAB_OFF = '#8A8494';

/** 난이도 막대 3개 — 하 = 1칸 · 중 = 2칸 · 상 = 3칸 (글자 없이도 '난이도'로 읽혀요) */
function Bars({ n }: { n: number }) {
  return (
    <View style={styles.bars}>
      {BAR_H.map((h, k) => (
        <View key={h} style={[styles.bar, { height: h, backgroundColor: k < n ? Colors.ink : BAR_OFF }]} />
      ))}
    </View>
  );
}

/**
 * 난이도 고르기 — 레벨 고르기 화면 대신 이것만 써요.
 * - 장면 화면 미션 칸 · 퀴즈 결과: 글자 탭 쉬움 · 보통 · 어려움, 고른 난이도에 노란 형광펜 (2026-11-29 시안 C)
 * - 라이브러리 장면 카드(compact): '장면 열기' 자리에 막대 버튼만 + 위에 '난이도' (누르면 그 난이도로 미션 익히기가 바로 열려요)
 */
export function TierPick({ value, onPick, compact = false }: { value?: QuizLevel | null; onPick: (t: SceneTier) => void; compact?: boolean }) {
  const pick = (t: SceneTier) => {
    sfx('tap');
    haptic('tap');
    onPick(t);
  };
  if (!compact) {
    return (
      <View style={styles.tabs} accessibilityRole="radiogroup" accessibilityLabel="난이도">
        {SCENE_TIERS.map((t) => {
          const on = value === t.lv;
          return (
            <Pressable key={t.t} onPress={() => pick(t)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`난이도 ${t.name} · ${t.d}`} hitSlop={{ top: 6, bottom: 6, left: 7, right: 7 }}>
              {({ pressed }) => (
                <View style={StyleSheet.flatten([styles.tab, pressed && styles.tabDown])}>
                  {on ? <View style={styles.marker} /> : null}
                  <PText style={styles.tabText} color={on ? Colors.ink : TAB_OFF}>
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
  return (
    <View style={styles.wrap}>
      <PText style={styles.cap} color={Colors.inkSub}>
        난이도
      </PText>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="난이도">
        {SCENE_TIERS.map((t, k) => {
          const on = value === t.lv;
          return (
            <Pressable key={t.t} onPress={() => pick(t)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`난이도 ${t.t} · ${t.name} · ${t.d}`} hitSlop={4}>
              {({ pressed }) => (
                <View style={StyleSheet.flatten([styles.btn, on && styles.btnOn, pressed && styles.btnDown])}>
                  <Bars n={k + 1} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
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
  // 막대 버튼 (compact)
  wrap: { alignItems: 'center', gap: 3 },
  cap: { fontFamily: Font.body900, fontSize: 10, lineHeight: 13, letterSpacing: 0.4 },
  row: { flexDirection: 'row', gap: 6 },
  btn: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, borderBottomWidth: 4, backgroundColor: Colors.white },
  btnOn: { backgroundColor: Colors.yellow },
  btnDown: { borderBottomWidth: 2, marginTop: 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 15 },
  bar: { width: 4, borderRadius: 1.5 },
});
