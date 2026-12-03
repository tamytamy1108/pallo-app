import { createStore } from '@/lib/store';

/**
 * 처음 사용 가이드(components/common/first-guide)를 보여 줄 차례인지.
 * 기기에 남겨서, 가입 직후 앱이 꺼져도 다음에 홈에 들어오면 떠요.
 */
const dueStore = createStore(false, { persist: { key: 'first-guide' } });

/** 보여 줄 차례이거나 떠 있는 동안 true — 공지 팝업이 그 위에 겹치지 않게 기다려요 */
export const useFirstGuideDue = dueStore.useStore;

/** 가입을 끝낸 순간 (api/session useCompleteOnboarding) · 설정의 '앱 사용 가이드' */
export const openFirstGuide = () => dueStore.set(true);

/** [시작하기] 로 닫을 때 */
export const closeFirstGuide = () => dueStore.set(false);
