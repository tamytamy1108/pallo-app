import { useFocusEffect } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { useCallback } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';
import { FOOT } from '@/components/ui/foot';

import { Button } from '@/components/ui/button';
import { Colors, ScrollEnd } from '@/constants/theme';
import type { TrialDraft } from '@/state/trial-booking';

import { langLook } from './app-parts';
import { DoneNotice } from './done-notice';
import { DoneStage, STAGE_OVERLAP } from './done-stage';
import { DoneTicket } from './done-ticket';

/** 화면 양옆 여백 · 표가 무대 판보다 안쪽으로 들어오는 폭 */
const GUTTER = 16;
const TICKET_INSET = 8;

/**
 * 체험 예약 확정 (진행 바 없음) — '첫 무대 입장권'. 가입(앱 둘러보기 → 홈)과 앱 안 예약(확인 → 보던 화면)이 같이 써요.
 * 위: 어두운 무대 판에 조명 · 팔로로 착지 · 'SEE YOU / ON STAGE.' (첫 화면 YOUR FIRST STAGE 와 이어져요)
 * 가운데: 무대 판 아래에 걸친 입장권 (날짜 · 시간 · 지점 · 상담 언어 · 예약자 · 전달 사항, 그루터기에 CONFIRMED 도장)
 * 아래: '곧 ○○점에서 연락드릴 거예요' 안내와 버튼 하나.
 * 예약 폼으로 되돌아가지 않게 뒤로 버튼 · 밀어서 뒤로를 두지 않고, 안드로이드 뒤로 키는 아래 버튼과 같아요.
 */
/** busy: 버튼을 누른 뒤 서버 답을 기다리는 중 — 버튼을 막아 두 번 보내지 않게 (글은 부르는 쪽이 '…하는 중…'으로) */
export function TrialDoneView({ booking: b, button, onDone, busy = false }: { booking: TrialDraft; button: string; onDone: () => void; busy?: boolean }) {
  const { width } = useWindowDimensions();
  const lang = langLook(b.langs[0] ?? '', b.langLabel || undefined);
  const branch = b.branch.trim();

  useFocusEffect(
    useCallback(() => {
      // 뒤로 키는 안드로이드만 — 웹에서 BackHandler 를 부르면 콘솔 오류가 나고 개발 화면엔 빨간 오류 창이 확인 버튼을 덮었어요
      if (Platform.OS !== 'android') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        onDone();
        return true;
      });
      return () => sub.remove();
    }, [onDone]),
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <ScrollView style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <DoneStage width={Math.min(width, 520) - GUTTER * 2} />
        <View style={styles.ticket}>
          <DoneTicket branch={branch} lang={lang} name={b.realName} phone={b.phone} day={b.trialDay} time={b.trialTime} note={b.note.trim()} />
        </View>
        <View style={styles.notice}>
          <DoneNotice branch={branch} phone={b.phone} />
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button label={button} wide onPress={onDone} disabled={busy} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  flex: { flex: 1 },
  // 키 큰 폰에서는 가운데로, 짧은 폰에서는 스크롤
  body: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: ScrollEnd },
  // 표가 무대 판 아래쪽을 덮어요 (판 위에 올라오게 zIndex)
  ticket: { marginTop: -STAGE_OVERLAP, marginHorizontal: TICKET_INSET, zIndex: 2 },
  notice: { marginTop: 18, marginHorizontal: TICKET_INSET },
  // 아래 버튼 줄 자리는 앱 전체 규칙 (ui/foot): 위 12 · 안전 영역 위 18
  footer: { paddingHorizontal: GUTTER, paddingTop: FOOT.top, paddingBottom: FOOT.bottom },
});
