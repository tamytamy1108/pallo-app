/**
 * 챕터 보상 상자: 이미 연 상자 (이슈 #7). 키 `${레벨}:${과}` — 진도 키(stepKey)의 앞 두 칸과 같아요.
 * 한 번 연 상자는 맵에서 열린 모습으로 보이고, 다시 누르면 받은 보상을 바로 보여 줘요.
 * 가짜 서버: 앱을 켜 둔 동안만 기억해요.
 * 실서버: 로그인 뒤 api/use-learn-progress-sync 가 GET /me/progress 의 chests 로 갈아 끼우고(replaceChests),
 * 열 때는 여기 먼저 열고 POST /me/progress/textbooks/{id}/sets/{n}/chest 로 보내요(멱등). 실패하면 닫고 알려요.
 * 서버 교재가 없는 과(일본어 교재 등)는 지금처럼 켜 둔 동안만. 보상 지급(XP · 배지)은 아직 앱 예시 값이에요.
 */
import { createStore } from '@/lib/store';

const store = createStore<Record<string, true>>({});

export const chestKey = (lv: number | string, unit: number | string) => `${lv}:${unit}`;
export const useChestOpened = (key: string) => store.useStore((s) => key in s);
export const isChestOpened = (key: string) => key in store.get();
export function markChestOpened(key: string) {
  const first = !(key in store.get());
  store.set((s) => (key in s ? s : { ...s, [key]: true }));
  const r = remote;
  if (!r || !first) return;
  const [lv, unit] = key.split(':').map(Number);
  if (!Number.isInteger(lv) || !Number.isInteger(unit)) return;
  sending.add(key);
  r.open(lv, unit)
    .then((ok) => {
      if (!ok) localOnly.add(key);
    })
    .catch((e: unknown) => {
      store.set((s) => {
        const { [key]: _drop, ...rest } = s;
        return rest;
      });
      r.failed(e);
    })
    .finally(() => sending.delete(key));
}

/** 서버로 보내는 곳 — 서버에 이을 수 없는 과면 false, 실패하면 던져요 */
export type ChestRemote = { open: (lv: number, unit: number) => Promise<boolean>; failed: (e: unknown) => void };
let remote: ChestRemote | null = null;
const sending = new Set<string>();
const localOnly = new Set<string>();

export function connectChestRemote(r: ChestRemote) {
  remote = r;
  return () => {
    if (remote !== r) return;
    remote = null;
    store.set({});
  };
}

/** 서버가 준 연 상자로 갈아 끼워요 (보내는 중 · 서버에 이을 수 없는 상자는 그대로) */
export function replaceChests(keys: string[]) {
  store.set((s) => {
    const next: Record<string, true> = {};
    keys.forEach((k) => (next[k] = true));
    Object.keys(s).forEach((k) => {
      if (sending.has(k) || localOnly.has(k)) next[k] = true;
    });
    return next;
  });
}
