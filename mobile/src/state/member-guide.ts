import { createStore } from '@/lib/store';
import { isMember } from '@/state/access';
import { getMe, useMe } from '@/state/me';

/**
 * 멤버 가이드(components/my/member-guide)를 보여 줄 차례인지.
 * 지점 연동이 승인된 뒤 처음 홈에 오면 켜져요 (components/home/link-welcome-popup). 기기에 남겨서 앱이 꺼져도 다음에 떠요.
 * [나중에]는 이번 실행에서만 내려 두고(later), 다음에 앱을 켜고 홈에 오면 다시 떠요. 끝까지 보거나 건너뛰면 꺼져요.
 * 설정 › 도움에서 연 가이드는 [나중에]를 눌러도 그냥 닫혀요 (보고 싶을 때 연 거라 다음 실행에 다시 띄우지 않아요).
 * 멤버가 아니면(로그아웃 뒤 다른 계정 · 멤버십이 끝남) 차례여도 안 떠요.
 */
const dueStore = createStore(false, { persist: { key: 'member-guide' } });
const laterStore = createStore(false);
/** 설정에서 연 가이드 (이번 실행만) */
const manualStore = createStore(false);
/** 지금 화면에 떠 있는지 — 배지 시트가 그 위에 겹치지 않게 (탭 어디서든) */
const onScreenStore = createStore(false);

export const useMemberGuideDue = dueStore.useStore;
export const useMemberGuideOnScreen = onScreenStore.useStore;
export const setMemberGuideOnScreen = (on: boolean) => onScreenStore.set(on);

/** 지금 떠 있거나 곧 뜰 차례 (멤버만) — 홈의 공지 팝업이 겹치지 않게 기다려요 */
export const useMemberGuideShowing = () => {
  const due = dueStore.useStore();
  const later = laterStore.useStore();
  const member = useMe(isMember);
  return due && !later && member;
};

/** 테스트 · 화면 밖에서 */
export const memberGuideShowing = () => dueStore.get() && !laterStore.get() && isMember(getMe());

/** 연동 승인 뒤 처음 홈 (자동) · 설정 › 도움 '멤버 가이드' (manual) */
export const openMemberGuide = ({ manual = false }: { manual?: boolean } = {}) => {
  laterStore.set(false);
  manualStore.set(manual);
  dueStore.set(true);
};

/** 끝까지 봤거나 건너뛰기 */
export const closeMemberGuide = () => {
  manualStore.set(false);
  dueStore.set(false);
};

/** [나중에]: 자동으로 뜬 건 이번에만 내려 두고 다음 실행에 다시 · 설정에서 연 건 그냥 닫아요 */
export const putOffMemberGuide = () => {
  if (manualStore.get()) closeMemberGuide();
  else laterStore.set(true);
};
