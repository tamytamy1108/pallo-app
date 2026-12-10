import * as Sentry from '@sentry/react-native';
import { setAudioModeAsync } from 'expo-audio';
import { preloadSceneHeroes } from '@/components/lesson/celebrate/kit';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router/js-stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { apiErrorMessage } from '@/api/errors';
import { ApiProvider } from '@/api/provider';
import { AvatarCatalogSync, preloadAvatarArtWhenQuiet } from '@/api/use-avatar-catalog';
import { ExpressionsSync } from '@/api/use-expression-sync';
import { LearnProgressSync } from '@/api/use-learn-progress-sync';
import { NotificationSettingsSync } from '@/api/use-notification-settings';
import { PreferencesSync } from '@/api/use-preferences';
import { MyAvatarSync } from '@/api/use-my-avatar';
import { ForegroundPushBanner } from '@/api/use-foreground-push';
import { PushOpenNavigator } from '@/api/use-push-open';
import { useSession } from '@/api/session';
import { useClientVersionCheck } from '@/api/use-client-version';
import { preloadMyAvatar } from '@/components/character/preload-art';
import { TrialGuideHost } from '@/components/common/trial-guide';
import { UpdateAvailablePrompt, UpdateRequiredScreen } from '@/components/common/update-gate';
import { TutorialHost } from '@/components/tutorial/tutorial-host';
import { DevNotch } from '@/components/dev-notch';
import { AppCrash, ScreenCrash } from '@/components/ui/crash-view';
import { StartCurtainHost } from '@/components/ui/start-burst';
import { ErrorState } from '@/components/ui/state-view';
import { TightTopInsets } from '@/components/ui/safe-area';
import { PushBannerHost } from '@/components/ui/push-banner';
import { ToastHost } from '@/components/ui/toast';
import { InfoPopups } from '@/components/popups/popup-host';
import { FontAssets } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { SCREEN, STACK_OPTIONS } from '@/lib/transitions';
import { preloadSfx } from '@/lib/feedback';
import { quietFor } from '@/lib/quiet';
import { useTapSoundZone } from '@/lib/sound-zone';
import { blockWebImageDrag } from '@/lib/web-no-image-drag';
import { blockWebInputZoom } from '@/lib/web-no-input-zoom';
import { initSentry } from '@/lib/sentry';
import { getMyAvatar } from '@/state/avatar';
import { useLiveRouter } from '@/lib/router';

// 크래시 수집(Sentry)은 맨 먼저 — 아래 준비 중에 나는 예외도 모이게 (DSN 이 없으면 꺼져 있어요 · lib/sentry)
initSentry();
SplashScreen.preventAutoHideAsync();
// 아이폰 무음 모드(옆 스위치)에서도 표현 듣기 · 효과음이 나와요 (게임 · 학습 앱처럼). 다른 앱 음악은 끊지 않아요
setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
// 웹: 사진을 마우스로 끌 때 브라우저 '사진 끌어다 놓기'가 사진 순서 바꾸기 · 위치 맞추기를 끊지 않게
blockWebImageDrag();
// 웹(아이폰): 작은 글자 입력 칸을 누를 때 화면이 저절로 확대돼 양옆 여백이 잘리지 않게
blockWebInputZoom();


/** 효과음 플레이어 만들기를 시작하기 전 화면을 안 만진 시간 */
const SFX_QUIET_MS = 800;

/** 바깥 틀(이 파일) 자체가 그리다 죽으면 — 화면 하나가 죽는 건 아래 Stack 의 unstable_screenErrorBoundary(ScreenCrash) 가 받아요 */
export const ErrorBoundary = AppCrash;

/**
 * 가장 바깥 틀: 글꼴과 로그인 상태가 정해진 뒤 화면을 보여 줘요.
 * 서버 데이터(TanStack Query) · 로그인 상태는 ApiProvider 가 감싸요 (src/api).
 */
function RootLayout() {
  return (
    <ApiProvider>
      <RootNavigator />
    </ApiProvider>
  );
}

// Sentry 가 누르기 · 화면 흔적(breadcrumb)을 크래시 이벤트에 붙여요 — 꺼져 있으면 그대로 그려요
export default Sentry.wrap(RootLayout);

/**
 * 로그인 상태(api/session.tsx)에 따라 열리는 화면 묶음 (그룹 폴더 — 주소에는 안 나와요).
 * - (auth)       로그인 전: 첫 화면 · 휴대폰 로그인. 로그인 없이 둘러보기는 없어요
 * - (onboarding) 로그인했지만 가입 과정을 안 끝냄
 * - (link)       로그인만 했으면: 지점 연동 요청 · 기다림 · 거절 (가입 중에도, 가입 뒤 홈에서도 열어요)
 * - (app)        가입까지 끝냄: 탭 · 나머지 화면 전부
 * 상태가 바뀌면(로그인 · 가입 끝 · 로그아웃 · 토큰 갱신 실패) 더는 열 수 없는 화면은 닫히고 열 수 있는 묶음으로 가요.
 * 새 화면은 알맞은 그룹 폴더에 파일만 만들면 그 그룹의 보호를 같이 받아요.
 */
function RootNavigator() {
  const session = useSession();
  // 전역 router 가 비어도(안드로이드 화면이 새로 만들어질 때) 화면 이동이 되게 지금 뿌리의 router 를 알려 둬요 (lib/router)
  useLiveRouter();
  // 버튼 '톡' 같은 누르는 소리는 라이브러리 · 학습 화면에서만 (lib/sound-zone)
  useTapSoundZone();
  const [loaded, fontError] = useFonts(FontAssets);
  // 내 캐릭터(프사) 그림을 스플래시 동안 읽어 둬요 — 첫 화면부터 조각조각 뜨지 않게 (최대 1.5초 · components/character/preload-art)
  const [artReady, setArtReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void preloadMyAvatar(getMyAvatar(), 1500).then(() => {
      if (alive) setArtReady(true);
      // 나머지 카탈로그 그림은 첫 화면 요청이 끝나고 화면을 안 만질 때 (api/use-avatar-catalog)
      preloadAvatarArtWhenQuiet();
      void preloadSceneHeroes();
    });
    return () => {
      alive = false;
    };
  }, []);
  // 앱 버전 확인 (GET /client-version, 판정은 서버) — 스플래시 동안 최대 2초 기다려요. 실패하면 막지 않아요 (api/use-client-version)
  const version = useClientVersionCheck();
  const ready = (loaded || !!fontError) && artReady && session.status !== 'restoring' && version.settled;

  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync();
    // 효과음 플레이어는 첫 화면이 뜬 뒤에 자주 쓰는 것부터 하나씩 만들어요 — 버튼을 처음 누를 때도 소리가 바로 나게.
    // 전엔 스플래시 동안 44개를 한꺼번에 만들어서 켜기가 늦었어요 (lib/feedback preloadSfx)
    // 화면을 만지는 중이면(안드로이드는 만들 때마다 잠깐 멈춰요) 손을 뗀 뒤에 시작해요 (components/tab-bar 라이브러리 미리 열기처럼)
    let t: ReturnType<typeof setTimeout>;
    const start = () => {
      const quiet = quietFor();
      if (quiet >= SFX_QUIET_MS) preloadSfx();
      else t = setTimeout(start, SFX_QUIET_MS - quiet + 30);
    };
    t = setTimeout(start, 600);
    return () => clearTimeout(t);
  }, [ready]);

  if (!ready) return null;

  // 업데이트해야 쓸 수 있는 버전이면 앱 대신 업데이트 화면만 (components/common/update-gate)
  if (version.check?.status === 'REQUIRED') {
    return (
      <GestureHandlerRootView style={styles.root}>
        <StatusBar style="dark" />
        <UpdateRequiredScreen check={version.check} />
      </GestureHandlerRootView>
    );
  }

  const signedIn = session.status === 'signedIn';
  const onboarding = signedIn && session.needsOnboarding;
  // 지금 상태의 들어가는 화면. 막힌 화면을 열려고 하거나 상태가 바뀌어 지금 화면이 막히면 여기로 가요
  // (그룹 이름(/(auth) 등)으로 보내면 그룹에 index 화면이 없어 '없는 화면'이 떠서, 화면 주소를 직접 줘요)
  const entry = session.status === 'signedOut' ? '/' : onboarding ? '/onboarding/terms' : '/home';

  return (
    <GestureHandlerRootView style={styles.root}>
      <DevNotch>
        <TightTopInsets>
        <StatusBar style="dark" />
        {session.status === 'error' ? (
          // 토큰은 있는데 /me 를 못 받음 (인터넷 · 서버). 로그아웃시키지 않고 다시 시도하게 해요
          <View style={styles.root}>
            <ErrorState message={apiErrorMessage(session.error)} onRetry={session.retry} />
          </View>
        ) : (
          // 화면을 그리다 예외가 나면 그 화면 자리에만 ScreenCrash 를 보여 줘요 — 안쪽 Stack · 탭의 화면까지 전부 (components/ui/crash-view)
          <Stack screenOptions={STACK_OPTIONS} unstable_screenErrorBoundary={ScreenCrash}>
            <Stack.Protected guard={session.status === 'signedOut'} redirectTo={entry}>
              <Stack.Screen name="(auth)" options={SCREEN.fade} />
            </Stack.Protected>
            <Stack.Protected guard={onboarding} redirectTo={entry}>
              <Stack.Screen name="(onboarding)" options={SCREEN.fade} />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && !onboarding} redirectTo={entry}>
              <Stack.Screen name="(app)" options={SCREEN.fade} />
            </Stack.Protected>
            <Stack.Protected guard={signedIn} redirectTo={entry}>
              <Stack.Screen name="(link)" />
            </Stack.Protected>
          </Stack>
        )}
        {/* 단계 팝업 [시작하기!] → 다음 화면이 들어오는 동안 덮는 노란 막 (ui/start-burst) */}
        <StartCurtainHost />
        {/* 어디서든 부르는 공통 창: 토스트 · 비회원 체험 안내 */}
        <TrialGuideHost />
        {/* 새 버전이 있으면(서버 판정 OPTIONAL) 켤 때 한 번 '새 버전이 나왔어요' — 로그인 전에도 */}
        <UpdateAvailablePrompt check={version.check} />
        <ToastHost />
        {/* 푸시 배너 (지점 연동 결과 · 앱이 켜져 있을 때 온 푸시): 어느 화면에 있어도 위에서 내려와요 */}
        <PushBannerHost />
        <ForegroundPushBanner />
        {/* 폰 알림을 눌러 앱을 열면 그 알림의 화면으로 (가입까지 끝났을 때 · 아니면 기다렸다가) */}
        <PushOpenNavigator ready={signedIn && !onboarding} />
        {/* 앱이 알아서 띄우는 알림 팝업(연동 반려 · 시즌 보상 · 새 배지 · 공지) — 팝업 엔진이 차례대로 하나씩, 탭 화면일 때만 (로그인 · 온보딩 뒤에만) */}
        {signedIn && !onboarding ? <InfoPopups /> : null}
        {/* 튜토리얼 (처음 사용 가이드 · 멤버 가이드) — 띄울 차례는 서버 /me 의 tutorials (components/tutorial) */}
        {signedIn && !onboarding ? <TutorialHost /> : null}
        {/* 팔로로 · 꾸미기 아이템 · 배경 목록과 그림을 서버 카탈로그로 맞춰요 (state/av-catalog) — 가입 중에도 (캐릭터 고르기 · 무대의 팔로로 그림) */}
        {signedIn ? <AvatarCatalogSync /> : null}
        {signedIn && !onboarding ? <MyAvatarSync /> : null}
        {/* 레슨 · 상황 · 리스닝 룸 저장 버튼(state/expressions)을 서버 내 표현함과 이어요 (실서버만) */}
        {signedIn && !onboarding ? <ExpressionsSync /> : null}
        {/* 끝낸 단계 · 멈춘 곳 · 오늘 목표 · 상자(state/progress · today-goal · chest)를 서버 학습 진도와 이어요 (실서버만) */}
        {signedIn && !onboarding ? <LearnProgressSync /> : null}
        {/* 앱 개인 설정('함께 가자' 쉬기 · 효과음 · 리스닝 룸)과 알림 설정을 서버에서 받아 가게에 넣어요 — 기기에 안 남겨요 (실서버만) */}
        {signedIn && !onboarding ? <PreferencesSync /> : null}
        {signedIn && !onboarding ? <NotificationSettingsSync /> : null}
        </TightTopInsets>
      </DevNotch>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: Colors.cream } });
