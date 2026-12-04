/**
 * 시즌 보상 진행 · 받은 보상 (data/rewards 규칙). 기기에 남아요.
 * 지금은 서버가 없어서 진행은 샘플이고, 개발용 ?reward=santa 로 '받음'을 흉내 내요.
 * 서버가 생기면 GET /me/rewards 응답으로 progress · got 를 채우고, 받은 창을 닫으면 POST /me/rewards/{id}/seen.
 */
import { addNoti } from '@/components/home/noti-state';
import { LAUNCH } from '@/constants/launch';
import { PRO_REWARDS, REWARD, REWARDS, isProRewardItem } from '@/data/rewards';
import { createStore } from '@/lib/store';
import { isPro as isProOf } from '@/state/access';
import { grantAvatarItems, isOwned, useOwned } from '@/state/avatar';
import { deviceRewards } from '@/state/ledger';
import { useMe } from '@/state/me';

type RewardState = {
  /** 규칙마다 지금까지 센 수 */
  progress: Record<string, number>;
  /** 받은 때 (ms) */
  got: Record<string, number>;
  /** 받은 창을 본 보상 */
  seen: Record<string, true>;
};

/**
 * 처음 진행: 규칙마다 0. 샘플로 산타 세트는 12월 출석 4일 · 프로 무대는 1달 채운 모습.
 * 12월 출석 수는 아직 앱에 실제 값이 없어요 (오늘 스터디 API 는 오늘 것만) — 서버가 생기면 GET /me/rewards 값으로 바꿔요.
 */
const fresh = (): RewardState => ({ progress: { ...Object.fromEntries(REWARDS.map((r) => [r.id, 0])), santa: 4, 'pro-stage': 1 }, got: {}, seen: {} });

const store = createStore<RewardState>(fresh(), { persist: { key: 'rewards' } });

export const useRewards = store.useStore;

/** 아직 안 본 받은 보상 하나 (받은 창에 띄워요) */
export const useUnseenReward = () => store.useStore((s) => Object.keys(s.got).find((id) => !s.seen[id]) ?? null);

/** 받침 있으면 '을', 없으면 '를' (황금 왕관을 · 산타 세트를) */
const eul = (w: string) => {
  const c = w.charCodeAt(w.length - 1) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 ? '을' : '를';
};

/** 보상 지급: 아이템을 가진 것에 넣고 · 받은 창 · 알림 (서버가 자동 지급한 결과를 받았을 때와 같아요). 처음 받았으면 true
 * noti: false 면 알림은 부르는 쪽이 따로 (주간 랭킹처럼 스파크와 한 줄로 알릴 때) */
export function grantReward(id: string, { noti = true }: { noti?: boolean } = {}): boolean {
  const r = REWARD[id];
  if (!deviceRewards()) return false; // 실서버: 서버 보상(GET /me/rewards)이 생길 때까지 기기에서 주지 않아요 (2026-12-03)
  if (!r || store.get().got[id]) return false;
  if (r.pro && !LAUNCH.proRewards) return false; // 프로 보상 아이템은 아직 숨김 (constants/launch)
  grantAvatarItems(r.items);
  store.set((s) => ({ ...s, progress: { ...s.progress, [id]: r.need }, got: { ...s.got, [id]: Date.now() } }));
  if (noti) addNoti({ id: `reward-${id}`, kind: 'event', icon: 'flag', text: `${r.pro ? '프로 보상' : '시즌 보상'} · ${r.name}${eul(r.name)} 받았어요! ${r.rule}${eul(r.rule)} 채웠어요. 내 리워드에서 볼 수 있어요`, time: '방금', href: '/me/rewards', read: false });
  return true;
}

export { eul };

export const markRewardSeen = (id: string) => store.set((s) => ({ ...s, seen: { ...s.seen, [id]: true } }));

/** 개발용: 받은 보상을 처음 상태로 (다시 흉내 낼 때) */
export const resetRewards = () => store.set(fresh());

/**
 * 꾸미기에 보여 줄 아이템인지: 프로만 받는 보상 아이템은 이미 받은 사람에게만 보여요
 * (앱에 프로 역할이 없어졌어요 · 받은 건 계속 내 아이템이에요). LAUNCH.proRewards 가 false 면 아무에게도 안 보여요.
 */
export function useShowsAvItem() {
  const isPro = useMe(isProOf);
  const own = useOwned();
  return (key: string) => isPro || !isProRewardItem(key) || (LAUNCH.proRewards && isOwned(own, key));
}

/** 프로 출석률 보상 아이템마다 받았는지 · 지금 진행 (PRO'S NOTE 출석률 박스 아래 줄) */
export function useProRewards() {
  const s = store.useStore();
  return PRO_REWARDS.map((r) => ({ rule: r, got: !!s.got[r.id], progress: Math.min(r.need, s.progress[r.id] ?? 0) }));
}
