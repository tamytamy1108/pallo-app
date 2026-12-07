/**
 * '함께 가자고 할까요?' 띄울지 (state/invite-prompt) 테스트. 실행: npm test
 */
import { INVITE_SNOOZE_MS, shouldAskInvite, snoozeInvite } from '../invite-prompt';
import { updateMe } from '../me';

const member = { memberAccessLevel: 'ACTIVE_MEMBER' as const };

describe('shouldAskInvite', () => {
  it('회원만, 2주간 보지 않기 뒤엔 14일 동안 안 물어요', () => {
    updateMe({ memberAccessLevel: 'UNREGISTERED' });
    expect(shouldAskInvite()).toBe(false);
    updateMe(member);
    expect(shouldAskInvite()).toBe(true);
    const now = Date.now();
    snoozeInvite(now);
    expect(shouldAskInvite(now + 1000)).toBe(false);
    expect(shouldAskInvite(now + INVITE_SNOOZE_MS + 1)).toBe(true);
    updateMe({ memberAccessLevel: 'UNREGISTERED' });
    expect(shouldAskInvite(now + INVITE_SNOOZE_MS + 1)).toBe(false);
  });
});
