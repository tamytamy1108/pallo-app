/**
 * 내 알림 설정 — GET · PUT /me/notification-settings (설정 › 알림 · 안전의 토글).
 * 알림은 '푸시 받기' 하나예요 (종류별 설정 없음 · 2026-12-07) — 끄면 모든 알림이 알림함에만 남고 폰에는 안 떠요 (서버가 보낼 때 걸러요).
 * 앱은 받은 값을 기기 설정(components/account/store)에 넣어 두고 화면이 그걸 읽어요.
 * shareProgress(퀘스트 성공 알리기)는 서버 칸이라 그대로 주고받아요 — 앱 기능은 추후 업데이트로 보류(코드 삭제 2026-12-07).
 */
import { getSettings, updateSettings } from '@/components/account/store';
import type { Settings } from '@/data/account';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 서버 응답 (MyNotificationSettingsResponse 그대로). marketingAgreedAt = 마케팅 수신을 켠 시각(ISO), 꺼져 있으면 null */
export type NotificationSettingsDto = {
  push: boolean;
  marketing: boolean;
  marketingAgreedAt: string | null;
  shareProgress: boolean;
};

/** 서버가 받는 칸 (시각은 서버가 찍어요) */
export type NotificationSettingsBody = Omit<NotificationSettingsDto, 'marketingAgreedAt'>;

/** 화면이 쓰는 기기 설정 이름 ↔ 서버 이름 */
export type NotificationToggles = Pick<Settings, 'nPush' | 'nMkt' | 'shareProgress'>;

/** 마케팅 동의 날짜 표시 (예: 2026.11.30) */
const dayLabel = (iso: string | null) => {
  if (!iso) return '';
  const t = new Date(iso);
  return `${t.getFullYear()}.${t.getMonth() + 1}.${t.getDate()}`;
};

/** 서버 값 → 기기 설정 */
export const toLocal = (d: NotificationSettingsDto): NotificationToggles & Pick<Settings, 'mktAt'> => ({
  nPush: d.push,
  nMkt: d.marketing,
  mktAt: dayLabel(d.marketingAgreedAt),
  shareProgress: d.shareProgress,
});

/** 기기 설정 → 서버 본문 (예전 저장에 nPush · shareProgress 가 없으면 켜진 걸로) */
export const toBody = (s: NotificationToggles): NotificationSettingsBody => ({
  push: s.nPush !== false,
  marketing: s.nMkt,
  shareProgress: s.shareProgress !== false,
});

/** 가짜 서버: 기기 설정을 그대로 서버 모양으로 */
const mockDto = (): NotificationSettingsDto => {
  const s = getSettings();
  return { ...toBody(s), marketingAgreedAt: s.nMkt ? new Date().toISOString() : null };
};

export function fetchNotificationSettings({ signal }: Opts = {}): Promise<NotificationSettingsDto> {
  if (apiConfig.useMock) return mock('notificationSettings', mockDto);
  return http.get<NotificationSettingsDto>('/me/notification-settings', { signal });
}

export function saveNotificationSettings(body: NotificationSettingsBody): Promise<NotificationSettingsDto> {
  if (apiConfig.useMock)
    return mock('saveNotificationSettings', () => {
      updateSettings({ nPush: body.push, nMkt: body.marketing, shareProgress: body.shareProgress });
      return mockDto();
    });
  return http.put<NotificationSettingsDto>('/me/notification-settings', body);
}
