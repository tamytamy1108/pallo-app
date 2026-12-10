import { router } from '@/lib/router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { SafeAreaView } from '@/components/ui/safe-area';

import type { ChallengeCard, ChallengeDetail, ChallengeRankEntry, ChallengeVerificationPost } from '@/api/challenges';
import { apiErrorMessage, isNotFound } from '@/api/errors';
import {
  detailCtaOf,
  useChallengeDetail,
  useChallengeFeed,
  useChallengeRanking,
  useChallengeVerificationCommentActions,
  useChallengeVerificationComments,
  useLikeChallengeVerification,
  type DetailCta,
} from '@/api/use-challenge-detail';
import { useJoinChallenge, useSetChallengeSaved } from '@/api/use-challenge-lounge';
import { BackButton } from '@/components/ui/back-button';
import { Pressable } from '@/components/ui/pressable';
import { openProfile, ProfileTap } from '@/components/common/profile-tap';
import { BottomBar } from '@/components/bottom-bar';
import { CommentsSheet, type Comment } from '@/components/common/comments-sheet';
import { ReportSheet } from '@/components/common/report-sheet';
import { guardMember } from '@/components/common/trial-guide';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors, TAB_ROW_H, ScrollEnd } from '@/constants/theme';
import { haptic, sfx } from '@/lib/feedback';
import { HeartPop } from '@/components/ui/heart-pop';
import { Bone, SkeletonGroup } from '@/components/ui/skeleton';
import { seeAt, SEE } from '@/lib/see';
import { agoLabel } from '@/lib/when';

import { invite } from './cards';
import { CheckSheet, type CheckTarget } from './check-sheet';
import { Face } from './face';
import { ChIcon } from './icons';
import { cycleText, md, Thumb } from './lounge-cards';
import { Empty, LgBtn, LgLink, LINE, SUB } from './parts';

type Tab = 'home' | 'feed' | 'rank';
const TABS: [Tab, string][] = [
  ['home', '홈'],
  ['feed', '인증'],
  ['rank', '순위'],
];
const TOP_H = 44;
/** 탭 줄 높이 (탭 + 아래 선 1.5) */
const TABS_H = TAB_ROW_H + 1.5;
/** 진행 카드 바탕 (분류와 상관없이 하나) */
const HERO_BG = '#E5DDF6';

const back = () => (router.canGoBack() ? router.back() : router.replace('/lounge'));

/** 남의 얼굴 · 이름을 누르면 회원 코드로 프로필, 내 것이면 마이 (profile-tap profileHref) */
const profileOf = (code: string, me: boolean) => () => openProfile({ name: '', code, me });

const CTA_LABEL: Record<DetailCta, string> = {
  invite: '멤버 초대',
  join: '참여하기',
  blocked: '참여할 수 없는 챌린지예요',
  waiting: '신청 완료',
  verify: '오늘 인증하기',
  verified: '오늘 인증 완료',
  ended: '끝난 챌린지예요',
};

/**
 * 일상 챌린지 상세 (/challenge/[id]) — 서버 화면(api/use-challenge-detail).
 * 첫머리(진행 카드 · 제목 · 홈 탭 · 최근 인증)는 BFF 한 번, 인증 · 순위 탭은 처음 열 때 받아요(순위는 오래 캐시).
 * 아래 고정 [찜] [참여하기 / 오늘 인증하기 …]. 참여 · 찜 · 오늘 인증은 서버로, 인증 좋아요 · 답글은 v2 API 가 생기면 붙여요.
 * autoVerify(?write=1): 오늘 인증할 수 있으면 인증 시트를 바로 열어요(라운지 카드 [오늘 인증]).
 */
/** 인증 수를 세는 단위 — 주 N회는 '번'(요일을 안 정해 날짜와 안 맞아요), 매일은 '일' */
const countUnit = (c: ChallengeDetail) => (c.verifyCycle === 'PER_WEEK' ? '번' : '일');

export function DailyDetail({ id, autoVerify = false }: { id: string; autoVerify?: boolean }) {
  const q = useChallengeDetail(id);
  if (q.isPending)
    return (
      <Frame>
        <ActivityIndicator style={styles.spin} color={Colors.purple} accessibilityLabel="불러오는 중" />
      </Frame>
    );
  if (q.isError)
    return (
      <Frame>
        <Empty link={isNotFound(q.error) ? undefined : { label: '다시 불러오기', onPress: () => void q.refetch() }}>{isNotFound(q.error) ? '챌린지를 찾을 수 없어요.' : apiErrorMessage(q.error)}</Empty>
      </Frame>
    );
  return <DetailBody c={q.data.challenge} card={q.data.card ?? null} recent={q.data.recentVerifications} times={q.data.verifyTimesPerWeek ?? null} autoVerify={autoVerify} />;
}

/** 불러오는 중 · 못 찾음: 뒤로 버튼만 있는 빈 화면 */
function Frame({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.dtop}>
        <BackButton onPress={back} />
      </View>
      <View style={styles.frame}>{children}</View>
    </SafeAreaView>
  );
}

function DetailBody({ c, card, recent, times, autoVerify }: { c: ChallengeDetail; card: ChallengeCard | null; recent: ChallengeVerificationPost[]; times: number | null; autoVerify: boolean }) {
  const [tab, setTab] = useState<Tab>('home');
  // 한 번 연 탭은 계속 받아 둬요(탭을 오가도 다시 부르지 않게) — 처음 열 때만 서버로
  const [opened, setOpened] = useState<Record<Tab, boolean>>({ home: true, feed: false, rank: false });
  // 탭을 바꾸면 탭 줄이 위 줄 바로 아래에 붙게 부드럽게 올려요. 이미 붙어 있으면 그대로 두고 새 탭 맨 위(탭 줄 바로 아래)부터 보여요
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const tabsY = useRef(0);
  const [scrollH, setScrollH] = useState(0);
  const lastTab = useRef(tab);
  useEffect(() => {
    if (lastTab.current === tab) return;
    lastTab.current = tab;
    const docked = scrollY.current >= tabsY.current - 1;
    scrollY.current = tabsY.current;
    scroll.current?.scrollTo({ y: tabsY.current, animated: !docked });
  }, [tab]);
  const [titled, setTitled] = useState(false);
  const [dbdY, setDbdY] = useState(9999);
  const [h2Bottom, setH2Bottom] = useState(0);
  const [report, setReport] = useState<string | null>(null);
  // 댓글 창을 연 인증 글
  const [cmtPost, setCmtPost] = useState<ChallengeVerificationPost | null>(null);
  // 오늘 인증 시트 — 라운지 카드 [오늘 인증] 으로 들어오면(?write=1) 오늘 인증할 수 있을 때 바로 열어요
  const [checking, setChecking] = useState<CheckTarget | null>(() => (autoVerify && detailCtaOf(c) === 'verify' ? c : null));

  const feed = useChallengeFeed(c.id, opened.feed);
  const join = useJoinChallenge();
  const save = useSetChallengeSaved();

  const pre = c.progress === 'UPCOMING';
  const joined = c.viewerRole === 'HOST' || c.viewerRole === 'MEMBER';
  const mp = c.myProgress;
  const cta = detailCtaOf(c);
  const ctaDone = cta !== 'join' && cta !== 'verify' && cta !== 'invite';

  const pick = (k: Tab) => {
    sfx('tap');
    setTab(k);
    setOpened((o) => (o[k] ? o : { ...o, [k]: true }));
  };

  const onMain = () => {
    if (cta === 'invite') return invite();
    if (cta === 'verify') {
      sfx('tap');
      return setChecking(c);
    }
    if (cta !== 'join') {
      sfx('tap');
      if (cta === 'waiting') showToast(`${md(c.startDate)} 시작하면 알려 드릴게요`);
      else if (cta === 'verified') showToast('오늘은 이미 인증했어요 · 내일 또 만나요');
      return;
    }
    guardMember(() => {
      join.mutate(c.id, {
        onSuccess: () => {
          sfx('pick');
          haptic('success');
          showToast(`${c.title}에 참여했어요`);
        },
        onError: (e) => showToast(apiErrorMessage(e)),
      });
    }, '챌린지에 참여하려면');
  };

  const onSave = () =>
    guardMember(() => {
      const on = !c.saved;
      sfx('tap');
      save.mutate(
        { id: c.id, on },
        {
          onSuccess: () => (on ? showToast('찜했어요 · 마이 › 찜한 챌린지', seeAt(SEE.savedChallenges)) : showToast('찜을 취소했어요')),
          onError: (e) => showToast(apiErrorMessage(e)),
        },
      );
    }, '챌린지를 찜하려면');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={[styles.dtop, titled && styles.dtopSolid]}>
        <BackButton onPress={back} />
        <TopTitle text={c.title} on={titled} />
        <View style={styles.ib} />
      </View>

      <ScrollView
        stickyHeaderIndices={[2]}
        scrollEventThrottle={16}
        ref={scroll}
        onLayout={(e) => setScrollH(e.nativeEvent.layout.height)}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
          setTitled(e.nativeEvent.contentOffset.y > dbdY + h2Bottom);
          // 인증 탭: 바닥 가까이 오면 다음 쪽
          const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
          if (tab === 'feed' && feed.hasNextPage && !feed.isFetchingNextPage && layoutMeasurement.height + contentOffset.y >= contentSize.height - 400) void feed.fetchNextPage();
        }}
        contentContainerStyle={styles.scroll}>
        {/* .lg-chhero: 진행 카드 */}
        <View style={styles.heroWrap}>
          <View pointerEvents="none" style={styles.heroShadow} />
          <View style={[styles.hero, { backgroundColor: HERO_BG }]}>
            <View style={styles.heroRow}>
              <Thumb c={{ ...c, card }} size={58} style={styles.heroIc} />
              <View style={styles.st}>
                {pre ? (
                  <PText style={styles.stPre}>{`${md(c.startDate)} 시작`}</PText>
                ) : mp ? (
                  <PText style={styles.stB}>
                    {mp.verifiedDays}
                    <PText style={styles.stOf}>{`/${c.verifyGoal}${countUnit(c)}`}</PText>
                  </PText>
                ) : (
                  <PText style={styles.stB}>
                    {Math.min(c.totalDays, c.totalDays - (c.dDay ?? 0))}
                    <PText style={styles.stOf}>{`/${c.totalDays}일`}</PText>
                  </PText>
                )}
                <PText style={styles.stS}>{pre ? `곧 시작해요 · D-${c.dDay ?? 0}` : mp ? (c.verifyCycle === 'PER_WEEK' ? `내 인증 · ${cycleText(c.verifyCycle, times)}` : `내 인증 · 연속 ${mp.streak}일`) : c.progress === 'ENDED' ? '끝났어요' : '일째 진행 중'}</PText>
              </View>
            </View>
            <HeroBar pct={pre ? 0 : mp ? Math.min(100, Math.round((mp.verifiedDays / Math.max(1, c.verifyGoal)) * 100)) : Math.round(((c.totalDays - (c.dDay ?? 0)) / Math.max(1, c.totalDays)) * 100)} />
          </View>
        </View>

        {/* 제목 칸 */}
        <View style={styles.dbd} onLayout={(e) => setDbdY(e.nativeEvent.layout.y)}>
          <View style={styles.dk}>
            <ChIcon name="flame" size={13} color={Colors.purple} width={2.6} />
            <PText style={styles.dkT}>{`챌린지 · ${c.categoryLabel}`}</PText>
          </View>
          <PText style={styles.h2} accessibilityRole="header" onLayout={(e: LayoutChangeEvent) => setH2Bottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
            {c.title}
          </PText>
          <PText style={styles.dmeta}>
            {`호스트 ${c.hostName} · 멤버 ${c.participantCount}명 · `}
            <PText style={styles.dmetaEm}>{joined ? '참여 중' : `${cycleText(c.verifyCycle, times)} 인증`}</PText>
          </PText>
          {c.status !== 'ACTIVE' ? <StatusNote c={c} /> : null}
        </View>

        {/* .lg-dtabs: 위에 붙는 탭. 위에 붙는 칸은 RN 이 스타일을 바꿔 끼워서(아이폰에서 세로로 쌓여요) 바깥 상자로 한 번 감싸요 */}
        <View style={styles.tabsSticky} onLayout={(e) => (tabsY.current = e.nativeEvent.layout.y)}>
          <View style={styles.tabs} accessibilityRole="tablist">
            {TABS.map(([k, l]) => (
              <Pressable key={k} onPress={() => pick(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[styles.tab, tab === k && styles.tabOn]}>
                <PText style={[styles.tabT, tab === k && styles.tabTOn]}>{l}</PText>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={[styles.body, { minHeight: Math.max(0, scrollH - TABS_H - 24) }]}>
          {tab === 'home' ? <HomeTab c={c} recent={recent} times={times} onAll={() => pick('feed')} onReport={setReport} onComments={setCmtPost} /> : null}
          {tab === 'feed' ? <FeedTab c={c} feed={feed} onReport={setReport} onComments={setCmtPost} /> : null}
          {tab === 'rank' ? <RankTab c={c} /> : null}
        </View>
      </ScrollView>

      {/* .lg-dcta: 찜 + 행동 버튼 (아래 고정) */}
      <BottomBar>
        <View style={styles.cta}>
          <LgBtn
            a11y={c.saved ? '찜 취소' : '찜하기'}
            tone="white"
            height={54}
            padX={0}
            width={54}
            icon={
              <HeartPop on={c.saved}>
                <ChIcon name="heart" size={22} fill={c.saved ? Colors.rosePink : 'none'} />
              </HeartPop>
            }
            onPress={onSave}
          />
          <View style={styles.ctaMain}>
            <LgBtn label={CTA_LABEL[cta]} tone={ctaDone ? 'done' : 'purple'} height={54} fontSize={15.5} wide off={join.isPending} onPress={onMain} />
          </View>
        </View>
      </BottomBar>

      <CheckSheet
        challenge={checking}
        onClose={() => setChecking(null)}
        onPosted={() => {
          setTab('feed');
          setOpened((o) => ({ ...o, feed: true }));
        }}
      />
      <ReportSheet open={!!report} onClose={() => setReport(null)} target={{ kind: 'comment', name: report ?? '' }} />
      <VerificationCommentsSheet c={c} post={cmtPost} onClose={() => setCmtPost(null)} />
    </SafeAreaView>
  );
}

/** 호스트에게만 보이는 비활성 챌린지 안내 (승인 대기 · 반려 · 중지 · 종료) */
function StatusNote({ c }: { c: ChallengeDetail }) {
  const text =
    c.status === 'PENDING'
      ? '매니저의 개설 승인을 기다리고 있어요 · 승인되면 라운지에 보여요'
      : c.status === 'REJECTED'
        ? `개설이 반려됐어요${c.rejectionReason ? ` · ${c.rejectionReason}` : ''}`
        : `지금은 볼 수 없는 챌린지예요${c.statusReason ? ` · ${c.statusReason}` : ''}`;
  return (
    <View style={styles.note}>
      <PText style={styles.noteT}>{text}</PText>
    </View>
  );
}

/** 위 막대 제목: 이름이 위로 지나가면 나타나요 (.titled .dtt) */
function TopTitle({ text, on }: { text: string; on: boolean }) {
  const v = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    v.set(withTiming(on ? 1 : 0, { duration: 200 }));
  }, [on, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.get(), transform: [{ translateY: (1 - v.get()) * 6 }] }));
  return (
    <Animated.View style={[styles.dtt, anim]}>
      <PText numberOfLines={1} style={styles.dttT}>
        {text}
      </PText>
    </Animated.View>
  );
}

/** 진행 막대: 처음 열 때 0 에서 차올라요 (@keyframes cbFillIn 1s) */
function HeroBar({ pct }: { pct: number }) {
  const still = useReducedMotion();
  const w = useSharedValue(still ? pct : 0);
  useEffect(() => {
    w.set(withTiming(pct, { duration: still ? 0 : 1000, easing: Easing.ease }));
  }, [pct, still, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.get()}%` }));
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.barI, anim]} />
    </View>
  );
}

// ---- 홈 탭 ----
function HomeTab({
  c,
  recent,
  times,
  onAll,
  onReport,
  onComments,
}: {
  c: ChallengeDetail;
  recent: ChallengeVerificationPost[];
  times: number | null;
  onAll: () => void;
  onReport: (n: string) => void;
  onComments: (v: ChallengeVerificationPost) => void;
}) {
  const pre = c.progress === 'UPCOMING';
  const mp = c.myProgress;
  const rows: [Parameters<typeof ChIcon>[0]['name'], string, string][] = [
    ['cal', `${c.totalDays}일 · ${cycleText(c.verifyCycle, times)}`, `${md(c.startDate)} ~ ${md(c.endDate)}${pre ? ` · D-${c.dDay ?? 0}` : ''}`],
    [c.verifyMethod !== 'TEXT_ONLY' ? 'cam' : 'cmt', c.verifyMethod === 'PHOTO_ONLY' ? '사진으로 인증' : c.verifyMethod === 'PHOTO_AND_TEXT' ? '사진 + 글로 인증' : '글로 인증', c.verifyMethod !== 'TEXT_ONLY' ? '사진이 1장 이상 있어야 체크돼요' : '그날 글 한 줄이면 체크돼요'],
    ['crown', `호스트 ${c.hostName}${c.viewerRole === 'HOST' ? ' (나)' : ''}`, '누구나 바로 참여해요'],
    ['users', `멤버 ${c.participantCount}명${c.maxParticipants ? ` / ${c.maxParticipants}명` : ''}`, pre ? '시작하면 인증 순위가 생겨요' : `오늘 ${c.todayVerifiedCount}명이 인증했어요`],
  ];
  const lines = (c.description || c.tagline || '')
    .split('\n')
    .map((l) => l.replace(/^\s*[•·\-*]\s*/, '').trim())
    .filter(Boolean);
  const extra: [string, string | null][] = [
    ['이런 분께 좋아요', c.targetAudience],
    ['참여 조건', c.participationCondition],
    ['인증 안내', c.guideText],
  ];
  return (
    <>
      <PText style={styles.dsec}>챌린지 소개</PText>
      <View style={styles.dlist}>
        {lines.map((l, i) => (
          <View key={i} style={styles.dli}>
            <View style={styles.dot} />
            <PText style={styles.ddesc}>{l}</PText>
          </View>
        ))}
      </View>
      <View style={styles.drows}>
        {rows.map(([ic, a, b], i) => (
          <View key={a} style={[styles.drow, i > 0 && styles.drowLine]}>
            {ic === 'crown' ? (
              // 호스트 줄: 연 사람의 팔로로 얼굴 (누르면 그 사람 프로필)
              <ProfileTap name={c.hostName} onPress={profileOf(c.hostCode, c.viewerRole === 'HOST')}>
                <Face name={c.hostName} uri={c.hostAvatarPath} size={32} />
              </ProfileTap>
            ) : (
              <View style={styles.drowIc}>
                <ChIcon name={ic} size={17} />
              </View>
            )}
            <View style={styles.drowTx}>
              <PText style={styles.drowA}>{a}</PText>
              <PText style={styles.drowB}>{b}</PText>
            </View>
          </View>
        ))}
      </View>
      {extra
        .filter(([, v]) => !!v)
        .map(([k, v]) => (
          <View key={k} style={styles.secGap}>
            <PText style={styles.dsec}>{k}</PText>
            <PText style={[styles.ddesc, styles.para]}>{v}</PText>
          </View>
        ))}
      {mp && !pre ? (
        <>
          <PText style={[styles.dsec, styles.secGap]}>
            {'내 인증 '}
            <PText style={styles.dsec}>{mp.verifiedDays}</PText>
            <PText style={styles.dsecS}>{` / ${c.verifyGoal}${countUnit(c)}`}</PText>
          </PText>
          <PText style={[styles.evsort, styles.mine]}>{`${mp.dayNumber}일째 · ${c.verifyCycle === 'PER_WEEK' ? '' : `연속 ${mp.streak}일 · `}오늘 ${mp.verifiedToday ? '인증했어요' : '아직이에요'}`}</PText>
        </>
      ) : null}
      {recent.length ? (
        <>
          <View style={[styles.schhd, styles.secGap]}>
            <PText style={styles.dsec}>최근 인증</PText>
            <View style={styles.sp} />
            <LgLink label="모두 보기 ›" onPress={onAll} color={SUB} />
          </View>
          <View style={styles.chfl}>
            {recent.map((v, i) => (
              <CheckinRow key={v.id} c={c} v={v} i={i} me={v.authorCode === c.viewerCode} onReport={onReport} onComments={onComments} />
            ))}
          </View>
        </>
      ) : null}
    </>
  );
}

// ---- 인증 탭 ----
function FeedTab({
  c,
  feed,
  onReport,
  onComments,
}: {
  c: ChallengeDetail;
  feed: ReturnType<typeof useChallengeFeed>;
  onReport: (n: string) => void;
  onComments: (v: ChallengeVerificationPost) => void;
}) {
  if (feed.isPending) return <FeedSkeleton />;
  if (feed.isError)
    return (
      <Empty link={{ label: '다시 불러오기', onPress: () => void feed.refetch() }}>{apiErrorMessage(feed.error)}</Empty>
    );
  if (!feed.posts.length) return <Empty>{c.progress === 'UPCOMING' ? `${md(c.startDate)} 시작하면 여기에 인증이 모여요.` : '아직 인증이 없어요.'}</Empty>;
  return (
    <>
      <PText style={styles.evsort}>{`오늘 인증 ${c.todayVerifiedCount}명 · 최근 순`}</PText>
      <View>
        {feed.posts.map((v, i) => (
          <CheckinRow key={v.id} c={c} v={v} i={i} me={v.authorCode === c.viewerCode} onReport={onReport} onComments={onComments} />
        ))}
      </View>
      {feed.isFetchingNextPage ? <ActivityIndicator style={styles.more} color={Colors.purple} accessibilityLabel="더 불러오는 중" /> : null}
    </>
  );
}

/**
 * 인증 한 줄 (.lg-chf): 얼굴 · 이름 · 시간 → 사진 → 글 → 좋아요 · 답글. 하트 = 좋아요 켜고 끄기, 말풍선 = 댓글 창
 * (댓글을 막은 챌린지면 수만 보여요). 다른 멤버 인증은 길게 눌러 신고 · 차단
 */
function CheckinRow({
  c,
  v,
  i,
  me,
  onReport,
  onComments,
}: {
  c: ChallengeDetail;
  v: ChallengeVerificationPost;
  i: number;
  me: boolean;
  onReport: (n: string) => void;
  onComments: (v: ChallengeVerificationPost) => void;
}) {
  const like = useLikeChallengeVerification(c.id);
  const photo = v.thumbnailPaths[0] ?? v.imagePaths[0];
  return (
    // 길게 누르기(신고 · 차단)만 받는 줄 — 웹에서 키보드로 가는 칸(tabindex 0)이 되면 안의 좋아요 · 댓글이 '버튼 안 버튼'이 돼요
    <Pressable onLongPress={me ? undefined : () => onReport(v.authorName)} delayLongPress={450} tabIndex={-1} style={[styles.chf, i > 0 && styles.chfLine]}>
      <View style={styles.chfHd}>
        <ProfileTap name={v.authorName} onPress={profileOf(v.authorCode, me)}>
          <Face name={v.authorName} uri={v.authorAvatarPath} size={34} />
        </ProfileTap>
        <PText style={styles.chfN} numberOfLines={1}>{`${v.authorName}${me ? ' (나)' : ''}`}</PText>
        <PText style={styles.chfT}>{`${v.day}일째 · ${agoLabel(Date.parse(v.createdAt))}`}</PText>
      </View>
      <View style={styles.chfB}>
        {photo ? (
          <View style={[styles.pic, styles.picSq]}>
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={120} accessibilityLabel={`${v.authorName}의 인증 사진`} />
            {v.imagePaths.length > 1 ? (
              <View style={styles.picN}>
                <PText style={styles.picNT}>{`1 / ${v.imagePaths.length}`}</PText>
              </View>
            ) : null}
          </View>
        ) : null}
        <PText style={styles.chfX}>{v.content}</PText>
        <View style={styles.acts}>
          <Pressable
            onPress={() => like.mutate({ postId: v.id, on: !v.viewerLiked })}
            hitSlop={8}
            style={styles.ak}
            accessibilityRole="button"
            accessibilityLabel={`좋아요 ${v.likeCount}개`}
            accessibilityState={{ selected: v.viewerLiked }}
          >
            <HeartPop on={v.viewerLiked}>
              <ChIcon name="heart" size={20} fill={v.viewerLiked ? Colors.rosePink : 'none'} />
            </HeartPop>
            <PText style={styles.akN}>{v.likeCount || ''}</PText>
          </Pressable>
          {c.commentsAllowed ? (
            <Pressable onPress={() => onComments(v)} hitSlop={8} style={styles.ak} accessibilityRole="button" accessibilityLabel={`댓글 ${v.commentCount}개 보기`}>
              <ChIcon name="cmt" size={19} />
              <PText style={styles.akN}>{v.commentCount || ''}</PText>
            </Pressable>
          ) : (
            <View style={styles.ak} accessibilityLabel={`댓글 ${v.commentCount}개`}>
              <ChIcon name="cmt" size={19} />
              <PText style={styles.akN}>{v.commentCount || ''}</PText>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

/**
 * 인증 댓글 창 — 공용 댓글 창에 서버 목록을 보여주고 보내기 · 답글 · 고치기 · 지우기 · 하트를 서버로 (커뮤니티 댓글 창과 같은 방식).
 * 댓글은 정식 참여자(호스트 포함)만 달 수 있어요 — 아니면 보내지 않고 안내만 해요(목록은 누구나 봐요).
 */
function VerificationCommentsSheet({ c, post, onClose }: { c: ChallengeDetail; post: ChallengeVerificationPost | null; onClose: () => void }) {
  const postId = post?.id ?? null;
  const { q, comments } = useChallengeVerificationComments(c.id, postId);
  const act = useChallengeVerificationCommentActions(c.id, postId);
  const joined = c.viewerRole === 'HOST' || c.viewerRole === 'MEMBER';
  // 창이 먼저 바꿔 보인 목록 — 서버 목록이 새로 오면 그걸로 바꿔요
  const [local, setLocal] = useState<{ base: Comment[]; list: Comment[] } | null>(null);
  const list = local && local.base === comments ? local.list : comments;
  /** 참여자가 아니면 창이 먼저 붙인 댓글을 되돌리고 안내만 */
  const write = (send: () => void) => {
    if (joined) return send();
    setLocal(null);
    showToast('챌린지에 참여하면 댓글을 달 수 있어요');
  };
  // 못 보냈으면 알려요 — 창이 먼저 붙인 댓글이 목록을 다시 받으며 말없이 사라지지 않게 (번개 후기 창과 같아요)
  const fail = (e: unknown) => showToast(apiErrorMessage(e));
  return (
    <CommentsSheet
      open={postId != null}
      onClose={() => {
        setLocal(null);
        onClose();
      }}
      comments={list}
      author={post?.authorName}
      placeholder={joined ? undefined : '참여한 멤버만 댓글을 달 수 있어요'}
      onChange={(next) => setLocal({ base: comments, list: next })}
      loading={q.isPending}
      onRetry={q.isError ? () => void q.refetch() : undefined}
      onSend={(t) => write(() => act.add.mutate({ content: t }, { onError: fail }))}
      onReply={(parentId, t) => write(() => act.add.mutate({ content: t, parentId }, { onError: fail }))}
      onEdit={(commentId, t) => act.edit.mutate({ commentId, content: t }, { onError: fail })}
      onDelete={(commentId) => act.remove.mutate(commentId, { onError: fail })}
      onLike={(commentId) => act.like.mutate(commentId)}
    />
  );
}

// ---- 순위 탭 ----
function RankTab({ c }: { c: ChallengeDetail }) {
  const q = useChallengeRanking(c.id, true);
  if (q.isPending) return <RankSkeleton />;
  if (q.isError)
    return (
      <Empty link={{ label: '다시 불러오기', onPress: () => void q.refetch() }}>{apiErrorMessage(q.error)}</Empty>
    );
  const { top, me, memberCount } = q.data;
  if (c.progress === 'UPCOMING' || !top.length) return <Empty>시작하면 순위가 생겨요.</Empty>;
  const ahead = me && me.rank > 1 ? (top[me.rank - 2] ?? null) : null;
  const podium = top.slice(0, 3);
  const rest = top.slice(3);
  const meOut = me && me.rank > top.length ? me : null;
  return (
    <>
      {me ? (
        <View>
          <View pointerEvents="none" style={[styles.btnShadow3, { borderRadius: 18 }]} />
          <View style={styles.rme}>
            <PText style={styles.rmeNo}>
              {me.rank}
              <PText style={styles.rmeWi}>위</PText>
            </PText>
            <View style={styles.rmeTx}>
              <PText style={styles.rmeB}>{`내 순위 · ${me.verifiedDays}${countUnit(c)} 인증`}</PText>
              <PText style={styles.rmeS}>{`${ahead ? `${ahead.memberName}님까지 ${ahead.verifiedDays - me.verifiedDays + 1}${countUnit(c)} 더` : me.rank === 1 ? '지금 1위예요!' : '조금만 더!'} · 멤버 ${memberCount}명 중`}</PText>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.rmeNone}>
          <PText style={styles.rmeNoneT}>{`참여하면 순위에 들어가요 · 지금 ${memberCount}명이 함께해요`}</PText>
        </View>
      )}
      {/* .lg-pod: 1~3위 시상대 (2 · 1 · 3 순서) */}
      <View style={styles.pod}>
        {[1, 0, 2]
          .filter((k) => podium[k])
          .map((k) => {
            const r = podium[k];
            return (
              <View key={k} style={styles.podCol}>
                <ProfileTap name={r.memberName} onPress={profileOf(r.memberCode, r.me)}>
                  <Face name={r.memberName} uri={r.avatarPath} size={k === 0 ? 54 : 44} />
                </ProfileTap>
                <PText numberOfLines={1} style={[styles.podB, r.me && { color: Colors.purple }]}>{`${r.memberName}${r.me ? ' (나)' : ''}`}</PText>
                <PText style={styles.podS}>{`${r.verifiedDays}${countUnit(c)}`}</PText>
                <View style={[styles.podSt, { height: [72, 54, 42][k], backgroundColor: [Colors.yellow, Colors.lavender, Colors.skyMist][k] }]}>
                  <PText style={styles.podNo}>{k + 1}</PText>
                </View>
              </View>
            );
          })}
      </View>
      <PText style={[styles.evsort, styles.rsort]}>인증 횟수 순 · 같으면 먼저 인증한 순</PText>
      {rest.length || meOut ? (
        <View style={styles.rank}>
          {rest.map((r, k) => (
            <RankLine key={r.memberCode} r={r} first={k === 0} of={c.verifyGoal} unit={countUnit(c)} />
          ))}
          {meOut ? (
            <>
              <PText style={styles.gap}>···</PText>
              <RankLine r={meOut} of={c.verifyGoal} unit={countUnit(c)} />
            </>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

/**
 * 인증 탭 · 순위 탭을 처음 받는 동안의 회색 칸 — 빙글빙글 대신 줄 모양을 깔아 둬요 (탭 높이가 그대로라 화면이 덜 튀어요 ·
 * 2026-12-07 목록은 회색 칸으로 · 2026-12-09 속도 점검)
 */
function FeedSkeleton() {
  return (
    <SkeletonGroup testID="skeleton-challenge-feed">
      {[0, 1].map((i) => (
        <View key={i} style={[styles.chf, i > 0 && styles.chfLine]}>
          <View style={styles.chfHd}>
            <Bone style={styles.skFace} />
            <Bone style={styles.skName} />
          </View>
          <Bone style={styles.skPic} />
          <Bone style={styles.skLine} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

function RankSkeleton() {
  return (
    <SkeletonGroup testID="skeleton-challenge-rank">
      <Bone style={styles.skMe} />
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.skRank, i > 0 && styles.rlLine]}>
          <Bone style={styles.skRankFace} />
          <View style={styles.rlNm}>
            <Bone style={styles.skName} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

function RankLine({ r, first = false, of, unit }: { r: ChallengeRankEntry; first?: boolean; of: number; unit: string }) {
  return (
    <View style={[styles.rl, !first && styles.rlLine, r.me && styles.rlMe]}>
      <PText style={styles.rlNo}>{r.rank}</PText>
      <ProfileTap name={r.memberName} onPress={profileOf(r.memberCode, r.me)}>
        <Face name={r.memberName} uri={r.avatarPath} size={30} />
      </ProfileTap>
      <View style={styles.rlNm}>
        <PText numberOfLines={1} style={styles.rlN}>
          {r.memberName}
          {r.me ? <PText style={styles.rlEm}> 나</PText> : r.host ? <PText style={styles.rlEm}> 호스트</PText> : null}
        </PText>
        <View style={styles.rlBar}>
          <View style={[styles.rlBarI, { width: `${Math.min(100, Math.round((r.verifiedDays / Math.max(1, of)) * 100))}%` as const }, r.me && styles.rlBarMe]} />
        </View>
      </View>
      <PText style={styles.rlD}>{`${r.verifiedDays}${unit}`}</PText>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  dtop: { height: TOP_H, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: Colors.cream, borderBottomWidth: 1.5, borderColor: 'transparent', zIndex: 2 },
  dtopSolid: { borderColor: Colors.line },
  ib: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dtt: { flex: 1, minWidth: 0 },
  dttT: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd (아래 참여 바 위로 · 이벤트 · 번개 상세와 같게)
  scroll: { paddingBottom: ScrollEnd },
  heroWrap: { marginTop: 4, marginHorizontal: 16 },
  heroShadow: { position: 'absolute', top: 4, left: 4, right: -4, bottom: -4, borderRadius: 22, backgroundColor: Colors.ink },
  hero: { borderWidth: 2, borderColor: Colors.ink, borderRadius: 22, padding: 16, gap: 10 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroIc: { width: 58, height: 58, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  st: { flex: 1, gap: 2 },
  stB: { fontFamily: Font.display, fontSize: 30, lineHeight: 32 },
  stOf: { fontFamily: Font.display, fontSize: 15, color: 'rgba(30,26,43,0.55)' },
  stPre: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  stS: { fontFamily: Font.body800, fontSize: 12, lineHeight: 17, color: SUB },
  bar: { height: 16, borderRadius: 6, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, overflow: 'hidden' },
  barI: { height: '100%', borderRadius: 4, backgroundColor: Colors.purple },
  // 아래 16 은 탭 위 여백 — 탭에 margin 을 주면 위에 붙을 때 틈이 생겨요
  // 양옆 16 — 아래 버튼 줄(BottomBar 16)과 칸 끝이 맞게 (전엔 18 · 간격 점검 2026-12-07)
  dbd: { paddingTop: 18, paddingHorizontal: 16, paddingBottom: 16 },
  dk: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dkT: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 19, color: Colors.purple },
  h2: { marginTop: 8, fontFamily: Font.body900, fontSize: 24, lineHeight: 31.2, letterSpacing: -0.5 },
  dmeta: { marginTop: 6, fontFamily: Font.body700, fontSize: 13, lineHeight: 19, color: SUB },
  dmetaEm: { fontFamily: Font.body900, fontSize: 13, color: Colors.rosePink },
  tabsSticky: { backgroundColor: Colors.cream },
  tabs: { flexDirection: 'row', paddingHorizontal: 16, backgroundColor: Colors.cream, borderBottomWidth: 1.5, borderColor: LINE },
  tab: { flex: 1, height: TAB_ROW_H, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderColor: 'transparent', marginBottom: -1.5 },
  tabOn: { borderColor: Colors.ink },
  tabT: { fontFamily: Font.body800, fontSize: 14.5, lineHeight: 20, color: SUB },
  tabTOn: { fontFamily: Font.body900, color: Colors.ink },
  body: { paddingTop: 20, paddingHorizontal: 16 },
  dsec: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  dsecS: { fontFamily: Font.body700, fontSize: 12, color: SUB },
  secGap: { marginTop: 20 },
  ddesc: { flex: 1, fontFamily: Font.body600, fontSize: 14.5, lineHeight: 24.65 },
  dlist: { marginTop: 8, gap: 2 },
  dli: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9.5, backgroundColor: Colors.purple },
  drows: { marginTop: 14, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingVertical: 2, paddingHorizontal: 14 },
  drow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  drowLine: { borderTopWidth: 1.5, borderColor: LINE },
  drowIc: { width: 32, height: 32, borderRadius: 10, backgroundColor: Colors.lavender, alignItems: 'center', justifyContent: 'center' },
  drowTx: { flex: 1, minWidth: 0 },
  drowA: { fontFamily: Font.body800, fontSize: 14, lineHeight: 20.3 },
  drowB: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17.4, color: SUB },
  schhd: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sp: { flex: 1 },
  chfl: { marginTop: 8 },
  evsort: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 19, color: SUB },
  chf: { paddingVertical: 12 },
  chfLine: { borderTopWidth: 1.5, borderColor: LINE },
  chfB: { minWidth: 0 },
  chfHd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chfN: { flexShrink: 1, fontFamily: Font.body900, fontSize: 13.5, lineHeight: 20 },
  chfT: { fontFamily: Font.body700, fontSize: 11.5, lineHeight: 16, color: SUB },
  pic: { marginTop: 8, width: '100%', borderWidth: 2, borderColor: Colors.ink, borderRadius: 14, overflow: 'hidden', backgroundColor: Colors.ink },
  picN: { position: 'absolute', right: 8, top: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: 'rgba(30,26,43,0.6)' },
  picNT: { fontFamily: Font.display, fontSize: 10.5, lineHeight: 15, color: Colors.white },
  acts: { marginTop: 6, flexDirection: 'row', gap: 16 },
  ak: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  akN: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: SUB },
  chfX: { marginTop: 8, fontFamily: Font.body600, fontSize: 14, lineHeight: 21 },
  btnShadow3: { position: 'absolute', top: 3, left: 3, right: -3, bottom: -3, backgroundColor: Colors.ink },
  rme: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#FFF8C2' },
  rmeNo: { fontFamily: Font.display, fontSize: 26, lineHeight: 30 },
  rmeWi: { fontFamily: Font.body900, fontSize: 12, color: SUB },
  rmeTx: { flex: 1, minWidth: 0 },
  rmeB: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  rmeS: { fontFamily: Font.body700, fontSize: 12, lineHeight: 17, color: SUB },
  rmeNone: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.ink, backgroundColor: Colors.white },
  rmeNoneT: { fontFamily: Font.body800, fontSize: 13, lineHeight: 19, color: SUB },
  pod: { marginTop: 28, minHeight: 178, flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  podCol: { flex: 1, alignItems: 'center' },
  podB: { marginTop: 6, maxWidth: '100%', fontFamily: Font.body900, fontSize: 13, lineHeight: 19 },
  podS: { fontFamily: Font.display, fontSize: 12, lineHeight: 17, color: SUB },
  podSt: { marginTop: 8, alignSelf: 'stretch', marginHorizontal: -2, borderWidth: 2, borderBottomWidth: 0, borderColor: Colors.ink, borderTopLeftRadius: 12, borderTopRightRadius: 12, alignItems: 'center', paddingTop: 6 },
  podNo: { fontFamily: Font.display, fontSize: 18, lineHeight: 22 },
  rsort: { marginTop: 14 },
  rank: { marginTop: 8, borderWidth: 2, borderColor: Colors.ink, borderRadius: 18, backgroundColor: Colors.white, paddingVertical: 2, paddingHorizontal: 14, overflow: 'hidden' },
  rl: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  rlLine: { borderTopWidth: 1.5, borderColor: LINE },
  rlMe: { backgroundColor: '#FFF8C2', marginHorizontal: -14, paddingHorizontal: 14 },
  rlNo: { width: 18, fontFamily: Font.display, fontSize: 12, lineHeight: 15 },
  rlNm: { flex: 1, minWidth: 0 },
  rlN: { fontFamily: Font.body900, fontSize: 13.5, lineHeight: 19 },
  rlEm: { fontFamily: Font.body900, fontSize: 11, color: Colors.purple },
  rlBar: { marginTop: 6, height: 7, borderRadius: 4, backgroundColor: '#EEE8DA', overflow: 'hidden' },
  rlBarI: { height: '100%', borderRadius: 4, backgroundColor: Colors.purple },
  rlBarMe: { backgroundColor: Colors.yellow, borderWidth: 1.5, borderColor: Colors.ink },
  rlD: { width: 40, textAlign: 'right', fontFamily: Font.display, fontSize: 12, lineHeight: 17 },
  gap: { textAlign: 'center', paddingVertical: 2, color: SUB, fontFamily: Font.body900, letterSpacing: 2 },
  cta: { flexDirection: 'row', gap: 10 },
  ctaMain: { flex: 1 },
  spin: { marginTop: 40 },
  frame: { flex: 1, paddingHorizontal: 16, gap: 12 },
  more: { marginVertical: 16 },
  para: { marginTop: 6 },
  mine: { marginTop: 4 },
  picSq: { aspectRatio: 1 },
  // 회색 칸 (인증 줄 · 순위 줄과 같은 크기)
  skFace: { width: 34, height: 34, borderRadius: 17 },
  skName: { width: 110, height: 14 },
  skPic: { marginTop: 8, width: '100%', aspectRatio: 1, borderRadius: 14 },
  skLine: { marginTop: 10, width: '70%', height: 14 },
  skMe: { height: 66, borderRadius: 18, marginBottom: 16 },
  skRank: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  skRankFace: { width: 30, height: 30, borderRadius: 15 },
  note: { marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.ink, backgroundColor: Colors.white },
  noteT: { fontFamily: Font.body800, fontSize: 12.5, lineHeight: 18, color: SUB },
});
