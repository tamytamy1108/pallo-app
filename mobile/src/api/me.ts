/**
 * 내 정보 API (api-inventory 3 · 4 · 5 · 6).
 * 가짜 서버는 state/me.ts 의 값을 그대로 읽고 써요. 서버가 생기면 받은 값을 state/me 에 넣어 주는 쪽(api/session.tsx)만 남아요.
 */
import { devProfile } from '@/lib/dev-profile';
import { getMe as readMeStore, updateMe as writeMeStore, type Me } from '@/state/me';
import { finishOnboarding, getOnboarding } from '@/state/onboarding';

import type { LoginProvider } from './auth';
import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/**
 * /me 응답 — 백엔드 MobileMeResponse 그대로 (v1 · v2 같은 DTO).
 * - code: 계정명 · host: 호스트 여부 · needsOnboarding: 가입 과정을 아직 안 끝냈는지
 * - memberAccessLevel: 지점 회원 등급 → state/me 에 넣어 회원 · 비회원(state/access)을 가려요
 * 이름 · 지점 · 레벨 등 나머지 Me 값은 아직 서버에서 안 와요 (기기 값 그대로).
 */
export type MeResponse = { code: string; host: boolean; needsOnboarding: boolean; memberAccessLevel: Me['memberAccessLevel'] };

/** 3 GET /me — 로그인 상태(api/session.tsx)의 판정 근거 */
export function fetchMe({ signal }: Opts = {}): Promise<MeResponse> {
  // 가짜 서버: 가입을 끝냈는지는 이 기기에 남긴 state/onboarding 의 done 으로 (개발용 사람(lib/dev-profile)은 가입을 끝낸 것으로)
  if (apiConfig.useMock)
    return mock('me', () => {
      const me = readMeStore();
      return { code: me.id, host: false, needsOnboarding: !devProfile && !getOnboarding().done, memberAccessLevel: me.memberAccessLevel };
    });
  return http.get<MeResponse>('/me', { signal });
}

/**
 * 가입 과정 끝내기 (연동 대기 [시작하기] · 체험 확인 · 이유 [앱 둘러보기]) — 서버에는 이미 POST /onboarding 으로 보냈어요
 * (api/use-onboarding useSubmitOnboarding). 여기서는 앱 안 값(나 · 내 팔로로)만 맞추고 끝났다고 표시해요.
 * 부르는 쪽은 useCompleteOnboarding() (세션을 바로 내리고 /me 를 다시 받아요).
 */
export function completeOnboarding(): Promise<void> {
  if (apiConfig.useMock) return mock('completeOnboarding', () => finishOnboarding());
  finishOnboarding();
  return Promise.resolve();
}

/** 4 PATCH /me — 닉네임 · 소개 · 지점 */
export type MePatch = Partial<Pick<Me, 'name' | 'bio' | 'branch'>>;
export function patchMe(patch: MePatch): Promise<Me> {
  if (apiConfig.useMock)
    return mock('patchMe', () => {
      writeMeStore(patch);
      return { ...readMeStore() };
    });
  return http.patch<Me>('/me', patch);
}

/** 5 POST /me/auth-providers/:provider — 연결 */
export function linkProvider(provider: LoginProvider, providerToken = ''): Promise<void> {
  if (apiConfig.useMock) return mock('linkProvider', () => undefined);
  return http.post(`/me/auth-providers/${provider}`, { providerToken });
}

/** 5 DELETE /me/auth-providers/:provider — 해제 (마지막 하나면 서버가 last_provider 로 거절) */
export function unlinkProvider(provider: LoginProvider): Promise<void> {
  if (apiConfig.useMock) return mock('unlinkProvider', () => undefined);
  return http.delete(`/me/auth-providers/${provider}`);
}

/**
 * 6 DELETE /me — 탈퇴. 본문 { reasons }: 탈퇴 화면에서 고른 이유 (안 골라도 돼요 — 서버는 감사 기록에만 남겨요).
 * 성공(204)하면 서버가 이 계정 토큰을 더는 받지 않아요 (401). 이미 탈퇴한 계정이면 409.
 */
export function deleteAccount(reasons: string[]): Promise<void> {
  if (apiConfig.useMock) return mock('deleteMe', () => undefined);
  return http.delete('/me', { reasons });
}
