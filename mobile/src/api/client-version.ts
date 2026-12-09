/**
 * 앱 버전 확인 API — 앱을 켤 때 이 기기 앱 버전이 업데이트를 받아야 하는지 서버에 물어요 (로그인 전에도 불러요).
 * 판정(최소 · 최신 버전 · 강제 업데이트)은 서버 몫이에요 — app-hub '클라이언트 버전'에서 정하고 백엔드 ClientVersionRequirement.statusOf 가 판정.
 * 스토어 주소도 서버 설정(SSM)에서 와요. 앱은 받은 status 대로 그리기만 해요.
 * 백엔드: MobileClientVersionV2Controller `GET /client-version?platform=&version=`.
 */
import { Platform } from 'react-native';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

/** REQUIRED: 업데이트해야 앱을 쓸 수 있어요 · OPTIONAL: 새 버전이 있어요(나중에 해도 돼요) · NONE: 최신이에요 */
export type ClientUpdateStatus = 'NONE' | 'OPTIONAL' | 'REQUIRED';

/** storeUrl: 이 플랫폼의 스토어 주소 — 서버에 아직 안 넣었으면 '' */
export type ClientVersionCheck = { status: ClientUpdateStatus; latestVersion: string | null; storeUrl: string };

export type ClientPlatform = 'android' | 'ios';

const MOCK_STORE_URL = 'https://play.google.com/store';

/**
 * 가짜 서버는 늘 최신(NONE). 웹 미리보기 주소에 `?mockUpdate=required|optional` 을 붙이면 그 상태로 답해요 (화면 확인용).
 * (앱 버전 확인은 폰에서만 해서, 웹에선 mockUpdate 를 붙여도 이 함수가 불리지 않아요 — 스토리북 Common/UpdateGate 로 봐요)
 */
function mockCheck(): ClientVersionCheck {
  const want = Platform.OS === 'web' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('mockUpdate') : null;
  if (want === 'required') return { status: 'REQUIRED', latestVersion: '9.9.9', storeUrl: MOCK_STORE_URL };
  if (want === 'optional') return { status: 'OPTIONAL', latestVersion: '9.9.9', storeUrl: MOCK_STORE_URL };
  return { status: 'NONE', latestVersion: null, storeUrl: MOCK_STORE_URL };
}

/** GET /client-version?platform=&version= — 이 앱 버전(app.json version)이 업데이트를 받아야 하는지 */
export function checkClientVersion(platform: ClientPlatform, version: string, { signal }: { signal?: AbortSignal } = {}): Promise<ClientVersionCheck> {
  if (apiConfig.useMock) return mock('clientVersion', mockCheck);
  // 로그인 없이 받는 API — 토큰이 끝났어도 갱신 · 로그아웃으로 번지지 않게 skipAuthRetry
  return http.get('/client-version', { signal, query: { platform, version }, skipAuthRetry: true });
}
