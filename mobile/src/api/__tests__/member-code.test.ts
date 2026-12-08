/**
 * 동아리 멤버 · 이벤트 멤버 줄은 회원 code 를 남겨요 — 얼굴을 누르면 그 code 로 프로필 (실서버는 닉네임으로 못 찾아요 · 점검 2026-12-09)
 */
import type { ClubMemberRow } from '../club-detail';
import type { EventMember } from '../events';
import { memberOfRow } from '../use-club-detail';
import { memberOf } from '../use-events';

jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn(), showWarnToast: jest.fn() }));

const club: ClubMemberRow = { membershipId: 1, code: 'c-host', name: '태오', avatarPath: null, host: true, pending: false, joinedAt: '2026-11-01T00:00:00Z', branchName: null };
const ev: EventMember = { code: 'c-2', displayName: '지우', avatarPath: null, branchName: '잠실점', greeting: null, host: false, me: false };

describe('멤버 줄 회원 code', () => {
  it('동아리 멤버', () => {
    expect(memberOfRow(club, 'c-me').code).toBe('c-host');
    expect(memberOfRow(club, 'c-host').me).toBe(true);
  });
  it('이벤트 멤버', () => {
    expect(memberOf(ev).code).toBe('c-2');
  });
});
