/**
 * 상황 장면 화면끼리 나누는 작은 상태 (가짜 데이터용 · 기기에 남아요).
 * 프로토타입 ST.qLv(고른 난이도) · ST.qBest(장면 · 레벨별 최고 기록) · ST.pos(퀴즈 멈춘 곳).
 * 맞는 API: 19 `/me/progress` · 20 `/me/progress/:lesson/:step` (실제 앱은 서버 진도에 함께 저장해요).
 */
import { createContext, useContext } from 'react';

import { createStore } from '@/lib/store';
import { DEFAULT_TIER_LV, sceneStepKey, tierOf, type QuizLevel } from '@/data/situation';
import { getMe, useMe, type Me } from '@/state/me';
import { moveDone, movePos } from '@/state/progress';

/** 퀴즈 멈춘 곳 — 다시 열면 그 문제부터 (프로토타입 saveStepPos) */
export type QuizPos = { i: number; right: number; order: number[]; res: (boolean | undefined)[]; lv: QuizLevel };

type SceneState = {
  /**
   * 언어별로 마지막에 고른 난이도 (맵 lang 번호 → 레벨) — 영어는 Lv.4 · 일본어는 Lv.0 처럼 언어마다 실력이 달라서 따로 기억해요.
   * 아직 안 고른 언어는 내 레벨로 정해요 (myTierLv)
   */
  qLv: Partial<Record<number, QuizLevel>>;
  /** 장면 id → 레벨 → 최고 맞힌 수 (예전엔 장면 제목이라 영어 · 일본어 맵의 같은 이름 장면이 겹쳤어요) */
  best: Record<string, Partial<Record<QuizLevel, number>>>;
  /** quizPosKey(장면 id, 난이도) → 퀴즈 멈춘 곳 (난이도마다 따로 · 예전엔 장면 id 하나) */
  quizPos: Record<string, QuizPos>;
  /** 난이도별 진도로 옮겼는지 (moveToTiers · 한 번만) */
  tiers?: boolean;
};

const INITIAL: SceneState = { qLv: {}, best: {}, quizPos: {}, tiers: true };

const store = createStore<SceneState>(INITIAL, {
  persist: {
    key: 'scene',
    // 예전에는 난이도가 모든 언어에 하나(숫자)였어요 → 버리고 언어마다 내 레벨에서 다시 시작해요
    load: (saved, initial) => {
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return initial;
      const v = saved as Partial<SceneState> & { qLv?: unknown };
      const qLv = v.qLv && typeof v.qLv === 'object' && !Array.isArray(v.qLv) ? (v.qLv as SceneState['qLv']) : {};
      return { qLv, best: v.best ?? {}, quizPos: v.quizPos ?? {}, tiers: v.tiers === true };
    },
  },
});

/** 맵 lang 번호 (data/library LANGS 순서 — 0 영어 · 1 일본어 · 2 중국어 · 3 스페인어) ↔ 내 공부 언어 */
const LANG_NO = { en: 0, ja: 1, zh: 2, es: 3 } as const;
/** 일본어 교재 레벨 코드는 10 ~ 14 (data/ja/levels JA_LV) */
const JA_LV_BASE = 10;

/**
 * 아직 안 고른 언어의 처음 난이도: 내가 공부하는 언어면 내 레벨로 (Lv.0 · 1 초급 · Lv.2 중급 · Lv.3 · 4 고급, 두 레벨이면 낮은 쪽),
 * 공부하지 않는 언어는 초급부터.
 */
export function myTierLv(me: Pick<Me, 'lang' | 'lvs'>, lang: number): QuizLevel {
  if (LANG_NO[me.lang] !== lang || !me.lvs.length) return DEFAULT_TIER_LV;
  const lv = Math.min(...me.lvs.map((x) => (x >= JA_LV_BASE ? x - JA_LV_BASE : x)));
  return lv >= 3 ? 3 : lv === 2 ? 2 : 1;
}

/** 지금 상황 퀴즈 · 미션 문장 레벨 (프로토타입 sitQLv) — 늘 하 · 중 · 상 중 하나 */
export const quizLevelOf = (s: SceneState, lang: number, fallback: QuizLevel): QuizLevel => tierOf(s.qLv[lang] ?? fallback).lv;

/**
 * 퀘스트 화면 · 단계 화면이 보는 맵의 언어 (화면 맨 위에서 맵 lang 으로 감싸요).
 * 그 안의 useQuizLevel() · useSetQuizLevel() 은 이 언어의 난이도를 써요
 */
export const SceneLang = createContext(0);

/** 이 언어(없으면 감싼 맵 언어)의 난이도 */
export function useQuizLevel(lang?: number) {
  const ctx = useContext(SceneLang);
  const L = lang ?? ctx;
  const fallback = useMe((m) => myTierLv(m, L));
  return store.useStore((s) => quizLevelOf(s, L, fallback));
}
export const getQuizLevel = (lang: number) => quizLevelOf(store.get(), lang, myTierLv(getMe(), lang));

/** 난이도 고르기 (라이브러리 장면 카드 · 장면 화면 미션 칸 · 다른 난이도로 다시 풀기) — 그 언어에만 남아요 */
export const setQuizLevel = (lang: number, lv: QuizLevel) => store.set((s) => ({ ...s, qLv: { ...s.qLv, [lang]: lv } }));
/** 감싼 맵 언어의 난이도 바꾸기 */
export function useSetQuizLevel() {
  const lang = useContext(SceneLang);
  return (lv: QuizLevel) => setQuizLevel(lang, lv);
}

export const saveBest = (sceneId: string, lv: QuizLevel, right: number) =>
  store.set((s) => {
    const was = s.best[sceneId] ?? {};
    return { ...s, best: { ...s.best, [sceneId]: { ...was, [lv]: Math.max(was[lv] ?? 0, right) } } };
  });

/** 퀴즈 멈춘 곳 키: 난이도마다 따로 ('travel-1@2') — 중급에서 멈춘 퀴즈가 초급 퀴즈를 열 때 이어지지 않게 */
export const quizPosKey = (sceneId: string, lv: QuizLevel) => `${sceneId}@${tierOf(lv).lv}`;
export const getQuizPos = (sceneId: string, lv: QuizLevel): QuizPos | undefined => store.get().quizPos[quizPosKey(sceneId, lv)];
export const useQuizPos = (sceneId: string, lv: QuizLevel) => store.useStore((s) => s.quizPos[quizPosKey(sceneId, lv)]);
export const saveQuizPos = (sceneId: string, pos: QuizPos) => store.set((s) => ({ ...s, quizPos: { ...s.quizPos, [quizPosKey(sceneId, pos.lv)]: pos } }));
export const clearQuizPos = (sceneId: string, lv: QuizLevel) =>
  store.set((s) => {
    const key = quizPosKey(sceneId, lv);
    if (!s.quizPos[key]) return s;
    const { [key]: _drop, ...rest } = s.quizPos;
    return { ...s, quizPos: rest };
  });

/**
 * 난이도별 진도로 옮기기 (2026-12-04 · 앱이 뜰 때 한 번).
 * 예전 단계 기록은 난이도 없이 하나 → 초급 키와 같아서 그대로 초급으로 보여요.
 * 난이도를 아는 것만 그 난이도로: 상황 퀴즈는 레벨별 최고 기록(best)이 남아 있어서, 끝낸 퀴즈를 그 레벨들에 표시해요 (초급 기록이 없으면 초급에서는 빼요).
 * 멈춘 퀴즈도 멈춘 레벨로 옮겨요.
 */
export function moveToTiers() {
  const s = store.get();
  if (s.tiers) return;
  Object.entries(s.best).forEach(([sceneId, byLv]) => {
    const tiers = [...new Set(Object.keys(byLv).map((k) => tierOf(Number(k) as QuizLevel).lv))];
    if (!tiers.length) return;
    const legacy = sceneStepKey(sceneId, 'exq', DEFAULT_TIER_LV);
    const others = tiers.filter((t) => t !== DEFAULT_TIER_LV);
    others.forEach((t, i) => moveDone(legacy, sceneStepKey(sceneId, 'exq', t), tiers.includes(DEFAULT_TIER_LV) || i < others.length - 1));
  });
  const quizPos: Record<string, QuizPos> = {};
  Object.entries(s.quizPos).forEach(([key, pos]) => {
    if (key.includes('@')) {
      quizPos[key] = pos;
      return;
    }
    // 예전 Lv.0 · Lv.4 로 저장된 자리는 그 단계(초급 · 고급)로 바꿔 둬요 — 다시 열 때 옛 형식 문제가 나오지 않게 (점검 2026-12-05)
    quizPos[quizPosKey(key, pos.lv)] = { ...pos, lv: tierOf(pos.lv).lv };
    movePos(sceneStepKey(key, 'exq', DEFAULT_TIER_LV), sceneStepKey(key, 'exq', pos.lv));
  });
  store.set((cur) => ({ ...cur, quizPos, tiers: true }));
}
moveToTiers();

// 오늘 목표는 state/today-goal 한 곳에서 세요 (markDone 이 적어요)
