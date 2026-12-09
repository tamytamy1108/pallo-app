/**
 * 마이 '이어서 공부하기' · 알림 '나도 이어서 하기' — 마지막으로 공부한 곳 열기 (2026-12-09).
 * 상황 맵 퀘스트 → 라이브러리 상황 맵 탭의 그 맵 (그 맵 언어 · 지도가 보이게 맨 위부터) · 과 → 그 단계 · 커밍순 과 · 숨긴 맵은 안 열어요.
 * 공부한 적이 없으면 예전 그대로 (이어서 공부하기 → 라이브러리 스터디 맵 · 나도 이어서 하기 → 홈).
 */
import { router } from 'expo-router';

import { openLibrary } from '@/components/library/library-state';
import { LAUNCH } from '@/constants/launch';
import { JA_LV } from '@/data/ja/levels';
import { showTabFromTop } from '@/lib/tab-reselect';
import { lastStudyPlace, type StudyPlace } from '@/state/progress';

import { continueFromNotification, continueStudy, lessonOpen, mapOpen } from '../open-step';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), dismissAll: jest.fn(), canDismiss: jest.fn(() => true) } }));
jest.mock('@/components/library/library-state', () => ({ openLibrary: jest.fn() }));
jest.mock('@/lib/tab-reselect', () => ({ showTabFromTop: jest.fn() }));
jest.mock('@/components/lesson/lesson-photos', () => ({ prefetchLessonPhotos: jest.fn() }));
jest.mock('@/state/progress', () => ({
  clearPos: jest.fn(),
  stepKey: (lv: number, unit: number, step: string) => `${lv}:${unit}:${step}`,
  lastStudyPlace: jest.fn(),
}));

const place = (p: StudyPlace | null) => jest.mocked(lastStudyPlace).mockReturnValue(p);

beforeEach(() => jest.clearAllMocks());

describe('이어서 공부하기 · 나도 이어서 하기', () => {
  it('퀘스트면 라이브러리 상황 맵 탭에 그 맵 — 그 맵 언어로, 지도부터 보이게', () => {
    place({ kind: 'quest', map: 'ja-cafe' });
    continueStudy();
    expect(showTabFromTop).toHaveBeenCalledWith('library');
    expect(openLibrary).toHaveBeenCalledTimes(1);
    expect(openLibrary).toHaveBeenCalledWith({ sitMode: true, map: 'ja-cafe', lang: 1 });
  });

  it('과면 그 단계 — 멈춘 곳이 있으면 이어서', () => {
    place({ kind: 'lesson', lv: 1, unit: 3, step: 'dlg', resume: true });
    continueStudy();
    expect(router.push).toHaveBeenCalledWith('/lesson/dlg?lv=1&unit=3&resume=resume');
    expect(openLibrary).not.toHaveBeenCalled();
  });

  it('공부한 적이 없으면 이어서 공부하기는 라이브러리 스터디 맵 · 나도 이어서 하기는 홈 (알림 화면을 닫고 탭으로)', () => {
    place(null);
    continueStudy();
    expect(openLibrary).toHaveBeenCalledWith({ sitMode: false });
    continueFromNotification();
    expect(router.dismissAll).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith('/home');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('나도 이어서 하기도 같은 규칙 — 퀘스트면 홈으로 가지 않아요', () => {
    place({ kind: 'quest', map: 'travel' });
    continueFromNotification();
    expect(openLibrary).toHaveBeenCalledWith({ sitMode: true, map: 'travel', lang: 0 });
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('lastStudyPlace 에 열 수 있는 과 · 맵 판단을 넘겨요', () => {
    place(null);
    continueStudy();
    expect(lastStudyPlace).toHaveBeenCalledWith(lessonOpen, mapOpen);
  });
});

describe('열 수 있는 곳', () => {
  it('맵: 앱에 든 열린 맵만 — 숨긴 맵(airport) · 커밍순 맵(next) · 없는 맵은 아니에요', () => {
    expect(mapOpen('travel')).toBe(true);
    expect(mapOpen('ja-cafe')).toBe(LAUNCH.japanese || LAUNCH.japaneseSituation);
    expect(mapOpen('airport')).toBe(false);
    expect(mapOpen('next')).toBe(false);
    expect(mapOpen('nope')).toBe(false);
  });

  it('과: 1차 출시 커밍순 과 · 아직 안 연 언어의 교재는 아니에요', () => {
    expect(lessonOpen(1)).toBe(LAUNCH.studyLessons);
    expect(lessonOpen(3)).toBe(LAUNCH.studySteps);
    expect(lessonOpen(JA_LV['1'])).toBe(LAUNCH.studyLessons && LAUNCH.japanese);
    expect(lessonOpen(999)).toBe(false);
  });
});
