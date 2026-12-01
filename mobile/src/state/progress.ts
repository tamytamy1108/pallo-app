/**
 * 학습 진도: 끝낸 단계 · 멈춘 곳(이어서 하기) · 상황 맵 도장 · 오늘 목표. 맞는 API: 19 `/me/progress` · 20 `/me/progress/:lesson/:step`
 * 담당: 레슨 A. 레슨 B · 상황 장면은 끝낼 때 markDone · 멈출 때 savePos, 홈 · 라이브러리는 읽기만 해요.
 * 함수 이름 · 키 모양은 바꾸지 않아요(늘리기만).
 * 지금은 기기에 저장해서 앱을 껐다 켜도 이어져요. 실서비스: 서버에 저장해서 다른 기기에서도 이어져야 해요.
 */
import { packValue, unpackValue } from '@/lib/device-storage';
import { apiConfig } from '@/api/config';
import { createStore } from '@/lib/store';

import { SPARK_GOAL } from '@/data/home';

import { awardSparks } from './ledger';
import { sparkStreak } from './sparks';
import { DAILY_GOAL, dayKey, recordToday } from './today-goal';

export { DAILY_GOAL, getTodayDone, useTodayDone } from './today-goal';

/** 단계 키: `${레벨}:${과}:${단계 id}` (예: '1:1:pat'). 상황 장면: `scene:${장면 id}`. 단계 id · 장면 id 는 프로토타입 데이터의 id 그대로 */
export const stepKey = (lv: number | string, unit: number | string, step: string) => `${lv}:${unit}:${step}`;
export const sceneKey = (sceneId: string) => `scene:${sceneId}`;

type Progress = {
  done: Record<string, number>;
  pos: Record<string, number>;
  /** 멈춘 곳의 전체 문제 수 ('3/9까지 했어요') */
  posOf: Record<string, number>;
  /** 최고 기록 (짝 맞추기 걸린 초 · 빠른 답 보너스 등) */
  best: Record<string, number>;
  /** 마지막으로 연 단계 — 홈 스터디 맵이 여기서 시작해요 (프로토타입 ST.last) */
  last: LastStep | null;
};
export type LastStep = { lv: number; unit: number; step: string; at: number };
const store = createStore<Progress>({ done: {}, pos: {}, posOf: {}, best: {}, last: null }, { persist: { key: 'progress' } });

export const useIsDone = (key: string) => store.useStore((s) => key in s.done);
/** 키 앞부분이 같은 것 중 끝낸 개수 (예: '1:1:' → 1과에서 끝낸 단계 수) */
export const useDoneCount = (prefix: string) => store.useStore((s) => Object.keys(s.done).filter((k) => k.startsWith(prefix)).length);
export const isDone = (key: string) => key in store.get().done;
/** 앱에서 끝낸 학습 단계 수 (장면 도장은 빼요 — 오늘 목표와 같은 셈) → 마이 숫자 칸 '앱 학습' */
export const useLearnedStepCount = () => store.useStore((s) => Object.keys(s.done).filter((k) => !k.startsWith('scene:')).length);

/** 끝냈다고 기록해요. 처음 끝낸 거면 true (포인트 · 오늘 목표는 처음일 때만 · 오늘 목표는 state/today-goal) */
export function markDone(key: string) {
  const first = !(key in store.get().done);
  store.set((s) => ({
    ...s,
    done: first ? { ...s.done, [key]: Date.now() } : s.done,
    pos: omit(s.pos, key),
    posOf: omit(s.posOf, key),
  }));
  snaps.drop(key);
  // 장면 도장(sceneKey)은 단계가 아니라서 오늘 목표에 세지 않아요
  // 오늘 목표를 막 채웠으면 스파크 (하루 한 번 · 멱등키 goal:{날짜} — 서버는 goal:{memberId}:{날짜})
  // 그날 첫 단계로 연속 학습이 7의 배수가 되면 스파크 (그날 한 번 · state/sparks)
  if (first && !key.startsWith('scene:')) {
    if (recordToday(key) === DAILY_GOAL) awardSparks(`goal:${dayKey()}`, 'goal', SPARK_GOAL);
    sparkStreak(studyStreak(store.get().done), dayKey());
  }
  return first;
}

/** 멈춘 문제 번호를 남겨요 (문제를 넘길 때마다 · 그만둘 때) → 다시 열면 '이어서 할까요?'. total: 전체 문제 수 */
export const savePos = (key: string, index: number, total?: number) =>
  store.set((s) => ({ ...s, pos: { ...s.pos, [key]: index }, posOf: total == null ? s.posOf : { ...s.posOf, [key]: total } }));
export const useSavedPos = (key: string) => store.useStore((s) => s.pos[key]);
export const useSavedTotal = (key: string) => store.useStore((s) => s.posOf[key]);
export const getSavedPos = (key: string) => store.get().pos[key];
export function clearPos(key: string) {
  store.set((s) => ({ ...s, pos: omit(s.pos, key), posOf: omit(s.posOf, key) }));
  snaps.drop(key);
}

/** 단계를 열 때 남겨요 → 홈 스터디 맵 · 라이브러리 '이어서' */
export const setLastStep = (lv: number, unit: number, step: string) => store.set((s) => ({ ...s, last: { lv, unit, step, at: Date.now() } }));
export const useLastStep = () => store.useStore((s) => s.last);
export const getLastStep = () => store.get().last;

export const getBest = (key: string): number | undefined => store.get().best[key];
export const setBest = (key: string, v: number) => store.set((s) => ({ ...s, best: { ...s.best, [key]: v } }));

/**
 * 멈춘 곳 그대로 다시 열기 위한 화면 상태 (문제 목록 · 결과 · 고른 역할 등).
 * 화면마다 모양이 달라서 그대로 맡아 두기만 해요. 실서비스는 서버 진행 저장에 같이 실어요.
 */
const snaps = keyedStore('progress-snaps');
export const saveSnapshot = (key: string, data: unknown) => snaps.put(key, data);
export const getSnapshot = <T>(key: string) => snaps.get(key) as T | undefined;

/** 단계 화면에서 쓴 내용 (My Story 키워드 · 처음 답변 등) — 나갔다 와도 · 앱을 다시 켜도 남아 있어요 */
const stepData = keyedStore('step-data');
export const setStepData = (key: string, data: unknown) => stepData.put(key, data);
export const getStepData = <T>(key: string) => stepData.get(key) as T | undefined;

/**
 * 키 → 아무 모양 값. 기기에 남기되, 함수처럼 못 남기는 값이 든 것은 이번 실행 동안만 (packValue).
 * 화면이 구독하지 않아서 바꿔도 다시 그리지 않아요.
 */
function keyedStore(persistKey: string) {
  const s = createStore<Record<string, unknown>>(
    {},
    {
      persist: {
        key: persistKey,
        save: (all) => {
          const out: Record<string, unknown> = {};
          Object.entries(all).forEach(([k, v]) => {
            const p = packValue(v);
            if (p !== undefined) out[k] = p;
          });
          return out;
        },
        load: (saved, initial) => (saved && typeof saved === 'object' && !Array.isArray(saved) ? (unpackValue(saved) as Record<string, unknown>) : initial),
      },
    },
  );
  return {
    get: (key: string) => s.get()[key],
    put: (key: string, data: unknown) => s.set((all) => ({ ...all, [key]: data })),
    drop: (key: string) =>
      s.set((all) => {
        if (!(key in all)) return all;
        const { [key]: _drop, ...rest } = all;
        return rest;
      }),
  };
}

function omit(o: Record<string, number>, k: string) {
  if (!(k in o)) return o;
  const { [k]: _drop, ...rest } = o;
  return rest;
}

/**
 * 연속 학습: 라이브러리 공부 코너(스터디 맵 · 상황 맵)에서 학습 단계를 하루 1개 이상 끝낸 날이 며칠째 이어지는지.
 * 오늘 아직 안 했으면 어제까지 이어진 날을 세요 (오늘 하면 +1). 지점 스터디 출석과는 따로예요 (2026-11-26).
 */
export function studyStreak(done: Record<string, number>, now: number = Date.now()): number {
  return streakOf(new Set(Object.values(done).map((t) => dayKey(t))), now);
}
/** 공부한 날 모음으로 연속 일수 세기 */
function streakOf(days: Set<string>, now: number): number {
  const d = new Date(now);
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d.getTime()))) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
/** 앱에 보이는 연속 학습 (가짜 서버면 예시 날 포함 — studyDaySet) */
export const myStudyStreak = (done: Record<string, number>, now: number = Date.now()) => streakOf(studyDaySet(done, now), now);
export const getStudyStreak = () => myStudyStreak(store.get().done);
/** 공부한 날 (학습 단계를 1개 이상 끝낸 날 · dayKey 모음) — 마이 '연속 학습' 2주 맵 */
export const useStudyDays = () => store.useStore((s) => s.done);
/**
 * 예시 회원이 공부한 날 (오늘부터 며칠 전) — 가짜 서버일 때만, 마이 '연속 학습' · 2주 맵이 비어 보이지 않게.
 * 어제부터 3일 연속 + 그 전 띄엄띄엄. 실서버에서는 기기에 남은 실제 기록만 써요.
 */
const EXAMPLE_STUDY_DAYS_AGO = [1, 2, 3, 6, 8, 11];
export function studyDaySet(done: Record<string, number>, now: number = Date.now()) {
  const set = new Set(Object.values(done).map((t) => dayKey(t)));
  if (!apiConfig.useMock) return set;
  for (const n of EXAMPLE_STUDY_DAYS_AGO) {
    const d = new Date(now);
    d.setDate(d.getDate() - n);
    set.add(dayKey(d.getTime()));
  }
  return set;
}
export { dayKey };

/** 예시 회원이 마지막으로 공부한 곳: Lv.1 · 1과 · 본학습 › 대화문, 3문제 중 두 번째에서 멈춤 (가짜 서버 · 실제 기록이 없을 때만) */
const EXAMPLE_LAST = { lv: 1, unit: 1, step: 'dlg', pos: 1 };

/**
 * '이어서 공부하기'가 갈 곳: 마지막으로 공부한 단계 + 그 안에서 멈춘 곳(resume).
 * 공부는 했는데 마지막 단계를 모르면 null (스터디 맵으로). 아무 기록이 없으면 가짜 서버는 예시 자리, 실서버는 null.
 */
export function resumeTarget(): { lv: number; unit: number; step: string; resume: boolean } | null {
  const s = store.get();
  const studied = Object.keys(s.done).length > 0 || Object.keys(s.pos).length > 0;
  if (studied || !apiConfig.useMock) return s.last ? { lv: s.last.lv, unit: s.last.unit, step: s.last.step, resume: s.pos[stepKey(s.last.lv, s.last.unit, s.last.step)] != null } : null;
  const key = stepKey(EXAMPLE_LAST.lv, EXAMPLE_LAST.unit, EXAMPLE_LAST.step);
  if (s.pos[key] == null) savePos(key, EXAMPLE_LAST.pos);
  return { lv: EXAMPLE_LAST.lv, unit: EXAMPLE_LAST.unit, step: EXAMPLE_LAST.step, resume: true };
}
