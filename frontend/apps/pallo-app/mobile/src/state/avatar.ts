/**
 * 내 캐릭터 꾸미기 — 저장한 모습 · 가진 아이템. 맞는 API: `GET · POST /me/avatar`.
 * 담당: 마이 A. 스파크 잔액은 state/me 의 sparks 를 같이 써요.
 * 저장하기 전 고르는 중인 모습(draft)은 꾸미기 화면이 들고 있어요 — [원래대로] = 여기 저장된 모습.
 */
import { AV_BG, AV_ITEM, AV_OWN0, avFresh, type AvBg, type AvCat, type Avatar, type AvItem } from '@/data/my';
import { createStore } from '@/lib/store';
import { avBgs, avItem } from '@/state/av-catalog';
import { award } from '@/state/ledger';
import { getMe } from '@/state/me';

type AvatarState = { saved: Avatar; own: string[] };

// 기기에 남아요 (프로토타입 `pallo-av`)
const store = createStore<AvatarState>({ saved: avFresh(), own: AV_OWN0 }, { persist: { key: 'avatar', load: loadAvatar } });

/** 저장된 모습 · 가진 것 확인: 아이템 목록이 바뀌어 없어진 것은 빼고, 새로 생긴 기본 아이템은 더해요 */
function loadAvatar(saved: unknown, initial: AvatarState): AvatarState {
  if (!saved || typeof saved !== 'object') return initial;
  const s = saved as Partial<AvatarState>;
  const a = s.saved;
  if (!a || typeof a !== 'object' || !a.eq) return initial;
  const fresh = avFresh();
  const eq = { ...fresh.eq };
  (Object.keys(eq) as AvCat[]).forEach((cat) => {
    const id = a.eq[cat];
    if (id === null || (typeof id === 'string' && AV_ITEM[id])) eq[cat] = id;
  });
  // 예전 저장값(몸 = color · 직접 고른 '#…' 배경 색)은 버리고 팔로로 code · 배경 code 만 남겨요. 머리 색 hc 는 '#RRGGBB' 면 그대로
  const old = a as Partial<Avatar> & { color?: unknown };
  const want = typeof old.body === 'string' ? old.body : old.color;
  // 팔로로는 서버가 정해요(app-hub 에서 새로 올릴 수 있어요) — code 면 그대로 두고, 그림은 서버 카탈로그에서 찾아요
  const body = typeof want === 'string' && want && !want.startsWith('#') ? want : fresh.body;
  const bg = typeof a.bg === 'string' && AV_BG.some((b) => b.id === a.bg) ? a.bg : fresh.bg;
  const hc = typeof a.hc === 'string' && /^#[0-9A-Fa-f]{6}$/.test(a.hc) ? a.hc : fresh.hc;
  const own = Array.isArray(s.own) ? [...new Set([...AV_OWN0, ...s.own.filter((k): k is string => typeof k === 'string')])] : initial.own;
  return {
    saved: { body, bg, hc, eq, say: typeof a.say === 'string' ? a.say : '', flip: false }, // 좌우 바꾸기는 뺐어요 — 예전에 뒤집어 둔 캐릭터도 기본 방향으로
    own,
  };
}

/** 저장된 내 모습 (홈 맵 · 마이 · 프로필 · 랭킹이 같이 써요) */
export const useMyAvatar = () => store.useStore((s) => s.saved);
export const getMyAvatar = () => store.get().saved;
export const useOwned = () => store.useStore((s) => s.own);
export const getOwned = () => store.get().own;

/** 가진 것만 고를 수 있어요 (프로토타입 avOwn) */
export const isOwned = (own: readonly string[], key: string) => own.includes(key);

export const cloneAvatar = (a: Avatar): Avatar => ({ ...a, eq: { ...a.eq } });

/** 새로 사야 하는 것 합계 · 이름 (프로토타입 avCost) — 몸(팔로로)은 꾸미기에서 바꾸지 않아요 */
export function avatarCost(d: Avatar, own: readonly string[]) {
  let cost = 0;
  const need: string[] = [];
  if (!isOwned(own, 'bg:' + d.bg)) {
    const b = avBgs().find((k) => k.id === d.bg);
    if (b) {
      cost += b.price;
      need.push(b.name);
    }
  }
  Object.values(d.eq).forEach((id) => {
    const it = id ? avItem(id) : null;
    if (it && !isOwned(own, it.id)) {
      cost += it.price;
      need.push(it.name);
    }
  });
  return { cost, need };
}

const RAND_CATS: AvCat[] = ['hair', 'eye', 'hat', 'face', 'wear', 'mitt', 'shoe', 'hand', 'acc', 'fx'];

/**
 * 꾸미기 [랜덤]: 지금 스파크로 바로 살 수 있는 조합만 골라요.
 * 가진 것은 언제나 후보 · 안 가진 것은 잠기지 않았고 남은 예산 안일 때만 (고를 때마다 예산을 빼요).
 * 칸 순서를 섞어서 앞 칸이 예산을 늘 먼저 쓰지 않게 해요. budget 을 모르면(잔액 아직 못 받음) 0 — 가진 것 · 무료만.
 * 머리 색(hc) · 몸 · 말풍선은 건드리지 않아요.
 */
export function randomLook(
  cur: Avatar,
  { items, bgs, own, budget, rand = Math.random }: { items: readonly AvItem[]; bgs: readonly AvBg[]; own: readonly string[]; budget: number | undefined; rand?: () => number },
): Avatar {
  const x = cloneAvatar(cur);
  let left = Math.max(0, budget ?? 0);
  const pick = <T,>(L: readonly T[]) => L[Math.floor(rand() * L.length)];
  const can = (key: string, price: number, lock?: string) => isOwned(own, key) || (!lock && price <= left);
  const take = (key: string, price: number) => {
    if (!isOwned(own, key)) left -= price;
  };

  const slots: (AvCat | 'bg')[] = [...RAND_CATS, 'bg'];
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }

  for (const s of slots) {
    if (s === 'bg') {
      // 가진 배경은 늘 후보라 비는 건 카탈로그가 비었을 때뿐 — 그땐 지금 배경 그대로
      const L = bgs.filter((b) => can('bg:' + b.id, b.price, b.lock));
      if (!L.length) continue;
      const b = pick(L);
      x.bg = b.id;
      take('bg:' + b.id, b.price);
      continue;
    }
    const L = items.filter((i) => (s === 'hair' ? i.hair : i.cat === s && !i.hair) && can(i.id, i.price, i.lock));
    if (!L.length || rand() < (s === 'hair' ? 0.3 : 0.25)) {
      x.eq[s] = null;
      continue;
    }
    const it = pick(L);
    x.eq[s] = it.id;
    take(it.id, it.price);
  }
  return x;
}

const look = (a: Avatar) => JSON.stringify([a.body, a.bg, a.hc, a.eq, a.flip, a.say]);
export const avatarChanged = (d: Avatar, saved: Avatar) => look(d) !== look(saved);

/**
 * 몸(팔로로)만 바꿔 저장 — 가입 끝에 캐릭터 고르기에서 고른 팔로로를 옮겨요.
 * 서버는 POST /onboarding 의 palloloCode 로 이미 몸을 정했고, 다음 GET /me/avatar 도 같은 값을 줘요.
 */
export function setAvatarBody(body: string) {
  store.set((s) => ({ ...s, saved: { ...cloneAvatar(s.saved), body } }));
}

/** 사고 저장하기: 스파크가 모자라면 저장하지 않고 모자란 수를 돌려줘요 */
export function buyAndSave(d: Avatar): { ok: true; cost: number; need: string[] } | { ok: false; short: number } {
  const { own } = store.get();
  const { cost, need } = avatarCost(d, own);
  const sparks = getMe().sparks;
  if (cost > sparks) return { ok: false, short: cost - sparks };
  const add = ['bg:' + d.bg, ...Object.values(d.eq).filter((x): x is string => !!x)].filter((k) => !isOwned(own, k));
  award({ id: `shop:${Date.now()}`, type: 'shop', currency: 'sparks', amount: -cost });
  store.set({ saved: cloneAvatar(d), own: [...own, ...add] });
  return { ok: true, cost, need };
}

/** 보상으로 받은 아이템을 가진 것에 넣어요 (스파크는 그대로 · state/rewards grantReward) */
export function grantAvatarItems(keys: readonly string[]) {
  store.set((s) => ({ ...s, own: [...new Set([...s.own, ...keys])] }));
}

/** 서버가 돌려준 모습 · 가진 것으로 바꿔요 (api/avatar.ts — POST /me/avatar 응답) */
export function applyAvatarState(s: { saved: Avatar; own: readonly string[] }) {
  store.set({ saved: cloneAvatar(s.saved), own: [...new Set([...AV_OWN0, ...s.own])] });
}
