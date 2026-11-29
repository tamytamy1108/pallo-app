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
 * 난이도 버튼 한 줄 — 레벨 고르기 화면 대신 이것만 써요. 버튼마다 막대(1~3칸) + 쉬움 · 보통 · 어려움.
 * - 라이브러리 장면 카드(compact): '장면 열기' 자리에 막대만 + 위에 '난이도' (누르면 그 난이도로 미션 익히기가 바로 열려요)
 * - 장면 화면 미션 칸 · 퀴즈 결과: 지금 난이도가 노랑
 */
export function TierPick({ value, onPick, compact = false }: { value?: QuizLevel | null; onPick: (t: SceneTier) => void; compact?: boolean }) {
  return (
    <View style={styles.wrap}>
      {compact ? (
        <PText style={styles.cap} color={Colors.inkSub}>
          난이도
        </PText>
      ) : null}
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="난이도">
        {SCENE_TIERS.map((t, k) => {
          const on = value === t.lv;
          return (
            <Pressable
              key={t.t}
              onPress={() => {
                sfx('tap');
                haptic('tap');
                onPick(t);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`난이도 ${t.t} · ${t.name} · ${t.d}`}
              hitSlop={4}>
              {({ pressed }) => (
                <View style={StyleSheet.flatten([styles.btn, compact && styles.btnSm, on && styles.btnOn, pressed && styles.btnDown])}>
                  <Bars n={k + 1} />
                  {compact ? null : <PText style={styles.text}>{t.name}</PText>}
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
  wrap: { alignItems: 'center', gap: 3 },
  cap: { fontFamily: Font.body900, fontSize: 10, lineHeight: 13, letterSpacing: 0.4 },
  row: { flexDirection: 'row', gap: 6 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 10, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, borderBottomWidth: 4, backgroundColor: Colors.white },
  btnSm: { width: 40, paddingHorizontal: 0, justifyContent: 'center' },
  btnOn: { backgroundColor: Colors.yellow },
  btnDown: { borderBottomWidth: 2, marginTop: 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 15 },
  bar: { width: 4, borderRadius: 1.5 },
  text: { fontFamily: Font.body900, fontSize: 12, lineHeight: 16 },
});
