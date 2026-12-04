/**
 * 포인트(P · 랭킹 점수) · 스파크(✦ · 상점 재화) 장부 — 가짜 서버. 맞는 API(예정): `POST /me/rewards` · `GET /me/rewards`.
 * 받을 때마다 한 줄(이벤트)을 남기고, 같은 이벤트 id 는 두 번 받지 않아요 (서버도 id 로 중복을 막아요).
 * 잔액은 state/me 의 weekPoints · sparks 에 같이 반영해서 마이 · 랭킹 · 꾸미기가 바로 바뀌어요.
 *
 * 얼마를 주는지는 부르는 쪽 데이터에 있어요 (단계 xp · ATTEND_POINTS · SPARK_ATTEND). 여기는 규칙을 만들지 않아요.
 * 스파크 주는 규칙은 state/sparks 한 곳 (주간 랭킹 TOP 3 · 프로 출석률은 서버만).
 */
import { apiConfig } from '@/api/config';
import { createStore } from '@/lib/store';

import { getMe, updateMe } from './me';

/**
 * 포인트 · 스파크를 기기에서 셈하는지 — 가짜 서버(mock)에서만 (2026-12-03).
 * 실서버에선 앱이 주고 · 셈하지 않아요: 서버가 모르는 숫자(+P · 스파크 +N · 주간 랭킹 마감 · 시즌 보상)를 보이지 않게.
 * 실서버 잔액은 GET /me/sparks · 랭킹은 서버 값을 그대로 그려요.
 */
export const deviceRewards = () => apiConfig.useMock;

export type Currency = 'points' | 'sparks';

/**
 * 왜 받았는지. 늘리기만 해요 (서버 enum 과 같게).
 * step: 단계 처음 끝냄 · speed: 빠른 답 보너스 · skip: 구간 건너뛰기(테스트 통과) · attend: 세션 출석 · shop: 꾸미기 상점에서 씀
 * goal: 오늘 목표 달성 · meet: 번개 · 정기 모임 참여 · post: 첫 글 · 첫 인사 · streak: 7일 연속 학습 · rank: 주간 랭킹 TOP 3 (모두 스파크)
 */
export type RewardType = 'step' | 'speed' | 'skip' | 'attend' | 'shop' | 'goal' | 'meet' | 'post' | 'streak' | 'rank';

export type RewardEvent = {
  /** 이벤트 id — 같은 일로 두 번 받지 않게 (예: 'step:1:1:pat' · 'attend:2026-11-23:1'). 화폐마다 한 번 */
  id: string;
  type: RewardType;
  currency: Currency;
  /** 받으면 +, 쓰면 - */
  amount: number;
  /** 기록한 시각 (ms) */
  at: number;
};

// 기기에 남아요 — 앱을 다시 켜도 같은 단계 · 출석으로 두 번 받지 않게
const store = createStore<{ events: RewardEvent[] }>({ events: [] }, { persist: { key: 'ledger' } });

export const useRewards = () => store.useStore((s) => s.events);
export const listRewards = (currency?: Currency) => store.get().events.filter((e) => !currency || e.currency === currency);
/** 같은 id 라도 포인트 · 스파크는 따로 받아요 (출석 한 번 → +30P · +50✦) */
export const hasReward = (id: string, currency: Currency = 'points') => store.get().events.some((e) => e.id === id && e.currency === currency);

/** 장부에 한 줄 남기고 잔액에 더해요. 이미 받은 id · 0 이면 아무것도 안 하고 false */
export function award(e: Omit<RewardEvent, 'at'> & { at?: number }): boolean {
  if (!deviceRewards()) return false; // 실서버면 기기에서 주지 않아요
  if (!e.amount || hasReward(e.id, e.currency)) return false;
  const event: RewardEvent = { ...e, at: e.at ?? Date.now() };
  store.set((s) => ({ events: [...s.events, event] }));
  const me = getMe();
  if (e.currency === 'points') updateMe({ weekPoints: me.weekPoints + e.amount });
  else updateMe({ sparks: me.sparks + e.amount });
  return true;
}

/** 포인트 받기 (편하게 쓰는 짧은 이름) */
export const awardPoints = (id: string, type: RewardType, amount: number) => award({ id, type, currency: 'points', amount });
export const awardSparks = (id: string, type: RewardType, amount: number) => award({ id, type, currency: 'sparks', amount });

/** 받은 것을 도로 가져가요 (모임 참여 취소 등 · 가짜 서버의 회수). 장부에서 지우고 잔액에서 빼요 → 같은 id 를 다시 받을 수 있어요. 없으면 false */
export function revokeReward(id: string, currency: Currency): boolean {
  if (!deviceRewards()) return false;
  const e = store.get().events.find((x) => x.id === id && x.currency === currency);
  if (!e) return false;
  store.set((s) => ({ events: s.events.filter((x) => x !== e) }));
  const me = getMe();
  if (currency === 'points') updateMe({ weekPoints: me.weekPoints - e.amount });
  else updateMe({ sparks: me.sparks - e.amount });
  return true;
}

/** 지금 장부 자리 — 축하 화면이 '이번에 받은 스파크'를 셀 때 (sparksSince) */
export const rewardMark = () => store.get().events.length;
/** rewardMark() 뒤로 받은 스파크 합 (오늘 목표 · 연속 학습 …) */
export const sparksSince = (mark: number) =>
  store
    .get()
    .events.slice(mark)
    .reduce((n, e) => n + (e.currency === 'sparks' && e.amount > 0 ? e.amount : 0), 0);

/** 테스트용: 장부 비우기 (잔액은 건드리지 않아요) */
export const resetLedger = () => store.set({ events: [] });
