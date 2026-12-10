/**
 * 서버에 요청 보내는 공통 클라이언트 — 공용 `@academy/api-client` 의 `createHttpClient` 를 써요 (콘솔 앱 · 옛 모바일 앱과 같은 것).
 * 화면은 이걸 직접 부르지 않고 `api/*.ts` 의 함수(하나 = API 하나)를 불러요.
 * - 주소: apiConfig.baseUrl(오리진) + APP_API_PREFIX(`/app/api/v2`) + path. api/*.ts 의 path 에는 접두사를 쓰지 않아요
 * - 토큰이 있으면 `Authorization: Bearer …` 를 붙여요 (`tokenStorage` · api/token.ts)
 * - 401 이면 `POST /auth/refresh` 를 한 번만(동시에 여러 요청이 받아도 한 번) 보내 새 토큰으로 원 요청을 한 번 다시 보내요.
 *   `/auth/*` 경로와 403 은 갱신하지 않아요. 갱신까지 실패하면 토큰을 지워요 (onAuthFailure).
 * - 앱을 켜고 첫 요청 때 access 토큰이 이미 끝났으면(JWT exp) 401 을 기다리지 않고 갱신부터 해요 (hasAccessToken · 2026-12-09)
 * - 오류는 늘 공용 ApiError — code 는 서버 몸통 { error, message } 의 error, message 는 서버 message
 * 공용 `createAuthHttpClient` 대신 `createHttpClient` 를 직접 쓰는 이유: 로그아웃 알림이 `window` 이벤트라 폰에서 안 돌아서
 * onAuthFailure 를 이 앱이 정해요.
 * 응답 타입은 지금 손으로 적어요. 백엔드가 OpenAPI 문서를 주면 거기서 만든 타입으로 바꿔요 (B2).
 */
import { createHttpClient, type HttpClient } from '@academy/api-client';

import { apiConfig } from './config';
import { accessTokenFresh, tokenStorage, type Tokens } from './token';

/**
 * pallo-app API 네임스페이스 — v2. 옛 모바일 앱의 `/app/api/v1`(백엔드 `ApiPathPrefixConfig.APP_PREFIX`)과 따로 가요.
 * 백엔드에 v2 접두사가 생기면 그 값과 같아야 해요.
 * baseUrl 에는 오리진만 두고 접두사는 여기서 한 번만 붙여요 (콘솔 앱의 authHttpClient `basePrefix` 와 같은 방식).
 */
export const APP_API_PREFIX = '/app/api/v2';

/** 목록 나눠 받기 (B6: cursor 방식). nextCursor 가 null 이면 끝 */
export type Page<T> = { items: T[]; nextCursor: string | null };
export type PageParams = { cursor?: string | null; limit?: number };

/**
 * 서버 주소 확인 + 시간 초과. RN 의 fetch 는 스스로 끊지 않아서 timeoutMs 가 지나면 끊어요.
 * 화면이 떠나 끊는 signal(TanStack Query) 도 같이 따라요. 실패는 공용 클라이언트가 ApiError 로 바꿔요.
 */
/** 사진 올리기(FormData 본문) 한 번을 기다리는 최대 시간 */
export const UPLOAD_TIMEOUT_MS = 60_000;
/**
 * 서버가 오래 일하는 요청 — 꾸미기 저장(POST /me/avatar)은 서버가 아바타 그림을 겹쳐 그려 올린 뒤에야 답해요 (서버 한도 20초).
 * 15초에 앱이 먼저 끊어서 '저장하기가 안 돼요'였어요 (테스트 앱 2026-12-10). 서버 한도보다 길게 기다려요
 */
export const SLOW_TIMEOUT_MS = 30_000;
const isSlow = (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
  (init?.method ?? 'GET').toUpperCase() === 'POST' && /\/me\/avatar(\?|$)/.test(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

export const fetchWithTimeout: typeof fetch = (input, init) => {
  if (!apiConfig.baseUrl) return Promise.reject(new Error('서버 주소가 아직 없어요 (EXPO_PUBLIC_API_BASE_URL · app.json extra.api.baseUrls)'));
  const controller = new AbortController();
  const outer = init?.signal;
  const onAbort = () => controller.abort();
  if (outer?.aborted) controller.abort();
  else outer?.addEventListener('abort', onAbort);
  // 사진 올리기(FormData)는 폰 업로드가 느려서 15초를 넘기기 쉬워요 — 넘으면 끊겨 글쓰기 '올리기'가 실패했어요 (테스트 앱 2026-12-10)
  const limit =
    init?.body instanceof FormData ? Math.max(apiConfig.timeoutMs, UPLOAD_TIMEOUT_MS) : isSlow(input, init) ? Math.max(apiConfig.timeoutMs, SLOW_TIMEOUT_MS) : apiConfig.timeoutMs;
  const timer = setTimeout(() => controller.abort(), limit);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    outer?.removeEventListener('abort', onAbort);
  });
};

/** 보관 중인 refresh 토큰으로 두 토큰을 새로 받아요 (우리 백엔드 MobileAuthController `POST /auth/refresh`) */
async function refreshSession(client: HttpClient): Promise<string | null> {
  const refreshToken = tokenStorage.get()?.refreshToken;
  if (!refreshToken) return null;
  const res = await client.post<Tokens>('/auth/refresh', { refreshToken }, { skipAuthRetry: true });
  tokenStorage.set({ accessToken: res.accessToken, refreshToken: res.refreshToken });
  return res.accessToken;
}

export const http: HttpClient = createHttpClient({
  baseUrl: `${apiConfig.baseUrl}${APP_API_PREFIX}`,
  fetch: fetchWithTimeout,
  defaultHeaders: (): Record<string, string> => {
    const tokens = tokenStorage.get();
    return tokens ? { Authorization: `Bearer ${tokens.accessToken}` } : {};
  },
  // 끝난 access 토큰은 없는 것으로 알려요 → 앱을 켜고 첫 요청 전에 갱신부터 (401 로 한 번 거절되는 왕복을 줄여요 · api/token accessTokenFresh)
  hasAccessToken: () => {
    const tokens = tokenStorage.get();
    return tokens !== null && accessTokenFresh(tokens.accessToken);
  },
  refresh: refreshSession,
  // 갱신까지 실패 = 로그인이 풀림. 로그인 화면으로 보내기 · 캐시 비우기는 다음 단계(로그인 상태 한 곳 관리)에서
  onAuthFailure: () => tokenStorage.clear(),
});

/** 옛 앱 네임스페이스 `/app/api/v1` — 토큰 · 계정은 v2 와 같아요(백엔드 ApiPathPrefixConfig). */
export const APP_API_V1_PREFIX = '/app/api/v1';

/**
 * v2 에 아직 없는 길만 v1 로 불러요 (지금: 자리 이동 — 테이블 QR 조회 · PUT /study/sessions/{id}/check-in/seat).
 * 프론트만 바꿔서 되게 하려고 둔 것(2026-12-01) — v2 에 같은 길이 생기면 그쪽으로 옮기고 지워요.
 * 토큰 갱신은 v2 클라이언트로 해요 (같은 토큰).
 */
export const httpV1: HttpClient = createHttpClient({
  baseUrl: `${apiConfig.baseUrl}${APP_API_V1_PREFIX}`,
  fetch: fetchWithTimeout,
  defaultHeaders: (): Record<string, string> => {
    const tokens = tokenStorage.get();
    return tokens ? { Authorization: `Bearer ${tokens.accessToken}` } : {};
  },
  hasAccessToken: () => tokenStorage.get() !== null,
  refresh: () => refreshSession(http),
  onAuthFailure: () => tokenStorage.clear(),
});
