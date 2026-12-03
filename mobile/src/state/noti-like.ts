/**
 * 알림함 '같이 갈래요?' 알림의 [좋아요] (예전 [같이 가기] → 사전 출석 시트 대신).
 * 누르면 보낸 사람에게 좋아요가 가고, 다시 누르면 취소해요. 누른 알림은 기기에 남겨요 (서버 POST · DELETE /me/notifications/:id/like 제안 · api-additions A37).
 * 서버에 못 보냈으면 원래대로 돌려요.
 */
import { likeNotification } from '@/api/notifications';
import { createStore } from '@/lib/store';

/** 좋아요한 알림 id → 누른 시각 */
const liked = createStore<Record<string, number>>({}, { persist: { key: 'noti-liked' } });

export function useNotiLiked(id: string) {
  return liked.useStore((s) => !!s[id]);
}

function setLiked(id: string, on: boolean) {
  liked.set((s) => {
    const next = { ...s };
    if (on) next[id] = Date.now();
    else delete next[id];
    return next;
  });
}

/** 켜고 끄기. @returns 켜졌으면 true */
export function toggleNotiLike(id: string) {
  const on = !liked.get()[id];
  setLiked(id, on);
  likeNotification(id, on).catch(() => setLiked(id, !on));
  return on;
}
