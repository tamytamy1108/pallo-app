import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CheckIcon } from '@/components/lesson/icons';
import { Pressable } from '@/components/ui/pressable';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/** 표현 · 뜻 · 예문 (예문은 없어도 돼요) */
export type Kw = [w: string, m: string, ex?: string];

/**
 * 말풍선 안 키워드 알약 (팔로로 대화 · TOPIC 이야기하기 같은 모양 · 2026-12-02):
 * 영어만 보이고, 누르면 아래에 뜻 · 예문 상자가 펼쳐져요 (다시 누르면 닫혀요). 답에 쓴 표현은 초록 체크.
 */
export function KwPills({ items, isUsed }: { items: Kw[]; isUsed?: (w: string) => boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const shown = items.find(([w]) => w === open);
  return (
    <>
      <View style={st.kws}>
        {items.map(([w, m, ex]) => {
          const on = !!isUsed?.(w);
          const isOpen = open === w;
          // 뜻 · 예문이 없는 알약(질문 틀 'Why do you think …?')은 펼칠 게 없어서 누르지 않아요
          if (!m && !ex)
            return (
              <View key={w} style={StyleSheet.flatten([st.kc, on && st.kcOn])}>
                {on ? <CheckIcon size={11} color="#2F6B2A" /> : null}
                <PText style={st.kcT} color={on ? '#2F6B2A' : Colors.purple}>
                  {w}
                </PText>
              </View>
            );
          return (
            <Pressable
              key={w}
              onPress={() => setOpen(isOpen ? null : w)}
              sound="pick"
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              style={StyleSheet.flatten([st.kc, on && st.kcOn, isOpen && st.kcOpen])}>
              {on ? <CheckIcon size={11} color={isOpen ? Colors.white : '#2F6B2A'} /> : null}
              <PText style={st.kcT} color={isOpen ? Colors.white : on ? '#2F6B2A' : Colors.purple}>
                {w}
              </PText>
            </Pressable>
          );
        })}
      </View>
      {shown ? (
        <View style={st.kx}>
          <PText style={st.kxB}>{shown[0]}</PText>
          <PText style={st.kxM} color={Colors.inkSub}>
            {shown[1]}
          </PText>
          {shown[2] ? <PText style={st.kxE}>{shown[2]}</PText> : null}
        </View>
      ) : null}
    </>
  );
}

const st = StyleSheet.create({
  kws: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  kc: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: Colors.purple, backgroundColor: '#F1ECFB', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  kcOn: { borderColor: '#2F6B2A', backgroundColor: '#EAF6E7' },
  kcOpen: { backgroundColor: Colors.purple, borderColor: Colors.purple },
  kcT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 18 },
  kx: { marginTop: 6, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: Colors.cream, gap: 2 },
  kxB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 19 },
  kxM: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18 },
  kxE: { fontFamily: Font.body600, fontSize: 13.5, lineHeight: 19.5 },
});
