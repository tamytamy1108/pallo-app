/**
 * 단계 · 장면 열기 (주소 규칙 한 곳에).
 * Lv.0 → /lesson0/[단계]?lv=0&unit= (왕기초) · Lv.1 · 2 → /lesson/[단계]?lv=&unit= (레슨 A) · Lv.3 · 4 → /lesson34/[단계]?lv=&unit= (레슨 B) · 상황 장면 → /scene/[장면 id] (상황 담당)
 */
import { router, type Href } from 'expo-router';

import { prefetchLessonPhotos } from '@/components/lesson/lesson-photos';
import { isJaLevel } from '@/data/ja/levels';
import { clearPos, stepKey } from '@/state/progress';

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
