/**
 * 내 앱 개인 설정 — GET · PATCH /me/preferences (기기를 바꿔도 따라오는 값).
 * '함께 가자고 할까요?' 시트 쉬기 기한(state/invite-prompt) · 효과음(lib/feedback) · 리스닝 룸 설정(components/library/listen-prefs).
 * 알림 · 마케팅 · 퀘스트 공유는 여기 없고 GET · PUT /me/notification-settings(api/notification-settings)예요.
 * PATCH 는 보낸 칸만 바꿔요. 쉬기 기한은 지금+2주까지 · 지난 시각을 보내면 쉬기를 끝내요.
 */
import type { ListenOrder, ListenPrefs } from '@/components/library/listen-prefs';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type ListenOrderDto = 'EN_KO' | 'EN' | 'KO_EN';
export type ListenRateDto = 'SLOW' | 'NORMAL' | 'FAST';

/** 서버 응답 (MyAppPreferencesResponse 그대로). saved = 한 번이라도 저장했는지 (false 면 기본값 — 이때만 기기의 예전 값을 한 번 올려요) */
export type AppPreferencesDto = {
  saved: boolean;
  /** 쉬기 기한(ISO) — 없거나 지났으면 null */
  inviteSnoozeUntil: string | null;
  soundOn: boolean;
  listenAuto: boolean;
  listenOrder: ListenOrderDto;
  listenGapSeconds: 0 | 2 | 4;
  listenRepeat: 1 | 2 | 3;
  listenRate: ListenRateDto;
  listenBlind: boolean;
  listenShuffle: boolean;
};

/** 보낼 칸만 (빠진 칸은 그대로) */
export type PreferencesPatch = Partial<Omit<AppPreferencesDto, 'saved'>>;

const ORDER_TO_DTO: Record<ListenOrder, ListenOrderDto> = { 'en-ko': 'EN_KO', en: 'EN', 'ko-en': 'KO_EN' };
const ORDER_FROM_DTO: Record<ListenOrderDto, ListenOrder> = { EN_KO: 'en-ko', EN: 'en', KO_EN: 'ko-en' };
/** 읽어 주기 빠르기: 앱 재생 속도 숫자 ↔ 서버 이름 (숫자는 앱이 가져요 · LR_SPD 와 같은 세 값) */
const RATE_FROM_DTO: Record<ListenRateDto, number> = { SLOW: 0.7, NORMAL: 0.92, FAST: 1.15 };
const rateToDto = (r: number): ListenRateDto => (r <= 0.7 ? 'SLOW' : r >= 1.15 ? 'FAST' : 'NORMAL');

/** 서버 값 → 리스닝 룸 설정 */
export const toListenPrefs = (d: AppPreferencesDto): ListenPrefs => ({
  auto: d.listenAuto,
  order: ORDER_FROM_DTO[d.listenOrder] ?? 'en-ko',
  gap: d.listenGapSeconds,
  rep: d.listenRepeat,
  rate: RATE_FROM_DTO[d.listenRate] ?? 0.92,
  blind: d.listenBlind,
  shuf: d.listenShuffle,
});

/** 리스닝 룸 설정 중 바뀐 칸 → 서버 본문 */
export function listenPatch(p: Partial<ListenPrefs>): PreferencesPatch {
  const out: PreferencesPatch = {};
  if (p.auto !== undefined) out.listenAuto = p.auto;
  if (p.order !== undefined) out.listenOrder = ORDER_TO_DTO[p.order];
  if (p.gap !== undefined) out.listenGapSeconds = p.gap;
  if (p.rep !== undefined) out.listenRepeat = p.rep;
  if (p.rate !== undefined) out.listenRate = rateToDto(p.rate);
  if (p.blind !== undefined) out.listenBlind = p.blind;
  if (p.shuf !== undefined) out.listenShuffle = p.shuf;
  return out;
}

/** 가짜 서버 — 가짜 서버에서는 가게들이 기기에 남기니 이 값은 화면이 안 써요 (부르면 같은 모양만 돌려줘요) */
let mockSaved: AppPreferencesDto = {
  saved: false,
  inviteSnoozeUntil: null,
  soundOn: true,
  listenAuto: true,
  listenOrder: 'EN_KO',
  listenGapSeconds: 2,
  listenRepeat: 1,
  listenRate: 'NORMAL',
  listenBlind: false,
  listenShuffle: false,
};

export function fetchPreferences({ signal }: Opts = {}): Promise<AppPreferencesDto> {
  if (apiConfig.useMock) return mock('preferences', () => mockSaved);
  return http.get<AppPreferencesDto>('/me/preferences', { signal });
}

export function patchPreferences(body: PreferencesPatch): Promise<AppPreferencesDto> {
  if (apiConfig.useMock)
    return mock('savePreferences', () => {
      mockSaved = { ...mockSaved, ...body, saved: true };
      return mockSaved;
    });
  return http.patch<AppPreferencesDto>('/me/preferences', body);
}
