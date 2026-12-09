/**
 * 앱이 잡은 크래시(화면을 그리다 난 예외)를 남기는 한 곳.
 * 지금은 콘솔(안드로이드 logcat · iOS 콘솔 · 브라우저 콘솔)에만 남겨요. Sentry 를 붙이면 여기만 바꿔요 —
 * ErrorBoundary(components/ui/crash-view) 는 이 함수만 불러요.
 *
 * 같은 예외 객체는 한 번만 남겨요 — 화면 경계가 다시 그려지거나 다시 시도에서 또 터져도 같은 객체면 중복이에요.
 */
export type CrashContext = {
  /** screen: 한 화면만 죽음(다른 화면 · 탭은 살아 있음) · app: 앱 전체 틀이 죽음 */
  boundary: 'screen' | 'app';
  /** 죽은 화면 주소 (예: /me/support) — 앱 전체 틀이면 없을 수 있어요 */
  route?: string;
};

const reported = new WeakSet<object>();

export function reportCrash(error: unknown, context: CrashContext): void {
  if (error !== null && typeof error === 'object') {
    if (reported.has(error)) return;
    reported.add(error);
  }
  console.error(`[crash] ${context.boundary}${context.route ? ` ${context.route}` : ''}`, error);
}
