import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { useDecideHangoutJoin, useMyHangoutJoinRequests } from '@/api/use-meet-lounge';
import { keepAll } from '@/components/common/sheet-parts';
import { JoinRequestSection } from '@/components/meet/detail/detail-parts';
import { RejectSheet } from '@/components/meet/detail/reject-sheet';
import { Icon } from '@/components/meet/icons';
import { Pressable } from '@/components/ui/pressable';
import { SafeAreaView } from '@/components/ui/safe-area';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { TopBar } from '@/components/ui/top-bar';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { SCREEN } from '@/lib/transitions';

/**
 * 참여 신청 관리 (번개 호스트). 내가 연 번개에 들어온 신청을 번개별로 모아서 한 곳에서 수락 · 거절해요.
 * 번개 상세의 '참여 신청'과 같은 신청이에요 — 어디서 답해도 똑같이 반영돼요.
 * /meet/requests?id=… 로 오면 그 번개를 맨 위에 보여요.
 * 목록 = GET /me/hangout-join-requests (내가 연 아직 시작 안 한 번개 · 답할 신청이 있는 것만) · 수락 · 거절 = POST /hangouts/{id}/join-requests/{participantId}/approve|reject
 */
export default function MeetRequests() {
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd (홈 줄 위로 · components/ui/scroll-end)
  const endPad = useScrollEndPad();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const q = useMyHangoutJoinRequests();
  const { groups, total } = q;
  const decide = useDecideHangoutJoin();
  // 상세에서 온 번개를 맨 위로
  const list = id ? [...groups.filter((g) => g.hangoutId === id), ...groups.filter((g) => g.hangoutId !== id)] : groups;
  const [rejectFor, setRejectFor] = useState<{ hangoutId: string; name: string } | null>(null);
  const fail = (e: unknown) => showToast(apiErrorMessage(e));
  // 같은 번개 안에서 이름으로 참여 행 id 를 찾아요 (번개 상세와 같은 방식)
  const reqId = (hangoutId: string, name: string) => groups.find((g) => g.hangoutId === hangoutId)?.rows.find((r) => r.memberName === name)?.id;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.push} />
      <TopBar title="참여 신청 관리" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: endPad }]}>
        <PText style={[styles.lead, keepAll]} color={Colors.inkSub}>
          {total ? `답할 신청이 ${total}명 있어요. 번개 상세에서 답해도 여기에 같이 반영돼요.` : '내가 연 번개에 들어온 참여 신청을 여기서 한꺼번에 관리해요.'}
        </PText>
        {q.isPending ? (
          <View style={styles.state}>
            <LoadingState />
          </View>
        ) : q.isError ? (
          <View style={styles.state}>
            <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
          </View>
        ) : list.length ? (
          list.map((g) => (
            <View key={g.hangoutId} style={styles.card}>
              <Pressable
                onPress={() => {
                  sfx('tap');
                  router.push({ pathname: '/meet/[id]', params: { id: g.hangoutId } });
                }}
                accessibilityRole="link"
                accessibilityLabel={`${g.title} 번개 상세 보기`}
                style={styles.head}>
                <Icon name="bolt" size={16} />
                <View style={styles.headTx}>
                  <PText style={[styles.title, keepAll]} numberOfLines={2}>
                    {g.title}
                  </PText>
                  <PText style={styles.sub} color={Colors.inkSub}>
                    {`${g.when} · 신청 ${g.members.length}명`}
                  </PText>
                </View>
                <PText style={styles.go}>›</PText>
              </Pressable>
              <JoinRequestSection
                members={g.members}
                title={false}
                onDecide={(n, ok) => {
                  if (!ok) return setRejectFor({ hangoutId: g.hangoutId, name: n });
                  const pid = reqId(g.hangoutId, n);
                  if (pid == null) return;
                  decide.mutate(
                    { hangoutId: g.hangoutId, participantId: pid },
                    {
                      onSuccess: () => {
                        sfx('save');
                        showToast(`${n}님 참여를 수락했어요 · 장소와 주소가 보여요`);
                      },
                      onError: fail,
                    },
                  );
                }}
              />
            </View>
          ))
        ) : (
          <View style={styles.state}>
            <EmptyState title="지금 답할 참여 신청이 없어요" link={{ label: '라운지에서 번개 보기', onPress: () => router.push('/lounge') }} />
          </View>
        )}
      </ScrollView>
      <RejectSheet
        name={rejectFor?.name ?? null}
        onClose={() => setRejectFor(null)}
        onReject={(phrase, code, text) => {
          const target = rejectFor;
          setRejectFor(null);
          const pid = target ? reqId(target.hangoutId, target.name) : undefined;
          if (!target || pid == null) return;
          decide.mutate(
            { hangoutId: target.hangoutId, participantId: pid, reject: { reasonCode: code, reasonText: text || undefined } },
            { onSuccess: () => showToast(`거절했어요 · 신청자에게는 '${phrase}' 로 보여요`), onError: fail },
          );
        }}
      />
    </SafeAreaView>
  );
}

/** 안내 글 · 카드 사이 */
const BODY_GAP = 14;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  // 제목 줄 아래 16 (전엔 12 · 간격 점검 2026-12-07)
  body: { paddingTop: 16, paddingHorizontal: 16, gap: BODY_GAP },
  // 빈 화면 · 불러오는 중 · 오류는 안내 글 아래 EMPTY_PAD(40) 에서 — 카드 사이 gap 이 더해져 54 였어요 (빈 화면 자리 통일 2026-12-08)
  state: { marginTop: -BODY_GAP },
  lead: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19.6 },
  card: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingBottom: 8, borderBottomWidth: 1.5, borderColor: Colors.line },
  headTx: { flex: 1, minWidth: 0 },
  title: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 21 },
  sub: { marginTop: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 17 },
  go: { fontFamily: Font.body900, fontSize: 18, lineHeight: 22, color: Colors.inkSub },
});
