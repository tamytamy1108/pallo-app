/**
 * 홈 스터디 맵 과(칩) 목록 훅 — 영어는 서버 GET /study-map, 일본어는 아직 앱에 든 교재 목록(data/ja/levels).
 * 서버 값(교재 · 세트)을 맵이 쓰는 모양(MapUnit)으로 바꿔요. 과 이름 · 진도 키 · 순서는 라이브러리와 같아요 (data/library unitChip).
 * 레벨 3 · 4 는 교재가 곧 과라서, 서버 교재를 앱 과(레슨 콘텐츠)에 이어요 — lessonNo 가 오면 그 번호, 없으면 교재 제목.
 * 앱 과에 이어지지 않는 교재는 맵에서 빼요 (눌러도 들어갈 레슨이 없어요).
 */
import { useQuery } from '@tanstack/react-query';

import { isJaLevel, JA_LEVELS } from '@/data/ja/levels';
import { lessonName, unitChip, type Lesson, type StudyLevel } from '@/data/library';
import { STUDY_LEVELS } from '@/data/library-lessons';

import { studyMapQuery } from './queries';
import { FIXED_BOOK_MAX_LEVEL, type StudyMap, type StudyMapUnit } from './study-map';

/** 맵의 과 하나 */
export type MapUnit = {
  /** 과 구분 · 진도 키('레벨:key:단계') = 앱 과 번호 — 라이브러리 · 레슨과 같은 키 */
  key: string;
  /** 앱 과 번호 (레슨 주소 ?unit= · 건너뛰기 테스트). 레벨 0 ~ 2 는 세트 번호, 3 · 4 는 앱 과에 이어진 번호 */
  no: number | null;
  /** 칩 글자 ('1과' · '1회') — data/library unitChip */
  chip: string;
  /** 제목 줄 ('1과 Cafe Complaint' · '1회 The Present') */
  name: string;
  /** 과 제목만 (보상 화면) */
  title: string;
  /** 과 콘텐츠가 앱에 들어와 있는지 (레벨 테스트 · 일본어 단계 열기) */
  hasData: boolean;
};

const EMPTY: MapUnit[] = [];
const BUNDLED = [...STUDY_LEVELS, ...JA_LEVELS];

/** 교재 제목 비교용: 소문자 · 글자와 숫자만 */
const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** 레벨 3 · 4 서버 교재 → 앱 과: lessonNo 가 있으면 그 번호, 없으면 제목이 같은(한쪽이 다른 쪽을 품는) 과 */
export function lessonFor(L: StudyLevel | undefined, u: Pick<StudyMapUnit, 'textbookTitle' | 'lessonNo'>): Lesson | undefined {
  if (!L) return undefined;
  if (u.lessonNo != null) return L.lessons.find((x) => x.no === u.lessonNo);
  const t = norm(u.textbookTitle);
  if (!t) return undefined;
  return L.lessons.find((x) => norm(x.title) === t) ?? L.lessons.find((x) => norm(x.title) && (t.includes(norm(x.title)) || norm(x.title).includes(t)));
}

const unitOf = (L: StudyLevel, ls: Lesson): MapUnit => ({ key: String(ls.no), no: ls.no, chip: unitChip(L, ls.no), name: lessonName(L, ls), title: ls.title, hasData: !!ls.data });

/** 서버 과 목록 → 맵 과 (레벨 0 ~ 2: 세트 = 과 · 3 · 4: 교재 = 회차). 순서 · 이름 · 진도 키는 라이브러리 교재 목록과 같아요 */
export function toMapUnits(map: StudyMap): MapUnit[] {
  const L = STUDY_LEVELS.find((x) => x.lv === map.level);
  // 레벨 0 ~ 2: 세트 = 과, 콘텐츠도 서버에 있어요 (GET /study-map/lessons/:과)
  if (map.level <= FIXED_BOOK_MAX_LEVEL)
    return map.units.map((u) => {
      const chip = L ? unitChip(L, u.setNumber) : `${u.setNumber}과`;
      return { key: String(u.setNumber), no: u.setNumber, chip, name: `${chip} ${u.setName}`, title: u.setName, hasData: true };
    });
  // 레벨 3 · 4: 앱 과에 이어지는 교재만 · 라이브러리 순서(1회 · 2회 …)로 · 같은 과가 두 번 오면 한 번만
  const nos = new Set(map.units.map((u) => lessonFor(L, u)?.no).filter((n): n is number => n != null));
  return L ? L.lessons.filter((ls) => nos.has(ls.no)).map((ls) => unitOf(L, ls)) : EMPTY;
}

/** 앱에 든 교재 목록 → 맵 과 (일본어) · 서버처럼 연 과(콘텐츠가 든 과)만 */
function bundledUnits(L: StudyLevel): MapUnit[] {
  return L.lessons.filter((ls) => ls.data).map((ls) => unitOf(L, ls));
}
const bundledCache = new Map<number, MapUnit[]>();
const bundledOf = (lv: number) => {
  const hit = bundledCache.get(lv);
  if (hit) return hit;
  const L = BUNDLED.find((x) => x.lv === lv);
  const units = L ? bundledUnits(L) : EMPTY;
  bundledCache.set(lv, units);
  return units;
};

export function useStudyMapUnits(lv: number) {
  const ja = isJaLevel(lv);
  const q = useQuery({ ...studyMapQuery(lv), select: toMapUnits, enabled: !ja });
  if (ja) return { units: bundledOf(lv), isPending: false, isError: false, refetch: q.refetch };
  return { units: q.data ?? EMPTY, isPending: q.isPending, isError: q.isError, refetch: q.refetch };
}
