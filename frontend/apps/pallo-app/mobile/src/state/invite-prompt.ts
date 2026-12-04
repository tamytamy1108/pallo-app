/**
 * 사전 출석 뒤 '함께 가자고 할까요?' 시트를 띄울지 (docs/pages/01-home.md · 함께 가자).
 * 회원만 · '2주간 보지 않기'를 누른 뒤 14일 동안은 안 떠요. 팔로우한 멤버가 있는지는 서버 목록으로 홈이 따로 봐요 (GET /me/following).
 * 쉬는 기한은 계정마다 서버에 남아요 (PATCH /me/preferences inviteSnoozeUntil · state/app-prefs) — 폰을 바꿔도 2주가 이어져요.
 * 실서버는 서버 값을 받기 전엔 묻지 않아요(쉬는 중인데 뜨지 않게). 가짜 서버는 예전처럼 기기에 남아요.
 */
import { createStore } from '@/lib/store';
import { isMember } from '@/state/access';
import { mockOnlyPersist, prefsReady, savePrefs } from '@/state/app-prefs';
import { getMe } from '@/state/me';

export const INVITE_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

const store = createStore<{ snoozeUntil: number }>({ snoozeUntil: 0 }, mockOnlyPersist<{ snoozeUntil: number }>({ key: 'invite-snooze' }));

/** 2주간 보지 않기 — 바로 쉬고 서버로 보내요. 실패하면(아직 그 기한이면) 되돌려요 */
export const snoozeInvite = (now = Date.now()) => {
  const prev = store.get().snoozeUntil;
  const until = now + INVITE_SNOOZE_MS;
  store.set({ snoozeUntil: until });
  savePrefs({ inviteSnoozeUntil: new Date(until).toISOString() }).catch(() => {
    if (store.get().snoozeUntil === until) store.set({ snoozeUntil: prev });
  });
};
export const getInviteSnooze = () => store.get().snoozeUntil;
/** 서버 값으로 맞춰요 (PreferencesSync 만 — 서버로 다시 보내지 않아요). 0 = 쉬지 않음 */
export const applyInviteSnooze = (until: number) => store.set({ snoozeUntil: until });

/** 지금 물어봐도 되는지 */
export function shouldAskInvite(now = Date.now()) {
  return isMember(getMe()) && prefsReady() && now >= store.get().snoozeUntil;
}
