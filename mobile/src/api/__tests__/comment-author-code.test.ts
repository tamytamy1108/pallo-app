/**
 * 댓글 얼굴을 누르면 열 프로필 — 실서버 프로필(GET /members/{code}/profile)은 회원 code 로만 찾아요.
 * 예전엔 댓글 · 게시판 · 채팅 얼굴을 닉네임으로 열어서 실서버에선 프로필을 못 불러왔어요 (점검 2026-12-09).
 */
import type { CommunityComment } from '../community';
import { toSheetComment } from '../use-community';

import { whoOf } from '@/components/common/comment-who';
import { profileHref } from '@/components/common/profile-tap';

jest.mock('@/state/me', () => ({ getMe: () => ({ name: 'Tammy' }), useMe: () => undefined }));
// 알림 · 말하기 스파크 토스트는 이 테스트와 상관없어요
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn(), showWarnToast: jest.fn() }));
jest.mock('@/components/ui/sheet', () => ({ runAfterSheetClose: (f: () => void) => f() }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));

const row = (over: Partial<CommunityComment> = {}): CommunityComment => ({
  id: 'c1',
  authorCode: '7f3a2c1e-0000-4000-8000-000000000001',
  authorNickname: '하나',
  authorAvatarPath: null,
  content: '좋아요!',
  parentId: null,
  likeCount: 0,
  viewerLiked: false,
  isMine: false,
  isDeleted: false,
  isDeletedByAdmin: false,
  isHidden: false,
  hiddenReason: null,
  isAuthor: false,
  createdAt: '2026-12-09T01:00:00Z',
  editedAt: null,
  ...over,
});

describe('댓글 쓴 사람 프로필', () => {
  it('서버 댓글은 회원 code 를 남겨요 (답글도)', () => {
    const c = toSheetComment(row(), [row({ id: 'r1', authorCode: 'code-2', authorNickname: '소라', parentId: 'c1' })]);
    expect(c.authorCode).toBe('7f3a2c1e-0000-4000-8000-000000000001');
    expect(c.replies?.[0].authorCode).toBe('code-2');
  });

  it('남의 댓글은 code 로 · code 가 없으면(가짜 서버) 이름으로', () => {
    expect(profileHref(whoOf(toSheetComment(row()), false))).toBe('/me/profile/7f3a2c1e-0000-4000-8000-000000000001');
    expect(profileHref(whoOf({ id: 'x', author: '지우', text: '', time: '방금' }, false))).toBe(`/me/profile/${encodeURIComponent('지우')}`);
  });

  it('내 댓글은 마이', () => {
    expect(profileHref(whoOf(toSheetComment(row({ isMine: true })), true))).toBe('/my');
  });
});
