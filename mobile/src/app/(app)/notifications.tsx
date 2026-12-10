import { type Href } from 'expo-router';
import { router } from '@/lib/router';
import { Stack } from 'expo-router/js-stack';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { TOP_ICON, TopBar } from '@/components/ui/top-bar';
import { Pressable } from '@/components/ui/pressable';
import { SCREEN } from '@/lib/transitions';
import { CHECK_PATH, ICON_PATH, LineIcon } from '@/components/home/icons';
import { MemberFace } from '@/components/home/member-face';
import { MemberFace as ServerMemberFace } from '@/components/character/avatar';
import { useUnreadCount } from '@/components/home/noti-state';
import { apiErrorMessage } from '@/api/errors';
import type { NotificationCategory } from '@/api/notifications';
import {
  NOTIFICATION_TABS,
  memberOnlyOf,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationFeed,
  useToggleNotificationLike,
  type NotiRowView,
} from '@/api/use-notifications';
import { refreshForPush } from '@/api/push-refresh';
import { Button } from '@/components/ui/button';
import { Bone, SkeletonGroup, SkeletonRows } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, EMPTY_PAD } from '@/constants/theme';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { sfx } from '@/lib/feedback';
import { canUse } from '@/state/access';
import { memberGate } from '@/components/common/trial-guide';
import { getMe } from '@/state/me';
import { continueFromNotification } from '@/components/library/open-step';
import { usePullRefresh } from '@/components/ui/pull-refresh';
import type { NotiIcon } from '@/data/home';
import { LgIcon } from '@/components/common/icons';
import { HeartPop } from '@/components/ui/heart-pop';

/**
 * 알림함 (프로토타입 notiHTML · .nt-tabs · .nt-row) — GET /me/notifications (api/use-notifications.ts).
 * 최신 순 한 목록 · 안 읽은 알림은 노랑 바탕 + 분홍 점. 누르면 읽음이 되고, 갈 곳이 있으면 그 화면으로 가요.
 * 탭은 서버 category 로 걸러요 — 지금은 전체 · 공지 둘 (학습 · 라운지 · 이벤트는 그 기능을 붙일 때).
 */
/** 알림 종류(아이콘)마다 동그라미 색 — 한눈에 무슨 알림인지 보이게 (마이 지점 바로가기 동그라미와 같은 진하기 · 2026-11-28 정함) */
const ICON_BG: Record<NotiIcon, string> = {
  tack: Colors.yellow, // 공지
  book: '#BFD8F7', // 학습 · 세션
  flame: '#FFD3BD', // 챌린지 · 연속
  pen: '#D9CCF2', // 프로 노트 · 글
  bolt: '#F7C6D4', // 번개
  flag: '#BFE6CC', // 이벤트 · 시즌 보상
  cal: '#C9D6F2', // 일정
  plane: '#B8E6EF', // 해외 동행
};

export default function NotificationsScreen() {
  const endPad = useScrollEndPad();
  const pullRefresh = usePullRefresh();
  const [tab, setTab] = useState<NotificationCategory | null>(null);
  const unread = useUnreadCount();
  // 앱을 쓰는 동안 새로 온 알림(지점 연동 결과 등)이 맨 위에 쌓여요
  const { q, rows } = useNotificationFeed(tab);
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const open = (n: NotiRowView) => {
    if (!n.read) markRead.mutate(n);
    sfx('tap');
    if (!n.href) return;
    // 승인 · 반려 등 서버에서 바뀐 것 — 갈 화면이 받아 둔 옛 값을 보이지 않게 (api/push-refresh)
    refreshForPush(n.refType);
    // 회원 전용 화면으로 가는 알림(프로 노트 · 이용권 · 내 스터디)은 비회원이면 열지 않고 체험 안내. 상세형은 알림 상세로 (display DETAIL)
    const gate = memberOnlyOf(n.href);
    if (gate && !canUse(getMe(), gate.feature)) {
      memberGate(gate.guide);
      return;
    }
    // 친구 퀘스트 알림의 [나도 이어서 하기]: 내가 마지막으로 공부한 곳 (상황 맵 퀘스트 · 스터디 맵 과) · 없으면 홈 — open-step
    if (n.toMyLast) {
      continueFromNotification();
      return;
    }
    router.push(n.href as Href);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={SCREEN.push} />
      <TopBar
        title="알림"
        right={
          <>
        <Pressable
          onPress={() =>
            markAll.mutate(undefined, {
              onSuccess: () => showToast('모두 읽음으로 바꿨어요'),
              onError: (e) => showToast(apiErrorMessage(e)),
            })
          }
          disabled={!unread || markAll.isPending}
          accessibilityRole="button"
          accessibilityState={{ disabled: !unread || markAll.isPending }}
          style={StyleSheet.flatten([styles.link, (!unread || markAll.isPending) && styles.linkOff])}>
          <PText style={styles.linkText}>모두 읽음</PText>
        </Pressable>
        {/* 알림 설정: 설정 › 알림 칸으로 */}
        <Pressable onPress={() => router.push('/me/settings?section=noti' as Href)} accessibilityRole="button" accessibilityLabel="알림 설정" style={TOP_ICON}>
          <LineIcon d={ICON_PATH.grid} size={19} />
        </Pressable>
          </>
        }
      />

      <View style={styles.tabs} accessibilityRole="tablist">
        {NOTIFICATION_TABS.map((t) => {
          const on = t.key === tab;
          return (
            <Pressable key={t.key ?? 'all'} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={styles.tab}>
              <PText style={styles.tabText} color={on ? Colors.ink : Colors.inkSub}>
                {t.label}
              </PText>
              {on && <View style={styles.tabBar} />}
            </Pressable>
          );
        })}
      </View>

      <ScrollView {...pullRefresh.scrollProps} contentContainerStyle={[styles.body, !rows.length && !q.isPending && styles.bodyState, { paddingBottom: endPad }]}>
        {rows.length ? (
          <>
            {rows.map((n) => (
              <Row key={n.id} n={n} onPress={() => open(n)} />
            ))}
            {q.isFetchingNextPage ? (
              <SkeletonRows rows={2} style={styles.more} />
            ) : q.hasNextPage ? (
              <View style={styles.more}>
                <Button label="더 보기" variant="secondary" wide onPress={() => q.fetchNextPage()} />
              </View>
            ) : null}
          </>
        ) : q.isPending ? (
          // 처음 · 탭을 바꿔 처음 받는 동안 회색 줄 (줄과 같은 자리 · 높이)
          <SkeletonGroup testID="skeleton-notifications">
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={styles.row}>
                <Bone style={styles.skelIc} />
                <View style={styles.tx}>
                  <Bone style={styles.skelB} />
                  <Bone style={styles.skelBody} />
                  <Bone style={styles.skelS} />
                </View>
              </View>
            ))}
          </SkeletonGroup>
        ) : q.isError ? (
          <ErrorState message={apiErrorMessage(q.error)} onRetry={() => q.refetch()} />
        ) : (
          <PText style={styles.empty} color={Colors.inkSub}>
            {tab === 'NOTICE' ? '공지 알림이 없어요.' : '아직 알림이 없어요.'}
          </PText>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ n, onPress }: { n: NotiRowView; onPress: () => void }) {
  const unread = !n.read;
  const [down, setDown] = useState(false);
  const label = `${n.title}${n.body ? `, ${n.body}` : ''}, ${n.time}${unread ? ', 안 읽음' : ''}`;
  // 그림 · 글은 읽기 장치에 따로 안 읽혀요 — 줄 버튼의 이름(label)으로 한 번만 읽어요
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const, 'aria-hidden': true };
  const face = n.actor ? (
    <ServerMemberFace name={n.actor.name} uri={n.actor.avatarPath} size={38} />
  ) : n.who ? (
    <MemberFace size={38} bg={n.who.bg} body={n.who.body} />
  ) : n.badge ? (
    <LinkBadge kind={n.badge} />
  ) : (
    <View style={StyleSheet.flatten([styles.ic, { backgroundColor: ICON_BG[n.icon] }])}>
      <LineIcon d={ICON_PATH[n.icon]} size={18} />
    </View>
  );
  const texts = (
    <>
      <PText style={styles.txB}>{n.title}</PText>
      {n.body ? (
        <PText style={styles.txBody} color={Colors.inkSub} numberOfLines={2}>
          {n.body}
        </PText>
      ) : null}
      <PText style={styles.txS} color={Colors.inkSub}>
        {n.time}
      </PText>
    </>
  );
  // [좋아요] 줄: 줄 전체 버튼을 뒤에 깔고 좋아요 버튼은 그 위에 따로 — 버튼 안에 버튼이 되지 않게 (웹 HTML 에러 · 읽기 장치 · 2026-12-07)
  if (n.like)
    return (
      <View style={StyleSheet.flatten([styles.row, unread && styles.rowNew, down && styles.rowPressed])}>
        <Pressable onPress={onPress} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} accessibilityRole="button" accessibilityLabel={label} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" {...hidden}>
          {face}
        </View>
        <View style={styles.tx} pointerEvents="box-none">
          <View pointerEvents="none" {...hidden}>
            {texts}
          </View>
          <LikeButton n={n} />
        </View>
        {unread && <View pointerEvents="none" style={styles.dot} />}
      </View>
    );
  // 그 밖: 줄 전체가 버튼 하나. [이어서 하기] 같은 글은 줄과 같은 곳으로 가서 버튼이 아닌 표시만 (버튼 안 버튼 없이)
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={n.action ? `${label}, ${n.action}` : label} style={({ pressed }) => StyleSheet.flatten([styles.row, unread && styles.rowNew, pressed && styles.rowPressed])}>
      {face}
      <View style={styles.tx}>
        {texts}
        {n.action ? (
          <View style={styles.act}>
            <PText style={styles.actText}>{n.action} ›</PText>
          </View>
        ) : null}
      </View>
      {unread && <View style={styles.dot} />}
    </Pressable>
  );
}

/** '같이 갈래요?' 알림의 [좋아요] — 보낸 사람에게 좋아요 · 다시 누르면 취소 (화면 이동 없음 · useToggleNotificationLike) */
function LikeButton({ n }: { n: NotiRowView }) {
  const on = n.liked;
  const markRead = useMarkNotificationRead();
  const toggle = useToggleNotificationLike();
  const name = n.actor?.name ?? n.who?.name;
  const press = () => {
    if (!n.read) markRead.mutate(n);
    toggle.mutate({ id: n.id, on: !on });
    if (!on) showToast(name ? `${name}님에게 좋아요를 보냈어요` : '좋아요를 보냈어요');
  };
  return (
    <Pressable
      onPress={press}
      accessibilityRole="button"
      testID="noti-like"
      accessibilityLabel={on ? '좋아요 취소' : '좋아요'}
      accessibilityState={{ selected: on }}
      hitSlop={4}
      style={({ pressed }) => StyleSheet.flatten([styles.act, styles.like, on && styles.likeOn, pressed && styles.actPressed])}>
      <HeartPop on={on}>
        <LgIcon name="heart" size={15} strokeWidth={2.4} fill={on ? Colors.rosePink : 'none'} />
      </HeartPop>
      <PText style={styles.actText}>좋아요</PText>
    </Pressable>
  );
}

/** 지점 연동 결과 동그라미 (프로토타입 .nt-ic.ok): 연동됨 보라 + 흰 체크 · 못 찾음 분홍 + ? */
function LinkBadge({ kind }: { kind: 'ok' | 'fail' }) {
  if (kind === 'ok')
    return (
      <View style={StyleSheet.flatten([styles.ic, styles.icOk])}>
        <LineIcon d={CHECK_PATH} size={18} width={2.8} color={Colors.white} />
      </View>
    );
  return (
    <View style={StyleSheet.flatten([styles.ic, styles.icFail])}>
      <PText style={styles.icQ}>?</PText>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  link: { paddingVertical: 6, paddingHorizontal: 2, minHeight: 44, justifyContent: 'center' },
  linkOff: { opacity: 0.4 },
  linkText: { fontFamily: Font.display, fontSize: 13, lineHeight: 17 },
  tabs: { flexDirection: 'row', gap: 18, paddingTop: 6, paddingHorizontal: 16, borderBottomWidth: 1.5, borderColor: Colors.line },
  tab: { paddingTop: 6, paddingBottom: 10 },
  tabText: { fontFamily: Font.body900, fontSize: 14.5, lineHeight: 20 },
  tabBar: { position: 'absolute', left: 0, right: 0, bottom: -1.5, height: 3, borderRadius: 2, backgroundColor: Colors.ink },
  body: { paddingTop: 12, paddingHorizontal: 16 },
  // 빈 화면 · 불러오는 중 · 오류는 탭 줄 아래 EMPTY_PAD 그대로 (목록용 위 12 가 더해져 52 였어요)
  bodyState: { paddingTop: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 10, marginHorizontal: -10, marginTop: 2, borderRadius: 14 },
  rowNew: { backgroundColor: '#FFF8CC' },
  // 회색 줄 — 동그라미 38 · 제목(20) · 본문(18.5) · 시각(17) 자리
  skelIc: { width: 38, height: 38, borderRadius: 19 },
  skelB: { width: '60%', height: 14, marginVertical: 3 },
  skelBody: { width: '85%', height: 12, marginTop: 5 },
  skelS: { width: '20%', height: 11, marginTop: 7 },
  rowPressed: { opacity: 0.7 },
  ic: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  icOk: { backgroundColor: Colors.purple, borderColor: Colors.purple },
  icFail: { backgroundColor: '#FCE3EA' },
  icQ: { fontFamily: Font.display, fontSize: 16, lineHeight: 20 },
  tx: { flex: 1, minWidth: 0 },
  txB: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20.3 },
  txBody: { marginTop: 2, fontFamily: Font.body700, fontSize: 13, lineHeight: 18.5 },
  txS: { marginTop: 2, fontFamily: Font.body700, fontSize: 12, lineHeight: 17 },
  // 줄 안 작은 노랑 버튼 ('나도 이어서 하기')
  act: { alignSelf: 'flex-start', marginTop: 8, height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, justifyContent: 'center', boxShadow: '2px 2px 0 #1E1A2B' },
  actPressed: { transform: [{ translateX: 2 }, { translateY: 2 }], boxShadow: '0 0 0 #1E1A2B' },
  actText: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 17 },
  // [좋아요]: 흰 바탕 + 빈 하트 → 누르면 연분홍 바탕 + 분홍 하트
  like: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: Colors.white },
  likeOn: { backgroundColor: '#FCE3EA' },
  dot: { width: 8, height: 8, marginTop: 8, borderRadius: 4, backgroundColor: Colors.rosePink },
  more: { marginTop: 14 },
  empty: { textAlign: 'center', paddingVertical: EMPTY_PAD, paddingHorizontal: 10, fontFamily: Font.body700, fontSize: 14 },
});
