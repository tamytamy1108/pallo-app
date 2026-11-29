import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { STAGES } from '@/data/mock';
import { SKIP_TEST_PASS, SKIP_TEST_SIZE } from '@/data/skip-test';

import { HomeSheet, SheetClose } from './home-sheet';
import { SkipIcon } from './icons';
import { SumRow, WideButton } from './parts';

/**
 * 구간 건너뛰기 시트 (프로토타입 openSheet('skip') · renderSkipSheet).
 * [테스트 보고 건너뛰기] → 레벨 테스트 화면 (app/skip-test · 10문제 · 8개 맞히면 통과) → 통과하면 처음부터 그 구역까지 남은 단계가 모두 완료돼요.
 */
export function SkipSheet({ stage, left, onClose, onStart }: { stage: number | null; left: number; onClose: () => void; onStart: (stage: number) => void }) {
  // 닫히는 동안에도 마지막 구역 글자를 그대로 보여요
  const [shown, setShown] = useState(stage ?? 0);
  if (stage !== null && stage !== shown) setShown(stage);

  const s = STAGES[shown];
  return (
    <HomeSheet open={stage !== null} onClose={onClose} label={`${s.label}까지 건너뛰기`}>
      <View style={styles.head}>
        <View style={styles.pill}>
          <PText style={styles.pillText} color={Colors.white}>
            {s.label} · 건너뛰기
          </PText>
        </View>
        <SheetClose onPress={onClose} />
      </View>
      <View style={styles.row}>
        <View style={StyleSheet.flatten([styles.ico, { backgroundColor: s.color }])}>
          <SkipIcon size={34} />
        </View>
        <View style={styles.text}>
          <PText variant="title">{s.label}까지 건너뛰기</PText>
          <PText style={styles.desc} color={Colors.inkSub}>
            이미 아는 내용이면 레벨 테스트로 넘어가요. {SKIP_TEST_SIZE}문제 중 {SKIP_TEST_PASS}개를 맞히면 남은 퀘스트 {left}개가 완료돼요.
          </PText>
        </View>
      </View>
      <SumRow label="걸리는 시간" value="5분 정도" />
      <SumRow label="보상" value={`${s.label}까지 바로 이동`} />
      <WideButton label="테스트 보고 건너뛰기" onPress={() => onStart(shown)} style={styles.go} />
    </HomeSheet>
  );
}

const styles = StyleSheet.create({
  head: { marginTop: 18, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  pill: { height: 26, paddingHorizontal: 11, borderRadius: 13, backgroundColor: Colors.ink, justifyContent: 'center' },
  pillText: { fontFamily: Font.body800, fontSize: 12, lineHeight: 16 },
  row: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  ico: { width: 64, height: 64, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  desc: { marginTop: 4, fontFamily: Font.body500, fontSize: 14, lineHeight: 20 },
  go: { marginTop: 12, marginRight: 4 },
});
