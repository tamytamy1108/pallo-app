/**
 * 홈 스터디 맵 과(칩) 목록 훅 — 영어는 서버 GET /study-map, 일본어는 아직 앱에 든 교재 목록(data/ja/levels).
 * 서버 값(교재 · 세트)을 맵이 쓰는 모양(MapUnit)으로 바꿔요. 레벨 3 · 4 는 교재가 곧 과라서 교재 id 로 과를 구분해요.
 */
import { useQuery } from '@tanstack/react-query';

import { isJaLevel, JA_LEVELS } from '@/data/ja/levels';
import { isSessionKind, lessonName, type StudyLevel } from '@/data/library';
import { STUDY_LEVELS } from '@/data/library-lessons';

import { studyMapQuery } from './queries';
import { FIXED_BOOK_MAX_LEVEL, type StudyMap } from './study-map';

/** 맵의 과 하나 */
export type MapUnit = {
  /** 과 구분 · 진도 키('레벨:key:단계'): 레벨 0 ~ 2 는 세트 번호, 3 · 4 는 교재 id, 일본어는 과 번호 */
  key: string;
  /** 앱에 든 과 콘텐츠 번호 (레슨 주소 ?unit= · 건너뛰기 테스트). 레벨 3 · 4 서버 교재는 아직 콘텐츠가 없어 null */
  no: number | null;
  /** 칩 글자 ('1과' · '1회' · 'UNIT 19') */
  chip: string;
  /** 제목 줄 ('1과 Cafe Complaint' · 교재 제목) */
  name: string;
  /** 과 제목만 (보상 화면) */
  title: string;
  /** 과 콘텐츠가 앱에 들어와 있는지 (레벨 테스트 · 일본어 단계 열기) */
  hasData: boolean;
};

const EMPTY: MapUnit[] = [];
const BUNDLED = [...STUDY_LEVELS, ...JA_LEVELS];

/** 서버 과 목록 → 맵 과 (레벨 0 ~ 2: 세트 = 과 · 3 · 4: 교재 = 회차, 최신이 1회) */
export function toMapUnits(map: StudyMap): MapUnit[] {
  const L = STUDY_LEVELS.find((x) => x.lv === map.level);
  if (map.level <= FIXED_BOOK_MAX_LEVEL)
    return map.units.map((u) => ({
      key: String(u.setNumber),
      no: u.setNumber,
      chip: `${u.setNumber}과`,
      name: `${u.setNumber}과 ${u.setName}`,
      title: u.setName,
      hasData: !!L?.lessons.find((x) => x.no === u.setNumber)?.data,
    }));
  return map.units.map((u, i) => ({ key: u.textbookId, no: null, chip: `${i + 1}회`, name: u.textbookTitle, title: u.textbookTitle, hasData: false }));
}

/** 앱에 든 교재 목록 → 맵 과 (일본어) · 서버처럼 연 과(콘텐츠가 든 과)만 */
function bundledUnits(L: StudyLevel): MapUnit[] {
  const nos = L.lessons.map((ls) => ls.no);
  const chip = (n: number) => (L.kind === 'topic' ? `#${n}` : L.kind === 'debate' ? `${nos.indexOf(n) + 1}회` : isSessionKind(L.kind) ? `${n}회` : `${n}과`);
  return L.lessons.filter((ls) => ls.data).map((ls) => ({ key: String(ls.no), no: ls.no, chip: chip(ls.no), name: lessonName(L, ls), title: ls.title, hasData: true }));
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
