/**
 * 홈 스터디 맵을 어느 과로 옮길지 — 홈 맵에서 연 레슨이 과를 다 끝내고 [다음 과 보기]를 누르면 남겨요.
 * 홈 스터디 맵(레슨 뒤에 그대로 떠 있어요)이 받아 그 과 칩으로 넘어간 뒤 지워요. 잠깐 쓰는 값이라 기기에 남기지 않아요.
 */
import { createStore } from '@/lib/store';

export type HomeMapFocus = { lv: number; unit: number };

const store = createStore<HomeMapFocus | null>(null);

export const focusHomeUnit = (f: HomeMapFocus) => store.set(f);

/** 옮겨 달라는 알림을 받아요 (받으면 지워서 한 번만). 돌려주는 함수로 그만 받기 */
export const onHomeFocus = (cb: (f: HomeMapFocus) => void) =>
  store.subscribe(() => {
    const f = store.get();
    if (!f) return;
    store.set(null);
    cb(f);
  });
