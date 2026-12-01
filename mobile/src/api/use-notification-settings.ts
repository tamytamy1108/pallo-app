/**
 * 알림 설정 훅 — 받기(설정 화면을 열 때) · 바꾸기(토글 하나 누를 때마다 전부 PUT).
 * 화면은 기기 설정(useSettings)을 그대로 읽어요: 받은 값 · 저장한 값을 이 훅이 기기 설정에 넣어 줘요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { getSettings, updateSettings } from '@/components/account/store';

import { saveNotificationSettings, toBody, toLocal, type NotificationToggles } from './notification-settings';
import { notificationSettingsQuery, queryKeys } from './queries';

/** GET /me/notification-settings → 기기 설정에 맞춰 둬요 */
export function useSyncNotificationSettings() {
  const q = useQuery(notificationSettingsQuery());
  const { data } = q;
  useEffect(() => {
    if (data) updateSettings(toLocal(data));
  }, [data]);
  return q;
}

const TOGGLE_KEYS = ['nSession', 'nMeet', 'nClubChat', 'nFriend', 'nCmt', 'nRank', 'nMkt', 'shareProgress'] as const;
const pickToggles = (): NotificationToggles & { mktAt: string } => {
  const s = getSettings();
  return { ...(Object.fromEntries(TOGGLE_KEYS.map((k) => [k, s[k]])) as NotificationToggles), mktAt: s.mktAt };
};

/**
 * PUT /me/notification-settings — 누른 토글을 바로 바꿔 보여 주고(기다리지 않게) 전부를 보내요.
 * 실패하면 누르기 전 값으로 되돌려요 (안내는 부르는 화면이 해요).
 */
export function useSaveNotificationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    // onMutate 가 먼저 기기 설정에 넣어 두니, 보낼 때는 지금 기기 설정 전부
    mutationFn: (_patch: Partial<NotificationToggles>) => saveNotificationSettings(toBody(getSettings())),
    onMutate: (patch) => {
      const prev = pickToggles();
      updateSettings(patch);
      return { prev };
    },
    onSuccess: (saved) => {
      updateSettings(toLocal(saved));
      queryClient.setQueryData(queryKeys.notificationSettings, saved);
    },
    onError: (_e, _patch, ctx) => {
      if (ctx) updateSettings(ctx.prev);
    },
  });
}
