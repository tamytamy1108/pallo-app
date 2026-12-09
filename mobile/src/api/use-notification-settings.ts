/**
 * 알림 설정 훅 — 받기(로그인 뒤 루트 · 설정 화면을 열 때) · 바꾸기(토글 하나 누를 때마다 전부 PUT).
 * 화면은 기기 설정(useSettings)을 그대로 읽어요: 받은 값 · 저장한 값을 이 훅이 기기 설정에 넣어 줘요 (실서버는 메모리에만 · components/account/store).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { getSettings, resetSettings, updateSettings } from '@/components/account/store';

import { apiConfig } from './config';
import { saveNotificationSettings, toBody, toLocal, type NotificationToggles } from './notification-settings';
import { notificationSettingsQuery, queryKeys } from './queries';

/**
 * GET /me/notification-settings → 기기 설정에 맞춰 둬요 (enabled=false 면 받지 않아요).
 * 루트는 10분 안엔 받아 둔 값 그대로(앱으로 돌아올 때마다 받지 않게) · fresh: 설정 화면은 열 때마다 새로 받아요 (다른 기기에서 바꾼 값)
 */
export function useSyncNotificationSettings(enabled = true, { fresh = false }: { fresh?: boolean } = {}) {
  const q = useQuery({ ...notificationSettingsQuery(), enabled, refetchOnMount: fresh ? 'always' : undefined });
  const { data } = q;
  useEffect(() => {
    if (data) updateSettings(toLocal(data));
  }, [data]);
  return q;
}

const TOGGLE_KEYS = ['nPush', 'nMkt', 'shareProgress'] as const;
const pickToggles = (): NotificationToggles & { mktAt: string } => {
  const s = getSettings();
  return { ...(Object.fromEntries(TOGGLE_KEYS.map((k) => [k, s[k]])) as NotificationToggles), mktAt: s.mktAt };
};

/** 알림 설정 저장 — 같은 scope 라 한 번에 하나씩 차례로 보내요 */
const SAVE_KEY = ['me', 'notification-settings', 'save'] as const;

/**
 * PUT /me/notification-settings — 누른 토글을 바로 바꿔 보여 주고(기다리지 않게) 전부를 보내요.
 * 빠르게 두 번 누르면 PUT 이 둘 가요: scope 로 차례로 보내고(늦게 온 옛 응답이 새 토글을 덮지 않게),
 * 뒤에 보낼 게 남아 있으면 앞 응답으로 기기 설정을 덮지 않아요 (마지막 응답만 넣어요).
 * 실패하면 이 토글만 누르기 전 값으로 되돌려요 — 그사이 같은 토글을 또 눌렀으면 그대로 둬요 (안내는 부르는 화면이 해요).
 */
export function useSaveNotificationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: SAVE_KEY,
    scope: { id: 'notification-settings' },
    // onMutate 가 먼저 기기 설정에 넣어 두니, 보낼 때는 지금(앞 저장이 끝난 뒤) 기기 설정 전부
    mutationFn: (_patch: Partial<NotificationToggles>) => saveNotificationSettings(toBody(getSettings())),
    onMutate: (patch) => {
      const prev = pickToggles();
      updateSettings(patch);
      return { prev };
    },
    onSuccess: (saved) => {
      // 지금 끝나는 이것 말고도 저장이 남아 있으면 그 응답이 최신이에요
      if (queryClient.isMutating({ mutationKey: SAVE_KEY }) > 1) return;
      updateSettings(toLocal(saved));
      queryClient.setQueryData(queryKeys.notificationSettings, saved);
    },
    onError: (_e, patch, ctx) => {
      if (!ctx) return;
      const now = getSettings();
      const back: Partial<NotificationToggles> & { mktAt?: string } = {};
      for (const k of TOGGLE_KEYS) {
        if (k in patch && now[k] === patch[k]) back[k] = ctx.prev[k];
      }
      if ('nMkt' in back) back.mktAt = ctx.prev.mktAt;
      updateSettings(back);
    },
  });
}

/**
 * 루트 레이아웃에 두는 빈 칸 (실서버만) — 로그인 뒤 알림 설정을 받아 둬요. 설정 화면을 열지 않아도
 * 기기 설정이 서버 값을 따르게. 빠지면(탈퇴 등) 처음 값으로 돌려요. 가짜 서버는 기기 값 그대로.
 */
export function NotificationSettingsSync() {
  const enabled = !apiConfig.useMock;
  useSyncNotificationSettings(enabled);
  useEffect(() => {
    if (!enabled) return;
    return () => resetSettings();
  }, [enabled]);
  return null;
}
