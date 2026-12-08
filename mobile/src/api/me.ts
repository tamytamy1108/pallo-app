/**
 * 내 정보 API (api-inventory 3 · 4 · 5 · 6).
 * 가짜 서버는 state/me.ts 의 값을 그대로 읽고 써요. 서버가 생기면 받은 값을 state/me 에 넣어 주는 쪽(api/session.tsx)만 남아요.
 */
import { devProfile } from '@/lib/dev-profile';
import { getMe as readMeStore, myBranches, updateMe as writeMeStore, type Me } from '@/state/me';
import { finishOnboarding, getOnboarding } from '@/state/onboarding';

import type { LoginProvider } from './auth';
import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';
import { mockTutorials, type MeTutorials } from './tutorials';

type Opts = { signal?: AbortSignal };

/**
 * /me 응답 — 백엔드 MobileMeResponse 그대로 (v1 · v2 같은 DTO).
 * - code: 계정명 · host: 호스트 여부 · needsOnboarding: 가입 과정을 아직 안 끝냈는지
 * - memberAccessLevel: 지점 회원 등급 → state/me 에 넣어 회원 · 비회원(state/access)을 가려요
 * - pro: 프로인지 (서버 판정: 리더 전용 멤버십 이용 중) → state/me 에 넣어 프로(state/access isPro)를 가려요
 * - nickname: 공개 표시명(닉네임 · 없으면 서버가 만든 가명) · bio: 한 줄 소개(없으면 null) → state/me 의 name · bio
 * - branches: 활성 멤버십(시작 전 · 이용 중 · 연기 중)이 있는 지점, 이름순 → state/me 의 branches · branch(첫 지점). 활성이 아니면 빈 목록
 * - tutorials: 지금 띄울 튜토리얼(서버 판정) → state/me 에 넣지 않고 /me 캐시에서 바로 읽어요 (api/use-tutorials · components/tutorial)
 */
export type MeResponse = {
  code: string;
  host: boolean;
  needsOnboarding: boolean;
  memberAccessLevel: Me['memberAccessLevel'];
  pro: boolean;
  nickname: string;
  bio: string | null;
  branches: MeBranch[];
  tutorials: MeTutorials;
};

/** /me 의 지점 한 곳 — 백엔드 MemberBranchResponse (id = 지점 UUID) */
export type MeBranch = { id: string; name: string };

/** 3 GET /me — 로그인 상태(api/session.tsx)의 판정 근거 */
export function fetchMe({ signal }: Opts = {}): Promise<MeResponse> {
  // 가짜 서버: 가입을 끝냈는지는 이 기기에 남긴 state/onboarding 의 done 으로 (개발용 사람(lib/dev-profile)은 가입을 끝낸 것으로)
  if (apiConfig.useMock)
    return mock('me', () => {
      const me = readMeStore();
      const branches = me.memberAccessLevel === 'ACTIVE_MEMBER' ? myBranches(me).map((name) => ({ id: `mock-branch-${name}`, name })) : [];
      const needsOnboarding = !devProfile && !getOnboarding().done;
      const tutorials = mockTutorials(!needsOnboarding, me.memberAccessLevel !== 'UNREGISTERED');
      return { code: me.id, host: false, needsOnboarding, memberAccessLevel: me.memberAccessLevel, pro: me.pro, nickname: me.name, bio: me.bio || null, branches, tutorials };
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

/** 4 PATCH /me — 닉네임 · 한 줄 소개 (보낸 칸만 바뀌어요). 서버는 nickname 이라는 이름으로 받아요 */
export type MePatch = Partial<Pick<Me, 'name' | 'bio'>>;
export function patchMe(patch: MePatch): Promise<Pick<Me, 'name' | 'bio'>> {
  if (apiConfig.useMock)
    return mock('patchMe', () => {
      writeMeStore(patch);
      const me = readMeStore();
      return { name: me.name, bio: me.bio };
    });
  return http
    .patch<MeResponse>('/me', { nickname: patch.name, bio: patch.bio })
    .then((r) => ({ name: r.nickname, bio: r.bio ?? '' }));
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
