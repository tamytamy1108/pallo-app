import * as Sentry from '@sentry/react-native';

import { apiConfig } from '@/api/config';

/**
 * 크래시 수집(Sentry) 켜기 — DSN(EXPO_PUBLIC_SENTRY_DSN)이 있을 때만. 없으면 아무것도 보내지 않아요(로컬 · mock 개발 그대로).
 * 켜지면 화면 경계가 잡은 크래시(lib/crash-report)에 더해, 경계 밖 예외(누르기 처리 · 비동기 · 네이티브 크래시)도 저절로 모여요.
 *
 * - environment: 개발 빌드면 development, 아니면 붙은 서버(dev · staging · prod) — Sentry 화면에서 나눠 봐요
 * - 개인정보: sendDefaultPii 끔(IP · 화면 주소의 파라미터 X). 화면 녹화(replay) · 성능 추적은 쓰지 않아요
 * - 릴리스: SDK 가 앱 번들 id + 버전 + 빌드 번호로 정해요 — EAS 빌드가 올린 소스맵과 이 값으로 이어져요
 */
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

export const sentryEnabled = Boolean(dsn);

export function sentryEnvironment(dev: boolean, env: string): string {
  return dev ? 'development' : env;
}

export function initSentry(): void {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: sentryEnvironment(__DEV__, apiConfig.env),
    sendDefaultPii: false,
    tracesSampleRate: 0,
    initialScope: { tags: { mock: apiConfig.useMock ? '1' : '0' } },
  });
}
