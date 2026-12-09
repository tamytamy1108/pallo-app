/**
 * 마지막으로 공부한 곳 열기 — 마이 '이어서 공부하기' · 알림 '나도 이어서 하기' (2026-12-09).
 * 상황 맵 퀘스트 → 라이브러리 상황 맵 탭의 그 맵 (그 맵 언어 · 지도가 보이게 맨 위부터) · 과 → 그 단계 · 커밍순 과는 안 열어요.
 */
import { router } from 'expo-router';

import { setLib } from '@/components/library/library-state';
import { LAUNCH } from '@/constants/launch';
import type { SituationMap } from '@/data/library';
import { showTabFromTop } from '@/lib/tab-reselect';
import { lastStudyPlace, type StudyPlace } from '@/state/progress';

import { openLastStudy } from '../open-step';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/components/library/library-state', () => ({ setLib: jest.fn() }));
jest.mock('@/lib/tab-reselect', () => ({ showTabFromTop: jest.fn() }));
jest.mock('@/components/lesson/lesson-photos', () => ({ prefetchLessonPhotos: jest.fn() }));
jest.mock('@/state/progress', () => ({
  clearPos: jest.fn(),
  stepKey: (lv: number, unit: number, step: string) => `${lv}:${unit}:${step}`,
  lastStudyPlace: jest.fn(),
}));

const place = (p: StudyPlace | null) => jest.mocked(lastStudyPlace).mockReturnValue(p);
const map = (id: string, preset: SituationMap['preset'], lang: number): SituationMap => ({ id, preset, lang, title: '여행', series: 'TRAVEL', c: '#000000', about: '', scenes: [] });
const MAPS = [map('travel', 'island-travel', 0), map('ja-travel', 'island-travel-ja', 1)];

beforeEach(() => jest.clearAllMocks());

describe('openLastStudy', () => {
  it('퀘스트면 라이브러리 상황 맵 탭에 그 맵 — 그 맵 언어로, 지도부터 보이게', () => {
    place({ kind: 'quest', map: 'ja-travel' });
    expect(openLastStudy(MAPS)).toBe(true);
    expect(setLib).toHaveBeenCalledWith({ sitMode: true, map: 'ja-travel', lang: 1 });
    expect(showTabFromTop).toHaveBeenCalledWith('library');
    expect(router.push).toHaveBeenCalledWith('/library');
  });

  it('맵 목록을 아직 못 받았으면 언어는 그대로 두고 그 맵만 골라요', () => {
    place({ kind: 'quest', map: 'cafe' });
    expect(openLastStudy(undefined)).toBe(true);
    expect(setLib).toHaveBeenCalledWith({ sitMode: true, map: 'cafe' });
  });

  it('과면 그 단계 — 멈춘 곳이 있으면 이어서', () => {
    place({ kind: 'lesson', lv: 1, unit: 3, step: 'dlg', resume: true });
    expect(openLastStudy(MAPS)).toBe(true);
    expect(router.push).toHaveBeenCalledWith('/lesson/dlg?lv=1&unit=3&resume=resume');
    expect(setLib).not.toHaveBeenCalled();
  });

  it('공부한 곳이 없으면 false — 부른 화면이 갈 곳을 정해요', () => {
    place(null);
    expect(openLastStudy(MAPS)).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
    expect(setLib).not.toHaveBeenCalled();
  });

  it('커밍순 과는 열 수 없는 과로 넘겨요 (1차 출시: Lv.3 · 4 단계 · 스토어 빌드의 Lv.0~2)', () => {
    place(null);
    openLastStudy(MAPS);
    const lessonOpen = jest.mocked(lastStudyPlace).mock.calls[0][0];
    expect(lessonOpen(1)).toBe(LAUNCH.studyLessons);
    expect(lessonOpen(3)).toBe(LAUNCH.studySteps);
    expect(lessonOpen(999)).toBe(false);
  });
});
