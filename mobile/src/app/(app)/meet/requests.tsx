import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/js-stack';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { keepAll } from '@/components/common/sheet-parts';
import { JoinRequestSection } from '@/components/meet/detail/detail-parts';
import { RejectSheet } from '@/components/meet/detail/reject-sheet';
import { Icon } from '@/components/meet/icons';
import { decideReq } from '@/components/meet/meet-store';
import { useHostRequests } from '@/components/meet/model';
import { Pressable } from '@/components/ui/pressable';
import { SafeAreaView } from '@/components/ui/safe-area';
import { EmptyState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { TopBar } from '@/components/ui/top-bar';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { dday, MONTHS } from '@/data/meet';
import { sfx } from '@/lib/feedback';
import { SCREEN } from '@/lib/transitions';

/**
 * 참여 신청 관리 (번개 호스트). 내가 연 번개에 들어온 신청을 번개별로 모아서 한 곳에서 수락 · 거절해요.
 * 번개 상세의 '참여 신청'과 같은 신청이에요 — 어디서 답해도 똑같이 반영돼요.
 * /meet/requests?id=… 로 오면 그 번개를 맨 위에 보여요. 맞는 API: GET · POST /hangouts/{id}/join-requests
 */
export default function MeetRequests() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const groups = useHostRequests();
  // 상세에서 온 번개를 맨 위로
  const list = id ? [...groups.filter((g) => g.meet.id === id), ...groups.filter((g) => g.meet.id !== id)] : groups;
  const total = groups.reduce((n, g) => n + g.members.length, 0);
  const [rejectFor, setRejectFor] = useState<{ meetId: string; name: string } | null>(null);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.push} />
      <TopBar title="참여 신청 관리" />
      <ScrollView contentContainerStyle={styles.body}>
        <PText style={[styles.lead, keepAll]} color={Colors.inkSub}>
          {total ? `답할 신청이 ${total}명 있어요. 번개 상세에서 답해도 여기에 같이 반영돼요.` : '내가 연 번개에 들어온 참여 신청을 여기서 한꺼번에 관리해요.'}
        </PText>
        {list.length ? (
          list.map(({ meet: m, members }) => (
            <View key={m.id} style={styles.card}>
              <Pressable
                onPress={() => {
                  sfx('tap');
                  router.push({ pathname: '/meet/[id]', params: { id: m.id } });
                }}
                accessibilityRole="link"
                accessibilityLabel={`${m.title} 번개 상세 보기`}
                style={styles.head}>
                <Icon name="bolt" size={16} />
                <View style={styles.headTx}>
                  <PText style={[styles.title, keepAll]} numberOfLines={2}>
                    {m.title}
                  </PText>
                  <PText style={styles.sub} color={Colors.inkSub}>
                    {`${MONTHS.indexOf(m.mon) + 1}월 ${Number(m.day)}일 ${m.wd} · ${dday(m)} · 신청 ${members.length}명`}
                  </PText>
                </View>
                <PText style={styles.go}>›</PText>
              </Pressable>
              <JoinRequestSection
                members={members}
                title={false}
                onDecide={(n, ok) => {
                  if (!ok) return setRejectFor({ meetId: m.id, name: n });
                  decideReq(m.id, n, true);
                  sfx('save');
                  showToast(`${n}님 참여를 수락했어요 · 장소와 주소가 보여요`);
                }}
              />
            </View>
          ))
        ) : (
          <EmptyState title="지금 답할 참여 신청이 없어요" link={{ label: '라운지에서 번개 보기', onPress: () => router.push('/lounge') }} />
        )}
      </ScrollView>
      <RejectSheet
        name={rejectFor?.name ?? null}
        onClose={() => setRejectFor(null)}
        onReject={(phrase) => {
          if (rejectFor) decideReq(rejectFor.meetId, rejectFor.name, false);
          setRejectFor(null);
          showToast(`거절했어요 · 신청자에게는 '${phrase}' 로 보여요`);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  body: { paddingTop: 12, paddingHorizontal: 16, paddingBottom: 110, gap: 14 },
  lead: { fontFamily: Font.body700, fontSize: 13.5, lineHeight: 19.6 },
  card: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingBottom: 8, borderBottomWidth: 1.5, borderColor: Colors.line },
  headTx: { flex: 1, minWidth: 0 },
  title: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 21 },
  sub: { marginTop: 1, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 17 },
  go: { fontFamily: Font.body900, fontSize: 18, lineHeight: 22, color: Colors.inkSub },
});
