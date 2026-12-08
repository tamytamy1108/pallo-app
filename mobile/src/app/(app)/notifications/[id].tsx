import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { apiErrorMessage } from '@/api/errors';
import { refreshForPush } from '@/api/push-refresh';
import { useNotificationDetail, type NotificationDetailView } from '@/api/use-notifications';
import { BottomBar } from '@/components/bottom-bar';
import { memberGate } from '@/components/common/trial-guide';
import { Button } from '@/components/ui/button';
import { usePullRefresh } from '@/components/ui/pull-refresh';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { TopBar } from '@/components/ui/top-bar';
import { Font } from '@/constants/fonts';
import { Colors, ScrollEnd } from '@/constants/theme';
import { SCREEN } from '@/lib/transitions';
import { canUse } from '@/state/access';
import { getMe } from '@/state/me';

/**
 * 알림 상세 (/notifications/[id]) — 상세형 알림(서버 display DETAIL)을 누르거나 그 푸시를 열면 와요. GET /me/notifications/{id} (api/use-notifications).
 * 제목 · 받은 때 · 본문 전체(줄바꿈 그대로 · 길면 스크롤). 갈 곳(meta 참조)이 있으면 아래 '이벤트 보러 가기' 같은 버튼.
 * 열면 읽음이 돼요. 없는 알림 · 남의 알림(404)은 '알림을 찾을 수 없어요'.
 */
export default function NotificationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { q, view, missing } = useNotificationDetail(id);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.push} />
      <TopBar title="알림" fallback="/notifications" />

      {view ? (
        <Detail view={view} />
      ) : q.isPending ? (
        <LoadingState />
      ) : missing ? (
        <PText style={styles.missing} color={Colors.inkSub}>
          알림을 찾을 수 없어요.
        </PText>
      ) : (
        <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
      )}
    </SafeAreaView>
  );
}

function Detail({ view }: { view: NotificationDetailView }) {
  const endPad = useScrollEndPad();
  const pull = usePullRefresh();
  const link = view.link;

  const go = () => {
    if (!link) return;
    // 회원 전용 화면(내 스터디 · 프로 노트 등)은 비회원이면 열지 않고 체험 안내
    if (link.memberOnly && !canUse(getMe(), link.memberOnly.feature)) {
      memberGate(link.memberOnly.guide);
      return;
    }
    // 승인 · 반려 · 변경 등 서버에서 바뀐 것 — 갈 화면이 받아 둔 옛 값을 보이지 않게 (api/push-refresh)
    refreshForPush(link.refType);
    router.push(link.href as Href);
  };

  return (
    <>
      {/* 맨 아래 여백 40: 아래 버튼 줄이 있으면 그 위로, 없으면 홈 줄 위로 (모든 화면 같게) */}
      <ScrollView {...pull.scrollProps} contentContainerStyle={[styles.body, { paddingBottom: link ? ScrollEnd : endPad }]}>
        <PText style={styles.title}>{view.title}</PText>
        <PText variant="small" color={Colors.inkSub} style={styles.meta}>
          {view.time}
        </PText>
        {view.body ? <PText style={styles.para}>{view.body}</PText> : null}
      </ScrollView>
      {/* 아래 버튼 줄은 앱 전체 규칙 (BottomBar · ui/foot): 안전 영역 위 18 — 전엔 40 이라 버튼이 붕 떠 보였어요 (2026-12-08) */}
      {link ? (
        <BottomBar>
          <Button label={link.label} wide onPress={go} />
        </BottomBar>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 4 },
  title: { fontFamily: Font.body900, fontSize: 20, lineHeight: 28, letterSpacing: -0.4 },
  meta: { marginBottom: 12 },
  para: { fontFamily: Font.body700, fontSize: 15, lineHeight: 25 },
  missing: { padding: 20, fontFamily: Font.body700, fontSize: 14 },
});
