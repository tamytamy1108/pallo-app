import { useLocalSearchParams, type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { apiErrorMessage } from '@/api/errors';
import { studySectionTitle, studyTabsOf } from '@/api/my-page';
import { useMyClubRoleBadge } from '@/api/use-my-activity';
import { useMyHangoutJoinRequests } from '@/api/use-meet-lounge';
import { useMyPage } from '@/api/use-my-page';
import { useBadgeColorIndex, useMyBadges } from '@/api/use-badges';
import { applyDevMe } from '@/components/home/dev';
import { Pressable } from '@/components/ui/pressable';
import { StudyTabs } from '@/components/account/my-study-tabs';
import { MemberLock } from '@/components/common/member-lock';
import { checkScrollLock, ScrollLock } from '@/components/common/scroll-lock';
import { ProNoteCard } from '@/components/account/pro-note-card';
import { BranchBoard } from '@/components/my/branch-board';
import { DevPersonaPill } from '@/components/my/dev-persona';
import { GearIcon, LgIcon } from '@/components/my/icons';
import { BadgeGrid, MyList, MyStats, RankSummary, SecHead } from '@/components/my/my-blocks';
import { LinkTag, MyHero } from '@/components/my/my-hero';
import { FollowSheet } from '@/components/my/my-sheets';
import { StreakSheet } from '@/components/my/streak-sheet';
import { BadgeDetailSheet, type BadgeOpen } from '@/components/my/badge-detail-sheet';
import { Appear } from '@/components/ui/appear';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Raised, SHADOW_OFFSET } from '@/components/ui/raised';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { PText } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { showToast } from '@/components/ui/toast';
import { Colors, Spacing, TabHeadTop, TabScrollEnd } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { savedBoxHref, type SavedBox } from '@/lib/see';
import { clearSavedData } from '@/lib/store';
import { isMember } from '@/state/access';
import { useMe } from '@/state/me';
import { grantReward, resetRewards } from '@/state/rewards';
import { useTabScrollMemory } from '@/lib/tab-reselect';
import { usePullRefresh } from '@/components/ui/pull-refresh';

// 마이 B 화면(설정 · 고객센터 · 이용권)은 아직 없을 수 있어서 주소 타입을 넓혀 둬요
const go = (href: string) => () => {
  sfx('tap');
  router.push(href as Href);
};
/** 내 모임 · 찜한 모임 · 찜한 챌린지 · 내가 쓴 글 = 저장함 화면 (토스트 [보러가기] 와 같은 곳 · lib/see) */
const goBox = (box: SavedBox) => () => {
  sfx('tap');
  router.push(savedBoxHref(box));
};

/**
 * 마이 (프로토타입 renderMy): 제목 · 톱니 → 캐릭터 룸 카드 → 숫자 4칸 → PRO'S NOTE → 내 스터디(프로는 내 수업) → 지점 안내
 * → 랭킹 요약 → 배지 → 내 활동 → 설정 · 상담 신청 내역(체험 전만) · 버그 보고. 맨 아래 개발용 입구.
 * 칸은 마이 BFF(GET /me/mypage)가 준 것만 그려요 — proNote · study · badges 가 null 이면 그 칸을 안 그려요. proStats 가 오면 숫자 4칸 중 랭킹 · 배지 자리에 출석 체크 · 받은 고마워요.
 */
/** 비회원이 볼 수 있는 잠김 칸 위 높이 — 랭킹 전체 · 배지까지 (2026-12-07 사용자: 더 내려가서 막기 · 전에는 랭킹 윗부분 300) */
const MY_PEEK = 640;

/** 숫자 칸 · 개수 표시: 아직 못 받았거나 순위가 없으면(null) '–' */
const num = (v: number | null | undefined, unit: string) => (v == null ? '–' : `${v.toLocaleString()}${unit}`);

export default function MyScreen() {
  const pull = usePullRefresh();
  const scroll = useRef<ScrollViewInstance>(null);
  // 탭을 다시 누르면 맨 위로 · 다른 탭에 다녀오면 보던 자리 그대로 (lib/tab-reselect)
  const keepY = useTabScrollMemory('my', scroll);
  const { width } = useWindowDimensions();
  // 개발용 ?link= · ?name= (웹에서만)
  const dev = useLocalSearchParams<{ link?: string; name?: string; trial?: string; reward?: string; open?: string }>();
  useEffect(() => applyDevMe({ link: dev.link, name: dev.name, trial: dev.trial }), [dev.link, dev.name, dev.trial]);
  // 개발용 ?reward=santa: 서버가 시즌 보상을 자동으로 넣어 준 것처럼 (받은 창 · 알림 · 꾸미기 잠김 풀림). ?reward=reset 은 처음으로
  useEffect(() => {
    if (!__DEV__ || !dev.reward) return;
    if (dev.reward === 'reset') resetRewards();
    else grantReward(dev.reward);
  }, [dev.reward]);
  const me = useMe();
  // 운영 중인 동아리: HOST · CO-HOST 는 '참여중' 칸에 붙어요 (이름 옆이 아니라) — 내 모임 동아리 역할(GET /me/meets)
  const clubRole = useMyClubRoleBadge();
  // 설정은 누구나 (비회원도 알림 · 차단). 회원 전용 줄은 설정 안에서 숨겨요
  const openSettings = go('/me/settings');
  // 숫자 4칸 · PRO'S NOTE · 내 수업 · 내 스터디 · 랭킹 요약 · 배지 · 내 활동 개수 = GET /me/mypage (api/use-my-page.ts)
  const page = useMyPage();
  const my = page.data;
  // 배지 칸: 마이 BFF 미리보기엔 받는 조건이 없어서 아이콘이 다 하트로 떠요 → 배지 목록(GET /me/badges)의 같은 배지로 그려요 (없으면 미리보기 그대로)
  // 마이 BFF 를 기다리지 않고 같이 받아요 — 기다리면 하트 아이콘이 먼저 떴다가 바뀌었어요
  const allBadges = useMyBadges(true).data?.list;
  const badgeRow = my?.badges?.map((b) => allBadges?.find((x) => x.code === b.code) ?? b) ?? null;
  // 칸 색은 배지 모두 보기와 같게 (모든 배지 목록 순서)
  const badgeColor = useBadgeColorIndex(true);
  // 참여중 칸 (모두): 운영 중인 동아리가 있으면 아이콘 자리에 HOST · CO-HOST (0개가 되거나 관리자가 떼면 다시 아이콘)
  const joined = { ic: 'users' as const, v: num(my?.stats.joinedMeetCount, '개'), l: '참여 중', onPress: goBox('joined'), tag: me.roleBadgeOff ? null : clubRole };
  // 지점 회원인지 = 마이 BFF branchMember (받기 전엔 GET /me 판정으로 — 회원에게 잠김 칸이 잠깐 비치지 않게)
  const member = my ? my.branchMember : isMember(me);
  // 프로 숫자 칸은 서버가 줄 때만 (리더로 출석한 적 있는 사람 등 — 앱은 판정하지 않아요)
  const proStats = my?.proStats ?? null;
  // 내 스터디 칸 탭: 리딩 팀(프로) · 내 스터디 · 지점마다 멤버십 (api/my-page studyTabsOf) — 고른 탭은 전체 보기로도 넘겨요
  const studyTabs = my ? studyTabsOf(my) : [];
  const [pickedTab, setStudyTab] = useState('');
  const studyTab = studyTabs.some((t) => t.key === pickedTab) ? pickedTab : (studyTabs[0]?.key ?? '');
  const [follow, setFollow] = useState<'fing' | 'fer' | null>(null);
  // 연속 학습 칸 → 2주 학습 맵 시트 (며칠째 · 공부한 날 · 이어서 공부하기)
  const [streak, setStreak] = useState(false);
  const [badge, setBadge] = useState<BadgeOpen | null>(null);
  const [askReset, setAskReset] = useState(false);
  // 번개 호스트: 답할 참여 신청 수 (GET /me/hangout-join-requests)
  const hostReqCount = useMyHangoutJoinRequests().total;
  // /my?open=study 는 렌더 중에 이전 값과 비교해 한 번만 받고, 주소의 open 은 지워요
  const [seenOpen, setSeenOpen] = useState<string | undefined>(undefined);
  // /my?open=study (연기 · 변경 신청 뒤 확인) → 내 스터디 칸까지 내려가요 (칸 자리를 재면 그때 내려가요)
  const studyY = useRef<number | null>(null);
  const [toStudy, setToStudy] = useState(false);
  if (dev.open !== seenOpen) {
    setSeenOpen(dev.open);
    if (dev.open === 'study') setToStudy(true);
  }
  useEffect(() => {
    if (dev.open) router.setParams({ open: undefined });
  }, [dev.open]);
  // 이미 내 스터디 칸 자리를 쟀으면 (마이가 열려 있던 채로 돌아오면) 바로 내려가요
  useEffect(() => {
    if (!toStudy || studyY.current == null) return;
    setToStudy(false);
    const y = studyY.current;
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), 120);
  }, [toStudy]);

  // 카드 폭 = 놓인 자리 폭 - 그림자 4 (재기 전에는 화면 - 양쪽 16 - 그림자 4).
  // 화면 폭으로만 셈하면 넓은 화면에서 카드보다 자리가 넓어져 오른쪽에 그림자 판이 드러나요.
  const [heroSlotW, setHeroSlotW] = useState(0);
  const cardW = (heroSlotW || width - Spacing.gutter * 2) - SHADOW_OFFSET;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView refreshControl={pull.refreshControl} onScrollBeginDrag={pull.onScrollBeginDrag} onScrollEndDrag={pull.onScrollEndDrag} ref={scroll} contentContainerStyle={styles.body} onScroll={(e) => {
          pull.onScroll(e);
          keepY(e.nativeEvent.contentOffset.y);
          checkScrollLock('my');
        }} scrollEventThrottle={64}>
        <Appear everyFocus kind="rise" style={styles.head}>
          {/* 화면 제목은 영어 · 탭 버튼은 한국어 그대로 (2026-11-25) */}
          <PText variant="headline" accessibilityRole="header" accessibilityLabel="마이">
            My page
          </PText>
          <View style={styles.headR}>
            {/* 개발용 사람 바꾸기 (개발 서버에서만) */}
            <DevPersonaPill />
            <Pressable onPress={openSettings} accessibilityRole="button" accessibilityLabel="설정">
              {({ pressed }) => (
                <Raised radius={14} pressed={pressed}>
                  <View style={styles.iconBtn}>
                    <GearIcon />
                  </View>
                </Raised>
              )}
            </Pressable>
          </View>
        </Appear>

        <Appear everyFocus kind="rise" delay={40}>
          <View onLayout={(e) => setHeroSlotW(Math.round(e.nativeEvent.layout.width))}>
            <MyHero width={cardW} sparks={my?.sparks} follow={my?.follow} onFollow={setFollow} />
          </View>
        </Appear>

        <Appear everyFocus kind="rise" delay={60}>
          <MyStats
            items={
              proStats
                ? // 서버가 프로 숫자(proStats)를 주면: 연속 학습 · 출석 체크(리더로 출석한 회차) · 참여중 · 받은 고마워요 — 보낸 노트 목록이 없어 PRO'S NOTE 로 가요
                  [
                    { ic: 'flame', v: num(my?.stats.streakDays, '일'), l: '연속 학습', onPress: () => setStreak(true) },
                    { ic: 'bolt', v: num(proStats.attendanceChecks, '회'), l: '출석 체크', onPress: go('/me/notes') },
                    joined,
                    { ic: 'heart', v: num(proStats.thanksReceived, '개'), l: '받은 고마워요', onPress: go('/me/notes') },
                  ]
                : [
                    { ic: 'flame', v: num(my?.stats.streakDays, '일'), l: '연속 학습', onPress: () => setStreak(true) },
                    { ic: 'crown', v: num(my?.stats.weekRank, '위'), l: '이번 주 랭킹', onPress: go('/me/ranking') },
                    joined,
                    { ic: 'heart', v: num(my?.stats.badgeCount, '개'), l: '받은 배지', onPress: go('/me/badges') },
                  ]
            }
          />
        </Appear>

        {/* PRO'S NOTE · 내 스터디 = 서버가 준 칸만 · 지점 안내 = 회원만 */}
        {my?.proNote ? (
          <Appear everyFocus kind="rise" delay={80}>
            <ProNoteCard note={my.proNote} />
          </Appear>
        ) : null}
        {page.isPending && member ? (
          // 마이 BFF 를 받는 동안 회원은 내 스터디 칸 자리에 회색 카드 (받은 뒤 칸이 쑥 끼어들어 아래를 밀지 않게)
          <SkeletonGroup testID="skeleton-my-study" style={styles.skelStudy}>
            <Bone style={styles.skelHead} />
            <Bone style={styles.skelCard} />
          </SkeletonGroup>
        ) : null}
        {studyTabs.length ? (
          // 자리 재기는 Appear 바깥에서 — 안에서 재면 Appear 안 기준(≈0)이라 맨 위로 가 버려요
          <View
            onLayout={(e) => {
              studyY.current = e.nativeEvent.layout.y;
              if (toStudy) {
                setToStudy(false);
                const y = e.nativeEvent.layout.y;
                // 탭 스크롤 기억(이전 자리 되돌리기)보다 늦게 내려가요
                setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), 120);
              }
            }}>
            <Appear everyFocus kind="rise" delay={100}>
              {/* 제목 옆 '전체 보기 ›' → 내 스터디 화면 (랭킹 · 배지와 같은 머리줄). 지점 연동된 회원은 제목 바로 옆에 '연동됨'.
                  프로는 리딩 팀 카드 (스터디도 들으면 카드 위 [리딩 팀 · 내 스터디] 탭) · 지점마다 멤버십이면 지점 탭 */}
              <SecHead title={studySectionTitle(studyTabs)} more="전체 보기 ›" onMore={go(`/me/study?tab=${studyTab}`)} badge={member ? <LinkTag link="linked" /> : null} />
              <StudyTabs tabs={studyTabs} value={studyTab} onChange={setStudyTab} />
            </Appear>
          </View>
        ) : null}
        {member && (
          <Appear everyFocus kind="rise" delay={120}>
            <BranchBoard />
          </Appear>
        )}

        {/* 비회원: 랭킹 · 배지까지 보이고 아래(내 활동)는 '지점 회원이 되면 열려요' 칸 (스크롤 잠김 · components/common/scroll-lock) */}
        <ScrollLock screen="my" peek={MY_PEEK} panel={<MemberLock />} locked={!member}>
          <View style={styles.stack}>
            <SecHead title="랭킹" more="전체 보기 ›" onMore={go('/me/ranking')} />
            <Appear everyFocus kind="rise">
              {page.isPending ? (
                <LoadingState />
              ) : page.isError ? (
                <ErrorState message={apiErrorMessage(page.error)} onRetry={() => page.refetch()} />
              ) : (
                <RankSummary podium={page.data.ranking.podium} myRank={page.data.ranking.myRank} myPoints={page.data.ranking.myPoints} branch={me.branch} onPress={go('/me/ranking')} />
              )}
            </Appear>

            {/* 배지: 서버가 칸을 안 주면(null) 안 그려요 · 받은 게 하나도 없으면(빈 목록) 칸은 두고 빈 상태 문구 · 받는 동안은 회색 칸 한 줄 */}
            {page.isPending && (
              <>
                <SecHead title="배지" />
                <SkeletonGroup testID="skeleton-my-badges" style={styles.skelBadges}>
                  {[0, 1, 2, 3].map((i) => (
                    <View key={i} style={styles.skelBadge}>
                      <Bone style={styles.skelBadgeArt} />
                      <Bone style={styles.skelBadgeName} />
                    </View>
                  ))}
                </SkeletonGroup>
              </>
            )}
            {my?.badges && (
              <>
                <SecHead title="배지" more="모두 보기 ›" onMore={go('/me/badges')} />
                {/* 칸을 누르면 그 배지의 받는 방법 · 진행 (상세 시트) */}
                <Appear everyFocus kind="rise">
                  {badgeRow?.length ? <BadgeGrid list={badgeRow} colorIndex={badgeColor} onPress={(b, i) => setBadge({ badge: b, colorIndex: badgeColor(b, i) })} /> : <EmptyState title="아직 받은 배지가 없어요" compact />}
                </Appear>
              </>
            )}

            {/* 아래 줄이 내 활동 전부라 '전체 보기'는 없어요 — 내 표현함으로 가던 잘못된 길 (2026-12-07 사용자) */}
            <SecHead title="내 활동" />
            <Appear everyFocus kind="rise">
              <MyList
                rows={[
                  { label: '내 모임', icon: <LgIcon name="users" size={18} />, value: num(my?.activity.joinedMeetCount, '개'), onPress: goBox('joined') },
                  // 번개 호스트: 내가 연 번개에 들어온 참여 신청을 한 곳에서 수락 · 거절 — 답할 신청이 있을 때만 줄이 보여요
                  ...(hostReqCount ? [{ label: '번개 참여 신청 관리', icon: <LgIcon name="users" size={18} />, value: `${hostReqCount}명`, onPress: go('/meet/requests') }] : []),
                  { label: '찜한 모임', icon: <LgIcon name="heart" size={18} />, value: num(my?.activity.savedMeetCount, '개'), onPress: goBox('meets') },
                  { label: '찜한 챌린지', icon: <LgIcon name="heart" size={18} />, value: num(my?.activity.savedChallengeCount, '개'), onPress: goBox('challenges') },
                  // 내가 쓴 글 목록 → 줄을 누르면 그 글 상세 (저장함 화면의 mine 칸)
                  { label: '내가 쓴 글', icon: <LgIcon name="image" size={18} />, value: num(my?.activity.postCount, '개'), onPress: goBox('mine') },
                  { label: '내 표현함', icon: <LgIcon name="save" size={18} />, value: num(my?.activity.savedExpressionCount, '개'), onPress: go('/me/expressions') },
                  // 스파크 · 포인트 · 시즌 보상 진행을 한 곳에서 (마이 › 내 리워드 · 내 표현함 아래 · 2026-12-04)
                  { label: '내 리워드', icon: <LgIcon name="gift" size={18} />, onPress: go('/me/rewards') },
                  { label: '랭킹 · 퀘스트', icon: <LgIcon name="flame" size={18} />, onPress: go('/me/ranking') },
                ]}
              />
            </Appear>
          </View>
        </ScrollLock>

        {/* 아래 메뉴(설정 · 버그 보고)는 회원만 — 비회원 · 연동 전은 잠김 칸에서 끝나요 (설정은 위 톱니로). 자주 묻는 질문은 설정 안 · 이용권 · 결제 내역 줄은 뺐어요 */}
        {member ? (
          <Appear everyFocus kind="rise">
            <MyList
              rows={[
                { label: '설정', onPress: openSettings },
                { label: '버그 보고', onPress: go('/me/support?view=bug') },
              ]}
            />
          </Appear>
        ) : null}

        {/* 개발용 입구: 개발 서버(__DEV__)에서만 보여요 — 실제 앱에는 안 나와요 */}
        {__DEV__ ? (
          <View style={styles.dev}>
            <Button label="기기에 저장한 기록 지우기" variant="secondary" onPress={() => setAskReset(true)} />
          </View>
        ) : null}
      </ScrollView>

      <FollowSheet name={follow ? me.name : null} counts={my?.follow} tab={follow ?? 'fer'} onTab={setFollow} onClose={() => setFollow(null)} />

      <StreakSheet open={streak} onClose={() => setStreak(false)} streakDays={my?.stats.streakDays} />
      <BadgeDetailSheet open={badge} onClose={() => setBadge(null)} />
      <ConfirmDialog
        open={askReset}
        title="저장한 기록을 지울까요?"
        message="진도 · 포인트 · 꾸미기 · 설정이 처음 상태로 돌아가요 (개발용)."
        confirmLabel="지우기"
        destructive
        onCancel={() => setAskReset(false)}
        onConfirm={() => {
          setAskReset(false);
          clearSavedData();
          showToast('기기에 저장한 기록을 지웠어요');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  body: { paddingHorizontal: Spacing.gutter, paddingTop: TabHeadTop, paddingBottom: TabScrollEnd, gap: Spacing.stack },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44, marginTop: Spacing.headDrop, marginBottom: 4 - Spacing.headDrop },
  headR: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  dev: { marginTop: 10, gap: 10 },
  stack: { gap: Spacing.stack },
  // 회색 칸 — 내 스터디(머리줄 + 카드) · 배지 한 줄(칸 4개: 동그라미 52 + 이름)
  skelStudy: { gap: 10 },
  skelHead: { width: 110, height: 22, marginTop: 6, marginHorizontal: 2 },
  skelCard: { height: 180, borderRadius: 22 },
  skelBadges: { flexDirection: 'row' },
  skelBadge: { width: '25%', alignItems: 'center', gap: 4 },
  skelBadgeArt: { width: 52, height: 52, borderRadius: 26 },
  skelBadgeName: { width: 44, height: 12, marginTop: 2 },
});
