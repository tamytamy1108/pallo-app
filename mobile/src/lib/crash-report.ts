import * as Sentry from '@sentry/react-native';

import { sentryEnabled } from './sentry';

/**
 * 앱이 잡은 크래시(화면을 그리다 난 예외)를 남기는 한 곳 — ErrorBoundary(components/ui/crash-view) 는 이 함수만 불러요.
 * 콘솔(안드로이드 logcat · iOS 콘솔 · 브라우저 콘솔)에 남기고, Sentry 가 켜져 있으면(lib/sentry) 이벤트로 보내요.
 * 경계가 잡은 예외는 React 가 '처리됨'으로 봐서 Sentry 가 저절로 못 봐요 — 그래서 여기서 직접 보내요.
 *
 * 같은 예외 객체는 한 번만 남겨요 — 화면 경계가 다시 그려지거나 다시 시도에서 또 터져도 같은 객체면 중복이에요.
 * 보낸 이벤트 id 는 그 예외로 다시 찾을 수 있어요(crashEventIdOf) — 버그 보고에 실어서 직원이 그 크래시로 바로 가요.
 */
export type CrashLogContext = {
  /** screen: 한 화면만 죽음(다른 화면 · 탭은 살아 있음) · app: 앱 전체 틀이 죽음 */
  boundary: 'screen' | 'app';
  /** 죽은 화면 주소 (예: /me/support) — 앱 전체 틀이면 없을 수 있어요 */
  route?: string;
};

/** 예외 → Sentry 이벤트 id (Sentry 가 꺼져 있으면 null) */
const reported = new WeakMap<object, string | null>();

export function reportCrash(error: unknown, context: CrashLogContext): string | null {
  const key = error !== null && typeof error === 'object' ? error : null;
  if (key && reported.has(key)) return reported.get(key) ?? null;
  console.error(`[crash] ${context.boundary}${context.route ? ` ${context.route}` : ''}`, error);
  const eventId = sentryEnabled
    ? Sentry.captureException(error, {
        level: context.boundary === 'app' ? 'fatal' : 'error',
        tags: { boundary: context.boundary, route: context.route ?? '(none)' },
      })
    : null;
  if (key) reported.set(key, eventId);
  return eventId;
}

/** 이미 남긴 예외의 Sentry 이벤트 id — 안 남겼거나 Sentry 가 꺼져 있으면 null */
export function crashEventIdOf(error: unknown): string | null {
  return error !== null && typeof error === 'object' ? (reported.get(error) ?? null) : null;
}
