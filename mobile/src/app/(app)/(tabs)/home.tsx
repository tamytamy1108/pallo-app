import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area';

import { apiErrorMessage } from '@/api/errors';
import type { TodayCourse } from '@/api/home';
import { queryClient } from '@/api/query-client';
import { followListQuery } from '@/api/use-follows';
import { useDeferral } from '@/api/use-pass';
import { useCheckIn, useToggleRsvp, useTodayCourses } from '@/api/use-today-courses';
import { guardMember } from '@/components/common/trial-guide';
import { Pressable } from '@/components/ui/pressable';
import { AttendSheet, type AttendDone, type AttendSheetMode } from '@/components/home/attend-sheet';
import { canCheckIn, courseName, type SheetMode } from '@/components/home/attendance';
import { setDecoOnScreen } from '@/components/home/deco-on-screen';
import { applyDevAdmin, applyDevMe, applyDevParams } from '@/components/home/dev';
import { Greeting } from '@/components/home/greeting';
import { LineIcon } from '@/components/home/icons';
import { InviteSheet } from '@/components/home/invite-sheet';
import { LinkAdminDev } from '@/components/home/link-admin-dev';
import { LoungePreview, setLoungePreviewOnScreen } from '@/components/home/lounge-preview';
import { useUnreadCount } from '@/components/home/noti-state';
import { NoticeStrip } from '@/components/home/notice-strip';
import { QrScanner } from '@/components/home/qr-scanner';
import { HomeCard } from '@/components/home/home-card';
import { ProNoteHome } from '@/components/home/pro-note-home';
import { SeatMove } from '@/components/home/seat-move';
import { SitHomeMap, SitHomeMapSkeleton } from '@/components/home/sit-home-map';
import { LAUNCH } from '@/constants/launch';
import { Logo } from '@/components/logo';
import { Appear } from '@/components/ui/appear';
import { Raised } from '@/components/ui/raised';
import { showToast } from '@/components/ui/toast';
import { Colors, Spacing, TabHeadTop, TabScrollEnd } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { warmVoices } from '@/lib/tts';
import { shouldAskInvite } from '@/state/invite-prompt';
import { useProgressReady } from '@/state/progress';
import { isMember } from '@/state/access';
import { useMe } from '@/state/me';
import { useTabScrollMemory } from '@/lib/tab-reselect';
import { useAfterReady } from '@/lib/use-after-ready';
import { usePullRefresh } from '@/components/ui/pull-refresh';

const BELL = 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0';

/** 스터디 맵은 1차 출시엔 꺼져 있어요 (LAUNCH.homeStudyMap) — 켤 때만 불러요 (레슨 · 축하 · 상자 코드를 홈이 늘 읽지 않게) */
const studyMap = () => require('@/components/home/study-map') as typeof import('@/components/home/study-map');
function HomeStudyMap({ onTop }: { onTop: () => void }) {
  const { StudyMap } = studyMap();
  return <StudyMap onTop={onTop} />;
}

/** 홈: 로고 · 알림 → 인사 → 공지 띠 → 오늘 스터디 카드 → 스터디 맵 → 라운지 미리보기. */
export default function HomeScreen() {
  const pull = usePullRefresh();
  // 개발용 주소 값 (?now= · ?season= · ?link= · ?admin=) — 웹에서만, 화면엔 아무것도 안 그려요
  const dev = useLocalSearchParams<{ now?: string; season?: string; link?: string; name?: string; admin?: string; trial?: string; follow?: string; attend?: string; course?: string; go?: string }>();
  useState(() => applyDevParams(dev));
  useEffect(() => applyDevMe({ link: dev.link, name: dev.name, trial: dev.trial, follow: dev.follow }), [dev.link, dev.name, dev.trial, dev.follow]);
  useEffect(() => applyDevAdmin(dev.admin), [dev.admin]);

  // 3 /me — 로그인 상태(src/api/session.tsx)가 /me 를 받은 뒤에야 이 화면이 열리고, 받은 값은 state/me 에 들어 있어요
  const name = useMe((m) => m.name);
  // 프로만: 안 보낸 노트 띠 · 노트 이어 쓰기 (서버 /me 의 pro)
  const pro = useMe((m) => m.pro);
  // 실서버: 서버 학습 진도를 받기 전엔 맵 대신 불러오는 중 (기기에 남은 옛 진도를 먼저 보여 주지 않아요)
  const progressReady = useProgressReady();
  // 라운지 미리보기는 홈 맨 아래라 첫 화면엔 안 보여요 — 상황 맵이 뜬 뒤에 받아서 그려요 (켤 때 진도 요청 · 지도 그리기와 겹치지 않게 · 2026-12-09)
  const loungeOn = useAfterReady(progressReady, AFTER_MAP_MS, AFTER_MAP_LATE_MS);
  // 기기 목소리 목록도 지도가 뜬 뒤에 받아 둬요 — 예전엔 홈 상황 맵이 퀘스트 화면 코드를 같이 읽으며 받아 뒀어요 (첫 퀘스트 듣기가 늦지 않게)
  useEffect(() => {
    if (loungeOn) warmVoices();
  }, [loungeOn]);
  const unread = useUnreadCount();
  const scroll = useRef<ScrollViewInstance>(null);
  // 탭을 다시 누르면 맨 위로 · 다른 탭에 다녀오면 보던 자리 그대로 (lib/tab-reselect)
  const keepY = useTabScrollMemory('home', scroll);
  const mapY = useRef(0);
  const mapH = useRef(0);
  const viewH = useRef(0);
  /** 라운지 미리보기 자리 · 지금 스크롤 자리 — 미리보기가 화면 밖이면 카드 넘기기를 쉬어요 (lounge-preview) */
  const previewY = useRef(0);
  const previewH = useRef(0);
  const scrollY = useRef(0);
  const showPreviewOnScreen = () => {
    const y = scrollY.current;
    setLoungePreviewOnScreen(y + viewH.current > previewY.current && y < previewY.current + previewH.current);
  };

  // 출석: 시트(사전 출석 · 출석 · 완료) → QR 스캐너 (프로토타입 openSheet · openScanner). 오늘 내 수업은 서버 GET /me/courses/today
  const today = useTodayCourses();
  const [sheet, setSheet] = useState<AttendSheetMode | null>(null);
  const [scan, setScan] = useState<TodayCourse | null>(null);
  const [done, setDone] = useState<AttendDone | null>(null);
  // 알림 '○○님이 오늘 20:00 영어 세션에 가요. 같이 갈래요?' → /?attend=rsvp&course= 로 오면 그 수업으로 사전 출석 시트
  const [preset, setPreset] = useState<string | null>(null);
  // 사전 출석이 끝나면 '함께 가자고 할까요?' (회원 · 팔로우한 멤버 있음 · 2주간 보지 않기 아님)
  const [invite, setInvite] = useState<{ course: TodayCourse; date: string } | null>(null);

  // 사전 출석 · 취소 · QR 출석 (api/use-today-courses — 성공하면 오늘 스터디를 다시 받아요)
  const rsvp = useToggleRsvp();
  const checkIn = useCheckIn();
  // 출석한 뒤 '자리 이동' (출석 카드) — components/home/seat-move
  const [moving, setMoving] = useState<TodayCourse | null>(null);

  // 출석 · 사전 출석은 회원만 (state/access — 카드가 이미 나눠 보여 주지만 한 번 더 막아요)
  // 출석체크: 지금 출석할 수 있는 내 수업이 하나면 바로 그 수업 QR, 둘 이상이면 QR 전에 수업을 고르는 시트
  // 연기로 쉬는 중이면 출석 · 사전 출석을 서버가 막아요 — 시트 · QR 을 열지 않고 한 줄로 알려요 (카드도 쉬는 중 카드예요)
  const member = useMe(isMember);
  const deferral = useDeferral(member);
  const deferred = !!deferral.data;
  // 알림 · 리워드 링크(?attend · ?go)로 바로 열 때는 연기 여부를 받은 뒤에 판정해요 (받기 전엔 시트를 열지 않아요)
  const deferralReady = !member || !deferral.isPending;
  const openAttend = (mode: AttendSheetMode) =>
    guardMember(() => {
      if (deferred) {
        showToast('연기 중엔 출석할 수 없어요');
        return;
      }
      if (mode === 'checkin') {
        const ready = today.courses.filter(canCheckIn);
        if (ready.length === 1) {
          setScan(ready[0]);
          return;
        }
      }
      setSheet(mode);
    }, '출석하려면');

  useEffect(() => {
    if (dev.attend !== 'rsvp' || !deferralReady) return;
    // 비회원이면 체험 안내 · 연동 대기면 토스트 (guardMember)
    guardMember(() => {
      if (deferred) {
        showToast('연기 중엔 출석할 수 없어요');
        return;
      }
      setPreset(dev.course ?? null);
      setSheet('rsvp');
    }, '출석하려면');
    // 한 번 연 뒤엔 주소에서 지워요 (다시 홈에 와도 또 열리지 않게)
    router.setParams({ attend: undefined, course: undefined });
  }, [dev.attend, dev.course, deferred, deferralReady]);

  // 내 리워드 '하러 가기' → /home?go=study (스터디 맵까지 내려가요) · ?go=attend (출석 시트: 지금 출석할 수 있으면 출석, 아니면 사전 출석)
  useEffect(() => {
    if (dev.go === 'study') {
      router.setParams({ go: undefined });
      const t = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, mapY.current - 12), animated: true }), 350);
      return () => clearTimeout(t);
    }
    if (dev.go !== 'attend' || !today.date || !deferralReady) return;
    router.setParams({ go: undefined });
    scroll.current?.scrollTo({ y: 0, animated: true });
    openAttend(today.courses.some(canCheckIn) ? 'checkin' : 'rsvp');
  }, [dev.go, today.date, deferralReady]);

  const confirm = (mode: SheetMode, course: TodayCourse) => {
    setSheet(null);
    if (mode === 'rsvp') {
      // 알리기 · 취소가 도는 동안 또 누르면 두 번 가지 않게
      if (!today.date || rsvp.isPending) return;
      const date = today.date;
      rsvp.mutate(
        // 시트가 보여 준 값대로: 이미 알린 수업이면 취소, 아니면 알리기
        { course, date, on: !course.preChecked },
        {
          onSuccess: ({ canceled }) => {
            if (canceled) {
              showToast(`${courseName(course)} 참석을 취소했어요`);
              return;
            }
            showToast(`${courseName(course)} 참석을 알렸어요`);
            // 팔로우한 멤버가 있을 때만 (내 팔로잉 첫 쪽 — 시트가 같은 캐시를 써요). 못 받으면 묻지 않고 넘어가요 (덤으로 묻는 시트라)
            if (shouldAskInvite())
              queryClient
                .fetchInfiniteQuery(followListQuery(null, 'following'))
                .then((d) => d.pages[0]?.items.length && setTimeout(() => setInvite({ course, date }), 450))
                .catch(() => undefined);
          },
          onError: (e) => showToast(apiErrorMessage(e)),
        },
      );
      return;
    }
    // 시트가 내려간 뒤 스캐너
    setTimeout(() => setScan(course), 220);
  };
  const scanned = (qr: string) => {
    const course = scan;
    setScan(null);
    if (!course?.sessionId) return;
    checkIn.mutate(
      { sessionId: course.sessionId, qr },
      {
        onSuccess: (r) => {
          // 서버가 이 수업 · 날짜의 프로(리더)로 배정된 사람이면 LEADER + 노트 id 를 줘요 → 그 노트를 바로 열어요
          if (r.role === 'LEADER' && r.prosNoteId) {
            showToast('프로로 출석했어요 · 노트를 열었어요');
            router.push(`/me/notes/write?id=${encodeURIComponent(r.prosNoteId)}`);
            return;
          }
          setDone({ name: courseName(course), week: r.weekCount, points: r.points, noteSessionId: r.role === 'LEADER' ? r.sessionId : null });
          setSheet('done');
        },
        onError: (e) => showToast(apiErrorMessage(e)),
      },
    );
  };
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        refreshControl={pull.refreshControl} onScrollBeginDrag={pull.onScrollBeginDrag} onScrollEndDrag={pull.onScrollEndDrag}
        ref={scroll}
        contentContainerStyle={styles.body}
        onLayout={(e) => {
          viewH.current = e.nativeEvent.layout.height;
          showPreviewOnScreen();
        }}
        // 스터디 맵 카드 · 라운지 미리보기가 화면 밖으로 나가면 그 움직임을 멈춰요 (스크롤이 부드럽게)
        onScroll={(e) => {
          pull.onScroll(e);
          keepY(e.nativeEvent.contentOffset.y);
          const y = e.nativeEvent.contentOffset.y;
          scrollY.current = y;
          setDecoOnScreen(y + viewH.current > mapY.current && y < mapY.current + mapH.current);
          showPreviewOnScreen();
        }}
        scrollEventThrottle={64}>
        {/* 칸마다 조금씩 늦게 아래에서 올라와요 (프로토타입 .rise · 0 / .04 / .06 / .1 / .14 / .26초) */}
        <Appear everyFocus kind="rise" style={styles.head}>
          <Logo />
          <Pressable
            onPress={() => {
              sfx('tap');
              router.push('/notifications');
            }}
            accessibilityRole="button"
            accessibilityLabel={unread ? `알림 · 안 읽은 알림 ${unread}개` : '알림'}>
            {({ pressed }) => (
              <Raised radius={14} pressed={pressed}>
                <View style={styles.iconBtn}>
                  <LineIcon d={BELL} size={20} width={2.2} />
                  {unread > 0 && <View style={styles.bellDot} />}
                </View>
              </Raised>
            )}
          </Pressable>
        </Appear>

        <Appear everyFocus kind="rise" delay={40}>
          <Greeting name={name} />
        </Appear>
        <Appear everyFocus kind="rise" delay={60}>
          <NoticeStrip />
        </Appear>
        <Appear everyFocus kind="rise" delay={100}>
          <HomeCard onOpen={openAttend} onMove={setMoving} />
        </Appear>
        {/* 프로: 안 보낸 지난 수업 노트 · 오늘 노트 이어 쓰기 */}
        {pro ? (
          <Appear everyFocus kind="rise" delay={110}>
            <ProNoteHome />
          </Appear>
        ) : null}
        <Appear
          kind="rise"
          delay={140}
          onLayout={(e) => {
            mapY.current = e.nativeEvent.layout.y;
            mapH.current = e.nativeEvent.layout.height;
          }}>
          {/* 다음 과로 넘어가면 카드 맨 위(제목 · 칩 줄)가 보이게 올려요 */}
          {/* 1차 출시: 스터디 맵이 커밍순이라 그 자리에 상황 맵 (constants/launch) */}
          {/* 진도를 받는 동안은 상황 맵과 같은 회색 카드 (맵 목록을 받는 동안도 같은 카드라 한 번에 바뀌어요) */}
          {!progressReady ? (
            <SitHomeMapSkeleton />
          ) : LAUNCH.homeStudyMap ? (
            <HomeStudyMap onTop={() => scroll.current?.scrollTo({ y: Math.max(0, mapY.current - 12), animated: true })} />
          ) : (
            <SitHomeMap onTop={() => scroll.current?.scrollTo({ y: Math.max(0, mapY.current - 12), animated: true })} />
          )}
        </Appear>
        {loungeOn ? (
          <Appear
            everyFocus
            kind="rise"
            delay={260}
            onLayout={(e) => {
              previewY.current = e.nativeEvent.layout.y;
              previewH.current = e.nativeEvent.layout.height;
              showPreviewOnScreen();
            }}>
            <LoungePreview />
          </Appear>
        ) : null}
      </ScrollView>

      <AttendSheet
        mode={sheet}
        preset={preset}
        done={done}
        onClose={() => {
          setSheet(null);
          setPreset(null);
        }}
        onConfirm={confirm}
      />
      <InviteSheet at={invite} onClose={() => setInvite(null)} />
      <SeatMove course={moving} onClose={() => setMoving(null)} />
      <QrScanner
        open={!!scan}
        summaryText={scan ? courseName(scan) : ''}
        onClose={() => setScan(null)}
        onScanned={scanned}
      />
      {/* 지점 연동 결과: 개발용 '지점 처리 흉내' 알약 · 위에서 내려오는 푸시 배너 (state/link-events) */}
      <LinkAdminDev />
    </SafeAreaView>
  );
}

/** 라운지 미리보기: 상황 맵 진도를 받고 지도를 다 그릴 틈 · 진도를 끝내 못 받아도 이만큼 뒤엔 그려요 */
const AFTER_MAP_MS = 400;
const AFTER_MAP_LATE_MS = 3000;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  center: { justifyContent: 'center' },
  body: { paddingHorizontal: Spacing.gutter, paddingTop: TabHeadTop, paddingBottom: TabScrollEnd, gap: Spacing.stack },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44, marginTop: Spacing.headDrop, marginBottom: -Spacing.headDrop },
  iconBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  // .icon-btn.has-dot::after: 안 읽은 알림이 있으면 분홍 점
  bellDot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 4.5, backgroundColor: Colors.rosePink, borderWidth: 2, borderColor: Colors.white },
});
