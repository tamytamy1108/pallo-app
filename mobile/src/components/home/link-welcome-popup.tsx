import { useEffect } from 'react';

import { useBranchProgress } from '@/api/use-branch-progress';
import { isMember } from '@/state/access';
import { useLinkEvents } from '@/state/link-events';
import { clearLinkWaited, markLinkWaited, useLinkWaited } from '@/state/link-waited';
import { useMe } from '@/state/me';
import { openMemberGuide, useMemberGuideShowing } from '@/state/member-guide';

/*
 * 지점 연동이 승인된 뒤 처음 홈에 들어오면 멤버 가이드(components/my/member-guide)를 띄워요.
 * 가이드 첫 장이 '○○점 회원이 됐어요!' 라서 따로 승인 팝업은 없어요 (2026-12-07 · 예전엔 [나의 팔로로 꾸미러 가기] 팝업).
 * 승인은 보통 앱이 꺼져 있을 때 와요(지점 매니저가 관리자 웹에서 처리). 그래서 '연동 대기를 본 적 있음'을 기기에 남겨 두고,
 * 다음에 /me 가 회원 등급을 주면 가이드를 켠 뒤 지워요. 처음부터 회원이던 사람에게는 안 떠요.
 * 앱을 켜 둔 채 승인되면(개발용 '지점 처리 흉내') 홈 카드가 풀리는 순간(link-unlock)이 끝난 뒤에 떠요.
 */

/** 멤버 가이드가 떠 있거나 곧 뜰 차례 — 공지 팝업 · 배지 시트가 겹치지 않게 기다려요 */
export const useWelcomePopupOpen = useMemberGuideShowing;

export function LinkWelcomePopup() {
  const member = useMe(isMember);
  const { pending } = useBranchProgress();
  const waited = useLinkWaited();
  // 홈 카드가 풀리는 순간을 보는 중이면 그게 끝날 때까지 기다려요
  const moment = useLinkEvents((s) => s.homeMoment);

  // 비회원인데 연동 대기가 보이면 기억해 둬요
  useEffect(() => {
    if (!member && pending) markLinkWaited();
  }, [member, pending]);

  // 승인됐으면 가이드를 켜고 기억을 지워요 (가이드는 기기에 남아서 앱을 껐다 켜도 떠요)
  useEffect(() => {
    if (!member || !waited || moment) return;
    openMemberGuide();
    clearLinkWaited();
  }, [member, waited, moment]);

  return null;
}
