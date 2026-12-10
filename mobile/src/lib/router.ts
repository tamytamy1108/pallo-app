/**
 * 화면 이동 — expo-router 의 전역 router 대신 이걸 써요 (Sentry 2026-12-10 치명 오류 · OnePlus 8 Pro 안드로이드 11).
 *
 * expo-router 의 전역 router 는 내비게이션 뿌리(NavigationContainer)가 붙을 때 채워지고 치워질 때 비워져요.
 * 안드로이드에서 화면(Activity)이 새로 만들어지면(카카오톡 로그인에 갔다 돌아올 때 등) 새 뿌리가 붙은 뒤에 옛 뿌리가 치워지면서
 * 전역 router 를 비워 버려요 → 그 뒤로 누르는 버튼마다 "The imperative router is unavailable before the first render has finished." 로 앱이 꺼졌어요.
 * 그럴 때는 지금 살아 있는 뿌리의 router(useRouter — 루트 레이아웃이 useLiveRouter 로 알려 줘요)로 대신 보내요.
 */
import * as ExpoRouter from 'expo-router';
import { useEffect } from 'react';

type Router = typeof ExpoRouter.router;

/** 지금 살아 있는 뿌리의 router (뿌리 안 화면 묶음에 붙어 있어 비워지지 않아요) */
let live: Router | null = null;

/** 루트 레이아웃에서 한 번 불러요: 지금 뿌리의 router 를 알려 둬요 */
export function useLiveRouter() {
  const r = ExpoRouter.useRouter();
  useEffect(() => {
    live = r;
    return () => {
      if (live === r) live = null;
    };
  }, [r]);
}

const isUnbound = (e: unknown) => e instanceof Error && e.message.includes('imperative router is unavailable');

/** expo-router 의 router 와 같아요 — 전역 router 가 비었을 때만 살아 있는 뿌리로 보내요 */
export const router: Router = new Proxy({} as Router, {
  get(_, key) {
    const global = ExpoRouter.router as Record<PropertyKey, unknown>;
    const v = global[key];
    if (typeof v !== 'function') return v;
    return (...args: unknown[]) => {
      try {
        return (v as (...a: unknown[]) => unknown).apply(global, args);
      } catch (e) {
        const alt = live ? (live as Record<PropertyKey, unknown>)[key] : undefined;
        if (!isUnbound(e) || typeof alt !== 'function') throw e;
        return (alt as (...a: unknown[]) => unknown).apply(live, args);
      }
    };
  },
});
