/**
 * 캐릭터 꾸미기 API (docs/api/openapi.yaml `GET · POST /me/avatar`).
 * 가짜 서버는 state/avatar.ts 의 buyAndSave 로 이 기기 안에서 사고 저장해요.
 * 진짜 서버: 응답의 모습 · 가진 것을 state/avatar 에 넣어요. 잔액은 스파크 쿼리(api/use-sparks)가 단일 출처예요.
 */
import type { Avatar, AvCat } from '@/data/my';
import { applyAvatarState, avatarCost, buyAndSave, getMyAvatar, getOwned } from '@/state/avatar';
import { getMe } from '@/state/me';

import { http } from './client';
import { apiConfig } from './config';
import { ApiError } from './errors';
import { mock } from './mock';

/** 서버 모양 (AvatarLook): 앱 body = palloloCode · hc = hairColor · eq = equipped. palloloCode 는 응답에만 — 몸은 가입 때 고른 그대로예요 */
export type AvatarLook = {
  palloloCode: string;
  flip: boolean;
  bg: string;
  /** 머리 색 '#RRGGBB' (필수) */
  hairColor: string;
  say: string;
  equipped: Record<AvCat, string | null>;
};
/** GET /me/avatar — 저장한 모습 · 스파크. 가진 것은 GET /asset-catalog 항목별 owned 예요 */
export type MyAvatarState = { look: AvatarLook; sparks: number };
/** spent = 이번에 뺀 스파크 · bought = 이번에 산 것 이름 · sparks = 저장한 뒤 남은 스파크 (서버 잔액) */
export type PurchaseResult = { spent: number; bought: string[]; sparks: number };

export const toLook = (a: Avatar): AvatarLook => ({ palloloCode: a.body, flip: a.flip, bg: a.bg, hairColor: a.hc, say: a.say, equipped: { ...a.eq } });
// 좌우 바꾸기는 뺐어요 — 서버에 뒤집힌 값이 남아 있어도 기본 방향으로 그려요
export const fromLook = (l: AvatarLook): Avatar => ({ body: l.palloloCode, flip: false, bg: l.bg, hc: l.hairColor, say: l.say, eq: { ...l.equipped } });

/** 서버 상태를 기기에 넣어요 (모습). 스파크 잔액은 여기 넣지 않고 GET /me/sparks 쿼리(api/use-sparks)가 단일 출처예요 */
export function applyServer(s: MyAvatarState) {
  applyAvatarState({ saved: fromLook(s.look) });
}

/** 서버 오류 코드 (openapi `POST /me/avatar` error) */
export const INSUFFICIENT_SPARKS = 'insufficient_sparks';
export const PRICE_CHANGED = 'price_changed';

/**
 * POST /me/avatar — 저장하기 하나로 끝내요. 안 가진 것 중 살 수 있는 것만 스파크를 빼고 저장해요 (살 게 없으면 그냥 저장).
 * expectedCost = 화면에 보여 주고 확인받은 '새 아이템' 합계 (살 게 없으면 0). 서버 합계가 더 크면 409 price_changed.
 * 응답을 못 받고 다시 보내도, 이미 산 것은 가진 것이라 두 번 빼지 않아요.
 */
export function saveAvatar(d: Avatar, expectedCost: number): Promise<PurchaseResult> {
  if (apiConfig.useMock)
    return mock('saveAvatar', () => {
      const { cost } = avatarCost(d, getOwned());
      if (cost > expectedCost) throw new ApiError({ kind: 'client', status: 409, code: PRICE_CHANGED, message: '필요한 스파크가 바뀌었어요' });
      const r = buyAndSave(d);
      if (!r.ok) throw new ApiError({ kind: 'client', status: 409, code: INSUFFICIENT_SPARKS, message: `스파크가 ${r.short.toLocaleString()}개 모자라요` });
      return { spent: r.cost, bought: r.need, sparks: getMe().sparks };
    });
  return http.post<MyAvatarState & PurchaseResult>('/me/avatar', { look: toLook(d), expectedCost }).then((res) => {
    applyServer(res);
    return { spent: res.spent, bought: res.bought, sparks: res.sparks };
  });
}

/** 34 GET /me/avatar — 저장한 모습 · 스파크 (가짜 서버는 이 기기에 남긴 값) */
export function fetchMyAvatar({ signal }: { signal?: AbortSignal } = {}): Promise<MyAvatarState> {
  if (apiConfig.useMock) return mock('myAvatar', () => ({ look: toLook(getMyAvatar()), sparks: getMe().sparks }));
  return http.get<MyAvatarState>('/me/avatar', { signal });
}
