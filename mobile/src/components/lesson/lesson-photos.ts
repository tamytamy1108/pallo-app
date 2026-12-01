import { prefetchImages } from '@/lib/prefetch-images';

/** 교재 그림 (data 의 photo 이름 → 파일) — Lv.1 상황 활동 (sit-view) */
export const LESSON_PHOTOS: Record<string, number> = { 'lv1-01-lobby': require('@/assets/images/lesson/lv1-01-lobby.jpg') };

let started = false;
/** 홈 스터디 맵이 뜰 때 미리 읽어 둬요 — 상황 활동에 들어가자마자 그림이 바로 있게 (웹은 처음 보일 때 받느라 늦게 떠요) */
export function prefetchLessonPhotos() {
  if (started) return;
  started = true;
  void prefetchImages(Object.values(LESSON_PHOTOS));
}
