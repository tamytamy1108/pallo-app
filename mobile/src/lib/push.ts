/**
 * 앱 푸시 (Firebase Cloud Messaging) — 폰 (iOS · Android). 웹 미리보기는 push.web.ts (푸시 없음).
 *
 * 권한 요청 · FCM 토큰 받기 · 토큰 갱신 · 앱이 켜져 있을 때 / 꺼져 있을 때 받기. 서버 등록은 api/push-registration.ts 가 해요.
 *
 * 네이티브 모듈이라 Expo Go 에선 안 돼요 — 개발 빌드가 필요해요(이 앱은 카카오 등으로 이미 개발 빌드만 써요).
 * app.config.js 가 Firebase 설정 파일(google-services.json · GoogleService-Info.plist)이 있을 때만 플러그인을 붙이고
 * extra.push.enabled 를 켜요. 꺼져 있으면 아래 함수는 모두 아무것도 안 해요 (mock 개발 · 파일 없는 빌드).
 * 자동 테스트(jest)는 네이티브 모듈이 없어 __mocks__/@react-native-firebase/messaging.ts 대역을 써요.
 * iOS 는 실기기에서만 푸시를 받아요 (시뮬레이터 X). Firebase 콘솔에 APNs 키(.p8)를 올려야 해요.
 */
import Constants from 'expo-constants';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  AuthorizationStatus,
  getInitialNotification,
  getMessaging,
  getToken,
  hasPermission,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  setBackgroundMessageHandler,
  type RemoteMessage,
} from '@react-native-firebase/messaging';

export type PushMessage = RemoteMessage;

/** Firebase 가 붙은 빌드인지 (app.config.js 가 설정 파일이 있을 때 켜요) */
export const pushEnabled = (Constants.expoConfig?.extra as { push?: { enabled?: boolean } } | undefined)?.push?.enabled === true;

/**
 * 알림 권한을 물어봐요. 허용(iOS 임시 허용 포함)이면 true.
 * Android 13+ 는 POST_NOTIFICATIONS 를 따로 물어봐야 해요 (12 이하는 설치 때 자동 허용).
 */
export async function requestPushPermission(): Promise<boolean> {
  if (!pushEnabled) return false;
  if (Platform.OS === 'android') {
    if (Platform.Version < 33) return true;
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  const status = await requestPermission(getMessaging());
  return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;
}

/**
 * 지금 이 기기 알림 권한 — 묻지 않고 보기만 해요. Firebase 가 안 붙은 빌드면 null (켤 수 있는 게 없어요).
 * Android 는 켜짐 · 꺼짐만 알 수 있어요(아직 안 물어본 것도 'denied') — 그래서 다시 켜기는 askPushPermissionAgain 이 해 봐요.
 */
export type PushPermission = 'granted' | 'undetermined' | 'denied';

export async function getPushPermission(): Promise<PushPermission | null> {
  if (!pushEnabled) return null;
  const status = await hasPermission(getMessaging());
  if (status === AuthorizationStatus.NOT_DETERMINED) return 'undetermined';
  return status === AuthorizationStatus.DENIED ? 'denied' : 'granted';
}

/**
 * 설정 화면의 '알림 켜기' — OS 가 아직 물어볼 수 있으면 권한 창을 띄우고, 이미 막혀 있으면 'blocked'
 * (그땐 부르는 쪽이 설정 앱을 열어요). 'denied' 는 방금 창에서 또 거절한 것 — 설정 앱으로 끌고 가지 않아요.
 * - iOS: 한 번 거절하면 다시 못 물어봐요 → 'blocked'.
 * - Android 13+: 두 번 거절하면 OS 가 '다시 묻지 않음'으로 막아요 → 'blocked'.
 * - Android 12 이하: 권한 창이 없어요 — 앱 알림을 꺼 둔 거라 설정 앱에서만 켜요.
 */
export async function askPushPermissionAgain(): Promise<'granted' | 'denied' | 'blocked'> {
  if (!pushEnabled) return 'blocked';
  const now = await getPushPermission();
  if (now === 'granted') return 'granted';
  if (Platform.OS === 'android') {
    if (Platform.Version < 33) return 'blocked';
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (result === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
    return result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
  }
  if (now === 'denied') return 'blocked';
  return (await requestPushPermission()) ? 'granted' : 'denied';
}

/** 이 기기의 FCM 토큰 — 서버가 이 기기로 푸시를 보낼 때 쓰는 주소예요. 꺼져 있으면 null. */
export async function getPushToken(): Promise<string | null> {
  if (!pushEnabled) return null;
  return getToken(getMessaging());
}

/** 토큰이 바뀌면 알려줘요 (앱 재설치 · 데이터 삭제 등). 돌려준 함수로 그만 들어요. */
export function onPushTokenRefresh(listener: (token: string) => void): () => void {
  if (!pushEnabled) return () => {};
  return onTokenRefresh(getMessaging(), listener);
}

/**
 * 앱이 켜져 있을 때 온 푸시 — 이때는 OS 가 알림을 띄우지 않아요. 화면에서 직접 보여줄지 정해요.
 * 돌려준 함수로 그만 들어요.
 */
export function onForegroundPush(listener: (message: PushMessage) => void): () => void {
  if (!pushEnabled) return () => {};
  return onMessage(getMessaging(), listener);
}

/**
 * OS 알림을 눌러 앱이 앞으로 나왔을 때 (앱이 뒤에 있었을 때). 앱이 꺼져 있다 열린 건 getInitialPush 로 받아요.
 * 돌려준 함수로 그만 들어요.
 */
export function onPushOpened(listener: (message: PushMessage) => void): () => void {
  if (!pushEnabled) return () => {};
  return onNotificationOpenedApp(getMessaging(), listener);
}

/** 꺼져 있던 앱을 OS 알림을 눌러 열었으면 그 푸시, 아니면 null */
export async function getInitialPush(): Promise<PushMessage | null> {
  if (!pushEnabled) return null;
  return getInitialNotification(getMessaging());
}

/**
 * 앱이 뒤에 있거나 꺼져 있을 때 온 푸시 — 알림(notification) 푸시는 OS 가 띄우고, 여기선 data 만 처리해요.
 * 화면이 뜨기 전에 등록돼야 해서 앱 시작 파일(index.js → lib/push-background.ts)에서 불러요.
 */
export function registerBackgroundPushHandler() {
  if (!pushEnabled) return;
  setBackgroundMessageHandler(getMessaging(), async () => {
    // 아직 할 일 없음 — 배지 숫자 · 데이터 동기화가 생기면 여기서.
  });
}
