/**
 * 학습 진도: 끝낸 단계 · 멈춘 곳(이어서 하기) · 상황 맵 도장 · 오늘 목표. 맞는 API: 19 `/me/progress` · 20 `/me/progress/:lesson/:step`
 * 담당: 레슨 A. 레슨 B · 상황 장면은 끝낼 때 markDone · 멈출 때 savePos, 홈 · 라이브러리는 읽기만 해요.
 * 함수 이름 · 키 모양은 바꾸지 않아요(늘리기만).
 * 가짜 서버: 기기에 저장해서 앱을 껐다 켜도 이어져요.
 * 실서버(2026-12-03): 로그인 뒤 api/use-learn-progress-sync 의 LearnProgressSync 가 서버와 이어 줘요 (connectProgressRemote).
 * - GET /me/progress 를 받으면 끝낸 단계 · 멈춘 곳 · 마지막 단계를 서버 값으로 갈아 끼워요 (replaceProgress). 받기 전에는
 *   useProgressReady() 가 false — 홈 맵 · 라이브러리는 기기 값 대신 불러오는 중을 보여요
 * - 끝내기 · 멈춘 곳 · 마지막 단계는 여기 먼저 바꾸고(화면이 바로 바뀌어요) 서버로 보내요. 끝내기가 실패하면 되돌리고 알려요
 *   (멈춘 곳 · 마지막 단계는 되돌리지 않고 알리기만). 멈춘 곳은 문제를 넘길 때마다 불려서 잠깐 모아 보내요
 * - 서버에 이을 수 없는 키(서버 교재가 없는 과 · 일본어 교재)는 지금처럼 기기에만 남겨요 (localOnly)
 * - 최고 기록(best) · 화면 복원 상태(snapshot) · 단계에서 쓴 내용(step-data)은 아직 기기에만 남아요
 */
import { packValue, unpackValue } from '@/lib/device-storage';
import { apiConfig } from '@/api/config';
import { createStore } from '@/lib/store';

import { SPARK_GOAL } from '@/data/home';

import { awardSparks } from './ledger';
import { sparkStreak } from './sparks';
import { DAILY_GOAL, dayKey, recordToday, replaceTodayDays, unrecordToday } from './today-goal';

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
  /** 마지막으로 연 상황 맵 퀘스트 단계의 맵 — 마이 '이어서 공부하기'가 상황 맵으로 갈지 정해요 (기기에만 · 서버는 끝낸 단계만 알아요) */
  lastQuest: LastQuest | null;
};
export type LastStep = { lv: number; unit: number; step: string; at: number };
export type LastQuest = { map: string; at: number };
const store = createStore<Progress>({ done: {}, pos: {}, posOf: {}, best: {}, last: null, lastQuest: null }, { persist: { key: 'progress' } });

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
  sendDone(key, first);
  return first;
}

/*
 * 예전 기록을 다른 키로 옮겨요 — 상황 장면을 난이도별 진도로 바꿀 때 한 번 써요 (components/scene/scene-store).
 * 끝낸 때 · 멈춘 곳은 그대로 옮기고, 포인트 · 오늘 목표 · 연속 학습은 건드리지 않아요.
 */
/** 끝낸 기록 옮기기 (keep = 원래 키도 남겨요 · 받을 키에 이미 있으면 그대로) */
export function moveDone(from: string, to: string, keep = false) {
  store.set((s) => {
    const at = s.done[from];
    if (at == null || from === to) return s;
    const done = to in s.done ? s.done : { ...s.done, [to]: at };
    return { ...s, done: keep ? done : omit(done, from) };
  });
}
/** 멈춘 곳 옮기기 (받을 키에 이미 있으면 원래 것만 지워요) */
export function movePos(from: string, to: string) {
  store.set((s) => {
    const at = s.pos[from];
    if (at == null || from === to) return s;
    const of = s.posOf[from];
    const pos = to in s.pos ? s.pos : { ...s.pos, [to]: at };
    const posOf = to in s.pos || of == null ? s.posOf : { ...s.posOf, [to]: of };
    return { ...s, pos: omit(pos, from), posOf: omit(posOf, from) };
  });
}

/** 멈춘 문제 번호를 남겨요 (문제를 넘길 때마다 · 그만둘 때) → 다시 열면 '이어서 할까요?'. total: 전체 문제 수 */
export function savePos(key: string, index: number, total?: number) {
  store.set((s) => ({ ...s, pos: { ...s.pos, [key]: index }, posOf: total == null ? s.posOf : { ...s.posOf, [key]: total } }));
  sendPos(key);
}
export const useSavedPos = (key: string) => store.useStore((s) => s.pos[key]);
export const useSavedTotal = (key: string) => store.useStore((s) => s.posOf[key]);
export const getSavedPos = (key: string) => store.get().pos[key];
export function clearPos(key: string) {
  store.set((s) => ({ ...s, pos: omit(s.pos, key), posOf: omit(s.posOf, key) }));
  snaps.drop(key);
  sendPos(key);
}

/** 단계를 열 때 남겨요 → 홈 스터디 맵 · 라이브러리 '이어서' */
export function setLastStep(lv: number, unit: number, step: string) {
  store.set((s) => ({ ...s, last: { lv, unit, step, at: Date.now() } }));
  sendLast(lv, unit, step);
}
export const useLastStep = () => store.useStore((s) => s.last);
export const getLastStep = () => store.get().last;

/** 퀘스트 단계를 열 때 남겨요 (레슨의 setLastStep 처럼) → 마이 '이어서 공부하기' · 알림 '나도 이어서 하기' (lastStudyPlace) · 상황 맵 첫 맵 (library-state recentSitMap) */
export function setLastQuest(map: string) {
  store.set((s) => ({ ...s, lastQuest: { map, at: Date.now() } }));
}
export const useLastQuest = () => store.useStore((s) => s.lastQuest);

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

/** 마지막으로 공부한 곳 — 스터디 맵 과의 단계 (멈춘 곳이 있으면 resume) · 상황 맵 퀘스트 (맵) */
export type StudyPlace = { kind: 'lesson'; lv: number; unit: number; step: string; resume: boolean } | { kind: 'quest'; map: string };

/**
 * 마이 '이어서 공부하기' · 알림 '나도 이어서 하기'가 갈 곳: 스터디 맵 과(마지막으로 연 단계)와
 * 상황 맵 퀘스트(마지막으로 열거나 끝낸 퀘스트 단계) 중 더 늦게 한 쪽 (2026-12-09 사용자: 마지막으로 공부한 곳이 상황 맵이면 상황 맵이 보이게).
 * lessonOpen: 그 레벨 과를 지금 열 수 있는지 · mapOpen: 그 상황 맵을 지금 열 수 있는지 — 커밍순 과 · 숨긴 맵은 빼요.
 * 과 · 퀘스트 기록이 하나도 없으면 예전처럼 resumeTarget (가짜 서버는 예시 과 · 실서버는 null)
 */
export function lastStudyPlace(lessonOpen: (lv: number) => boolean, mapOpen: (map: string) => boolean): StudyPlace | null {
  const s = store.get();
  const quest = latestQuest(s, mapOpen);
  const last = s.last && lessonOpen(s.last.lv) ? s.last : null;
  if (quest && (!last || quest.at >= last.at)) return { kind: 'quest', map: quest.map };
  if (last) return { kind: 'lesson', lv: last.lv, unit: last.unit, step: last.step, resume: s.pos[stepKey(last.lv, last.unit, last.step)] != null };
  // 마지막으로 연 과가 커밍순이고 갈 퀘스트도 없어요
  if (s.last) return null;
  const t = resumeTarget();
  return t && lessonOpen(t.lv) ? { kind: 'lesson', ...t } : null;
}

/** 가장 늦게 한 퀘스트 (열 수 있는 맵만): 마지막으로 연 퀘스트 단계(lastQuest) · 끝낸 퀘스트 단계(처음 끝낸 때 · questMapOf) 중 늦은 것 */
function latestQuest(s: Progress, mapOpen: (map: string) => boolean): LastQuest | null {
  let best = s.lastQuest && mapOpen(s.lastQuest.map) ? s.lastQuest : null;
  for (const [k, at] of Object.entries(s.done)) {
    const map = questMapOf(k);
    if (map && (!best || at > best.at) && mapOpen(map)) best = { map, at };
  }
  return best;
}

/* ---- 서버 동기화 (실서버만 · api/use-learn-progress-sync) ---- */

/** 진도 키를 서버 자리로 읽은 것: 교재 단계 · 상황 장면 단계 · 장면 도장 */
export type ProgressTarget =
  | { kind: 'book'; lv: number; unit: number; step: string }
  | { kind: 'scene'; sceneId: string; step: string }
  | { kind: 'stamp'; sceneId: string };

const BOOK_KEY = /^(\d{1,3}):(\d{1,4}):([a-z0-9_]{1,30})$/;
const SCENE_STEP_KEY = /^([a-z][a-z0-9]*(?:-[a-z0-9]+)*):([1-9]\d{0,2}):([a-z0-9_]{1,30})$/;
const STAMP_KEY = /^scene:([a-z0-9]+(?:-[a-z0-9]+)*-[1-9]\d{0,2})$/;

/**
 * 끝낸 퀘스트 단계 키의 맵 id — '마지막으로 공부한 곳' · 상황 맵 첫 맵(library-state recentSitMap)이 같이 써요.
 * 서버로 가는 키('맵 id:퀘스트 번호:단계' · 초급)만 — 중급 · 고급('…@2')은 서버로 안 가서 로그아웃해도 기기에 남아요.
 * 다른 계정으로 들어온 사람이 그 맵으로 가지 않게 빼요 (그 난이도로 한 퀘스트도 열 때 lastQuest 로 남아요). 도장 · 과 키도 null
 */
export const questMapOf = (key: string) => SCENE_STEP_KEY.exec(key)?.[1] ?? null;

/**
 * 키 → 서버 자리. 교재 '레벨:과:단계' · 장면 단계 '맵 id:장면 번호:단계' (장면 id = '맵 id-번호') · 장면 도장 'scene:장면 id'.
 * 그 밖의 키(레벨 테스트 'skiptest:…' · My Story 'lv:과:story:story' 등 화면 칸)는 null — 기기에만 남겨요
 */
export function progressTarget(key: string): ProgressTarget | null {
  let m = STAMP_KEY.exec(key);
  if (m) return { kind: 'stamp', sceneId: m[1] };
  m = BOOK_KEY.exec(key);
  if (m) return { kind: 'book', lv: Number(m[1]), unit: Number(m[2]), step: m[3] };
  m = SCENE_STEP_KEY.exec(key);
  if (m) return { kind: 'scene', sceneId: `${m[1]}-${m[2]}`, step: m[3] };
  return null;
}

/** 서버로 보내는 곳. 각 함수는 서버에 이을 수 없는 자리(서버 교재가 없는 과)면 false, 실패하면 던져요 */
export type ProgressRemote = {
  complete: (t: ProgressTarget) => Promise<boolean>;
  position: (t: Exclude<ProgressTarget, { kind: 'stamp' }>, pos: number | null, total: number | undefined) => Promise<boolean>;
  last: (lv: number, unit: number, step: string) => Promise<boolean>;
  /** 건너뛰기 테스트 통과: 그 과의 단계를 한 번에 (stage = 구역 순번 0 예습 · 1 본학습 · 2 복습) */
  skip: (lv: number, unit: number, stage: number, steps: string[]) => Promise<boolean>;
  /** 실패를 알려요 (토스트) */
  failed: (e: unknown) => void;
};

const real = !apiConfig.useMock;
let remote: ProgressRemote | null = null;
/** 서버로 보내는 중인 키 — 서버 값으로 갈아 끼울 때 기기 값을 그대로 둬요 */
const pending = new Map<string, number>();
const hold = (key: string) => pending.set(key, (pending.get(key) ?? 0) + 1);
const release = (key: string) => {
  const n = (pending.get(key) ?? 1) - 1;
  if (n > 0) pending.set(key, n);
  else pending.delete(key);
};
/** 서버에 이을 수 없어 기기에만 남기는 키 (앱을 다시 켜도 기억해요) */
const localOnly = createStore<Record<string, true>>({}, { persist: { key: 'progress-local-only' } });
const markLocalOnly = (key: string) => localOnly.set((s) => (s[key] ? s : { ...s, [key]: true }));
/** 서버 값으로 갈아 끼울 때 기기 값을 남길 키 */
const keepLocal = (key: string) => !progressTarget(key) || !!localOnly.get()[key] || pending.has(key) || posTimers.has(key);

// 가짜 서버는 처음부터 준비 · 실서버는 GET /me/progress 를 받아야 준비
const ready = createStore(!real);
/** 서버 진도를 받았는지 (가짜 서버는 늘 true) — 홈 맵 · 라이브러리는 받기 전에 불러오는 중을 보여요 */
export const useProgressReady = () => ready.useStore();

/** 건너뛰기 테스트 통과 중 markDone 한 교재 단계 (한 번에 보내요) */
let batch: { key: string; first: boolean }[] | null = null;

function sendDone(key: string, first: boolean) {
  const r = remote;
  const t = progressTarget(key);
  if (!r || !t) return;
  if (batch && t.kind === 'book') {
    batch.push({ key, first });
    return;
  }
  cancelPos(key);
  hold(key);
  r.complete(t)
    .then((ok) => {
      if (!ok) markLocalOnly(key);
    })
    .catch((e: unknown) => {
      if (first) undoDone(key);
      r.failed(e);
    })
    .finally(() => release(key));
}

/** 서버가 끝내기를 거절했어요: 처음 끝낸 기록 · 오늘 목표를 되돌려요 */
function undoDone(key: string) {
  store.set((s) => ({ ...s, done: omit(s.done, key) }));
  unrecordToday(key);
}

/** 멈춘 곳은 문제마다 불려서 키마다 잠깐 모아 마지막 값만 보내요 */
const POS_DELAY_MS = 800;
const posTimers = new Map<string, ReturnType<typeof setTimeout>>();
function cancelPos(key: string) {
  const t = posTimers.get(key);
  if (t) clearTimeout(t);
  posTimers.delete(key);
}
function sendPos(key: string) {
  const t = progressTarget(key);
  if (!remote || !t || t.kind === 'stamp') return;
  cancelPos(key);
  posTimers.set(
    key,
    setTimeout(() => {
      posTimers.delete(key);
      const r = remote;
      if (!r) return;
      const s = store.get();
      hold(key);
      r.position(t, s.pos[key] ?? null, s.posOf[key])
        .then((ok) => {
          if (!ok) markLocalOnly(key);
        })
        .catch((e: unknown) => r.failed(e))
        .finally(() => release(key));
    }, POS_DELAY_MS),
  );
}

let lastPending = 0;
function sendLast(lv: number, unit: number, step: string) {
  const r = remote;
  if (!r) return;
  lastPending += 1;
  r.last(lv, unit, step)
    .then((ok) => {
      if (!ok) markLocalOnly(stepKey(lv, unit, step));
    })
    .catch((e: unknown) => r.failed(e))
    .finally(() => (lastPending -= 1));
}

/**
 * 건너뛰기 테스트 통과(state/skip-test passSkipTest): run 안에서 markDone 한 교재 단계를 하나씩 보내지 않고
 * POST /me/progress/skip-test 한 번으로 보내요. 실패하면 이번에 처음 끝낸 단계를 되돌려요
 */
export function skipBatch(lv: number, unit: number, stage: number, run: () => void) {
  const r = remote;
  if (!r) {
    run();
    return;
  }
  const marked: { key: string; first: boolean }[] = [];
  batch = marked;
  try {
    run();
  } finally {
    batch = null;
  }
  if (!marked.length) return;
  const steps = marked.map((m) => progressTarget(m.key)).flatMap((t) => (t?.kind === 'book' && t.lv === lv && t.unit === unit ? [t.step] : []));
  marked.forEach((m) => hold(m.key));
  r.skip(lv, unit, stage, steps)
    .then((ok) => {
      if (!ok) marked.forEach((m) => markLocalOnly(m.key));
    })
    .catch((e: unknown) => {
      marked.forEach((m) => m.first && undoDone(m.key));
      r.failed(e);
    })
    .finally(() => marked.forEach((m) => release(m.key)));
}

/** 로그인 뒤 서버와 이어요. 돌려주는 함수로 끊어요 — 끊으면(로그아웃) 서버에서 받은 기록을 비우고 '받기 전' 으로 */
export function connectProgressRemote(r: ProgressRemote) {
  remote = r;
  return () => {
    if (remote !== r) return;
    remote = null;
    posTimers.forEach((t) => clearTimeout(t));
    posTimers.clear();
    if (!real) return;
    store.set((s) => ({ ...s, done: pickKeys(s.done, keepLocal), pos: pickKeys(s.pos, keepLocal), posOf: pickKeys(s.posOf, keepLocal), last: null, lastQuest: null }));
    ready.set(false);
  };
}

/** GET /me/progress 를 앱 키로 바꾼 것 (api/use-learn-progress-sync) */
export type ServerProgress = {
  /** 키 → 처음 끝낸 때(ms) */
  done: Record<string, number>;
  /** 키 → 처음 끝낸 날 (서버가 KST 로 자른 'YYYY-MM-DD') — 오늘 목표 */
  doneDate: Record<string, string>;
  pos: Record<string, number>;
  posOf: Record<string, number>;
  last: LastStep | null;
};

/** 서버 진도로 갈아 끼워요 — 보내는 중 · 기기에만 남기는 키는 기기 값을 그대로 둬요 */
export function replaceProgress(server: ServerProgress) {
  store.set((s) => {
    const localLast = s.last && (localOnly.get()[stepKey(s.last.lv, s.last.unit, s.last.step)] || lastPending > 0) ? s.last : null;
    const last = localLast && (!server.last || localLast.at > server.last.at) ? localLast : server.last;
    return {
      ...s,
      done: { ...server.done, ...pickKeys(s.done, keepLocal) },
      pos: { ...server.pos, ...pickKeys(s.pos, keepLocal) },
      posOf: { ...server.posOf, ...pickKeys(s.posOf, keepLocal) },
      last,
    };
  });
  const days: Record<string, string[]> = {};
  Object.entries(server.doneDate).forEach(([k, d]) => {
    if (!k.startsWith('scene:')) (days[d] ??= []).push(k);
  });
  replaceTodayDays(days, keepLocal);
  ready.set(true);
}

function pickKeys(o: Record<string, number>, keep: (k: string) => boolean) {
  const out: Record<string, number> = {};
  Object.entries(o).forEach(([k, v]) => {
    if (keep(k)) out[k] = v;
  });
  return out;
}
