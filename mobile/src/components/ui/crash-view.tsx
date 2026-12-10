import { usePathname, type ErrorBoundaryProps } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/api/session';
import { CRASH_ERROR_PARAM_MAX } from '@/api/support';
import { Button } from '@/components/ui/button';
import { Pressable } from '@/components/ui/pressable';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { crashEventIdOf, reportCrash } from '@/lib/crash-report';

import { PText } from './text';

/**
 * 화면을 그리다 예외가 나면 앱이 꺼지거나 흰 화면이 되는 대신 보여 주는 화면 (expo-router ErrorBoundary).
 * 뜨는 순간 크래시를 남겨요(lib/crash-report).
 *
 * - ScreenCrash: 화면 하나만 죽었을 때 — 루트 Stack 의 unstable_screenErrorBoundary 로 모든 화면에 걸려요.
 *   그 화면 자리만 바뀌고 탭 · 뒤 화면은 살아 있어요. 다시 시도 · 뒤로(없으면 홈) · 버그 보고.
 * - AppCrash: 앱 바깥 틀(app/_layout) 자체가 죽었을 때 — Provider 밖이라 세션 · 글꼴 · 라우터에 기대지 않아요. 다시 시도만.
 */
export function ScreenCrash({ error, retry }: ErrorBoundaryProps) {
  const pathname = usePathname();
  const session = useSession();
  useEffect(() => void reportCrash(error, { boundary: 'screen', route: pathname }), [error, pathname]);

  // 버그 보고 · 홈은 가입까지 끝난 사람만 열 수 있어요 (그 밖엔 막힌 화면이라 되돌아와요)
  const inApp = session.status === 'signedIn' && !session.needsOnboarding;
  const exit: CrashExit = router.canGoBack() ? 'back' : inApp ? 'home' : 'none';
  const canReport = inApp && pathname !== '/me/support';

  return (
    <CrashScreen
      exit={exit}
      onRetry={() => void retry()}
      onExit={exit === 'back' ? () => router.back() : () => router.replace('/home')}
      // 버그 보고에 죽은 화면 · 오류 · Sentry 이벤트 id 를 진단 정보로 실어요 (직원만 봐요 · api/support bugReportDiagnostics)
      onReport={canReport ? () => router.push({ pathname: '/me/support', params: crashReportParams(pathname, error) }) : undefined}
    />
  );
}

/** 크래시 화면 → 버그 보고 화면 주소 파라미터 (app/(app)/me/support · ?view=bug&from=&error=&event=). Sentry 가 꺼져 있으면 event 없음 */
export function crashReportParams(pathname: string, error: unknown): { view: 'bug'; from: string; error: string; event?: string } {
  const event = crashEventIdOf(error);
  return { view: 'bug', from: pathname, error: crashErrorParam(error), ...(event ? { event } : {}) };
}

/** 버그 보고로 넘기는 오류 한 줄 — 'TypeError: …' 모양, 주소에 실리니 짧게. 끝이 이모지 가운데면 한 글자 덜 잘라요(깨진 글자 X) */
export function crashErrorParam(error: unknown): string {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (text.length <= CRASH_ERROR_PARAM_MAX) return text;
  const last = text.charCodeAt(CRASH_ERROR_PARAM_MAX - 1);
  const highSurrogate = last >= 0xd800 && last <= 0xdbff;
  return text.slice(0, highSurrogate ? CRASH_ERROR_PARAM_MAX - 1 : CRASH_ERROR_PARAM_MAX);
}

/** 크래시 화면에서 나가는 길 — back: 뒤로 가기 · home: 홈으로 · none: 갈 곳 없음(로그인 전 · 가입 중이고 뒤 화면도 없음) */
export type CrashExit = 'back' | 'home' | 'none';

/**
 * 화면 하나가 죽었을 때의 생김새 — 판정(갈 곳 · 버그 보고 가능)은 ScreenCrash 가 하고 여기는 받은 대로 그려요 (스토리북도 이걸 그려요).
 * onReport 가 없으면 버그 보고 링크를 숨겨요.
 */
export function CrashScreen({ exit, onRetry, onExit, onReport }: { exit: CrashExit; onRetry: () => void; onExit?: () => void; onReport?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <PText variant="title" style={styles.title}>
        화면을 보여 주지 못했어요
      </PText>
      <PText variant="body" color={Colors.inkSub} style={styles.body}>
        {'잠깐 문제가 생겼어요. 다시 시도해 보고,\n계속 같으면 버그 보고로 알려 주세요.'}
      </PText>
      <View style={styles.actions}>
        <Button label="다시 시도" wide onPress={onRetry} />
        {exit !== 'none' ? <Button label={exit === 'back' ? '뒤로 가기' : '홈으로'} variant="secondary" wide onPress={onExit} /> : null}
      </View>
      {onReport ? (
        <Pressable accessibilityRole="button" hitSlop={10} style={styles.link} onPress={onReport}>
          <PText color={Colors.purple} style={styles.linkText}>
            버그 보고하기 ›
          </PText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function AppCrash({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => void reportCrash(error, { boundary: 'app' }), [error]);
  // 글꼴을 못 읽었을 수도 있어서 기본 글꼴(Text)로 그려요
  return (
    <View style={styles.screen}>
      <Text style={styles.plainTitle}>앱을 여는 중에 문제가 생겼어요</Text>
      <Text style={styles.plainBody}>다시 시도해 주세요. 계속 같으면 앱을 껐다 켜 주세요.</Text>
      <Pressable accessibilityRole="button" hitSlop={10} style={styles.plainButton} onPress={() => void retry()}>
        <Text style={styles.plainButtonText}>다시 시도</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, backgroundColor: Colors.cream },
  title: { textAlign: 'center' },
  body: { marginTop: 10, textAlign: 'center' },
  actions: { alignSelf: 'stretch', marginTop: 28, gap: 12 },
  link: { marginTop: 18, paddingVertical: 6, paddingHorizontal: 2 },
  linkText: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18 },
  plainTitle: { textAlign: 'center', fontSize: 18, lineHeight: 26, fontWeight: '800', color: Colors.ink },
  plainBody: { marginTop: 8, textAlign: 'center', fontSize: 14, lineHeight: 22, color: Colors.inkSub },
  plainButton: { marginTop: 24, paddingVertical: 14, paddingHorizontal: 32, borderRadius: 27, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.yellow },
  plainButtonText: { fontSize: 15, lineHeight: 21, fontWeight: '800', color: Colors.ink },
});
