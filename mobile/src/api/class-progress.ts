/**
 * 내 반 진도 — 백엔드 `MobileClassProgressV2Controller` (`GET /app/api/v2/me/week-lessons?from=&to=`).
 * 지점 · 언어 · 레벨은 서버가 내 계정에서 정해요 (보유 중인 멤버십이 있는 지점 · 그 지점에 등록된 내 언어별 레벨).
 * 진도 계산(칸 · 주차 · 휴무 · 레벨 테스트)도 서버가 지점 진도 관리 값으로 해요 — 앱은 받은 값을 그대로 그려요.
 * - branches: (지점, 언어) 한 줄씩 · 최근 가입 멤버십 순 (첫 줄 = 대표). 멤버십이 없으면 빈 목록
 * - levels: 교재 진도가 있는 Lv.0 ~ 2 전부 (Lv.3 · 4 프리토킹은 없어요)
 * - courseRange 가 null 이면 반 진도가 아직 없어요 (지점이 진도를 안 정했거나 교재 과 수가 없음)
 *
 * 가짜 서버는 예전 임시 값(영어 Lv.1 · 이번 주 5 · 6과)을 같은 모양으로 만들어요 — 앱에 든 교재 과 수 · 금요일 · 몇 개 공휴일만 봐요.
 */
import { nowDate } from '@/components/home/attendance';
import { JA_LEVELS } from '@/data/ja/levels';
import type { StudyLevel } from '@/data/library';
import { STUDY_LEVELS } from '@/data/library-lessons';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** CLASS = 과를 해요 · OFF = 금요일 · 빨간날 · 지점 휴무 · 레벨 테스트 주 · LEVEL_TEST · NONE = 진도 시작 전 */
export type ClassDayKind = 'CLASS' | 'OFF' | 'LEVEL_TEST' | 'NONE';
/** A = 월 · 화 · 토 · B = 수 · 목 · 일 (금요일은 null) */
export type ClassSlot = 'A' | 'B';

export type ClassProgressDay = {
  /** 'YYYY-MM-DD' */
  date: string;
  kind: ClassDayKind;
  lessonNo: number | null;
  slot: ClassSlot | null;
  /** OFF · LEVEL_TEST 의 까닭 (금요일 정기휴무 · 공휴일 이름 · 지점 메모) */
  reason: string | null;
  holidayName: string | null;
};

export type ClassProgressLevel = {
  level: number;
  course: { seriesName: string; firstLesson: number; lessonCount: number } | null;
  /** 오늘이 몇 주차 · 이번 과정 기간 — null 이면 반 진도가 아직 없어요 */
  courseRange: { week: number; totalWeeks: number; start: string; end: string } | null;
  /** 이번 주 월요일 */
  weekStart: string;
  /** 이번 주 과 — A과 · B과 순 (없는 칸은 빠져요) */
  weekLessons: number[];
  /** 날짜별 진도 — 기간을 안 주면 이번 과정 기간 (진도가 없으면 이번 주) */
  days: ClassProgressDay[];
};

export type ClassProgressBranch = {
  branchCode: string;
  branchName: string;
  /** 학습 언어 마스터데이터 코드 ('ENGLISH' · 'JAPANESE' …) */
  languageCode: string;
  languageLabel: string;
  /** 내 레벨 (그 언어) — 3 · 4 는 levels 에 없어요 */
  myLevel: number;
  levels: ClassProgressLevel[];
};

export type ClassProgress = { branches: ClassProgressBranch[] };

/** GET /me/week-lessons — 기간을 안 주면 레벨마다 이번 과정 기간 */
export function fetchClassProgress({ signal }: Opts = {}): Promise<ClassProgress> {
  if (apiConfig.useMock) return mock('classProgress', () => mockClassProgress());
  return http.get('/me/week-lessons', { signal });
}

/* ─── 가짜 서버 ─────────────────────────────────────────────── */

/** 가짜 서버의 이번 주 과 (예전 임시 값 — 레벨마다 A과) */
const MOCK_WEEK_A: Record<string, Record<number, number>> = {
  ENGLISH: { 0: 1, 1: 5, 2: 5 },
  JAPANESE: { 0: 3, 1: 5, 2: 5 },
};
/** 가짜 서버의 휴무 공휴일 (일요일은 공휴일이어도 수업) */
const MOCK_HOLIDAYS: Record<string, string> = {
  '2026-12-25': '성탄절',
  '2027-01-01': '새해 첫날',
  '2027-02-06': '설날 연휴',
  '2027-02-08': '설날 연휴',
  '2027-02-09': '설날 대체공휴일',
  '2027-03-01': '삼일절',
};

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
/** getDay(일 0 … 토 6) → 칸 */
const SLOT_OF_DOW: readonly (ClassSlot | null)[] = ['B', 'A', 'A', 'B', 'B', null, 'A'];

const lessonCountOf = (L: StudyLevel | undefined) => (L ? (L.total ?? L.lessons.length) : 0);

function mockLevel(level: number, L: StudyLevel | undefined, weekA: number | undefined, today: Date): ClassProgressLevel {
  const monday = mondayOf(today);
  const count = lessonCountOf(L);
  if (!L || !count || weekA == null) {
    return { level, course: null, courseRange: null, weekStart: ymd(monday), weekLessons: [], days: [] };
  }
  const totalWeeks = Math.ceil(count / 2);
  const week = Math.floor((weekA - 1) / 2) + 1;
  const start = addDays(monday, -(week - 1) * 7);
  const days: ClassProgressDay[] = [];
  for (let i = 0; i < totalWeeks * 7; i++) {
    const date = addDays(start, i);
    const key = ymd(date);
    const slot = SLOT_OF_DOW[date.getDay()];
    const holiday = MOCK_HOLIDAYS[key] ?? null;
    if (slot === null) {
      days.push({ date: key, kind: 'OFF', lessonNo: null, slot: null, reason: '금요일 정기휴무', holidayName: holiday });
    } else if (holiday && date.getDay() !== 0) {
      days.push({ date: key, kind: 'OFF', lessonNo: null, slot, reason: holiday, holidayName: holiday });
    } else {
      const lessonNo = 1 + ((Math.floor(i / 7) * 2 + (slot === 'A' ? 0 : 1)) % count);
      days.push({ date: key, kind: 'CLASS', lessonNo, slot, reason: null, holidayName: holiday });
    }
  }
  return {
    level,
    course: { seriesName: L.series, firstLesson: 1, lessonCount: count },
    courseRange: { week, totalWeeks, start: ymd(start), end: ymd(addDays(start, totalWeeks * 7 - 1)) },
    weekStart: ymd(monday),
    weekLessons: [weekA, (weekA % count) + 1],
    days,
  };
}

/** 가짜 서버: 하남점 · 영어 Lv.1 (+ 일본어 Lv.1) — Lv.0 ~ 2 진도 */
export function mockClassProgress(today: Date = nowDate()): ClassProgress {
  const track = (languageCode: string, languageLabel: string, levels: StudyLevel[]): ClassProgressBranch => ({
    branchCode: 'HANAM',
    branchName: '하남점',
    languageCode,
    languageLabel,
    myLevel: 1,
    levels: [0, 1, 2].map((lv) => mockLevel(lv, levels[lv], MOCK_WEEK_A[languageCode]?.[lv], today)),
  });
  return { branches: [track('ENGLISH', '영어', STUDY_LEVELS), track('JAPANESE', '일본어', JA_LEVELS)] };
}
