/**
 * 학습 API (api-inventory 16 · 17 · 18). 가짜 서버 값은 data/library* · data/lessons* 에 있어요.
 * - 상황 맵 · 장면(data/maps · data/scene-content)은 가짜 서버가 아니라 늘 쓰는 앱 데이터예요 — 서버에 묻지 않아요.
 * - 스터디 맵 영어 Lv.0 ~ 2 는 서버 콘텐츠예요: 과 목록 · 요약은 GET /study-map, 과 콘텐츠는 GET /study-map/lessons/:n
 *   (콘솔 교재 퀴즈 세트 · api/study-lesson). 책장 틀(교재 이름 · 표지 · 단계 · 차례)은 앱에 든 그대로예요.
 * - Lv.3 · 4 · 일본어 콘텐츠는 서버가 아직 없어 앱에 든 값을 써요 (TODO: 서버 콘텐츠로).
 * 진도 · 저장 · 완료(19 ~ 22)는 api/learn-progress, 표현함(29) · 설정(30)은 아직 state/* 예요 (docs/frontend/api-layer.md 체크리스트).
 */
import { getJaLesson } from '@/data/ja/levels';
import type { JaLessonContent } from '@/data/ja/types';
import { getLesson0, VERB_KO, type Lesson0 } from '@/data/lesson-lv0';
import { getLesson, type LessonData } from '@/data/lessons';
import { findUnit34, type Unit34 } from '@/data/lessons34';
import { BOOKS, type Book, type Lesson, type LessonSummary, type StudyLevel } from '@/data/library';
import { getMaps, type MapRow } from '@/data/maps';
import type { SceneContent } from '@/data/scene-levels';

import { apiConfig } from './config';
import { mock, mockNotFound } from './mock';
import { queryClient } from './query-client';
import { FIXED_BOOK_MAX_LEVEL, type StudyMap, type StudyMapUnit } from './study-map';
import { fetchStudyLesson, patternShort, toLesson0, toLessonData } from './study-lesson';

type Opts = { signal?: AbortSignal };

/* ───────── 16 · 17 라이브러리 ───────── */

/**
 * 16 상황 맵 줄 목록 (형식: docs/frontend/map-data.md). 화면 모양으로는 toSituationMaps 가 바꿔요.
 * 상황 맵 · 장면 콘텐츠는 바뀌지 않아서 서버에 묻지 않고 늘 앱에 든 값을 써요 (2026-12-06 결정). 서버는 장면을 깼을 때
 * 보상(진도 · 스탬프 — api/learn-progress)만 받아요. `mock` 으로 감싸 두는 건 ?mockDelay · ?mockFail 로 화면 상태를 보려고예요.
 */
export function fetchSituationMaps(): Promise<MapRow[]> {
  return mock('maps', () => getMaps().map((r) => ({ ...r, scenes: r.scenes.map((s) => ({ ...s })) })));
}

const VERB_KIND_KEY = { BE: 'be', GENERAL: 'gen', AUXILIARY: 'aux' } as const;

/** 서버 과(세트) 하나 → 책장 과 한 줄 (요약 카드 · 패턴 이름) */
function serverLesson(L: StudyLevel, u: StudyMapUnit): Lesson {
  const sm = u.summary;
  const base: Lesson = { no: u.setNumber, title: u.setName, sub: sm?.subtitle ?? '' };
  if (!sm) return base;
  if (L.kind === 'basic') {
    const data: LessonSummary = { kind: 'basic', bases: sm.bases.map((b) => ({ p: b.text, m: `${VERB_KO[VERB_KIND_KEY[b.verbKind] ?? 'gen']} · ${b.translation}` })) };
    return { ...base, pats: sm.bases.map((b) => b.text), data };
  }
  const data: LessonSummary = {
    kind: 'pattern',
    patterns: sm.patterns.map((p) => ({ p: p.pattern, m: p.meaning })),
    bankName: L.lv >= 2 ? 'Speaking Bank' : 'Word Bank',
    actTitle: L.lv >= 2 ? (sm.rolePlayTitle ?? '상황 역할극') : 'Look, Find & Choose',
  };
  return { ...base, pats: sm.patterns.map(patternShort), data };
}

/**
 * 교재 차례(앱에 든 과 목록) + 서버 과 → 책장 과 목록. 서버에 있는 과는 서버 값(콘텐츠 있음)으로, 차례에만 있는 과는 콘텐츠 없이
 * ('커밍순'), 차례에 없는 서버 과는 뒤에 번호순으로 붙여요. 앱에 든 과 콘텐츠(요약)는 쓰지 않아요.
 */
export function mergeServerLessons(L: StudyLevel, map: StudyMap): StudyLevel {
  const server = new Map(map.units.map((u) => [u.setNumber, serverLesson(L, u)]));
  const toc = L.lessons.map((ls) => server.get(ls.no) ?? { no: ls.no, title: ls.title, sub: ls.sub, pats: ls.pats });
  const extra = [...server.values()].filter((ls) => !L.lessons.some((x) => x.no === ls.no)).sort((a, b) => a.no - b.no);
  return { ...L, lessons: [...toc, ...extra] };
}

/**
 * 17 언어별 책장 (LANGS 순서 · 영어 · 일본어 · 중국어 · 스페인어). 한 권에 과 목록(study)이 같이 와요.
 * 책장 틀은 앱에 든 값이고, 영어 Lv.0 ~ 2 과 목록 · 요약만 서버(GET /study-map)에서 받아 끼워요 — 레벨 셋을 한 번에 받아요.
 * 홈 스터디 맵(studyMapQuery)과 같은 캐시(['study-map', lv])로 받아요 — 따로 부르면 앱을 켤 때 같은 /study-map 을 두 번씩 받았어요 (2026-12-09)
 */
export async function fetchBookShelf(_opts: Opts = {}): Promise<Book[][]> {
  if (apiConfig.useMock) return mock('books', () => BOOKS.map((shelf) => shelf.map((b) => ({ ...b }))));
  // queries 가 이 파일을 불러서 위에서 불러오면 서로 부르게 돼요 — 쓸 때 불러와요
  const { studyMapQuery } = require('./queries') as typeof import('./queries');
  const fixed = BOOKS[0].flatMap((b) => (b.study && b.study.lv <= FIXED_BOOK_MAX_LEVEL ? [b.study.lv] : []));
  // 받아 둔 게 싱싱하면(staleTime 안) 그대로, 아니면 새로 — 같은 레벨을 받는 중이면 그 요청에 붙어요. 책장 요청을 취소해도 같이 쓰는 요청이라 끊지 않아요
  const maps = new Map((await Promise.all(fixed.map((lv) => queryClient.fetchQuery(studyMapQuery(lv))))).map((m) => [m.level, m]));
  return BOOKS.map((shelf, i) =>
    shelf.map((b) => {
      const m = i === 0 && b.study ? maps.get(b.study.lv) : undefined;
      return m && b.study ? { ...b, study: mergeServerLessons(b.study, m) } : { ...b };
    }),
  );
}

/* ───────── 18 과 콘텐츠 ───────── */

/** 과 콘텐츠 id: 교재 '레벨-과' (1-1 · 3-101), 상황 장면은 맵 데이터의 contentId (travel-1) */
export const lessonContentId = (lv: number, unit: number) => `${lv}-${unit}`;

/** 18 Lv.0 HELLO ENGLISH 한 과 — 서버 GET /study-map/lessons/:과?level=0. 없으면 ApiError(404 · isNotFound) */
export async function fetchBasicLesson(unit: number, { signal }: Opts = {}): Promise<Lesson0> {
  if (apiConfig.useMock)
    return mock('lesson', () => {
      const D = getLesson0(unit);
      if (!D) throw mockNotFound();
      return D;
    });
  return toLesson0(await fetchStudyLesson(0, unit, { signal }));
}

/** 18 Lv.1 · 2 패턴 교재 한 과 — 서버 GET /study-map/lessons/:과?level=. 없으면 ApiError(404 · isNotFound) */
export async function fetchPatternLesson(lv: number, unit: number, { signal }: Opts = {}): Promise<LessonData> {
  if (apiConfig.useMock)
    return mock('lesson', () => {
      const D = getLesson(lv, unit);
      if (!D) throw mockNotFound();
      return D;
    });
  return toLessonData(await fetchStudyLesson(lv, unit, { signal }));
}

/** 18 Lv.3 TOPIC · Lv.4 DEBATE 한 회차 — 서버 콘텐츠가 아직 없어 앱에 든 값 (TODO: 서버로). 없으면 ApiError(404 · isNotFound) */
export function fetchUnit34(lv: 3 | 4, no: number): Promise<Unit34> {
  return mock('lesson', () => {
    const u = findUnit34(lv, no);
    if (!u) throw mockNotFound();
    return u;
  });
}

/** 18 일본어 교재 한 과 (레벨 코드 · 10-3 · 10.5-1 · 13-19) — 서버 콘텐츠가 아직 없어 앱에 든 값 (TODO: 서버로). 없으면 ApiError(404 · isNotFound) */
export function fetchJaLesson(lv: number, unit: number): Promise<JaLessonContent> {
  return mock('lesson', () => {
    const D = getJaLesson(lv, unit);
    if (!D) throw mockNotFound();
    return D;
  });
}

/** 상황 장면 콘텐츠 (표현 · 롤플레이 · Bank · 퀴즈). id = 맵 데이터 장면 줄의 contentId. 맵처럼 늘 앱에 든 값이에요 (fetchSituationMaps) */
export function fetchSceneContent(contentId: string): Promise<SceneContent> {
  return mock('lesson', () => {
    // 장면 내용은 처음 열 때 그 맵 파일만 불러와요 — 이 파일은 앱을 켤 때 거쳐 가서, 위에서 불러오면 첫 화면 전에 다 실행됐어요 (2026-12-08 · 맵별 2026-12-09)
    const c = (require('@/data/scene-content') as typeof import('@/data/scene-content')).sceneContent(contentId);
    if (!c) throw mockNotFound();
    return c;
  });
}
