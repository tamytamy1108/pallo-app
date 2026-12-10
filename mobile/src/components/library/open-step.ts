/**
 * 단계 · 장면 열기 (주소 규칙 한 곳에).
 * Lv.0 → /lesson0/[단계]?lv=0&unit= (왕기초) · Lv.1 · 2 → /lesson/[단계]?lv=&unit= (레슨 A) · Lv.3 · 4 → /lesson34/[단계]?lv=&unit= (레슨 B) · 상황 장면 → /scene/[장면 id] (상황 담당)
 */
import { type Href } from 'expo-router';
import { router } from '@/lib/router';

import { openLibrary } from '@/components/library/library-state';
import { prefetchLessonPhotos } from '@/components/lesson/lesson-photos';
import { isJaLevel } from '@/data/ja/levels';
import { LANG_INDEX, langLaunched, levelOf, mapLang, stepsSoon, studyLaunched } from '@/data/library';
import { getMaps, toSituationMaps } from '@/data/maps';
import { showTabFromTop } from '@/lib/tab-reselect';
import { clearPos, lastStudyPlace, stepKey } from '@/state/progress';

/** 레슨 화면 주소 앞부분: Lv.0 → /lesson0 (왕기초) · Lv.1 · 2 → /lesson · Lv.3 · 4 → /lesson34 · 일본어 교재 (레벨 코드 10 ~) → /lessonja */
export const lessonBase = (lv: number) => (isJaLevel(lv) ? '/lessonja' : lv === 0 ? '/lesson0' : lv >= 3 ? '/lesson34' : '/lesson');

/**
 * 시작 팝업이 뜰 때 그 학습 화면의 코드를 미리 받아 둬요.
 * 웹 배포판은 화면마다 코드를 따로 받아서, 처음 [시작하기!] 를 누르면 그걸 받느라 노란 막이 길어져요 (ui/start-burst).
 * 화면을 띄우진 않아요 (타이머 · 소리는 그대로 누른 뒤에 시작). 폰 앱은 코드가 이미 다 들어 있어서 하는 일이 없어요.
 */
export function preloadLesson(lv: number) {
  const base = lessonBase(lv);
  if (base === '/lesson0') void import('@/app/(app)/lesson0/[step]');
  else if (base === '/lessonja') void import('@/app/(app)/lessonja/[step]');
  else if (base === '/lesson34') void import('@/app/(app)/lesson34/[step]');
  else {
    void import('@/app/(app)/lesson/[step]');
    // 상황 활동 교재 그림도 같이 받아 둬요 (들어가자마자 그림이 바로 있게)
    prefetchLessonPhotos();
  }
}
/** 상황 장면 단계 화면 코드 미리 받기 (위와 같은 이유) */
export function preloadSceneStep() {
  void import('@/app/(app)/scene/[id]/[step]');
}

export function openStep(lv: number, unit: number, step: string, mode: 'start' | 'resume' | 'restart' = 'start') {
  if (mode === 'restart') clearPos(stepKey(lv, unit, step));
  const base = lessonBase(lv);
  // 팝업에서 이미 이어서 / 처음부터를 골랐으면 레슨이 다시 묻지 않게 넘겨요
  const resume = mode === 'start' ? '' : `&resume=${mode}`;
  router.push(`${base}/${step}?lv=${lv}&unit=${unit}${resume}` as Href);
}

export const openScene = (id: string) => router.push(`/scene/${id}` as Href);

/** 그 레벨 과를 지금 열 수 있는지 — 1차 출시 커밍순 과 · 아직 안 연 언어의 교재(constants/launch)는 '이어서'로도 열지 않아요 */
export const lessonOpen = (lv: number) => {
  const L = levelOf(lv);
  return !!L && !stepsSoon(L) && studyLaunched(L.lang === 'ja' ? LANG_INDEX.ja : LANG_INDEX.en);
};

/** 지금 열 수 있는 상황 맵 — 앱에 든 맵 목록(맵은 늘 앱에 든 값 · api/learn)에서 숨긴 · 곧 열릴 맵은 빼고, 라이브러리에서 아직 안 여는 언어도 빼요 */
const openMapOf = (id: string) => toSituationMaps(getMaps()).maps.find((m) => m.id === id && langLaunched(mapLang(m)));
export const mapOpen = (id: string) => !!openMapOf(id);

/**
 * 마지막으로 공부한 곳 열기 (state/progress lastStudyPlace).
 * 상황 맵 퀘스트 → 라이브러리 상황 맵 탭의 그 맵 (그 맵 언어 · 지도가 보이게 맨 위부터) · 스터디 맵 과 → 그 단계 (멈춘 곳이 있으면 이어서).
 * 갈 곳이 없으면(공부한 적 없음) false
 */
export function openLastStudy(): boolean {
  const at = lastStudyPlace(lessonOpen, mapOpen);
  if (!at) return false;
  if (at.kind === 'lesson') {
    openStep(at.lv, at.unit, at.step, at.resume ? 'resume' : 'start');
    return true;
  }
  const m = openMapOf(at.map);
  showTabFromTop('library');
  openLibrary({ sitMode: true, map: at.map, ...(m ? { lang: mapLang(m) } : null) });
  return true;
}

/** 마이 '연속 학습' [이어서 공부하기]: 마지막으로 공부한 곳 · 공부한 적이 없으면 라이브러리 스터디 맵 (예전 그대로) */
export function continueStudy() {
  if (!openLastStudy()) openLibrary({ sitMode: false });
}

/** 알림 [나도 이어서 하기] (친구 퀘스트 성공): 친구가 한 곳이 아니라 내가 마지막으로 공부한 곳 · 없으면 홈 (알림 화면은 닫고 탭으로) */
export function continueFromNotification() {
  if (openLastStudy()) return;
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/home' as Href);
}
