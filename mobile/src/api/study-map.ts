/**
 * 홈 스터디 맵 API — 백엔드 `MobileStudyMapController` (`GET /app/api/v2/study-map?language=&level=`).
 * 고른 레벨의 과(칩) 목록 — 앱 공개 교재만.
 * - 레벨 0 · 1 · 2: 레벨마다 정해진 교재 한 권 → 그 교재의 퀴즈 세트가 과 (세트 번호 오름차순)
 * - 레벨 3 · 4: 교재가 계속 바뀌어요 → 최근 등록 교재 최대 10권이 과 (최신 먼저 · 교재마다 세트 하나)
 * 서버는 앱에 연 교재(앱 공개 · 세트 등록)만 줘요 — 맵에 나온 과는 모두 열린 과예요.
 * 레벨 5 · 일본어는 아직 맵에 없어요. 가짜 서버는 앱에 든 교재 목록(data/library-lessons) 중 연 과(MOCK_OPEN)만 같은 모양으로 줘요.
 */
import { STUDY_LEVELS } from '@/data/library-lessons';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 학습 언어 마스터데이터 코드 — 스터디 맵은 아직 영어만 */
export const STUDY_MAP_LANGUAGE = 'ENGLISH';
/** 교재가 정해진 레벨의 끝 (이 위 3 · 4 는 교재가 계속 바뀌어요) */
export const FIXED_BOOK_MAX_LEVEL = 2;

/** 백엔드 StudyMapUnitResponse — 과(칩) 하나 = 교재의 퀴즈 세트 하나 */
export type StudyMapUnit = { textbookId: string; textbookTitle: string; setNumber: number; setName: string };
/** 백엔드 StudyMapResponse */
export type StudyMap = { level: number; units: StudyMapUnit[] };

export function fetchStudyMap(level: number, { signal }: Opts = {}): Promise<StudyMap> {
  if (apiConfig.useMock) return mock('studyMap', () => mockStudyMap(level));
  return http.get('/study-map', { query: { language: STUDY_MAP_LANGUAGE, level }, signal });
}

/** 가짜 서버에서 연 과 (레벨 → 과 번호) — 교재 문제 데이터가 들어온 과. 레벨 3 · 4 는 연 교재가 없어요 */
const MOCK_OPEN: Record<number, number[]> = { 1: [1] };

/** 가짜 서버: 레벨 0 ~ 2 는 교재 한 권의 연 과들 · 3 · 4 는 연 교재가 없어 빈 목록 */
function mockStudyMap(level: number): StudyMap {
  const L = STUDY_LEVELS.find((x) => x.lv === level);
  const open = MOCK_OPEN[level] ?? [];
  if (!L || level > FIXED_BOOK_MAX_LEVEL) return { level, units: [] };
  const units = L.lessons
    .filter((ls) => open.includes(ls.no))
    .map((ls) => ({ textbookId: `mock-${level}`,textbookTitle: L.series, setNumber: ls.no, setName: ls.title }));
  return { level, units };
}
