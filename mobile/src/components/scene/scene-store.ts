/**
 * 상황 장면 화면끼리 나누는 작은 상태 (가짜 데이터용 · 기기에 남아요).
 * 프로토타입 ST.qLv(고른 난이도) · ST.qBest(장면 · 레벨별 최고 기록) · ST.pos(퀴즈 멈춘 곳).
 * 맞는 API: 19 `/me/progress` · 20 `/me/progress/:lesson/:step` (실제 앱은 서버 진도에 함께 저장해요).
 */
import { createContext, useContext } from 'react';

import { createStore } from '@/lib/store';
import { DEFAULT_TIER_LV, tierOf, type QuizLevel } from '@/data/situation';
import { getMe, useMe, type Me } from '@/state/me';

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
  /** 장면 id → 퀴즈 멈춘 곳 */
  quizPos: Record<string, QuizPos>;
};

const INITIAL: SceneState = { qLv: {}, best: {}, quizPos: {} };

const store = createStore<SceneState>(INITIAL, {
  persist: {
    key: 'scene',
    // 예전에는 난이도가 모든 언어에 하나(숫자)였어요 → 버리고 언어마다 내 레벨에서 다시 시작해요
    load: (saved, initial) => {
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return initial;
      const v = saved as Partial<SceneState> & { qLv?: unknown };
      const qLv = v.qLv && typeof v.qLv === 'object' && !Array.isArray(v.qLv) ? (v.qLv as SceneState['qLv']) : {};
      return { qLv, best: v.best ?? {}, quizPos: v.quizPos ?? {} };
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

export const getQuizPos = (sceneId: string): QuizPos | undefined => store.get().quizPos[sceneId];
export const useQuizPos = (sceneId: string) => store.useStore((s) => s.quizPos[sceneId]);
export const saveQuizPos = (sceneId: string, pos: QuizPos) => store.set((s) => ({ ...s, quizPos: { ...s.quizPos, [sceneId]: pos } }));
export const clearQuizPos = (sceneId: string) =>
  store.set((s) => {
    if (!s.quizPos[sceneId]) return s;
    const { [sceneId]: _drop, ...rest } = s.quizPos;
    return { ...s, quizPos: rest };
  });

// 오늘 목표는 state/today-goal 한 곳에서 세요 (markDone 이 적어요)
