/**
 * 홈 스터디 맵 API — 백엔드 `MobileStudyMapController` (`GET /app/api/v2/study-map?language=&level=`).
 * 고른 레벨의 과(칩) 목록 — 앱 공개 교재만.
 * - 레벨 0 · 1 · 2: 레벨마다 정해진 교재 한 권 → 그 교재의 퀴즈 세트가 과 (세트 번호 오름차순)
 * - 레벨 3 · 4: 교재가 계속 바뀌어요 → 최근 등록 교재 최대 10권이 과 (최신 먼저 · 교재마다 세트 하나)
 * 서버는 앱에 연 교재(앱 공개 · 세트 등록)만 줘요.
 * 레벨 5 · 일본어는 아직 맵에 없어요. 가짜 서버는 앱에 든 교재 목록(data/library-lessons) 중 과 콘텐츠가 든 과만 같은 모양으로 줘요
 * (라이브러리에서 열리는 과와 같아요 · 레벨 3 · 4 는 최신 먼저).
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

/** 백엔드 StudyLessonSummaryResponse — 과 화면 위 요약 (레벨 0 · 1 · 2) */
export type StudyLessonSummary = {
  /** 대화문 부제 (레벨 1 · 2) · 없으면 빈 글자 */
  subtitle: string;
  /** 오늘의 패턴 (레벨 1 · 2) */
  patterns: { pattern: string; highlight: string; meaning: string }[];
  /** 오늘의 퍼즐 기본 문장 (레벨 0) */
  bases: { text: string; translation: string; verbKind: 'BE' | 'GENERAL' | 'AUXILIARY' }[];
  /** 상황 역할극 이름 (레벨 2) */
  rolePlayTitle: string | null;
};

/**
 * 백엔드 StudyMapUnitResponse — 과(칩) 하나 = 교재의 퀴즈 세트 하나. summary = 레벨 0 · 1 · 2 과 요약 (3 · 4 는 null).
 * lessonNo = 앱 과 번호 (레슨 주소 · 진도 키 '3-101'). 레벨 3 · 4 교재와 앱 과를 잇는 값이에요 — 백엔드에 아직 없어서,
 * 없으면 교재 제목으로 앱 과를 찾아요 (api/use-study-map).
 */
export type StudyMapUnit = { textbookId: string; textbookTitle: string; setNumber: number; setName: string; summary?: StudyLessonSummary | null; lessonNo?: number };
/** 백엔드 StudyMapResponse */
export type StudyMap = { level: number; units: StudyMapUnit[] };

export function fetchStudyMap(level: number, { signal }: Opts = {}): Promise<StudyMap> {
  if (apiConfig.useMock) return mock('studyMap', () => mockStudyMap(level));
  return http.get('/study-map', { query: { language: STUDY_MAP_LANGUAGE, level }, signal });
}

/** 가짜 서버: 앱에 든 교재 중 과 콘텐츠가 든 과 (라이브러리에서 열리는 과) — 레벨 0 ~ 2 는 교재 한 권의 세트 · 3 · 4 는 과마다 교재 한 권 (최신 먼저) */
function mockStudyMap(level: number): StudyMap {
  const L = STUDY_LEVELS.find((x) => x.lv === level);
  if (!L) return { level, units: [] };
  const open = L.lessons.filter((ls) => ls.data);
  if (level <= FIXED_BOOK_MAX_LEVEL) return { level, units: open.map((ls) => ({ textbookId: `mock-${level}`, textbookTitle: L.series, setNumber: ls.no, setName: ls.title })) };
  return { level, units: [...open].reverse().map((ls) => ({ textbookId: `mock-${level}-${ls.no}`, textbookTitle: ls.title, setNumber: 1, setName: ls.title })) };
}
