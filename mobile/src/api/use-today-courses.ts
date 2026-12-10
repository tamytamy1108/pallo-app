/**
 * 홈 오늘 스터디 훅 — GET /me/courses/today. 오늘 내가 멤버로 참여하거나 리더로 담당하는 수업 (자리 role 로 구분).
 * 판정(오늘 오는지 · 멤버/리더 · 회차 상태)은 서버가 하고, 화면은 받은 값만 그려요.
 * 사전 출석 · 취소 · QR 출석도 여기서 — 성공하면 오늘 스터디를 다시 받아요.
 */
import { useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { minuteOfTime, nowDate, rewardAttendance } from '@/components/home/attendance';

import { apiConfig } from './config';
import { cancelPreCheckIn, sendCheckIn, sendPreCheckIn, type TodayCourse, type TodayCourses } from './home';
import { queryKeys, todayCoursesQuery } from './queries';
import { queryClient, loadedOnly } from './query-client';
import { announceServerReward } from './server-rewards';

const EMPTY: TodayCourse[] = [];

const refreshToday = () => queryClient.invalidateQueries({ queryKey: queryKeys.todayCourses });

/** 끝 시각에 맞춰 다시 받을 때 사람마다 0~15초 늦춰요 — 같은 수업 멤버가 같은 초에 한꺼번에 묻지 않게 */
export const END_CHECK_JITTER_MS = 15_000;
/** 끝 시각이 지났는데 서버가 아직 안 끝났다고 하면(기기 시계가 빠름) 이만큼 뒤에 다시 · 수업마다 최대 END_CHECK_MAX 번 */
export const END_CHECK_RETRY_MS = 30_000;
export const END_CHECK_MAX = 3;

/** 수업 끝 시각(ms) — scheduledAt(KST, 오프셋 없음 = 기기 시각) + 시작~끝 분. 끝이 자정을 넘으면 다음 날 */
export function courseEndAt(c: Pick<TodayCourse, 'scheduledAt' | 'time' | 'endTime'>) {
  const span = (((minuteOfTime(c.endTime) - minuteOfTime(c.time)) % 1440) + 1440) % 1440;
  return new Date(c.scheduledAt).getTime() + span * 60_000;
}

/**
 * 다음에 서버에 물어볼 수업 · 시각: 아직 안 끝난(서버 기준) 수업 중 끝 시각이 가장 빠른 것. 이미 최대 횟수만큼 물어본 수업은 빼요.
 * 끝 시각 전이면 끝 시각 + jitter (요청이 한 초에 몰리지 않게), 이미 지났으면 처음엔 바로(홈을 늦게 연 경우라 몰리지 않아요)
 * · 다시 물을 땐 END_CHECK_RETRY_MS + jitter 뒤. 물어볼 게 없으면 null
 */
export function nextEndCheck(
  courses: readonly TodayCourse[],
  now: number,
  tries: (courseId: string) => number,
  jitter: number,
): { courseId: string; delay: number } | null {
  const due = courses
    .filter((c) => c.status !== 'ENDED' && tries(c.courseId) < END_CHECK_MAX)
    .map((c) => ({ courseId: c.courseId, at: courseEndAt(c) }))
    .sort((a, b) => a.at - b.at)[0];
  if (!due) return null;
  if (due.at > now) return { courseId: due.courseId, delay: due.at - now + jitter };
  return { courseId: due.courseId, delay: tries(due.courseId) === 0 ? 0 : END_CHECK_RETRY_MS + jitter };
}

/**
 * live: 홈 출석 카드처럼 수업이 끝나는 걸 보여야 하는 곳만. 주기적으로 다시 받지 않고(서버 부하),
 * 앱이 아는 끝 시각(endTime)이 되면 그때 한 번 서버에 물어요 — 끝났는지는 서버가 정해요(끝 시각이 지나면 ENDED).
 * 관리자 · 리더가 수업을 여는 건(STANDBY → ACTION!) 화면에 돌아오거나 당겨서 새로고침할 때 따라와요.
 */
export function useTodayCourses({ live = false }: { live?: boolean } = {}) {
  const q = useQuery(todayCoursesQuery());
  const courses = q.data?.courses ?? EMPTY;
  // 날짜 · 수업마다 끝 시각에 물어본 횟수 (같은 값을 다시 받아도 dataUpdatedAt 으로 다시 계산해요)
  const tries = useRef(new Map<string, number>());
  const date = q.data?.date ?? null;
  useEffect(() => {
    if (!live || !date) return;
    const key = (courseId: string) => `${date}:${courseId}`;
    const next = nextEndCheck(courses, nowDate().getTime(), (id) => tries.current.get(key(id)) ?? 0, Math.random() * END_CHECK_JITTER_MS);
    if (!next) return;
    const t = setTimeout(() => {
      const k = key(next.courseId);
      tries.current.set(k, (tries.current.get(k) ?? 0) + 1);
      refreshToday();
    }, next.delay);
    return () => clearTimeout(t);
  }, [live, date, courses, q.dataUpdatedAt]);
  return {
    /** 서버가 정한 오늘 (KST 'YYYY-MM-DD') — 받기 전엔 null */
    date,
    courses,
    leading: courses.filter((c) => c.role === 'LEADER'),
    attending: courses.filter((c) => c.role === 'MEMBER'),
    isPending: q.isPending,
    isError: q.isError,
    refetch: q.refetch,
  };
}

/**
 * 사전 출석 알리기(on=true) · 취소(on=false) — 화면이 본 값으로 on 을 정해 넘겨요 (받아 둔 preChecked 가 옛 값이어도 누른 대로).
 * 카드 · 시트가 바로 바뀌게 오늘 스터디 캐시의 그 수업 preChecked 를 먼저 바꾸고, 실패하면 되돌려요. canceled 로 어느 쪽이었는지 알려 줘요.
 */
export function useToggleRsvp() {
  return useMutation({
    mutationFn: async ({ course, date, on }: RsvpVars) => {
      const v = { courseId: course.courseId, date };
      if (on) await sendPreCheckIn(v);
      else await cancelPreCheckIn(v);
      return { canceled: !on };
    },
    onMutate: async ({ course, on }: RsvpVars) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.todayCourses, ...loadedOnly });
      const prev = queryClient.getQueryData<TodayCourses>(queryKeys.todayCourses);
      if (prev) {
        queryClient.setQueryData<TodayCourses>(queryKeys.todayCourses, {
          ...prev,
          courses: prev.courses.map((c) => (c.courseId === course.courseId ? { ...c, preChecked: on } : c)),
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKeys.todayCourses, ctx.prev);
    },
    onSettled: refreshToday,
  });
}

type RsvpVars = { course: TodayCourse; date: string; on: boolean };

/** QR 출석 · 자리 이동(api/use-pro-note-write useMoveSeat)의 mutation 이름 — 도는 동안 홈 출석 카드가 진행 중 글을 보여요 */
export const CHECK_IN_KEY = ['me', 'check-in'] as const;
export const MOVE_SEAT_KEY = ['me', 'move-seat'] as const;

/** QR 출석 · 자리 이동을 보내는 중인지 — 스캐너가 닫힌 뒤 응답까지 카드 버튼 자리에 '출석하는 중…' · '옮기는 중…' */
export function useAttendBusy() {
  const checkingIn = useIsMutating({ mutationKey: CHECK_IN_KEY }) > 0;
  const moving = useIsMutating({ mutationKey: MOVE_SEAT_KEY }) > 0;
  return { checkingIn, moving };
}

/**
 * QR 출석 — 서버가 QR 로 테이블을, 배정으로 자리(LEADER/MEMBER)를 정해요.
 * 출석하면 /me 도 다시 받아요 — 첫 출석이면 서버가 firstStudy 를 null 로 줘서 홈이 첫 스터디 카드에서 원래 출석 카드로 바뀌어요.
 * 포인트 · 스파크 · 이번 주 몇 번째: 실서버는 응답 값 그대로 (스파크는 토스트 · 잔액 · 랭킹 다시 받기), 가짜 서버는 기기 장부
 */
export function useCheckIn() {
  return useMutation({
    mutationKey: CHECK_IN_KEY,
    mutationFn: async ({ sessionId, qr }: { sessionId: string; qr: string }) => {
      const res = await sendCheckIn({ sessionId, qr });
      if (apiConfig.useMock) return { ...res, ...rewardAttendance(res.sessionId) };
      const reward = { firstTime: !!res.firstTime, points: res.points ?? 0, weekCount: Math.max(res.weekCount ?? 0, 1) };
      // 포인트 · 이번 주 몇 번째는 출석 완료 시트가 보여 줘요 — 토스트엔 스파크만
      announceServerReward({ points: res.points, sparks: res.sparks }, { points: false });
      return { ...res, ...reward };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me, exact: true }),
    onSettled: refreshToday,
  });
}
