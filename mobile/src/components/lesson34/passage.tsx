import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Pressable } from '@/components/ui/pressable';
import { SpeakerIcon } from '@/components/lesson/icons';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { readLines } from '@/lib/tts';

import { PCard, Tool } from './pages/common';
import { sayEn, SUB } from './ui';

/** 읽기 속도 [이름, 말 빠르기] */
const SPEEDS: [string, number][] = [
  ['느리게', 0.7],
  ['보통', 0.92],
  ['빠르게', 1.15],
];

/**
 * 지문 읽기 (Lv.3 JOURNAL · Lv.4 SITUATION 같은 모양): 주황 제목 카드 → [전체 듣기 · (한국어) · 속도] → 흰 카드 안 문단 + 줄마다 듣기.
 * withKo = 한국어 켜고 끄기 단추를 보여요 (Lv.3). Lv.4 는 번역이 없어서 단추도 없어요.
 */
export function Passage({ kicker, title, sub, lines, withKo, soundOff, hl }: { kicker: string; title: string; sub?: string; lines: [string, string?][]; withKo: boolean; soundOff: boolean; hl?: RegExp }) {
  const [noKo, setNoKo] = useState(false);
  // 읽기 속도: 느리게 · 보통 · 빠르게 (누를 때마다 바뀌어요 · 다음 줄부터 적용)
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  const [now, setNow] = useState<number | null>(null);
  // 전체 듣기를 멈추는 함수 (듣는 중일 때만)
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  // 전체 듣기: 줄마다 차례로 읽고 지금 줄을 표시해요 (한 번 더 누르면 멈춰요)
  const playAll = () => {
    if (cancel.current) {
      cancel.current();
      return;
    }
    cancel.current = readLines(
      lines.map(([en]) => en),
      {
        rate: () => SPEEDS[speedRef.current][1],
        onLine: setNow,
        onFinish: () => {
          cancel.current = null;
          setNow(null);
        },
      },
    );
  };
  return (
    <>
      <View style={st.sit}>
        <PText style={st.sitK}>{kicker}</PText>
        <PText style={st.sitB}>{title}</PText>
        {sub ? <PText style={st.sitS}>{sub}</PText> : null}
      </View>
      <View style={st.tools}>
        {!soundOff ? (
          <Tool
            label="전체 듣기"
            on={now != null}
            onPress={playAll}
            icon={
              <Svg width={12} height={12} viewBox="0 0 24 24">
                <Path d="M6 4l14 8-14 8z" fill={Colors.ink} />
              </Svg>
            }
          />
        ) : null}
        {withKo ? <Tool label="한국어" on={!noKo} onPress={() => setNoKo((v) => !v)} /> : null}
        {!soundOff ? (
          <Tool
            label={`속도 · ${SPEEDS[speed][0]}`}
            on={speed !== 1}
            onPress={() => {
              const n = (speed + 1) % SPEEDS.length;
              speedRef.current = n;
              setSpeed(n);
            }}
          />
        ) : null}
      </View>
      <PCard style={st.read}>
        {lines.map(([e, k], i) => (
          <View key={i} style={StyleSheet.flatten([st.line, i > 0 && st.lineTop, now === i && st.lineNow])}>
            <View style={st.flex}>
              <PText style={st.e}>
                {hl
                  ? e.split(hl).map((part, j) =>
                      j % 2 ? (
                        <PText key={j} style={StyleSheet.flatten([st.e, st.hl])}>
                          {part}
                        </PText>
                      ) : (
                        part
                      ),
                    )
                  : e}
              </PText>
              {withKo && !noKo && k ? (
                <PText style={st.k} color={SUB}>
                  {k}
                </PText>
              ) : null}
            </View>
            {!soundOff ? (
              <Pressable onPress={() => sayEn(e, false, 0.92)} accessibilityRole="button" accessibilityLabel="듣기" style={st.sq}>
                <SpeakerIcon size={15} />
              </Pressable>
            ) : null}
          </View>
        ))}
      </PCard>
    </>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  sit: { padding: 18, gap: 6, borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, backgroundColor: '#F2C79E', boxShadow: `4px 4px 0px ${Colors.ink}` },
  sitK: { fontFamily: Font.display, fontSize: 10.5, lineHeight: 13 },
  sitB: { fontFamily: Font.body900, fontSize: 19, lineHeight: 27.55, letterSpacing: -0.3 },
  sitS: { fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  tools: { flexDirection: 'row', gap: 8 },
  read: { paddingVertical: 6, paddingHorizontal: 14 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 11, paddingHorizontal: 12, marginHorizontal: -6 },
  lineTop: { borderTopWidth: 1, borderColor: Colors.line },
  lineNow: { backgroundColor: '#FFF6BF', borderRadius: 14, borderTopColor: 'transparent' },
  e: { fontFamily: Font.body700, fontSize: 15, lineHeight: 23.25 },
  hl: { backgroundColor: Colors.yellow },
  k: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18.75, marginTop: 2 },
  sq: { width: 36, height: 36, borderRadius: 12, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
});
