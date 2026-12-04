import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { StageArt } from '@/components/character/avatar';
import { AV_ART } from '@/components/character/av-assets';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { AV_RARE_C } from '@/data/my';
import { sfx } from '@/lib/feedback';
import { avItem } from '@/state/av-catalog';
import { useProRewards } from '@/state/rewards';

const ART_H = 52;

/** 보상 아이템 하나의 그림 — 좁은 칸이라 캐릭터 없이 아이템만 (배경은 'bg:' 키 · 무대 그림) */
function RewardArt({ k, width }: { k: string; width: number }) {
  if (k.startsWith('bg:'))
    return (
      <View style={styles.bgsw}>
        <StageArt bgId={k.slice(3)} width={width} height={ART_H} />
      </View>
    );
  const src = AV_ART[k];
  return src ? <Image source={src} style={{ width, height: ART_H }} contentFit="contain" /> : null;
}

/**
 * PRO'S NOTE 출석률 박스 아래 띠: 프로만 받는 출석률 보상 아이템 셋 (2026-11-30).
 * 칸마다 그림 · 이름 · 받음 / 조건 · 진행. 누르면 꾸미기의 그 분류 탭 (받은 건 입혀서 열어요).
 * 진행 값은 state/rewards (서버가 생기면 GET /me/rewards).
 */
export function ProRewardItems() {
  const rows = useProRewards();
  return (
    <View style={styles.wrap}>
      <PText style={styles.title}>프로만 받는 아이템</PText>
      <View style={styles.row}>
        {rows.map(({ rule: r, got, progress }) => {
          const st = got ? '받음' : r.need > 1 ? `${progress}/${r.need}${r.unit} 연속` : (r.short ?? r.rule);
          const open = () => {
            sfx('tap');
            const k = r.items[0];
            const tab = k.startsWith('bg:') ? 'bg' : (avItem(k)?.cat ?? 'hair');
            router.push((got ? `/me/customize?try=${r.id}` : `/me/customize?tab=${tab}`) as Href);
          };
          return (
            <Pressable key={r.id} onPress={open} accessibilityRole="button" accessibilityLabel={`${r.name} · ${got ? '받음' : `${r.rule} · 지금 ${progress}/${r.need}${r.unit}`}`} style={({ pressed }) => [styles.tile, got && styles.tileGot, pressed && styles.pressed]}>
              <View style={[styles.art, !got && styles.artLock]}>
                <RewardArt k={r.items[0]} width={78} />
              </View>
              <PText style={styles.name} numberOfLines={1}>
                {r.name}
              </PText>
              <PText style={[styles.st, { color: got ? Colors.rateHigh : AV_RARE_C['프로'] }]} numberOfLines={1}>
                {st}
              </PText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, backgroundColor: Colors.white, borderTopWidth: 2.5, borderColor: Colors.ink },
  title: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingTop: 6, paddingHorizontal: 4, paddingBottom: 8, borderWidth: 2, borderColor: Colors.line, borderRadius: 14, backgroundColor: Colors.white },
  tileGot: { borderColor: Colors.rateHigh },
  pressed: { transform: [{ scale: 0.96 }] },
  art: { width: '100%', height: ART_H, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 10 },
  artLock: { opacity: 0.4 },
  bgsw: { borderRadius: 10, overflow: 'hidden', borderWidth: 1.5, borderColor: Colors.line },
  name: { fontFamily: Font.body900, fontSize: 12, lineHeight: 17 },
  st: { fontFamily: Font.body800, fontSize: 11, lineHeight: 15 },
});
