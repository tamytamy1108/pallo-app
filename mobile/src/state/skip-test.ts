/**
 * 구간 건너뛰기 레벨 테스트 통과 알림 — 테스트 화면(app/skip-test)이 통과하면 남기고,
 * 홈 스터디 맵(테스트 화면 뒤에 그대로 떠 있어요)이 받아 그 구역까지 완료 처리 · 축하 화면을 띄운 뒤 지워요. 잠깐 쓰는 값이라 기기에 남기지 않아요.
 * 실서버: 맵이 완료 처리하는 단계(markDone)를 하나씩 보내지 않고 POST /me/progress/skip-test 한 번으로 보내요 (state/progress skipBatch).
 */
import { createStore } from '@/lib/store';

import { skipBatch } from './progress';

export type SkipPass = { lv: number; unit: number; stage: number };

const store = createStore<SkipPass | null>(null);

export const passSkipTest = (p: SkipPass) => skipBatch(p.lv, p.unit, p.stage, () => store.set(p));

/** 통과 알림을 받아요 (받으면 지워서 한 번만). 돌려주는 함수로 그만 받기 */
export const onSkipPass = (cb: (p: SkipPass) => void) =>
  store.subscribe(() => {
    const p = store.get();
    if (!p) return;
    store.set(null);
    cb(p);
  });
