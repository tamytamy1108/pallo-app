/**
 * OS 알림을 눌러 앱을 열었을 때 → 그 알림의 화면으로 (예: PRO'S NOTE 알림 → 그 노트).
 * - 앱이 뒤에 있었으면: onPushOpened 가 알려줘요.
 * - 앱이 꺼져 있었으면: 앱을 켤 때 getInitialPush 가 그 푸시를 한 번 돌려줘요.
 * 앱을 보고 있을 때 온 푸시는 OS 알림이 안 떠서 여기와 무관해요 (위 배너 · api/use-foreground-push.tsx).
 *
 * 갈 화면은 push-to-banner.ts hrefOfOpenedPush (배너와 같은 규칙 · 갈 곳이 없으면 알림함).
 * 꺼져 있다 열리면 로그인 복원 · 화면 준비가 아직일 수 있어서, 갈 곳을 기억해 뒀다가 (app) 화면을 열 수 있게 되면(ready) 가요.
 * 로그아웃 상태 · 가입 중이면 기억만 해 두고, 가입을 끝내 홈에 들어오면 가요.
 *
 * Firebase 가 안 붙은 빌드 · 웹에선 아무것도 안 해요 (lib/push 의 pushEnabled).
 */
import { useRootNavigationState, type Href } from 'expo-router';
import { router } from '@/lib/router';
import { useEffect } from 'react';

import { getInitialPush, onPushOpened, pushEnabled, type PushMessage } from '@/lib/push';
import { createStore } from '@/lib/store';

import { refreshForPush } from './push-refresh';
import { hrefOfOpenedPush } from './push-to-banner';
import { queryKeys } from './queries';
import { queryClient } from './query-client';

/** 누른 알림이 데려갈 화면 — 화면을 열 수 있을 때까지 기다려요 */
const pendingStore = createStore<Href | null>(null);

/** 앱을 켠 뒤 '꺼져 있다 알림으로 열렸나' 를 이미 물었는지 — 로그아웃 → 로그인으로 다시 붙어도 같은 알림으로 또 가지 않게 */
let initialAsked = false;

const remember = (message: PushMessage) => {
  // 승인 · 반려 등 서버에서 바뀐 것 — 갈 화면이 받아 둔 옛 값을 보이지 않게 미리 무효화해요 (api/push-refresh)
  refreshForPush(message.data?.type);
  pendingStore.set(hrefOfOpenedPush(message));
};

/** 테스트용 — 앱을 새로 켠 것처럼 */
export function resetPushOpenForTest() {
  initialAsked = false;
  pendingStore.set(null);
}

/** ready = 지금 (app) 화면을 열 수 있어요 (로그인 · 가입 끝) */
export function usePushOpen(ready: boolean) {
  const navReady = !!useRootNavigationState()?.key;
  const pending = pendingStore.useStore();

  useEffect(() => {
    if (!pushEnabled) return;
    if (!initialAsked) {
      initialAsked = true;
      getInitialPush()
        .then((message) => message && remember(message))
        .catch((e: unknown) => console.warn('[push] 연 알림 받기 실패', e));
    }
    return onPushOpened(remember);
  }, []);

  useEffect(() => {
    if (!ready || !navReady || !pending) return;
    pendingStore.set(null);
    // 알림을 보고 들어왔으니 홈 종 배지(안 읽은 알림 수)도 바로 다시 세요
    void queryClient.invalidateQueries({ queryKey: queryKeys.unreadNotifications });
    router.push(pending);
  }, [ready, navReady, pending]);
}

export function PushOpenNavigator({ ready }: { ready: boolean }) {
  usePushOpen(ready);
  return null;
}
