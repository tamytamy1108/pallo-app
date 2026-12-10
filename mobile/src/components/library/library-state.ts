/**
 * 라이브러리 화면 상태: 고른 언어 · 맵 · 섬, 새 맵 본 표시. 탭을 오가면 그대로예요.
 * 앱을 다시 켜면 비회원은 상황 맵 · 회원은 스터디 맵부터 (2026-12-07) — 기기에는 언어 · 새 맵 본 표시만 남겨요 (프로토타입 `pallo-mapseen`).
 * 진도(끝낸 단계 · 장면 도장)는 @/state/progress 를 읽기만 해요.
 */
import { type Href } from 'expo-router';
import { router } from '@/lib/router';

import { useHeldWhileHidden } from '@/lib/held-while-hidden';
import { tabsShownYet } from '@/lib/quiet';
import { showTabFromTop } from '@/lib/tab-reselect';
import { createStore } from '@/lib/store';
import { getSavedPos, isDone, questMapOf, sceneKey, stepKey, useDoneCount, type LastQuest, type LastStep } from '@/state/progress';
import { SCENE_STEPS, sceneStepKey, type QuizLevel, type SceneStepId } from '@/data/situation';
import { LANGS, STAGES, stepsOf, sceneId, sceneOpen, type Book, type Lesson, type SituationMap, type StudyLevel } from '@/data/library';

/**
 * 장면 연습을 다 끝내고 '다음 장면하러 가볼까요?'를 눌렀어요: 그 상황 맵에서 팔로로가 끝낸 장면(from) → 다음 장면(to)으로 점프하고 다음 장면이 바로 열려요.
 * at: 누른 때 (같은 장면을 다시 눌러도 다시 뛰게)
 */
export type LibHop = { map: string; from: number; to: number; at: number };

/**
 * pick: 이번에 '교재 보기'로 고른 섬 번호 (pickAt = 고른 때). 앱을 다시 켜면 잊어요 → 최근 공부한 레벨 섬에서 시작.
 * hop: 상황 맵에서 다음 장면으로 점프할 차례 (저장하지 않아요)
 */
type LibState = { lang: number; /** null = 아직 안 골랐어요 → 비회원은 상황 맵 · 회원은 스터디 맵부터 (library.tsx) */ sitMode: boolean | null; map: string | null; pick: number | null; pickAt: number; seen: Record<string, true>; hop: LibHop | null };

/** 처음: 영어 · 고르지 않음(sitMode null) — 비회원은 상황 맵, 회원은 스터디 맵이 먼저 펼쳐져요 (2026-12-07 사용자) */
export const libStore = createStore<LibState>(
  { lang: 0, sitMode: null, map: null, pick: null, pickAt: 0, seen: {}, hop: null },
  // 고른 섬(pick · 예전 이름 bi) · 스터디/상황 맵 · 고른 상황 맵은 저장하지 않아요 — 앱을 다시 켜면 비회원은 상황 맵 · 회원은 스터디 맵부터
  // 저장된 언어 번호가 목록 밖이면(망가진 저장 값) 버려요 — 라이브러리 · 홈 상황 맵이 LANGS[lang] 을 읽다 멈춰요
  {
    persist: {
      key: 'library',
      save: ({ lang, seen }) => ({ lang, seen }),
      // 예전에 저장한 sitMode · map 은 버려요
      load: (saved, initial) => (saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...initial, ...('lang' in saved && typeof saved.lang === 'number' && Number.isInteger(saved.lang) && saved.lang >= 0 && saved.lang < LANGS.length ? { lang: saved.lang } : {}), ...('seen' in saved && saved.seen && typeof saved.seen === 'object' ? { seen: saved.seen as Record<string, true> } : {}) } : initial),
    },
  },
);
export const setLib = (patch: Partial<LibState>) => libStore.set((s) => ({ ...s, ...patch }));
/** 섬 고르기 (null = 다시 정해진 순서대로) */
/** 다음 장면으로 점프하러 라이브러리 상황 맵으로 (그 맵을 골라 두고, 지도가 그려지면 뛰어요) */
export const hopToScene = (map: string, from: number, to: number) => {
  // 돌아오면 지도(맨 위)부터 바로 보여요 — 아래로 내려 두었어도 내려간 자리가 먼저 보이지 않게
  showTabFromTop('library');
  setLib({ sitMode: true, map, hop: { map, from, to, at: Date.now() } });
};
/**
 * 퀘스트 · 과 화면 닫기: 탭(라이브러리 · 홈 상황 맵 카드 …)에서 열었으면 그리로 뒤로.
 * 주소 · 링크로 바로 들어왔으면 밑에 저절로 깔린 홈 탭으로 '뒤로' 가 버려서 — 라이브러리의 그 맵(patch)으로 가요
 */
export function leaveToLibrary(patch: Partial<LibState>) {
  if (tabsShownYet() && router.canGoBack()) {
    router.back();
    return;
  }
  openLibrary(patch);
}
/**
 * 라이브러리 탭으로 (patch 로 맵 · 탭을 골라 두고) — 위에 쌓인 화면(알림 · 퀘스트 …)은 닫고 탭을 바꿔요.
 * 쌓인 화면에서 router.push('/library') 하면 탭 묶음이 하나 더 쌓여서 라이브러리가 둘이 돼요
 */
export function openLibrary(patch: Partial<LibState>) {
  setLib(patch);
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/library' as Href);
}
export const pickIsland = (pick: number | null, patch: Partial<LibState> = {}) => setLib({ ...patch, pick, pickAt: Date.now() });

/**
 * 팔로가 서는 섬 (교재 번호):
 * 1) 이번에 고른 섬 — 단, 그 뒤에 공부를 시작했으면 공부한 레벨이 이겨요
 * 2) 최근에 공부한 레벨 섬 (마지막으로 연 단계)
 * 3) 내 레벨 섬 (내 레벨이 둘이면 낮은 레벨) — 처음 들어왔을 때
 */
export function islandFor(books: Book[], st: Pick<LibState, 'pick' | 'pickAt'>, last: LastStep | null) {
  const studied = last ? books.findIndex((b) => b.study?.lv === last.lv) : -1;
  if (st.pick != null && st.pick < books.length && !(studied >= 0 && last && last.at > st.pickAt)) return st.pick;
  if (studied >= 0) return studied;
  return Math.max(0, books.findIndex((b) => b.mine));
}
/**
 * 지도 이름표를 노랗게 칠할 '내 섬' 교재 번호들: 내 레벨 교재(mine).
 * 그 언어에 내 레벨 교재가 없으면(수강하지 않는 일본어 등) 처음 들어왔을 때 팔로가 서는 섬 — 최근 공부한 레벨 · 없으면 첫 섬
 */
export function myIslandBooks(books: Book[], last: LastStep | null): number[] {
  const mine = books.flatMap((b, i) => (b.mine ? [i] : []));
  return mine.length ? mine : [islandFor(books, { pick: null, pickAt: 0 }, last)];
}
/**
 * 상황 맵 탭에서 처음 보여 줄 맵: 이번에 고른 맵이 없으면 가장 최근에 퀘스트 단계를 한 맵 (스터디 맵이 최근 공부한 섬에서 시작하는 것과 같아요).
 * 한 적이 없으면 첫 맵. done = 끝낸 단계 키 → 끝낸 때 · opened = 마지막으로 연 퀘스트 단계 (state/progress) —
 * 열기만 하고 아직 못 끝낸 퀘스트도 치고 끝낸 단계는 questMapOf 로 읽어서, 마이 '이어서 공부하기'가 여는 맵과 같아요
 */
export function recentSitMap<M extends { id: string }>(maps: M[], done: Record<string, number>, opened: LastQuest | null = null): M | undefined {
  const here = (id: string | null) => (id ? maps.find((m) => m.id === id) : undefined);
  const openedMap = here(opened?.map ?? null);
  let best: { m: M; at: number } | null = openedMap && opened ? { m: openedMap, at: opened.at } : null;
  for (const [k, at] of Object.entries(done)) {
    if (best && at <= best.at) continue;
    const m = here(questMapOf(k));
    if (m) best = { m, at };
  }
  return best?.m ?? maps[0];
}
/**
 * 라이브러리 상황 맵 탭의 첫 맵 (recentSitMap) — shown 일 때만 바꿔요. 가려진 동안(퀘스트 · 문제 화면이 위) 다른 맵 퀘스트를 열거나
 * 끝내서 첫 맵이 바뀌면 가려진 3D 지도를 새로 만드느라 위 화면이 멈춰요 (2026-12-09 리뷰). 들고 있던 맵이 지금 목록(다른 언어)에 없으면 지금 값.
 * ready: 맵 목록 · 진도를 받았는지 — 받기 전에 고른 맵은 들고 있지 않아요 (가려진 채 먼저 그려 둘 때 받은 진도의 맵으로)
 */
export function useSitStart<M extends { id: string }>(maps: M[], done: Record<string, number>, opened: LastQuest | null, shown: boolean, ready: boolean): M | undefined {
  const now = recentSitMap(maps, done, opened);
  const heldId = useHeldWhileHidden(now?.id, shown, ready);
  return maps.find((m) => m.id === heldId) ?? now;
}
/** 새 맵 점: 그 맵을 한 번 열면 꺼져요 (프로토타입 MAPSEEN) */
export const markMapSeen = (id: string) => libStore.set((s) => (s.seen[id] ? s : { ...s, seen: { ...s.seen, [id]: true } }));

/** 진도가 바뀌면 다시 그리기 (끝낸 단계 전체 개수를 구독해요) */
export const useProgressVersion = () => useDoneCount('');

/** 과 하나의 모든 단계를 끝냈는지 (프로토타입 lessonDone) */
export const lessonDone = (L: StudyLevel, ls: Lesson) => STAGES.every((k) => stepsOf(L, ls)[k].every((s) => isDone(stepKey(L.lv, ls.no, s.id))));
/** 지금 풀어야 할 과 = 열린 과 중 아직 다 끝내지 않은 첫 과 (다 끝냈으면 마지막 열린 과 · 열린 과가 없으면 null) */
export function nextLessonNo(L: StudyLevel) {
  const open = L.lessons.filter((ls) => ls.data);
  return (open.find((ls) => !lessonDone(L, ls)) ?? open[open.length - 1])?.no ?? null;
}
/** 그 레벨에서 끝낸 과 수 */
export const levelDoneCount = (L: StudyLevel) => L.lessons.filter((ls) => ls.data && lessonDone(L, ls)).length;
export const sceneDone = (m: SituationMap, no: number) => isDone(sceneKey(sceneId(m.id, no)));
/** 다음 장면 = 열린 장면 중 아직 안 끝낸 첫 장면 */
export const nextSceneNo = (m: SituationMap) => m.scenes.find((s) => sceneOpen(s) && !sceneDone(m, s.no))?.no;
/**
 * 퀘스트에서 이어서 할 단계 (지도에서 난이도를 골랐을 때): 하던 곳이 있는 단계 → 아직 안 끝낸 첫 단계 — 고른 난이도(lv)의 진도로.
 * fresh = 그 난이도에서 아직 아무 단계도 안 한 퀘스트 (바로 1단계로) · 다 끝냈으면 null (퀘스트 화면만)
 */
export function sceneResume(id: string, lv: QuizLevel): { step: SceneStepId; fresh: boolean } | null {
  const keyOf = (s: SceneStepId) => sceneStepKey(id, s, lv);
  const paused = SCENE_STEPS.find((s) => getSavedPos(keyOf(s.id)) != null);
  const left = SCENE_STEPS.find((s) => !isDone(keyOf(s.id)));
  const at = paused ?? left;
  if (!at) return null;
  return { step: at.id, fresh: !paused && SCENE_STEPS.every((s) => !isDone(keyOf(s.id))) };
}
