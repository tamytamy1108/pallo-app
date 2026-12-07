/**
 * 지점 연동 대기를 거친 적 있는지 — 승인된 뒤 처음 홈에 오면 멤버 가이드(components/my/member-guide)를 켜는 표시.
 * 연동 요청을 보내거나 홈에서 연동 대기를 보면 켜고, 승인돼서 가이드를 켜는 순간 꺼요 (components/home/link-welcome-popup). 앱을 껐다 켜도 남아요.
 */
import { createStore } from '@/lib/store';

const store = createStore(false, { persist: { key: 'link-waited' } });

export const useLinkWaited = store.useStore;
export const markLinkWaited = () => store.set(true);
export const clearLinkWaited = () => store.set(false);
