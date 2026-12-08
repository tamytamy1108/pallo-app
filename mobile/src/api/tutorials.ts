/**
 * 튜토리얼 API — 띄울 차례는 서버가 `GET /me` 의 tutorials 로 정해 주고(앱은 판정하지 않아요), 끝내면 알려요.
 * - 처음 사용 가이드(FIRST_GUIDE): 가입을 마쳤고 아직 안 끝냄
 * - 멤버 가이드(MEMBER_GUIDE): 지점 회원(memberAccessLevel 이 UNREGISTERED 가 아님)이고 아직 안 끝냄
 * 백엔드: MobileTutorialReadService(판정) · MobileTutorialV2Controller(끝내기).
 */
import { createStore } from '@/lib/store';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

export type TutorialKind = 'FIRST_GUIDE' | 'MEMBER_GUIDE';

/** /me 의 tutorials — 지금 띄울 차례인지 */
export type MeTutorials = { firstGuide: boolean; memberGuide: boolean };

export const TUTORIAL_FIELD: Record<TutorialKind, keyof MeTutorials> = { FIRST_GUIDE: 'firstGuide', MEMBER_GUIDE: 'memberGuide' };

// 가짜 서버: 끝낸 종류를 이 기기에 (진짜 서버는 계정에 남겨요)
const mockDone = createStore<TutorialKind[]>([], { persist: { key: 'mock-tutorials-done' } });

/** 가짜 서버의 /me tutorials — 서버(MobileTutorialReadService)와 같은 판정 */
export function mockTutorials(onboarded: boolean, member: boolean): MeTutorials {
  const done = mockDone.get();
  return { firstGuide: onboarded && !done.includes('FIRST_GUIDE'), memberGuide: member && !done.includes('MEMBER_GUIDE') };
}

/** POST /me/tutorials/:kind/complete — 끝까지 봤거나 건너뛰었어요. 멱등(이미 끝냈으면 그대로 204) */
export function completeTutorial(kind: TutorialKind): Promise<void> {
  if (apiConfig.useMock)
    return mock('completeTutorial', () => {
      if (!mockDone.get().includes(kind)) mockDone.set((d) => [...d, kind]);
    });
  return http.post(`/me/tutorials/${kind}/complete`);
}
