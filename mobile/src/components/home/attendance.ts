/**
 * 오늘 스터디 출석 규칙 · 카드 상태 (프로토타입 rsvpOpen · qrOpen · renderHero · renderCount).
 * 오늘 수업 · 회차 상태 · 사전 출석 · 출석 여부는 서버 GET /me/courses/today 가 정해요 (api/use-today-courses).
 * 여기서는 받은 값으로 무엇을 누를 수 있는지 · 카드에 무엇을 보일지만 골라요. 최종 판정은 서버가 다시 해요.
 */
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

import type { DayOfWeekCode, TodayCourse } from '@/api/home';
import { DOW, hourLabel } from '@/data/account';
import { ATTEND_POINTS } from '@/data/home';
import { SPARK_ATTEND } from '@/data/my';
import { createStore } from '@/lib/store';
import { awardPoints, awardSparks } from '@/state/ledger';
import { weekKey } from '@/state/today-goal';

/* ───────── 지금 시각 ───────── */

// 개발용: 웹 주소 ?now=19:45 로 바꾼 시각과 실제 시각의 차이 (dev.ts 에서만 바꿔요)
let offsetMs = 0;
export function setClockOffset(ms: number) {
  offsetMs = ms;
}
export const nowDate = () => new Date(Date.now() + offsetMs);

/** 1초마다 바뀌는 지금 시각 */
export function useClock() {
  const [t, setT] = useState(nowDate);
  // 화면이 안 보이면(다른 탭) 멈춰요 — 1초마다 다시 그리면 라이브러리 3D(JS 에서 그려요)가 1초마다 멈칫했어요
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    const tick = () => setT(nowDate());
    // 돌아오면 바로 지금 시각으로 (멈춰 있던 동안 지난 시간)
    const now = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(now);
      clearInterval(id);
    };
  }, [focused]);
  return t;
}

/** 하루 중 분 · 초 */
export const minuteOf = (d: Date) => d.getHours() * 60 + d.getMinutes();
export const secondOf = (d: Date) => minuteOf(d) * 60 + d.getSeconds();
/** 'HH:mm' → 하루 중 분 */
export const minuteOfTime = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const pad = (n: number) => String(n).padStart(2, '0');

/* ───────── 출석 규칙 (서버 상태 그대로) ───────── */

/** 시트 모드: 사전 출석(아직 안 열린 회차) · 출석(열린 회차에 QR) */
export type SheetMode = 'rsvp' | 'checkin';

/** 사전 출석: 아직 안 열린 회차 · 멤버로 참여하는 수업 (리더는 담당이라 알릴 필요가 없어요) */
export const canRsvp = (c: TodayCourse) => c.status === 'SCHEDULED' && c.role === 'MEMBER' && !c.checkedIn;
/** 출석체크: 열린 회차 · 아직 출석 전 */
export const canCheckIn = (c: TodayCourse) => c.status === 'OPEN' && !c.checkedIn && c.sessionId !== null;
export const courseSelectable = (c: TodayCourse, mode: SheetMode) => (mode === 'checkin' ? canCheckIn(c) : canRsvp(c));

/** 시트의 수업 아래 한 줄 */
export function courseSub(c: TodayCourse, mode: SheetMode) {
  const who = c.role === 'LEADER' ? '프로 · ' : '';
  if (c.checkedIn) return `${who}출석 완료`;
  if (c.status === 'OPEN') return `${who}출석 체크`;
  if (c.status === 'ENDED') return `${who}출석 마감`;
  if (mode === 'checkin') return `${who}${c.time}부터 출석`;
  if (c.role === 'LEADER') return '프로 스터디';
  // 사전 출석한 수업은 '사전 출석 완료' (사용자 2026-12-08 · 홈 카드 버튼과 같은 말)
  return c.preChecked ? '사전 출석 완료' : '참석을 알려요!';
}

const DOW_KO: Record<DayOfWeekCode, string> = { MONDAY: '월', TUESDAY: '화', WEDNESDAY: '수', THURSDAY: '목', FRIDAY: '금', SATURDAY: '토', SUNDAY: '일' };

/** 수업 이름: 지점이 붙인 제목이 있으면 제목 + 시각 · 없으면 영어 월수 8시 */
export function courseName(c: Pick<TodayCourse, 'title' | 'languageLabel' | 'days' | 'time'>) {
  if (c.title) return `${c.title} ${hourLabel(c.time)}`;
  return `${c.languageLabel} ${c.days.map((d) => DOW_KO[d]).join('')} ${hourLabel(c.time)}`;
}

/* ───────── 출석 보상 (가짜 서버 기기 장부) ───────── */

// 가짜 서버 전용: 출석 포인트 · 스파크 · 이번 주 몇 번째를 기기 장부에 회차 id 로 한 번만 적어요.
// 실서버는 출석 응답(SessionCheckIn points · sparks · weekCount)을 그대로 써요 (api/use-today-courses useCheckIn)
type WeekCount = { wk: string; count: number };
const weekStore = createStore<WeekCount>({ wk: '', count: 0 }, { persist: { key: 'attend-week' } });

/** 출석 성공 뒤 보상 · 이번 주 출석 수 (같은 회차는 한 번만) */
export function rewardAttendance(sessionId: string) {
  const id = `attend:${sessionId}`;
  const first = awardPoints(id, 'attend', ATTEND_POINTS);
  awardSparks(id, 'attend', SPARK_ATTEND);
  const wk = weekKey(nowDate().getTime());
  const cur = weekStore.get();
  const count = (cur.wk === wk ? cur.count : 0) + (first ? 1 : 0);
  weekStore.set({ wk, count });
  return { firstTime: first, points: first ? ATTEND_POINTS : 0, weekCount: Math.max(count, 1) };
}

/* ───────── 카드 상태 (프로토타입 renderHero · renderCount) ───────── */

export type HeroKind = 'ready' | 'rsvp' | 'action' | 'entered' | 'onair' | 'ended';
export type Hero = { kind: HeroKind; badge: string; live: 'idle' | 'on' | 'done'; started: boolean };

/**
 * 카드에 보일 오늘 스터디 하나: 출석한(끝나지 않은) 수업 → 지금 출석할 수 있는 수업 → 사전 출석한 수업 → 아직 안 열린 첫 수업
 * → 출석했던 수업 → 마지막 수업. 오늘 수업이 없으면 null. (courses 는 서버가 시작 시각순으로 줘요)
 */
export function todayCourse(courses: TodayCourse[]): TodayCourse | null {
  return (
    courses.find((c) => c.checkedIn && c.status !== 'ENDED') ??
    courses.find(canCheckIn) ??
    courses.find((c) => c.preChecked && c.status === 'SCHEDULED') ??
    courses.find((c) => c.status === 'SCHEDULED') ??
    courses.find((c) => c.checkedIn) ??
    courses[courses.length - 1] ??
    null
  );
}

/* ───────── 첫 스터디 전 카드 (UpcomingCard) ───────── */

/** 'YYYY-MM-DD' 또는 날짜+시각 → 그날 기기 0시 */
const dayOf = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
/** 그날까지 남은 날 — 기기 날짜 0시끼리 (오늘 0 · 지난 날은 음수) */
const daysBetween = (day: Date, now: Date) => Math.round((day.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);

export type UpcomingView = { d: number; dday: string; short: string; wd: string; pose: 'standard' | 'tilt' | 'jump' };

/**
 * 첫 스터디 전 카드 값: D-N · 첫날 M.DD · 요일 · 팔로 포즈 (D-4 이상 기본 → D-3~2 기울이기 → D-1 점프).
 * 오늘(또는 지난 날)이면 D-DAY (서버가 늦게 줘도 D-1 로 보이지 않게) — 첫날도 이 카드 그대로, 회차가 열리면 QR 출석 버튼이 켜져요 (firstStudyAction)
 */
export function upcomingOf(first: string, now: Date): UpcomingView {
  const day = dayOf(first);
  const d = daysBetween(day, now);
  const pose = d <= 1 ? 'jump' : d <= 3 ? 'tilt' : 'standard';
  return { d, dday: d <= 0 ? 'D-DAY' : `D-${d}`, short: `${day.getMonth() + 1}.${pad(day.getDate())}`, wd: DOW[day.getDay()], pose };
}

/** 첫 스터디 카드 버튼 자리 — 열렸으면 QR 출석(go) · 그 밖엔 누를 수 없는 알약 글 */
export type FirstAction = { kind: 'go' } | { kind: 'wait'; label: string };

/**
 * 첫 스터디 카드(서버 /me firstStudy)의 버튼 자리 · 배지. 첫날이 오늘이면 오늘 스터디(GET /me/courses/today)에서 그 수업을 찾아
 * 회차가 열렸으면 QR 출석 버튼을 켜요 — 출석하면 /me 를 다시 받아 firstStudy 가 없어지고 원래 출석 카드로 바뀌어요.
 * 첫날 전이면 'M.DD 요일 첫 출석' · 첫날인데 아직 안 열렸으면 'HH:mm부터 첫 출석' · 끝났으면 '오늘 출석 마감'.
 */
export function firstStudyAction(
  first: { courseId: string; scheduledAt: string; time: string },
  courses: readonly TodayCourse[],
  now: Date,
): { course: TodayCourse | null; action: FirstAction; badge: string; live: Hero['live'] } {
  const { d, short, wd } = upcomingOf(first.scheduledAt, now);
  const course = d <= 0 ? (courses.find((c) => c.courseId === first.courseId) ?? null) : null;
  if (course && canCheckIn(course)) return { course, action: { kind: 'go' }, badge: 'ACTION!', live: 'on' };
  if (course?.status === 'ENDED') return { course, action: { kind: 'wait', label: '오늘 출석 마감' }, badge: 'CUT · 수업 종료', live: 'done' };
  if (d <= 0) return { course, action: { kind: 'wait', label: `${first.time}부터 첫 출석` }, badge: 'COMING SOON', live: 'idle' };
  return { course, action: { kind: 'wait', label: `${short} ${wd} 첫 출석` }, badge: 'COMING SOON', live: 'idle' };
}

export function heroOf(c: TodayCourse | null, courses: TodayCourse[], d: Date): Hero {
  const started = !!c && secondOf(d) >= minuteOfTime(c.time) * 60;
  // 전산(관리자 · 리더)이 수업을 끝냈어요 (서버 ENDED). 카드에 고른 수업이 끝났으면 오늘 남은 수업도 없어요 (todayCourse 순서)
  if (c?.status === 'ENDED') return { kind: 'ended', badge: 'CUT · 수업 종료', live: 'done', started };
  if (c?.checkedIn && started) return { kind: 'onair', badge: 'ON AIR · 스터디 중', live: 'on', started };
  if (c?.checkedIn) return { kind: 'entered', badge: 'READY · 출석 완료', live: 'done', started };
  if (courses.some(canCheckIn)) return { kind: 'action', badge: 'ACTION!', live: 'on', started };
  // 시작 시각이 지났는데 전산이 아직 수업을 안 열었어요 — 진행 중 시계 옆에 READY 대신 STANDBY (열리면 ACTION!)
  const cue = started ? 'STANDBY' : 'READY';
  if (c?.preChecked) return { kind: 'rsvp', badge: `${cue} · 참석 예정`, live: 'idle', started };
  return { kind: 'ready', badge: cue, live: 'idle', started };
}

/**
 * 위 칸: 오늘 스터디 이름 · 시작까지(진행 중) 남은 시간.
 * big: 시간은 큰 숫자 글꼴(한글이 없어요), 글자 값('종료')은 날짜 칸과 같은 글꼴로 그려요
 */
export function countOf(c: TodayCourse | null, d: Date) {
  // 쉬는 날은 시간 대신 빈 값 — 칸(Field)이 달 아이콘 · '쉬어요'를 그려요 (--:-- 는 고장 난 시계처럼 보여요)
  if (!c) return { name: '스터디 쉬는 날', label: '시작까지', value: '', big: true };
  const name = courseName(c);
  // 전산에서 수업을 끝내면 지난 시간이 멈추고 '수업 종료' (사용자 2026-12-08 · 끝난 뒤에도 +시간이 계속 흘렀어요)
  if (c.status === 'ENDED') return { name, label: '수업', value: '종료', big: false };
  const diff = minuteOfTime(c.time) * 60 - secondOf(d);
  if (diff <= 0) {
    // 스터디가 시작됨: 지난 시간
    const el = -diff;
    const value = '+' + (el >= 3600 ? `${Math.floor(el / 3600)}:${pad(Math.floor((el % 3600) / 60))}` : `${pad(Math.floor(el / 60))}:${pad(el % 60)}`);
    return { name, label: '진행 중', value, big: true };
  }
  // 1시간 넘게 남으면 시:분 (앱에서 다듬은 모양 그대로 · 프로토타입은 'n시간 mm분')
  const value = diff >= 3600 ? `${pad(Math.floor(diff / 3600))}:${pad(Math.floor((diff % 3600) / 60))}` : `${pad(Math.floor(diff / 60))}:${pad(diff % 60)}`;
  return { name, label: '시작까지', value, big: true };
}

/** 시트를 열 때 처음 골라 둘 수업: 고르라고 준 수업 → 사전 출석한 수업(사전 출석 모드) → 누를 수 있는 첫 수업. 없으면 null */
export function firstCourse(courses: TodayCourse[], mode: SheetMode, preset?: string | null) {
  const want = preset ? courses.find((c) => c.courseId === preset && courseSelectable(c, mode)) : undefined;
  if (want) return want;
  if (mode === 'rsvp') {
    const mine = courses.find((c) => c.preChecked && canRsvp(c));
    if (mine) return mine;
  }
  return courses.find((c) => courseSelectable(c, mode)) ?? null;
}
