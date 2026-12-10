import { router } from '@/lib/router';
import { useRef, useState } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useHideOnScroll } from '@/components/ui/hide-on-scroll';
import { SafeAreaView } from '@/components/ui/safe-area';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { Pressable } from '@/components/ui/pressable';
import { checkScrollLock, ScrollLock } from '@/components/common/scroll-lock';
import { guardMember } from '@/components/common/trial-guide';
import { EventBanner } from '@/components/event/event-banner';
import { EventRow } from '@/components/event/event-row';
import { EventBannerSkeleton, EventRowsSkeleton } from '@/components/event/event-skeletons';
import { ProposalCards } from '@/components/event/proposal-cards';
import { BranchSelect, branchList } from '@/components/lounge/branch-select';
import { Icon } from '@/components/meet/icons';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors, Spacing, TabHeadTop, TabScrollEnd, EMPTY_PAD } from '@/constants/theme';
import { EVENT_FILTERS, type EventKind } from '@/data/events';
import { useEventListParams, usePastEvents, useUpcomingEvents } from '@/api/use-events';
import { useRefetchProposalsOnFocus } from '@/api/use-event-proposals';
import { ErrorState } from '@/components/ui/state-view';
import { useTabScrollMemory } from '@/lib/tab-reselect';
import { ChipScroll } from '@/components/ui/chip-scroll';
import { usePullRefresh } from '@/components/ui/pull-refresh';

/**
 * 이벤트 탭 (docs/pages/06-event.md): 지점 · 본사가 여는 파티 · 클래스 · 여행.
 * 프로토타입은 라운지 화면을 이벤트만 보이게 써요 (lgMode('event') — 탭 줄 · 스토리 · 지도는 숨김).
 * 위 → 아래: 제목 · 내가 제안한 이벤트 · 지점 선택 + 종류 칩 · 배너 · 다가오는/지난 탭 · 목록 · 오른쪽 아래 [오픈하기].
 * 목록 = 서버 이벤트만 — 다가오는 GET /events · 지난 GET /events/past (멤버 제안이 승인돼 열린 이벤트 포함).
 * 지점 · 종류 칩은 서버에 보내 거르고, 순서도 서버 그대로예요 (다가오는 = 가까운 날짜순 · 지난 = 최근에 끝난 순).
 */
/** 비회원이 볼 수 있는 높이 — 배너 · 이벤트 대여섯 개까지 구경한 뒤에 잠겨요 (2026-12-07 사용자: 더 내려가서 막기 · 전에는 640) */
const EVENT_PEEK = 1300;

export default function EventScreen() {
  const pull = usePullRefresh();
  const scroll = useRef<ScrollViewInstance>(null);
  // 오른쪽 아래 [오픈하기]: 스크롤하는 동안 숨겨서 목록 카드를 가리지 않게 (라운지 + 버튼과 같은 동작)
  const fab = useHideOnScroll();
  // 탭을 다시 누르면 맨 위로 · 다른 탭에 다녀오면 보던 자리 그대로 (lib/tab-reselect)
  const keepY = useTabScrollMemory('event', scroll);
  const [branch, setBranch] = useState('전체');
  const [kind, setKind] = useState<EventKind | 'all'>('all');
  const [tab, setTab] = useState<'up' | 'past'>('up');
  // 내가 제안한 이벤트: 매니저 승인 · 반려가 바로 보이게 이 탭에 올 때마다 다시 받아요
  useRefetchProposalsOnFocus();

  const isPastTab = tab === 'past';
  const { params, ready } = useEventListParams(branchList(branch), kind);
  // 다가오는 건 늘 받아요 (배너 · 탭 숫자) · 지난 건 그 탭을 열 때만
  const upQ = useUpcomingEvents(params, ready);
  const pastQ = usePastEvents(params, ready && isPastTab);
  const up = upQ.data ?? [];
  // 칩 · 지점을 바꿔 새로 받는 중 — 배너 · 줄 자리는 회색 칸으로 지키고 '다가오는 이벤트' 수는 받은 뒤에 (0 이 잠깐 보이지 않게)
  const upLoading = !ready || upQ.isPending;
  const cur = isPastTab ? pastQ : upQ;
  const L = (isPastTab ? pastQ.data?.rows : upQ.data) ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        refreshControl={pull.refreshControl} onScrollBeginDrag={pull.onScrollBeginDrag} onScrollEndDrag={pull.onScrollEndDrag}
        ref={scroll}
        contentContainerStyle={styles.page}
        onScroll={(e) => {
          pull.onScroll(e);
          keepY(e.nativeEvent.contentOffset.y);
          fab.onScroll(e.nativeEvent);
          checkScrollLock('event');
        }}
        scrollEventThrottle={64}>
        <View style={styles.hd}>
          {/* 화면 제목은 영어 · 탭 버튼은 한국어 그대로 (2026-11-25) */}
          <PText variant="headline" accessibilityRole="header" accessibilityLabel="이벤트">
            Events
          </PText>
        </View>
        <ChipScroll horizontal showsHorizontalScrollIndicator={false} style={styles.subs} contentContainerStyle={styles.subsIn} accessibilityLabel="세부 카테고리">
          <BranchSelect value={branch} onChange={setBranch} title="어느 지점 이벤트를 볼까요?" />
          <View style={styles.sep} />
          {EVENT_FILTERS.map(([k, l]) => {
            const on = kind === k;
            return (
              <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
                <PText style={[styles.chipT, on && { color: Colors.purple }]}>{l}</PText>
              </Pressable>
            );
          })}
        </ChipScroll>
        {/* 비회원은 배너 · 이벤트 대여섯 개까지만 · 아래는 잠김 칸 (components/common/scroll-lock) */}
        <View style={styles.feedWrap}>
          <ScrollLock screen="event" peek={EVENT_PEEK}>
            <View style={styles.feed}>
              <ProposalCards />
              {/* 칩 · 지점을 바꾸면 배너를 처음(1 / n)부터 */}
              {upLoading ? <EventBannerSkeleton /> : <EventBanner key={up.slice(0, 5).map((e) => e.id).join()} list={up.slice(0, 5)} />}
              <View style={styles.tabs} accessibilityRole="tablist">
                <TabBtn on={!isPastTab} label="다가오는 이벤트" n={upLoading ? undefined : up.length} onPress={() => setTab('up')} />
                <TabBtn on={isPastTab} label="지난 이벤트" onPress={() => setTab('past')} />
              </View>
              <PText style={styles.sort}>{isPastTab ? '최근에 끝난 순 · 누르면 후기와 사진을 볼 수 있어요' : '가까운 날짜순'}</PText>
              {cur.isError ? (
                <ErrorState onRetry={() => cur.refetch()} />
              ) : !ready || cur.isPending ? (
                <EventRowsSkeleton />
              ) : L.length ? (
                <View style={styles.list}>
                  {L.map((e) => (
                    <EventRow key={e.id} e={e} />
                  ))}
                </View>
              ) : (
                <PText style={styles.empty}>{isPastTab ? '지난 이벤트가 없어요.' : '예정된 이벤트가 없어요.'}</PText>
              )}
            </View>
          </ScrollLock>
        </View>
      </ScrollView>
      {/* 오픈하기: 라운지 + 버튼과 같은 자리 · 누구나 제안서로 (지점 매니저가 승인하면 열려요 · 비회원은 체험 안내) */}
      <SafeAreaInsetsContext.Consumer>
        {(insets) => (
          <Animated.View pointerEvents={fab.hidden ? 'none' : 'box-none'} style={[styles.fabAt, { bottom: Math.max(insets?.bottom ?? 0, 12) + 62 + 32 }, fab.style]}>
            <Pressable
              onPress={() => guardMember(() => router.push('/events/propose'), '이벤트를 제안하려면')}
              accessibilityRole="button"
              accessibilityLabel="이벤트 제안하기"
              style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}>
              <Icon name="pen" size={16} />
              <PText style={styles.fabT}>오픈하기</PText>
            </Pressable>
          </Animated.View>
        )}
      </SafeAreaInsetsContext.Consumer>
    </SafeAreaView>
  );
}

function TabBtn({ on, label, n, onPress }: { on: boolean; label: string; n?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }} style={styles.tab}>
      <PText style={[styles.tabT, !on && { color: '#A39C8E' }]}>{label}</PText>
      {n != null ? <PText style={[styles.tabN, !on && { color: '#A39C8E' }]}>{n}</PText> : null}
      {on ? <View style={styles.tabLine} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  page: { paddingTop: TabHeadTop, paddingBottom: TabScrollEnd },
  // 첫 줄(제목) · 둘째 줄(칩) 자리는 다섯 탭이 같아요: 제목 줄 44 · 그 아래 Spacing.stack (칩 줄 안쪽 위 12 를 빼요)
  hd: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: Spacing.gutter, marginTop: Spacing.headDrop, marginBottom: -Spacing.headDrop },
  subs: { flexGrow: 0, marginTop: Spacing.stack - 12 },
  subsIn: { gap: 6, paddingTop: 12, paddingBottom: 4, paddingHorizontal: 16, alignItems: 'center' },
  sep: { width: 1.5, height: 22, marginVertical: 4, marginHorizontal: 2, backgroundColor: '#DCD4C4' },
  chip: { height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: '#CFC6B4', paddingHorizontal: 12, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.lavender, borderColor: Colors.purple },
  chipT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 17, color: Colors.inkSub },
  feedWrap: { paddingHorizontal: 16 },
  feed: { paddingTop: 12, gap: 22 },
  // 탭 글자가 줄 가운데라 위 칸 → 글자가 라운지 챌린지 탭 줄(진행 중 | 참여 중)과 같아 보이게 -8 (2026-12-07)
  tabs: { flexDirection: 'row', gap: 18, height: 39, borderBottomWidth: 1, borderColor: Colors.line, marginTop: -8, marginBottom: -10 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2, height: 38 },
  tabT: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  tabN: { fontFamily: Font.display, fontSize: 11, lineHeight: 14 },
  tabLine: { position: 'absolute', left: 0, right: 0, bottom: -1, height: 3, borderRadius: 2, backgroundColor: Colors.ink },
  sort: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 19, color: Colors.inkSub, marginHorizontal: 2, marginBottom: -8 },
  // 이벤트 줄 사이도 피드 칸 사이 22 (라운지 챌린지 목록과 같게 · 전엔 10 · 간격 점검 2026-12-07)
  list: { gap: 22 },
  empty: { textAlign: 'center', paddingVertical: EMPTY_PAD, paddingHorizontal: 10, fontFamily: Font.body700, fontSize: 14, lineHeight: 22, color: Colors.inkSub },
  fabAt: { position: 'absolute', right: 16 },
  fab: { height: 44, borderRadius: 22, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 13, paddingRight: 15, boxShadow: '0px 4px 0px #1E1A2B' },
  fabPressed: { transform: [{ translateY: 4 }], boxShadow: '0px 0px 0px #1E1A2B' },
  fabT: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19 },
});
