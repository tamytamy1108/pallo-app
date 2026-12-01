/**
 * 내 알림 설정 — GET · PUT /me/notification-settings (설정 › 알림 · 안전의 토글).
 * 끈 묶음의 알림은 알림함에는 남고 푸시만 안 와요 (서버가 보낼 때 걸러요).
 * 앱은 받은 값을 기기 설정(components/account/store)에 넣어 두고 화면 · 퀘스트 알리기(state/quest-share)가 그걸 읽어요.
 */
import { getSettings, updateSettings } from '@/components/account/store';
import type { Settings } from '@/data/account';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 서버 응답 (MyNotificationSettingsResponse 그대로). marketingAgreedAt = 마케팅 수신을 켠 시각(ISO), 꺼져 있으면 null */
export type NotificationSettingsDto = {
  studySession: boolean;
  meet: boolean;
  lounge: boolean;
  follow: boolean;
  comment: boolean;
  ranking: boolean;
  marketing: boolean;
  marketingAgreedAt: string | null;
  shareProgress: boolean;
};

/** 서버가 받는 칸 (시각은 서버가 찍어요) */
export type NotificationSettingsBody = Omit<NotificationSettingsDto, 'marketingAgreedAt'>;

/** 화면이 쓰는 기기 설정 이름 ↔ 서버 이름 */
export type NotificationToggles = Pick<Settings, 'nSession' | 'nMeet' | 'nClubChat' | 'nFriend' | 'nCmt' | 'nRank' | 'nMkt' | 'shareProgress'>;

/** 마케팅 동의 날짜 표시 (예: 2026.11.30) */
const dayLabel = (iso: string | null) => {
  if (!iso) return '';
  const t = new Date(iso);
  return `${t.getFullYear()}.${t.getMonth() + 1}.${t.getDate()}`;
};

/** 서버 값 → 기기 설정 */
export const toLocal = (d: NotificationSettingsDto): NotificationToggles & Pick<Settings, 'mktAt'> => ({
  nSession: d.studySession,
  nMeet: d.meet,
  nClubChat: d.lounge,
  nFriend: d.follow,
  nCmt: d.comment,
  nRank: d.ranking,
  nMkt: d.marketing,
  mktAt: dayLabel(d.marketingAgreedAt),
  shareProgress: d.shareProgress,
});

/** 기기 설정 → 서버 본문 (예전 저장에 shareProgress 가 없으면 켜진 걸로) */
export const toBody = (s: NotificationToggles): NotificationSettingsBody => ({
  studySession: s.nSession,
  meet: s.nMeet,
  lounge: s.nClubChat,
  follow: s.nFriend,
  comment: s.nCmt,
  ranking: s.nRank,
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
      updateSettings({ nSession: body.studySession, nMeet: body.meet, nClubChat: body.lounge, nFriend: body.follow, nCmt: body.comment, nRank: body.ranking, nMkt: body.marketing, shareProgress: body.shareProgress });
      return mockDto();
    });
  return http.put<NotificationSettingsDto>('/me/notification-settings', body);
}
