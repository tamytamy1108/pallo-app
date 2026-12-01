/**
 * 로그인돼 있는 동안 이 기기 푸시 토큰을 서버에 맞춰 둬요 — 로그인되면(가입 과정 중이어도) 알림 권한을 묻고 허용하면 등록,
 * 토큰이 바뀌면 다시 등록. 앱을 켤 때마다(로그인 상태가 복원될 때) 한 번씩 다시 보내요 — 서버는 같은 토큰이면 갱신만 해요.
 * 앱이 다시 앞으로 올 때도 권한이 있으면 등록해요 — 설정 앱에서 알림을 켜고 돌아온 경우 (묻지는 않아요).
 * ApiProvider 가 PushTokenSync 를 한 번 붙여요. 해제는 로그아웃(api/auth.ts)이 해요.
 *
 * Firebase 가 안 붙은 빌드(웹 미리보기 · 설정 파일 없는 빌드)에선 아무것도 안 해요 (lib/push.ts 의 pushEnabled).
 * 권한을 거절했으면 OS 가 다시 묻지 않아요(iOS 는 한 번만) — 설정 화면의 '알림 켜기'(usePushPermission)로 다시 켜요.
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { askPushPermissionAgain, getPushPermission, onPushTokenRefresh, pushEnabled, type PushPermission } from '@/lib/push';

import { registerIfAllowed, registerPushTokenQuietly, registerThisDevice } from './push-registration';
import { useSession } from './session';

export function usePushRegistration() {
  const signedIn = useSession().status === 'signedIn';
  useEffect(() => {
    if (!pushEnabled || !signedIn) return;
    void registerThisDevice();
    const offRefresh = onPushTokenRefresh((token) => void registerPushTokenQuietly(token));
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void registerIfAllowed();
    });
    return () => {
      offRefresh();
      sub.remove();
    };
  }, [signedIn]);
}

export function PushTokenSync() {
  usePushRegistration();
  return null;
}

/**
 * 설정 화면 — 이 기기 알림이 꺼져 있는지 · 다시 켜기.
 * off: 푸시가 되는 빌드인데 OS 알림 권한이 없을 때만 true (웹 미리보기 · 확인 전엔 false — 줄을 안 보여요).
 * turnOn: 물어볼 수 있으면 OS 권한 창 → 허용이면 바로 등록. 이미 막혀 있으면 설정 앱을 열어요 —
 *   돌아오면(앱이 앞으로 오면) 다시 확인하고, 켜져 있으면 PushTokenSync 가 등록해요.
 *   돌려주는 값: 'granted'(켰어요) · 'denied'(방금 또 거절) · 'blocked'(설정 앱으로 보냈어요).
 */
export function usePushPermission() {
  const [status, setStatus] = useState<PushPermission | null>(null);
  const refresh = useCallback(() => {
    getPushPermission()
      .then(setStatus)
      .catch((e) => console.warn('[push] 알림 권한 확인 실패', e));
  }, []);
  useEffect(() => {
    if (!pushEnabled) return;
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const turnOn = useCallback(async () => {
    const result = await askPushPermissionAgain();
    if (result === 'granted') await registerIfAllowed();
    else if (result === 'blocked') await Linking.openSettings();
    refresh();
    return result;
  }, [refresh]);

  return { off: pushEnabled && status !== null && status !== 'granted', turnOn };
}
