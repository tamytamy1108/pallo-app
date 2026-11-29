import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { SCENE_TIERS, type QuizLevel, type SceneTier } from '@/data/situation';
import { haptic, sfx } from '@/lib/feedback';

/**
 * 난이도 하 · 중 · 상 버튼 한 줄 — 레벨 고르기 화면 대신 이것만 써요.
 * - 라이브러리 장면 카드: '장면 열기' 자리에 (누르면 그 난이도로 미션 익히기가 바로 열려요)
 * - 장면 화면 미션 칸 · 퀴즈 결과: 지금 난이도가 노랑
 */
export function TierPick({ value, onPick, compact = false }: { value?: QuizLevel | null; onPick: (t: SceneTier) => void; compact?: boolean }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="난이도">
      {SCENE_TIERS.map((t) => {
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
            accessibilityLabel={`난이도 ${t.t} · ${t.d}`}
            hitSlop={compact ? 4 : 0}>
            {({ pressed }) => (
              <View style={StyleSheet.flatten([styles.btn, compact && styles.btnSm, on && styles.btnOn, pressed && styles.btnDown])}>
                <PText style={styles.text}>{t.t}</PText>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  btn: { minWidth: 44, height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 2, borderColor: Colors.ink, borderBottomWidth: 4, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  btnSm: { minWidth: 40, height: 40, paddingHorizontal: 10, backgroundColor: Colors.yellow },
  btnOn: { backgroundColor: Colors.yellow },
  btnDown: { borderBottomWidth: 2, marginTop: 2 },
  text: { fontFamily: Font.body900, fontSize: 14, lineHeight: 19 },
});
