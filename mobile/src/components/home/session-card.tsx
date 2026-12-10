import { Image } from 'expo-image';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { router } from '@/lib/router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, { css, cubicBezier, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { TodayCourse } from '@/api/home';
import type { MeFirstStudy } from '@/api/me';
import { useBranchProgress } from '@/api/use-branch-progress';
import { useFirstStudy } from '@/api/use-first-study';
import { useDeferral } from '@/api/use-pass';
import { useAttendBusy, useTodayCourses } from '@/api/use-today-courses';
import { memberGate } from '@/components/common/trial-guide';
import { FitText } from '@/components/ui/fit-text';
import { Pressable } from '@/components/ui/pressable';
import { TextLink } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';
import { kf, SPRING, useLoop, useStill } from '@/lib/motion';
import { createStore } from '@/lib/store';
import { finishHomeMoment, useLinkEvents } from '@/state/link-events';
import { isMember } from '@/state/access';
import { useMe } from '@/state/me';
import { updateOnboarding } from '@/state/onboarding';

import { canRsvp, countOf, courseName, firstStudyAction, heroOf, todayCourse, upcomingOf, useClock, type Hero } from './attendance';
import { useHomeSheetOpen } from './home-sheet';
import { ARROW_PATH, CHECK_PATH, LineIcon, QR_PATH } from './icons';
import { UnlockStage } from './link-unlock';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

export const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 클래퍼보드 줄무늬 팔 (프로토타입 .hero-arm: repeating-linear-gradient(-55deg, ink 0 22px, cream 22px 44px)).
 * 체험 · 둘러보기 카드도 같이 써요 (home-card).
 * SVG 로 그리면 아이폰에서 줄이 뭉개지고 오른쪽 끝이 잘려서, 기울인 막대(View · skewX)를 나란히 놓아요.
 * 테두리 안쪽 폭(onLayout 은 안쪽 칸에서 재요)만큼만 채워요.
 */
const ARM_H = 32;
const STRIPE = 22;
// -55deg 줄무늬: 줄은 세로에서 35° 기울고, 가로로 재면 한 줄 폭이 STRIPE / sin55°
const SIN55 = Math.sin((55 * Math.PI) / 180);
const BAR_W = STRIPE / SIN55;
const PERIOD = BAR_W * 2;
export function ClapperArm() {
  const [w, setW] = useState(0);
  const n = w ? Math.ceil((w + ARM_H) / PERIOD) + 2 : 0;
  return (
    // 아래 카드와 같은 폭 · 같은 검은 그림자 (오른쪽 4) — 슬레이트 끝에 그림자가 없던 것 (사용자 2026-12-04)
    <View style={styles.armBox}>
      <View style={styles.armShadow} />
      <View style={styles.arm}>
        <View style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {Array.from({ length: n }, (_, i) => (
            <View key={i} style={[styles.armBar, { left: (i - 1) * PERIOD }]} />
          ))}
        </View>
      </View>
    </View>
  );
}

/**
 * 오늘 스터디 카드 (프로토타입 홈의 클래퍼보드 hero).
 * 위 칸: 스터디 시각 · 시작까지 · 날짜 / 아래 분홍 칸: ACTION! · 출석체크 하기 · 캐릭터.
 */
/**
 * 카드 제목 · 보라 팔로 포즈: 홈에 들어올 때마다 차례로 바뀌어요 (프로토타입 STAGE_LINES · 기본 → 기울이기 → 점프).
 * 앱을 다시 켜도 다음 차례부터 — 마지막 차례를 기기에 남겨요 (프로토타입 `pallo-stage-line`)
 */
const STAGE_LINES = ['Take the stage.', 'Your stage is ready.', 'The stage is yours.'];
const stageTurn = createStore(-1, { persist: { key: 'stage-line' } });

/** 회원 · 연동 대기 · 연동 안 됨일 때 홈 출석 카드. 체험 · 둘러보기는 home-card 가 골라요 */
/** onMove: 출석한 뒤 '자리 이동' (다른 테이블 QR) — 홈이 처리해요 */
export function SessionCard({ onOpen, onMove }: { onOpen: (mode: 'rsvp' | 'checkin') => void; onMove?: (course: TodayCourse) => void }) {
  const member = useMe(isMember);
  const branch = useMe((m) => m.branch);
  // 비회원이 기다리는 것: 연동 대기 · 확인 안 한 반려 (서버 요약 GET /me/branch-summary)
  const { pending, rejected } = useBranchProgress();
  // 방금 연동됐으면: 잠긴 카드가 풀리며 원래 카드로 뒤집혀요 (한 번만 · link-unlock)
  const moment = useLinkEvents((s) => s.homeMoment);
  // 연기로 쉬는 중이면 출석 · 사전 출석이 서버에서 막혀요 — 버튼 대신 쉬는 중 카드 (GET /me/pass DEFERRED)
  const deferral = useDeferral(member).data ?? null;
  // 아직 한 번도 출석하지 않았으면 첫 스터디 카드 (서버 /me firstStudy · 프로도 같아요). 출석하면 /me 를 다시 받아 원래 카드로 바뀌어요
  const first = useFirstStudy();
  return (
    <UnlockStage play={member && moment} branch={branch} front={<PendingCard />} onDone={finishHomeMoment}>
      {member ? deferral ? <DeferredCard returnShort={deferral.returnShort} /> : first ? <FirstStudyCard first={first} onOpen={onOpen} /> : <StudyCard onOpen={onOpen} onMove={onMove} /> : pending ? <PendingCard branch={pending.branchName} /> : rejected ? <PendingCard rejected branch={rejected.branchName} branchCode={rejected.branchCode} /> : <StudyCard onOpen={onOpen} onMove={onMove} />}
    </UnlockStage>
  );
}

/**
 * 지점 연동 확인 중일 때 (09-onboarding · A 잠긴 출석 카드): 같은 클래퍼보드를 라벤더로 잠가요.
 * 칸: 스터디 미정 · 연동 확인 중 · DATE / STANDBY · Almost on stage. · 한 줄 안내 · 점선으로 꺼 둔 버튼.
 * 연동되면(서버 /me 가 회원 등급을 주면) 원래 카드로 돌아와요.
 * rejected: 지점이 반려했을 때 — 같은 잠긴 카드에 '반려됨' · [다시 신청하기](→ 연동 요청) · [사유 확인하기 ›](→ 알림)만 열어 둬요.
 */
function PendingCard({ rejected = false, branch: requested, branchCode }: { rejected?: boolean; branch?: string; branchCode?: string }) {
  const myBranch = useMe((m) => m.branch);
  // 요청한 지점 (서버 요약) — 풀리는 순간의 앞면처럼 지점을 모를 땐 내 지점
  const branch = requested ?? myBranch;
  const now = useClock();
  const heroRoom = useHeroRoom();
  if (rejected) return <RejectedCard branch={branch} branchCode={branchCode ?? branch} now={now} />;
  const off = '연동되면 출석이 열려요';
  return (
    <View style={styles.wrap}>
      <ClapperArm />
      <View style={styles.shadowBox}>
        <View style={styles.shadow} />
        <View style={StyleSheet.flatten([styles.body, styles.bodyWait])}>
          <View style={styles.fields}>
            <Field label="스터디" value="미정" big color="#A79F8F" />
            <View style={StyleSheet.flatten([styles.field, styles.fieldDivider, { flex: 1 }])}>
              <PText style={styles.fieldLabel} color={Colors.inkSub}>
                연동
              </PText>
              <View style={styles.waitRow}>
                <PulseDot size={9} />
                <PText style={styles.fieldValue} color={Colors.purple}>
                  승인 대기
                </PText>
              </View>
            </View>
            <Field label="DATE" value={`${now.getMonth() + 1}.${pad(now.getDate())}`} divider narrow />
          </View>
          <View style={StyleSheet.flatten([styles.main, styles.mainWait])} onLayout={heroRoom.onMain}>
            <HeroChar pose="tilt" room={heroRoom.room} />
            <View style={styles.live}>
              <PulseDot size={10} square />
              <PText style={styles.liveText}>STANDBY</PText>
            </View>
            <PText variant="title" style={styles.heroTitle}>
              Almost on stage.
            </PText>
            <PText style={styles.waitSub}>{branch}이 회원 정보를 확인하고 있어요.</PText>
            <View style={StyleSheet.flatten([styles.actions, styles.actionsWait])} onLayout={heroRoom.onActions}>
              {/* 꺼 둔 버튼: 누르면 '출석하려면 지점 연동이 끝나야 해요' 토스트 (trial-guide memberGate) */}
              <Pressable onPress={() => memberGate('출석하려면')} sound={false} accessibilityRole="button" accessibilityLabel={off} accessibilityState={{ disabled: true }}>
                <View style={StyleSheet.flatten([styles.btn, styles.btnOff])}>
                  <View style={StyleSheet.flatten([styles.qr, styles.qrOff])}>
                    <LineIcon d={QR_PATH} size={16} width={2.2} color={Colors.white} />
                  </View>
                  <PText style={styles.btnTextOff} color={Colors.inkSub}>
                    {off}
                  </PText>
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * 반려됨 (rejected): 권한은 비회원과 같아요. 출석은 잠긴 채, 다시 신청하는 길만 홈에 남겨요.
 * 반려 사유는 카드에 쓰지 않고 알림에서 봐요 (알림 → 연동 안 됨 화면의 '지점에서 남긴 말').
 */
function RejectedCard({ branch, branchCode, now }: { branch: string; branchCode: string; now: Date }) {
  const heroRoom = useHeroRoom();
  const again = () => {
    sfx('tap');
    // 연동 요청 화면이 보내면 서버 요약에 대기 한 건 → 카드가 '승인 대기'로 바뀌어요 (useCreateLinkRequest)
    updateOnboarding({ path: 'member', branch, branchCode });
    router.push('/onboarding/link');
  };
  const notis = () => {
    sfx('tap');
    router.push('/notifications');
  };
  return (
    <View style={styles.wrap}>
      <ClapperArm />
      <View style={styles.shadowBox}>
        <View style={styles.shadow} />
        <View style={StyleSheet.flatten([styles.body, styles.bodyWait])}>
          <View style={styles.fields}>
            <Field label="스터디" value="미정" big color="#A79F8F" />
            <View style={StyleSheet.flatten([styles.field, styles.fieldDivider, { flex: 1 }])}>
              <PText style={styles.fieldLabel} color={Colors.inkSub}>
                연동
              </PText>
              <View style={styles.waitRow}>
                <View style={styles.failDot} />
                <PText style={styles.fieldValue} color={FAIL_INK}>
                  반려됨
                </PText>
              </View>
            </View>
            <Field label="DATE" value={`${now.getMonth() + 1}.${pad(now.getDate())}`} divider narrow />
          </View>
          <View style={StyleSheet.flatten([styles.main, styles.mainWait])} onLayout={heroRoom.onMain}>
            <HeroChar pose="standard" room={heroRoom.room} />
            <View style={styles.live}>
              <View style={StyleSheet.flatten([styles.liveDot, styles.failLive])} />
              <PText style={styles.liveText}>RETAKE</PText>
            </View>
            <PText variant="title" style={styles.heroTitle}>
              One more take.
            </PText>
            <PText style={styles.waitSub}>
              {branch} 연동이 반려됐어요.{' '}
              {/* 사유 확인하기 → 알림 (반려 알림을 누르면 지점에서 남긴 말) */}
              <PText style={styles.moreInline} color={Colors.inkSub} onPress={notis} accessibilityRole="link" accessibilityLabel="반려 사유 확인하기 · 알림">
                {/* 줄이 바뀌어도 '사유 확인하기 ›'는 한 덩어리로 (붙은 칸) */}
                {'사유\u00A0확인하기\u00A0›'}
              </PText>
            </PText>
            <View style={StyleSheet.flatten([styles.actions, styles.actionsWait])} onLayout={heroRoom.onActions}>
              <Pressable onPress={again} accessibilityRole="button" accessibilityLabel="연동 반려됨 · 다시 신청하기">
                {({ pressed }) => (
                  <View style={StyleSheet.flatten([styles.btn, styles.btnAgain, pressed && styles.btnAgainPressed])}>
                    <View style={StyleSheet.flatten([styles.qr, styles.qrAgain])}>
                      <LineIcon d={RETRY_PATH} size={16} width={2.4} color={Colors.white} />
                    </View>
                    <PText style={styles.btnTextOff}>다시 신청하기</PText>
                    <LineIcon d={ARROW_PATH} size={17} width={2.4} />
                  </View>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * 연기로 쉬는 중 (멤버십 DEFERRED): 연동 대기와 같은 라벤더 잠긴 카드.
 * 칸: 스터디 쉬어요(달) · 복귀 날짜 · DATE / ON BREAK · Intermission. · 한 줄 안내 · 점선으로 꺼 둔 버튼 (누르면 토스트).
 * 복귀일에 서버가 다시 이용 중으로 바꾸면 원래 출석 카드로 돌아와요.
 */
function DeferredCard({ returnShort }: { returnShort: string | null }) {
  const now = useClock();
  const heroRoom = useHeroRoom();
  const off = '복귀하면 출석이 열려요';
  return (
    <View style={styles.wrap}>
      <ClapperArm />
      <View style={styles.shadowBox}>
        <View style={styles.shadow} />
        <View style={StyleSheet.flatten([styles.body, styles.bodyWait])}>
          <View style={styles.fields}>
            {/* 값을 비우면 Field 가 노란 달 + '쉬어요' 를 그려요 */}
            <Field label="스터디" value="" big />
            <Field label="복귀" value={returnShort ?? '-'} big divider />
            <Field label="DATE" value={`${now.getMonth() + 1}.${pad(now.getDate())}`} divider narrow />
          </View>
          <View style={StyleSheet.flatten([styles.main, styles.mainWait])} onLayout={heroRoom.onMain}>
            <HeroChar pose="standard" room={heroRoom.room} />
            <View style={styles.live}>
              <View style={StyleSheet.flatten([styles.liveDot, styles.restLive])} />
              <PText style={styles.liveText}>ON BREAK</PText>
            </View>
            <PText variant="title" style={styles.heroTitle}>
              Intermission.
            </PText>
            <PText style={styles.waitSub}>연기로 쉬는 중이에요.</PText>
            <View style={StyleSheet.flatten([styles.actions, styles.actionsWait])} onLayout={heroRoom.onActions}>
              <Pressable onPress={() => showToast('연기 중엔 출석할 수 없어요')} sound={false} accessibilityRole="button" accessibilityLabel={off} accessibilityState={{ disabled: true }}>
                <View style={StyleSheet.flatten([styles.btn, styles.btnOff])}>
                  <View style={StyleSheet.flatten([styles.qr, styles.qrOff])}>
                    <LineIcon d={QR_PATH} size={16} width={2.2} color={Colors.white} />
                  </View>
                  <PText style={styles.btnTextOff} color={Colors.inkSub}>
                    {off}
                  </PText>
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * 시안 A — 등록했지만 아직 한 번도 출석하지 않은 사람(프로 포함)의 홈 출석 카드. 원래 분홍 무대 그대로 D-N 으로 첫날을 기다리게 해요.
 * 문구: 배지 COMING SOON · 제목은 날마다 같은 'Your debut is coming.' (사용자 2026-12-09) · 포즈만 기본 → 기울이기(D-3~2) → 점프(D-1).
 * 버튼 자리는 누를 수 없는 흰 알약 '12.16 수 첫 출석'. 첫날(D-DAY)도 이 카드 그대로 — 회차가 열리면 QR 출석 버튼이 켜져요(ACTION!).
 * 출석하면 /me 를 다시 받아 firstStudy 가 없어지고 원래 출석 카드로 바뀌어요. 값 계산은 attendance upcomingOf · firstStudyAction
 */
export function UpcomingCard({
  name,
  first,
  time = '',
  courseId = '',
  courses = NO_COURSES,
  onOpen,
}: {
  name: string;
  /** 첫 스터디 시작 일시 (또는 날짜) */
  first: string;
  /** 시작 'HH:mm' — 첫날 아직 안 열렸을 때 'HH:mm부터 첫 출석' */
  time?: string;
  /** 첫 스터디 수업 — 첫날 오늘 스터디에서 이 수업을 찾아 열렸으면 QR 출석 버튼을 켜요 */
  courseId?: string;
  courses?: readonly TodayCourse[];
  onOpen?: (mode: 'rsvp' | 'checkin') => void;
}) {
  const now = useClock();
  const heroRoom = useHeroRoom();
  const { dday, short, pose } = upcomingOf(first, now);
  const { action, badge, live } = firstStudyAction({ courseId, scheduledAt: first, time }, courses, now);
  const { checkingIn } = useAttendBusy();
  const fields = (
    <View style={styles.fields}>
      <StudyField name={name} />
      <Field label="첫 스터디" value={dday} big divider />
      <Field label="첫날" value={short} divider flex={0.62} />
    </View>
  );
  return (
    <View style={styles.wrap}>
      <ClapperArm />
      <View style={styles.shadowBox}>
        <View style={styles.shadow} />
        <View style={styles.body}>
          {fields}
          <View style={styles.main} onLayout={heroRoom.onMain}>
            <StageLight />
            <HeroChar pose={pose} room={heroRoom.room} />
            <View style={styles.live}>
              {live === 'idle' ? <View style={StyleSheet.flatten([styles.liveDot, styles.comingLive])} /> : <LiveDot live={live} />}
              <PText style={styles.liveText}>{badge}</PText>
            </View>
            <SwapTitle text="Your debut is coming." />
            {checkingIn ? (
              <WaitPill label="출석하는 중…" onLayout={heroRoom.onActions} />
            ) : action.kind === 'go' && onOpen ? (
              <HeroActions hero={GO_HERO} course={null} onOpen={onOpen} onLayout={heroRoom.onActions} />
            ) : (
              <WaitPill label={action.kind === 'wait' ? action.label : `${short} 첫 출석`} onLayout={heroRoom.onActions} />
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

const NO_COURSES: readonly TodayCourse[] = [];
const GO_HERO: Hero = { kind: 'action', badge: 'ACTION!', live: 'on', started: false };

/** 홈의 첫 스터디 카드 — 서버 /me firstStudy + 오늘 스터디(첫날 회차가 열렸는지). 이름은 오늘 스터디 카드와 같은 규칙(courseName) */
function FirstStudyCard({ first, onOpen }: { first: MeFirstStudy; onOpen: (mode: 'rsvp' | 'checkin') => void }) {
  const focused = useIsFocused();
  const { courses } = useTodayCourses({ live: focused });
  return <UpcomingCard name={courseName(first)} first={first.scheduledAt} time={first.time} courseId={first.courseId} courses={courses} onOpen={onOpen} />;
}

/** 못 찾음 표시 글자색 (로즈 핑크를 진하게 — 라벤더 위에서 읽히게) */
const FAIL_INK = '#A8485F';
const RETRY_PATH = 'M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4';

/** 보라 점: 둘레로 보라 빛이 퍼져요 (기다리는 중 표시 · plP 1.4초) */
const pulseRing = css.keyframes({
  '0%': { opacity: 0.45, transform: [{ scale: 1 }] },
  '100%': { opacity: 0, transform: [{ scale: 2.6 }] },
});
function PulseDot({ size, square }: { size: number; square?: boolean }) {
  const still = useStill();
  const shape = { width: size, height: size, borderRadius: square ? 5 : size / 2 };
  return (
    <View>
      {!still && (
        <Animated.View
          style={[styles.pulse, shape, { opacity: 0, animationName: pulseRing, animationDuration: '1.4s', animationIterationCount: 'infinite', animationTimingFunction: 'ease-out' }]}
        />
      )}
      <View style={[styles.pulseDot, shape]} />
    </View>
  );
}

function StudyCard({ onOpen, onMove }: { onOpen: (mode: 'rsvp' | 'checkin') => void; onMove?: (course: TodayCourse) => void }) {
  const [stage, setStage] = useState(0);
  const heroRoom = useHeroRoom();
  useFocusEffect(
    useCallback(() => {
      stageTurn.set((n) => (n + 1) % STAGE_LINES.length);
      setStage(stageTurn.get());
    }, []),
  );
  const now = useClock();
  // 오늘 내 수업 (서버 GET /me/courses/today) — 회차가 열리고 닫히는 건 서버가 알려 줘요 (화면에 돌아오거나 당겨서 새로고침).
  // 홈이 보이는 동안 수업 끝 시각이 되면 한 번 서버에 물어요 — 끝났으면 카드가 '수업 종료'로 바뀌어요 (주기적으로 다시 받진 않아요)
  const focused = useIsFocused();
  const { courses, date, isPending, isError, refetch } = useTodayCourses({ live: focused });
  const course = todayCourse(courses);
  const hero = heroOf(course, courses, now);
  // 오늘 수업을 받기 전엔 '스터디 쉬는 날'로 그리지 않아요 — 앱을 켤 때마다 수업 있는 날도 잠깐(느린 망에선 몇 초) 쉬는 날로 보였어요.
  // 칸 크기는 그대로 두고 글만 비워요 (받으면 바로 채워져요). 못 받았을 때도(받아 둔 값 없음) 쉬는 날 대신 같은 모양 + 다시 시도
  const failed = isError && !date;
  const waiting = isPending || failed;
  const count = waiting ? WAITING_COUNT : countOf(course, now);
  // QR 출석 · 자리 이동을 보내는 동안 버튼 자리에 진행 중 글 (스캐너가 닫힌 뒤 응답까지 아무것도 안 보였어요)
  const { checkingIn, moving } = useAttendBusy();
  // 출석하고 스터디가 시작되면 · 수업이 끝나면 제목이 바뀌어요 (포즈는 그대로)
  const title = hero.kind === 'ended' ? "That's a wrap." : hero.kind === 'onair' ? "You're on stage." : STAGE_LINES[stage];
  // 출석한 수업이 열려 있으면 '자리 이동' (다른 테이블 QR) — 출석 완료 버튼이 3초 뒤 자리 이동 버튼으로 바뀌어요
  const move = onMove && course?.sessionId && course.checkedIn && course.status === 'OPEN' ? () => onMove(course) : undefined;

  return (
    <View style={styles.wrap}>
      <ClapperArm />
      <View style={styles.shadowBox}>
        <View style={styles.shadow} />
        <View style={styles.body}>
          <View style={styles.fields}>
            <StudyField name={count.name} />
            <Field label={count.label} value={count.value} big={count.big} divider />
            <Field label="DATE" value={`${now.getMonth() + 1}.${pad(now.getDate())}`} divider flex={0.62} />
          </View>
          <View style={styles.main} onLayout={heroRoom.onMain}>
            <StageLight />
            <HeroChar pose={POSES[stage]} room={heroRoom.room} />
            <View style={styles.live}>
              <LiveDot live={hero.live} />
              <PText style={styles.liveText}>{hero.badge}</PText>
            </View>
            <SwapTitle text={title} />
            {failed ? (
              <ActionsRetry onRetry={() => void refetch()} />
            ) : waiting ? (
              <ActionsWaiting />
            ) : checkingIn ? (
              <WaitPill label="출석하는 중…" onLayout={heroRoom.onActions} />
            ) : moving ? (
              <WaitPill label="옮기는 중…" onLayout={heroRoom.onActions} />
            ) : (
              <HeroActions hero={hero} course={course} onOpen={onOpen} onMove={move} onLayout={heroRoom.onActions} />
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

/** 오늘 수업을 받는 동안 위 칸 — 빈 글 (NBSP: 줄 높이는 그대로) */
const WAITING_COUNT = { name: '\u00A0', label: '시작까지', value: '\u00A0', big: true };

/** 오늘 수업을 받는 동안 버튼 자리 — 버튼만큼 비워 둬요 (받은 뒤 버튼이 생기며 카드가 늘지 않게) */
function ActionsWaiting() {
  const sz = useBtnScale();
  return <View style={StyleSheet.flatten([styles.actions, { height: sz?.btn.height ?? styles.btn.height }])} />;
}

/** 오늘 수업을 못 받았을 때 버튼 자리 — 같은 높이에 '다시 시도' 링크만 */
function ActionsRetry({ onRetry }: { onRetry: () => void }) {
  const sz = useBtnScale();
  return (
    <View style={StyleSheet.flatten([styles.actions, styles.retry, { height: sz?.btn.height ?? styles.btn.height }])}>
      <TextLink label="다시 시도" onPress={onRetry} />
    </View>
  );
}

/**
 * 예시 화면용 출석 카드 (멤버 가이드 예시 원본 components/tutorial/member-guide-mocks) — 위 StudyCard 와 같은 그림 · 같은 부품으로 그리고 값만 정해 줘요.
 * '출석체크 하기'(ACTION!) 순간을 보여 줘요. 누를 수 없어요 (부르는 쪽에서 pointerEvents 를 꺼요).
 */
export function SampleStudyCard({ name, left, date }: { name: string; left: string; date: string }) {
  const heroRoom = useHeroRoom();
  const hero: Hero = { kind: 'action', badge: 'ACTION!', live: 'on', started: false };
  return (
    <View style={styles.wrap}>
      <ClapperArm />
      <View style={styles.shadowBox}>
        <View style={styles.shadow} />
        <View style={styles.body}>
          <View style={styles.fields}>
            <StudyField name={name} />
            <Field label="시작까지" value={left} big divider />
            <Field label="DATE" value={date} divider flex={0.62} />
          </View>
          <View style={styles.main} onLayout={heroRoom.onMain}>
            <StageLight />
            <HeroChar pose="standard" room={heroRoom.room} />
            <View style={styles.live}>
              <LiveDot live={hero.live} />
              <PText style={styles.liveText}>{hero.badge}</PText>
            </View>
            <SwapTitle text="Your stage is ready." />
            <HeroActions hero={hero} course={null} onOpen={() => undefined} onLayout={heroRoom.onActions} />
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * 분홍 무대 바탕 A '스포트라이트' (사용자 선택 2026-12-04): 오른쪽 위에서 내려오는 크림빛 조명 줄기 + 팔로 발밑 빛 웅덩이 + 가장자리 살짝 어둡게.
 * 칸 크기를 재서 그 크기로 그려요 — 폭이 좁아져도 줄기 · 웅덩이가 팔로(오른쪽)를 따라 비율대로 줄어요. 글자 · 버튼 뒤에 깔려요.
 */
function StageLight() {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const { w, h } = box;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        const l = e.nativeEvent.layout;
        if (Math.abs(l.width - w) > 0.5 || Math.abs(l.height - h) > 0.5) setBox({ w: l.width, h: l.height });
      }}>
      {w > 0 && h > 0 ? (
        <Svg width={w} height={h}>
          <Defs>
            <RadialGradient id="stage-edge" cx="0.5" cy="0.42" rx="0.72" ry="0.8">
              <Stop offset="0.55" stopColor="#9E4560" stopOpacity="0" />
              <Stop offset="1" stopColor="#9E4560" stopOpacity="0.32" />
            </RadialGradient>
            <LinearGradient id="stage-beam" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFF6E2" stopOpacity="0.5" />
              <Stop offset="1" stopColor="#FFF6E2" stopOpacity="0.08" />
            </LinearGradient>
            <RadialGradient id="stage-pool" cx="0.5" cy="0.5" rx="0.5" ry="0.5">
              <Stop offset="0" stopColor="#FFF6E2" stopOpacity="0.6" />
              <Stop offset="1" stopColor="#FFF6E2" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#stage-edge)" />
          {/* 조명 줄기: 위는 좁게 · 아래로 갈수록 넓게 (팔로가 선 오른쪽 아래로) */}
          <Path d={`M${w * 0.66} 0 L${w * 0.86} 0 L${w * 1.04} ${h} L${w * 0.5} ${h} Z`} fill="url(#stage-beam)" />
          <Ellipse cx={w * 0.77} cy={h - 8} rx={Math.min(w * 0.24, 110)} ry={16} fill="url(#stage-pool)" />
        </Svg>
      ) : null}
    </View>
  );
}

/** 상태마다 버튼 (프로토타입 #heroActions: .hero-btn · .go · [disabled] · .done · .hero-link) */
export function HeroActions({
  hero,
  course,
  onOpen,
  onMove,
  onLayout,
}: {
  hero: Hero;
  course: TodayCourse | null;
  onOpen: (mode: 'rsvp' | 'checkin') => void;
  /** 출석한 수업이 열려 있으면 — 출석 완료 버튼이 3초 뒤 '자리 이동'으로 바뀌어요 */
  onMove?: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  const sz = useBtnScale();
  if (hero.kind === 'onair' || hero.kind === 'entered') {
    const label = hero.kind === 'onair' ? '출석 완료 · 무대 위' : '출석 완료!';
    return <AttendedPill done={label} sessionId={course?.sessionId ?? null} onMove={onMove} onLayout={onLayout} />;
  }
  // 전산에서 끝낸 수업: 출석했으면 출석 완료 (자리 이동 없음) · 안 했으면 출석 마감
  if (hero.kind === 'ended') {
    if (course?.checkedIn) return <AttendedPill done="출석 완료" sessionId={course.sessionId} onLayout={onLayout} />;
    return <WaitPill label="오늘 출석 마감" onLayout={onLayout} />;
  }
  // 오늘 수업이 없어요 (내가 참여 · 담당하는 오늘 수업 없음)
  if (!course && hero.kind !== 'action') return <WaitPill label="스터디 쉬는 날" onLayout={onLayout} />;
  // 리더로 담당하는 수업(사전 출석 없이 열리면 출석)은 눌리지 않는 안내만
  if (course && hero.kind === 'ready' && !canRsvp(course)) return <WaitPill label={`${course.time}부터 출석`} onLayout={onLayout} />;
  if (hero.kind === 'rsvp' && course) {
    // 사전 출석했으면 '사전 출석 완료' (출석 완료처럼 체크) — 따로 [변경] 없이 이 알약을 누르면 사전 출석 시트(변경 · 취소)가 열려요
    // (2026-12-09 사용자: 변경 말고 사전 출석 완료를 누르면 변경 등 할 수 있게)
    const rsvpDone = '사전 출석 완료';
    return (
      <View style={styles.actions} onLayout={onLayout}>
        <Pressable onPress={() => onOpen('rsvp')} accessibilityRole="button" accessibilityLabel={`${rsvpDone} · 변경하기`}>
          {({ pressed }) => (
            <View style={StyleSheet.flatten([styles.btn, sz?.btn, styles.btnWhite, pressed && styles.btnPressed])}>
              <QrBadge d={CHECK_PATH} />
              <PText style={StyleSheet.flatten([styles.btnText, sz?.text])}>{rsvpDone}</PText>
            </View>
          )}
        </Pressable>
      </View>
    );
  }
  const go = hero.kind === 'action';
  const label = go ? '출석체크 하기' : '사전 출석체크';
  return (
    <View style={styles.actions} onLayout={onLayout}>
      <Pressable onPress={() => onOpen(go ? 'checkin' : 'rsvp')} accessibilityRole="button" accessibilityLabel={label}>
        {({ pressed }) => (
          <View style={StyleSheet.flatten([styles.btn, sz?.btn, pressed && styles.btnPressed])}>
            {go && <Shine />}
            <QrBadge d={QR_PATH} />
            <PText style={StyleSheet.flatten([styles.btnText, sz?.text, styles.btnTextMid])}>{label}</PText>
            <LineIcon d={ARROW_PATH} size={sz?.icon ?? 20} width={2.4} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

/** 눌리지 않는 안내 버튼 (QR 출석 시간 전 · 오늘 수업 없음) */
/**
 * 좁은 화면(폭 375 미만 · 아이폰 SE · mini)에서는 버튼을 통째로 조금 작게 (최소 82%) — 높이 · 아이콘 · 글자 · 여백을 같은 비율로 줄여요.
 * 버튼 폭은 글자 길이만큼이라 글자가 잘리거나 '…'로 끊기지 않아요 (사용자 요청 2026-12-04 · 문구 끊김은 싫어요).
 */
function useBtnScale() {
  const { width } = useWindowDimensions();
  const k = width >= 375 ? 1 : Math.max(0.82, (width - 32) / 343);
  return useMemo(() => {
    if (k === 1) return null;
    const r = (n: number) => Math.round(n * k * 2) / 2;
    return {
      btn: { height: r(52), paddingLeft: r(6), paddingRight: r(18), gap: r(10), borderRadius: r(28) },
      qr: { width: r(40), height: r(40), borderRadius: r(20) },
      icon: r(20),
      text: { fontSize: r(16), lineHeight: r(22) },
    };
  }, [k]);
}

function WaitPill({ label, onLayout }: { label: string; onLayout?: (e: LayoutChangeEvent) => void }) {
  const sz = useBtnScale();
  return (
    <View style={styles.actions} onLayout={onLayout}>
      <View style={StyleSheet.flatten([styles.btn, sz?.btn, styles.btnWhite, styles.btnFlat])} accessible accessibilityLabel={label} accessibilityState={{ disabled: true }}>
        <QrBadge d={QR_PATH} />
        <PText style={StyleSheet.flatten([styles.btnText, sz?.text])}>{label}</PText>
      </View>
    </View>
  );
}

/** 출석 완료가 '자리 이동'으로 바뀌기까지 */
const MOVE_AFTER_MS = 3000;
/** 이미 '자리 이동'으로 바뀐 회차 — 카드를 다시 그려도(앱을 켜 둔 동안) 출석 완료로 돌아가지 않아요 */
const movedSessions = createStore<readonly string[]>([]);
/** 바뀔 때 새 문구가 살짝 떠올라요 (움직임 줄이기면 바로 바뀌어요) */
const pillFadeIn = css.keyframes({ '0%': { opacity: 0 }, '100%': { opacity: 1 } });

/**
 * 출석한 뒤 흰 버튼: 처음엔 출석 완료, 3초 뒤부터는 쭉 '자리 이동' — 누르면 다른 테이블 QR (홈 SeatMove · 위 칸의 작은 '자리 이동 ›'을 옮겨 왔어요 · 사용자 2026-12-08).
 * onMove(출석한 수업이 열려 있음)가 없으면 출석 완료 그대로예요.
 * 홈 시트(출석 완료 등)가 떠 있거나 홈이 안 보이는 동안은 세지 않아요 — 시트를 닫고 출석 완료부터 봐요
 */
export function AttendedPill({ done, sessionId, onMove, onLayout }: { done: string; sessionId: string | null; onMove?: () => void; onLayout?: (e: LayoutChangeEvent) => void }) {
  const sz = useBtnScale();
  const focused = useIsFocused();
  const sheetOpen = useHomeSheetOpen();
  const reduced = useReducedMotion();
  const moved = movedSessions.useStore((ids) => !!sessionId && ids.includes(sessionId));
  // 이 카드에서 방금 바뀌었을 때만 떠올라요 (이미 바뀐 채로 다시 그리면 그대로)
  const [fresh, setFresh] = useState(false);
  const waiting = !!onMove && !!sessionId && !moved;
  useEffect(() => {
    if (!waiting || !focused || sheetOpen || !sessionId) return;
    const t = setTimeout(() => {
      setFresh(true);
      movedSessions.set((ids) => [...ids, sessionId]);
    }, MOVE_AFTER_MS);
    return () => clearTimeout(t);
  }, [waiting, focused, sheetOpen, sessionId]);
  const move = moved ? onMove : undefined;
  const label = move ? '자리 이동' : done;
  const content = (pressed: boolean) => (
    <View style={StyleSheet.flatten([styles.btn, sz?.btn, styles.btnWhite, pressed && styles.btnPressed])}>
      <Animated.View
        key={move ? 'move' : 'done'}
        style={[styles.btnRow, sz && { gap: sz.btn.gap }, fresh && move && !reduced && { animationName: pillFadeIn, animationDuration: '320ms', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}>
        <QrBadge d={move ? QR_PATH : CHECK_PATH} />
        <PText style={StyleSheet.flatten([styles.btnText, sz?.text, move && styles.btnTextMid])}>{label}</PText>
        {move && <LineIcon d={ARROW_PATH} size={sz?.icon ?? 20} width={2.4} />}
      </Animated.View>
    </View>
  );
  if (!move)
    return (
      <View style={styles.actions} onLayout={onLayout} accessible accessibilityLabel={label}>
        {content(false)}
      </View>
    );
  return (
    <View style={styles.actions} onLayout={onLayout}>
      <Pressable onPress={move} accessibilityRole="button" accessibilityLabel={label}>
        {({ pressed }) => content(pressed)}
      </Pressable>
    </View>
  );
}

/** 버튼 왼쪽 보라 동그라미 아이콘 (.qi) */
function QrBadge({ d }: { d: string }) {
  const sz = useBtnScale();
  return (
    <View style={StyleSheet.flatten([styles.qr, sz?.qr])}>
      <LineIcon d={d} size={sz?.icon ?? 20} width={2.2} color={Colors.white} />
    </View>
  );
}

/* ───────── 움직임 (프로토타입 .hero-*) ───────── */

/** 제목 문구가 바뀔 때마다 아래에서 톡 올라와요 (lineIn .55초) */
function SwapTitle({ text }: { text: string }) {
  const still = useStill();
  const p = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    p.set(0);
    p.set(withTiming(1, { duration: 550, easing: SPRING }));
  }, [text, still, p]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(p.get() * 1.4, 1), transform: [{ translateY: 8 * (1 - p.get()) }] }));
  return (
    <Animated.View style={style}>
      <PText variant="title" style={styles.heroTitle}>
        {text}
      </PText>
    </Animated.View>
  );
}

const SHINE_EASE = cubicBezier(0.45, 0, 0.25, 1);

/** ACTION! 빨간 점: 둘레로 빨간 빛이 퍼지며 사라져요 (liveDot 1.4초 ease-out · CSS 애니메이션) */
const liveRing = css.keyframes({
  '0%': { opacity: 0.7, transform: [{ scale: 1 }] },
  '70%, 100%': { opacity: 0, transform: [{ scale: 2.6 }] },
});
function LiveDot({ live }: { live: Hero['live'] }) {
  const still = useStill();
  // 대기: 흰 점 · 출석 가능 / 스터디 중: 빨간 점 + 퍼지는 빛 · 입장 완료: 잉크 점 (.hero-live · .on · .done)
  const fill = live === 'on' ? '#FF4D4D' : live === 'done' ? Colors.ink : Colors.white;
  return (
    <View>
      {live === 'on' && !still && (
        <Animated.View
          style={[styles.liveRing, { opacity: 0, animationName: liveRing, animationDuration: '1.4s', animationIterationCount: 'infinite', animationTimingFunction: 'ease-out' }]}
        />
      )}
      <View style={StyleSheet.flatten([styles.liveDot, { backgroundColor: fill }])} />
    </View>
  );
}

/** 출석 버튼 위로 흰 빛이 5초마다 스쳐 지나가요 (btnShine 5초 · 1초 뒤 시작 · CSS 애니메이션) */
function Shine() {
  const still = useStill();
  const [w, setW] = useState(0);
  const kf = useMemo(
    () =>
      css.keyframes({
        '0%, 40%': { transform: [{ translateX: -0.7 * w }, { skewX: '-18deg' }], animationTimingFunction: SHINE_EASE },
        '100%': { transform: [{ translateX: 1.35 * w }, { skewX: '-18deg' }] },
      }),
    [w],
  );
  return (
    <View style={styles.shineBox} pointerEvents="none" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && !still && (
        <Animated.View
          style={[
            styles.shine,
            { width: w * 0.46, transform: [{ translateX: -0.7 * w }, { skewX: '-18deg' }] },
            { animationName: kf, animationDuration: '5s', animationDelay: '1s', animationIterationCount: 'infinite', animationTimingFunction: 'linear' },
          ]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#fff" stopOpacity={0} />
                <Stop offset="0.3" stopColor="#FFEC8C" stopOpacity={0.22} />
                <Stop offset="0.5" stopColor="#fff" stopOpacity={0.9} />
                <Stop offset="0.7" stopColor="#FFEC8C" stopOpacity={0.22} />
                <Stop offset="1" stopColor="#fff" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#shine)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

/** cornerBreathe 3초: 숨 쉬듯 살짝 눌렸다 펴져요 (아래 기준) */
const breathe = css.keyframes({
  '0%, 100%': { transform: [{ scaleX: 1 }, { scaleY: 1 }] },
  '50%': { transform: [{ scaleX: 1.03 }, { scaleY: 0.97 }] },
});

export type Pose = 'standard' | 'tilt' | 'jump';
const POSES: Pose[] = ['standard', 'tilt', 'jump'];
/** 포즈마다 이미지 · 크기 · 자리 · 눈 위치 [가운데 x, y, 가로 반지름, 세로 반지름, 기울기°] (원본 픽셀 — 그림의 검은 테 안쪽 흰자에 맞춰 잰 값 · 테 쪽으로 1.5 더) */
// 카드 안쪽에 다 들어오게 — 캐릭터가 카드 검은 테에 닿거나 잘리지 않게 그림 끝이 테 안쪽에서 3pt 넘게 떨어져요
const POSE = {
  standard: { src: require('@/assets/characters/c-purple-standard-3d.png'), W: 480, H: 335, width: 132, right: 8, bottom: 0, eyes: [[166.5, 68.7, 25.2, 44.9, -0.5], [245.3, 67.0, 25.2, 44.9, -0.6]] },
  tilt: { src: require('@/assets/characters/c-purple-tilt-3d.png'), W: 480, H: 352, width: 116, right: 8, bottom: 0, eyes: [[174.6, 66.9, 25.3, 45.0, 11.5], [252.1, 81.7, 25.3, 44.9, 11.7]] },
  jump: { src: require('@/assets/characters/c-purple-jump-3d.png'), W: 480, H: 484, width: 92, right: 10, bottom: -4, eyes: [[173.2, 66.4, 24.7, 44.4, 9.6], [251.0, 78.6, 25.3, 44.7, 9.8]] },
} as const;

/** 보라 팔로: 숨 쉬듯 살짝 눌렸다 펴지고(cornerBreathe 3초), 3초마다 눈을 깜빡여요 (avBlink) */
/**
 * 카드 안 버튼 줄의 오른쪽 끝을 재요: 캐릭터가 버튼 검은 테에 겹치지 않게, 좁은 폰에서는 캐릭터를 그만큼 줄여요.
 * 본문 칸에 onMain, 버튼 줄(왼쪽 정렬 · 내용 폭)에 onActions 를 달고 room 을 HeroChar 에 넘겨요.
 */
export function useHeroRoom() {
  const [mainW, setMainW] = useState(0);
  const [btnR, setBtnR] = useState(0);
  const onMain = useCallback((e: LayoutChangeEvent) => setMainW(e.nativeEvent.layout.width), []);
  const onActions = useCallback((e: LayoutChangeEvent) => {
    const l = e.nativeEvent.layout;
    setBtnR(l.x + l.width);
  }, []);
  return { room: mainW && btnR ? mainW - btnR : undefined, onMain, onActions };
}

/** 그림 왼쪽 투명 여백(7px)을 뺀 몫 · 버튼과 띄울 거리 · 가장 작은 폭 */
const VIS_L = 473 / 480;
const ROOM_GAP = 6;
const MIN_CHAR_W = 72;

export function HeroChar({ pose, room }: { pose: Pose; room?: number }) {
  const p = POSE[pose];
  const width = room == null ? p.width : Math.max(MIN_CHAR_W, Math.min(p.width, (room - p.right - ROOM_GAP) / VIS_L));
  const h = (width * p.H) / p.W;
  const still = useStill();
  const body = still ? {} : { animationName: breathe, animationDuration: '3s', animationIterationCount: 'infinite' as const, animationTimingFunction: 'ease-in-out' as const };
  const [delay] = useState(() => Math.round(Math.random() * 3000));
  const blink = useLoop(3000, { delay });
  const ry0 = p.eyes[0][3];
  const ry1 = p.eyes[1][3];
  const lid0 = useAnimatedProps(() => ({ height: (ry0 * 2 + 4) * kf(blink.get(), [0, 90, 93, 95, 100], [0, 0, 1, 1, 0]) }));
  const lid1 = useAnimatedProps(() => ({ height: (ry1 * 2 + 4) * kf(blink.get(), [0, 90, 93, 95, 100], [0, 0, 1, 1, 0]) }));
  const lids = [lid0, lid1];
  return (
    <Animated.View style={[styles.char, { width, height: h, right: p.right, bottom: p.bottom, transformOrigin: 'center bottom' }, body]} pointerEvents="none">
      <Image source={p.src} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityIgnoresInvertColors />
      <Svg width={width} height={h} viewBox={`0 0 ${p.W} ${p.H}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`lid-${pose}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#8B73E3" />
            <Stop offset="0.7" stopColor="#6C4FD6" />
            <Stop offset="1" stopColor="#5B40C0" />
          </LinearGradient>
          {p.eyes.map(([x, y, rx, ry], i) => (
            <ClipPath key={i} id={`eye-${pose}-${i}`}>
              <Ellipse cx={x} cy={y} rx={rx} ry={ry} />
            </ClipPath>
          ))}
        </Defs>
        {p.eyes.map(([x, y, rx, ry, a], i) => (
          <G key={i} transform={`rotate(${a} ${x} ${y})`} clipPath={`url(#eye-${pose}-${i})`}>
            <AnimatedRect x={x - rx - 2} y={y - ry - 2} width={rx * 2 + 4} fill={`url(#lid-${pose})`} animatedProps={lids[i]} />
          </G>
        ))}
      </Svg>
    </Animated.View>
  );
}

/**
 * 위 첫 칸: 오늘 스터디 이름 (영어 월수 8시) · 더보기 → 내 스터디(내 팀 전체).
 * 출석한 뒤 '자리 이동'은 여기 대신 아래 출석 완료 버튼이 맡아요 (잘 안 보였어요 · 사용자 2026-12-08)
 */
function StudyField({ name }: { name: string }) {
  return (
    <View style={StyleSheet.flatten([styles.field, styles.studyField])}>
      <View style={styles.studyHead}>
        <PText style={styles.fieldLabel} color={Colors.inkSub}>
          스터디
        </PText>
        <Pressable
          onPress={() => {
            sfx('tap');
            router.push('/me/study');
          }}
          accessibilityRole="link"
          accessibilityLabel="내 팀 더보기"
          hitSlop={10}>
          {({ pressed }) => (
            <PText style={StyleSheet.flatten([styles.fieldLabel, pressed && styles.morePressed])} color={Colors.inkSub}>
              더보기 ›
            </PText>
          )}
        </Pressable>
      </View>
      {/* 좁은 화면에서도 '…'로 끊지 않고 글자를 줄여요 (2026-12-04) */}
      <FitText style={styles.studyName} min={0.6}>
        {name}
      </FitText>
    </View>
  );
}

/** 쉬는 날 달 — 초승달 (노랑이 보일 만큼만 두껍게) */
const FULL_MOON_PATH = 'M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a8.8 8.8 0 0 0 11 11z';

export function Field({ label, value, big, divider, narrow, flex, color }: { label: string; value: string; big?: boolean; divider?: boolean; narrow?: boolean; flex?: number; color?: string }) {
  return (
    <View style={StyleSheet.flatten([styles.field, divider && styles.fieldDivider, { flex: flex ?? (narrow ? 0.8 : 1) }])}>
      <PText style={styles.fieldLabel} color={Colors.inkSub}>
        {label}
      </PText>
      {value ? (
        // 칸보다 길면 줄바꿈 대신 글자를 줄여요 (+10:57 처럼 긴 숫자)
        <FitText style={big ? styles.fieldBig : styles.fieldValue} color={color}>
          {value}
        </FitText>
      ) : (
        // 값이 없으면 (쉬는 날 시작까지) 시간 대신 노란 달 (검은 테두리) · 쉬어요
        <View style={styles.fieldRest}>
          <Svg width={big ? 19 : 17} height={big ? 19 : 17} viewBox="0 0 24 24">
            <Path d={FULL_MOON_PATH} fill={Colors.yellow} stroke={Colors.ink} strokeWidth={1.8} strokeLinejoin="round" />
          </Svg>
          <PText style={big ? styles.fieldRestTBig : styles.fieldRestT}>쉬어요</PText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // 위 칸(공지 줄)과의 간격은 홈 칸 사이(14)만 — 따로 위 4 를 더하지 않아요 (간격 점검 2026-12-07)
  wrap: { paddingTop: 35 },
  // 팔 자리: 아래 카드(shadowBox · 오른쪽 4 비움)와 같은 폭
  armBox: { position: 'absolute', left: 0, right: 4, top: 0, height: ARM_H },
  // 오른쪽 끝에만 보여요 — 아래로는 내리지 않아 팔과 카드 사이 크림 틈은 그대로
  armShadow: { position: 'absolute', top: 4, left: 4, right: -4, bottom: 0, backgroundColor: Colors.ink, borderTopLeftRadius: 10, borderTopRightRadius: 10, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  arm: { height: ARM_H, borderWidth: 2.5, borderColor: Colors.ink, borderTopLeftRadius: 10, borderTopRightRadius: 10, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, overflow: 'hidden', backgroundColor: Colors.cream },
  armBar: { position: 'absolute', top: -4, height: ARM_H + 8, width: BAR_W, backgroundColor: Colors.ink, transform: [{ skewX: '-35deg' }] },
  shadowBox: { marginRight: 4, marginBottom: 4 },
  shadow: { position: 'absolute', top: 4, left: 4, right: -4, bottom: -4, backgroundColor: Colors.ink, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  body: { borderWidth: 2.5, borderColor: Colors.ink, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden', backgroundColor: Colors.rosePink },
  fields: { flexDirection: 'row', backgroundColor: Colors.cream, borderBottomWidth: 2, borderColor: Colors.ink },
  field: { minWidth: 0, paddingTop: 9, paddingBottom: 10, paddingHorizontal: 12 },
  fieldDivider: { borderLeftWidth: 2, borderColor: Colors.ink },
  studyField: { flex: 1.2 },
  studyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  morePressed: { opacity: 0.5 },
  studyName: { marginTop: 4, fontFamily: Font.body900, fontSize: 15.5, lineHeight: 26, letterSpacing: -0.4 },
  fieldLabel: { fontFamily: Font.display, fontSize: 9.5, lineHeight: 12, letterSpacing: 1.5 },
  fieldBig: { marginTop: 2, fontFamily: Font.display, fontSize: 25, lineHeight: 30, letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  fieldValue: { marginTop: 2, fontFamily: Font.body900, fontSize: 15, lineHeight: 30 },
  fieldRest: { marginTop: 4, height: 26, flexDirection: 'row', alignItems: 'center', gap: 5 },
  // 옆 칸 '스터디 쉬는 날'(studyName)과 같은 크기
  fieldRestTBig: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 22, letterSpacing: -0.4, color: Colors.ink },
  fieldRestT: { fontFamily: Font.body900, fontSize: 15, lineHeight: 20, color: Colors.ink },
  main: { paddingTop: 14, paddingHorizontal: 14, paddingBottom: 16, minHeight: 150 },
  char: { position: 'absolute' },
  liveRing: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF4D4D' },
  shineBox: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 28, overflow: 'hidden' },
  shine: { position: 'absolute', top: -2, bottom: -2, left: 0 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: Colors.ink, backgroundColor: '#FF4D4D' },
  liveText: { fontFamily: Font.display, fontSize: 13, lineHeight: 16, letterSpacing: 1.5 },
  heroTitle: { marginTop: 6, fontSize: 22, lineHeight: 25, letterSpacing: -0.8 },
  /** 내용 폭만큼 (오른쪽 끝을 재서 캐릭터 자리를 정해요) */
  actions: { alignSelf: 'flex-start', marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  btn: { height: 52, paddingLeft: 6, paddingRight: 18, borderRadius: 28, borderWidth: 2.5, borderColor: Colors.ink, backgroundColor: Colors.cream, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 6 },
  btnPressed: { transform: [{ translateY: 4 }], borderBottomWidth: 2.5 },
  // 입장 완료 · 출석 전(잠김): 흰 바탕 (.hero-btn.done · [disabled] 는 그림자도 없이)
  btnWhite: { backgroundColor: Colors.white },
  // 다시 시도 링크 — 버튼 자리 높이 그대로 세로 가운데
  retry: { alignItems: 'center' },
  btnFlat: { borderBottomWidth: 2.5 },
  qr: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.purple, alignItems: 'center', justifyContent: 'center' },
  // 출석 버튼 글씨는 포스터 글꼴(Black Han Sans) — 카드의 굵은 숫자 · 검은 선과 결을 맞춰요 (2026-11-30 사용자 선택)
  // Black Han Sans 한글은 글자 칸 안에서 1pt 남짓 위에 그려져요 (받침 아래 · 줄 간격 메트릭) → 1 내려 버튼 가운데에 (사용자 2026-12-04 · '글자가 조금 위로')
  btnText: { fontFamily: Font.nameKo, fontSize: 16, lineHeight: 22, transform: [{ translateY: 1 }] },
  // 화살표가 있는 버튼: 왼쪽(여백 6 + 아이콘 40 + 간격 10)과 오른쪽(간격 10 + 화살표 20 + 여백 18) 폭을 맞춰 문구를 버튼 가운데에 둬요
  btnTextMid: { marginRight: 8 },
  // 출석 완료 ↔ 자리 이동 (AttendedPill): 아이콘 · 글자 · 화살표를 한 줄로 묶어 같이 바꿔요 (간격은 btn 과 같게)
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // 연동 확인 중 (PendingCard): 라벤더 · 조금 낮게 · 점선 버튼
  bodyWait: { backgroundColor: Colors.lavender },
  mainWait: { paddingTop: 10, paddingBottom: 12, minHeight: 0 },
  waitRow: { marginTop: 2, flexDirection: 'row', alignItems: 'center', gap: 7 },
  waitSub: { marginTop: 3, maxWidth: 230, fontFamily: Font.body700, fontSize: 13, lineHeight: 19 },
  actionsWait: { marginTop: 8 },
  btnOff: { height: 40, paddingLeft: 5, paddingRight: 16, gap: 8, borderBottomWidth: 2.5, borderStyle: 'dashed', backgroundColor: Colors.white },
  qrOff: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#CFC6B2' },
  btnTextOff: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  // 반려됨 (RejectedCard): 분홍 점 · 누를 수 있는 '다시 신청하기' (그림자 있음) · 안내 끝 '사유 확인하기 ›'
  failDot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: Colors.rosePink, borderWidth: 1.5, borderColor: Colors.ink },
  failLive: { backgroundColor: Colors.rosePink },
  // 시안 · 첫 스터디 전: 노란 점 (곧 켜질 무대 불)
  comingLive: { backgroundColor: Colors.yellow },
  // 연기 중: 꺼진 무대 불 (흰 점)
  restLive: { backgroundColor: Colors.white },
  btnAgain: { height: 42, paddingLeft: 5, paddingRight: 14, gap: 8, borderBottomWidth: 5, backgroundColor: Colors.white },
  btnAgainPressed: { transform: [{ translateY: 3 }], borderBottomWidth: 2.5 },
  moreInline: { fontFamily: Font.body900 },
  qrAgain: { width: 30, height: 30, borderRadius: 15, backgroundColor: Colors.rosePink },
  pulse: { position: 'absolute', backgroundColor: Colors.purple },
  pulseDot: { backgroundColor: Colors.purple },
});

/** 같은 클래퍼보드 틀을 쓰는 다른 카드용 (home-card: 체험 · 둘러보기) */
export const clapperStyles = styles;
