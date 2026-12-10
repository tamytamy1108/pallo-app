import { router } from '@/lib/router';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useMyPass, usePassUsage, type PassView } from '@/api/use-pass';
import { AccountPage, Box, Head, TextLink } from '@/components/account/parts';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { MemberOnly } from '@/components/common/member-lock';

/**
 * 이용권 · 남은 세션 (프로토타입 passHTML): 남은 회차 · 유료/무료 · 기간 · D-day · 내 이용권 표 · 사용 내역(더 보기)
 * 아래 고정 [연기 · 변경 신청]. 금액은 보여 주지 않아요. 값은 GET /me/pass (마이 내 스터디와 같은 이용권) · GET /me/pass/usage (api/pass.ts).
 * 이용 중이 없고 연기 중이면 그 이용권에 '연기 중 · M월 D일에 돌아와요'. 둘 다 없으면 빈 상태. 숫자는 서버가 계산하고 화면은 그리기만 해요.
 */
function PassScreen() {
  const q = useMyPass();
  return (
    <AccountPage
      title="이용권 · 남은 세션"
      bodyStyle={styles.body}
      footer={
        <Button
          label="연기 · 변경 신청"
          wide
          onPress={() => {
            sfx('tap');
            router.push('/me/change');
          }}
        />
      }>
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data ? (
        <PassBody ms={q.data} />
      ) : (
        <EmptyState title="이용 중인 이용권이 없어요" />
      )}
    </AccountPage>
  );
}

function PassBody({ ms }: { ms: PassView }) {
  return (
    <>
      <Box style={styles.card}>
        <PText style={styles.small}>{ms.name}</PText>
        {ms.deferredText ? (
          <View style={styles.defer}>
            <PText style={styles.deferT}>{ms.deferredText}</PText>
          </View>
        ) : null}
        {ms.left !== null && ms.total !== null ? (
          <View style={styles.big}>
            <PText style={styles.bigB}>{ms.left}</PText>
            <PText style={styles.bigS}>{`/ ${ms.total}회 남았어요`}</PText>
          </View>
        ) : (
          <View style={styles.big}>
            <PText style={styles.bigB}>{ms.used}</PText>
            <PText style={styles.bigS}>회 들었어요 · 횟수 제한 없음</PText>
          </View>
        )}
        {ms.paidLeft !== null && ms.freeLeft !== null ? (
          <PText style={styles.pf}>
            {'유료 '}
            <PText style={styles.pfB}>{ms.paidLeft}</PText>
            {' · 무료 '}
            <PText style={styles.pfB}>{ms.freeLeft}</PText>
            {' 남음 · 유료분부터 써요'}
          </PText>
        ) : null}
        {ms.usedPercent !== null ? (
          <View style={styles.bar} accessibilityLabel={`${ms.total}회 중 ${ms.used}회 사용`}>
            <View style={[styles.barIn, { width: `${ms.usedPercent}%` }]} />
          </View>
        ) : null}
        {ms.period || ms.dDay ? (
          <View style={styles.row}>
            <PText style={styles.rowS}>{ms.period ?? ''}</PText>
            {ms.dDay ? <PText style={styles.rowB}>{ms.dDay}</PText> : null}
          </View>
        ) : null}
      </Box>
      <Head>내 이용권</Head>
      <Box style={styles.info}>
        {ms.info.map(([k, v, s], i) => (
          <View key={k} style={[styles.ir, i > 0 && styles.line]}>
            <PText style={styles.irK}>{k}</PText>
            <View style={styles.irV}>
              <PText style={styles.irB}>{v}</PText>
              {s ? <PText style={styles.irS}>{s}</PText> : null}
            </View>
          </View>
        ))}
      </Box>
      <Head>사용 내역</Head>
      <UsageLog membershipId={ms.id} />
      {/* 결제 내역 화면은 없앴어요 (2026-11-30) — 앱에서 결제하지 않아요(지점 결제 · 계좌 입금) */}
    </>
  );
}

/** 사용 내역 — 처음 6줄, [더 보기]마다 6줄씩 (서버 cursor) */
function UsageLog({ membershipId }: { membershipId: number }) {
  const q = usePassUsage(membershipId);
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (q.data.length === 0) return <EmptyState title="아직 사용 내역이 없어요" compact />;
  return (
    <>
      <Box style={styles.log}>
        {q.data.map((x, i) => (
          <View key={x.id} style={[styles.lr, i > 0 && styles.line]}>
            <PText style={styles.ld}>{x.day}</PText>
            <View style={styles.lt}>
              <PText style={styles.ltB}>{x.course}</PText>
              <PText style={styles.ltS}>{x.branch}</PText>
            </View>
            <PText style={[styles.lb, !x.attended && styles.no]}>{x.attended ? '출석' : '결석'}</PText>
          </View>
        ))}
      </Box>
      {q.isFetchingNextPage ? (
        <SkeletonRows rows={2} style={styles.more} />
      ) : q.hasNextPage ? (
        <TextLink label="사용 내역 더 보기 ›" onPress={() => void q.fetchNextPage()} style={styles.more} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  body: {},
  card: { padding: 16 },
  small: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  defer: { alignSelf: 'flex-start', marginTop: 4, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 9, backgroundColor: Colors.cream },
  deferT: { fontFamily: Font.body900, fontSize: 11.5, lineHeight: 16, color: Colors.purple },
  big: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  bigB: { fontFamily: Font.display, fontSize: 40, lineHeight: 46 },
  bigS: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20, color: Colors.inkSub },
  pf: { marginTop: 2, marginBottom: 8, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  pfB: { fontFamily: Font.body900, color: Colors.ink },
  bar: { height: 10, borderRadius: 5, backgroundColor: '#EEE8DA', overflow: 'hidden' },
  barIn: { height: 10, borderRadius: 5, backgroundColor: Colors.purple },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  rowS: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19 },
  rowB: { fontFamily: Font.display, fontSize: 13, lineHeight: 19, color: Colors.purple },
  info: { paddingVertical: 4, paddingHorizontal: 16 },
  ir: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 11 },
  line: { borderTopWidth: 1.5, borderColor: Colors.line },
  irK: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20, color: Colors.inkSub },
  irV: { flexShrink: 1, alignItems: 'flex-end' },
  irB: { textAlign: 'right', fontFamily: Font.body900, fontSize: 13.5, lineHeight: 20 },
  irS: { textAlign: 'right', fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  log: { paddingVertical: 2, paddingHorizontal: 14 },
  lr: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  ld: { width: 64, fontFamily: Font.body700, fontSize: 13.5, lineHeight: 20, color: Colors.inkSub },
  lt: { flex: 1 },
  ltB: { fontFamily: Font.body800, fontSize: 13.5, lineHeight: 20 },
  ltS: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: Colors.inkSub },
  lb: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 18, color: Colors.purple },
  no: { color: Colors.rosePink },
  more: { alignSelf: 'center', marginTop: 12 },
});

/** 회원 전용 화면 (state/access 'pass'): 비회원이 알림 · 주소로 바로 들어와도 '지점 회원이 되면 열려요' 칸만 보여요 */
export default function PassScreenGate() {
  return (
    <MemberOnly feature="pass" title="이용권">
      <PassScreen />
    </MemberOnly>
  );
}
