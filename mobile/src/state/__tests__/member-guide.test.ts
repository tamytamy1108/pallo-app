/**
 * 멤버 가이드를 보여 줄 차례인지 (state/member-guide) 테스트. 실행: npm test
 */
import { updateMe } from '../me';
import { closeMemberGuide, memberGuideShowing, openMemberGuide, putOffMemberGuide } from '../member-guide';

const member = { memberAccessLevel: 'ACTIVE_MEMBER' as const };

describe('memberGuideShowing', () => {
  beforeEach(() => {
    updateMe(member);
    closeMemberGuide();
  });

  it('승인 뒤 켜면 떠요 · [나중에]는 이번만 내려 두고 차례는 남아요 · 다시 켜면 또 떠요', () => {
    expect(memberGuideShowing()).toBe(false);
    openMemberGuide();
    expect(memberGuideShowing()).toBe(true);
    putOffMemberGuide();
    expect(memberGuideShowing()).toBe(false);
    openMemberGuide();
    expect(memberGuideShowing()).toBe(true);
    closeMemberGuide();
    expect(memberGuideShowing()).toBe(false);
  });

  it('설정에서 연 가이드는 [나중에]를 누르면 그냥 닫혀요 (다음 실행에 다시 안 떠요)', () => {
    openMemberGuide({ manual: true });
    expect(memberGuideShowing()).toBe(true);
    putOffMemberGuide();
    expect(memberGuideShowing()).toBe(false);
    // 자동으로 다시 켜지면 [나중에]는 다시 '이번만'
    openMemberGuide();
    putOffMemberGuide();
    openMemberGuide();
    expect(memberGuideShowing()).toBe(true);
  });

  it('멤버가 아니면 차례여도 안 떠요', () => {
    openMemberGuide();
    updateMe({ memberAccessLevel: 'UNREGISTERED' });
    expect(memberGuideShowing()).toBe(false);
    updateMe(member);
    expect(memberGuideShowing()).toBe(true);
  });
});
