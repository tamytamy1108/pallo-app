/**
 * 얼굴 · 이름을 누르면 열 프로필 주소 — 앱 전체가 이 한 곳(profileHref)으로 정해요.
 * 실서버 프로필(GET /members/{code}/profile)은 회원 code 로만 찾아요: code 가 있으면 늘 code, 없을 때만(가짜 서버 · 예시 화면) 이름.
 */
import { router } from 'expo-router';

import { openProfile, profileHref } from '../profile-tap';

jest.mock('@/state/me', () => ({ getMe: () => ({ name: 'Tammy' }) }));
jest.mock('@/components/ui/sheet', () => ({ runAfterSheetClose: (f: () => void) => f() }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: () => null }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

describe('profileHref', () => {
  it('나면 마이 — 서버가 나라고 하면 이름 · code 와 상관없이', () => {
    expect(profileHref({ name: '하나', code: 'c-1', me: true })).toBe('/my');
  });

  it('code 가 있으면 이름보다 code (닉네임이 겹쳐도 그 사람)', () => {
    expect(profileHref({ name: '하나', code: 'c-1' })).toBe('/me/profile/c-1');
    // 내 닉네임과 같은 다른 사람도 code 로 — 마이로 가지 않아요
    expect(profileHref({ name: 'Tammy', code: 'c-2' })).toBe('/me/profile/c-2');
  });

  it('code 가 없을 때만 이름 · 내 이름이면 마이', () => {
    expect(profileHref({ name: '지우' })).toBe(`/me/profile/${encodeURIComponent('지우')}`);
    expect(profileHref({ name: 'Tammy' })).toBe('/my');
  });

  it('서버가 내가 아니라고 하면 이름이 같아도 그 사람 프로필', () => {
    expect(profileHref({ name: 'Tammy', me: false })).toBe('/me/profile/Tammy');
  });

  it('나면 이름 · code 가 없어도 마이로 열어요 (12-07 전 서버의 챌린지 목록 — 연 사람 code · 이름 없음)', () => {
    openProfile({ name: '', code: undefined, me: true });
    expect(router.push).toHaveBeenLastCalledWith('/my');
  });
});
