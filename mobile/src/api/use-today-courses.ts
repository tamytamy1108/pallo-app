/**
 * 홈 오늘 스터디 훅 — GET /me/courses/today. 오늘 내가 멤버로 참여하거나 리더로 담당하는 수업 (자리 role 로 구분).
 * 판정(오늘 오는지 · 멤버/리더 · 회차 상태)은 서버가 하고, 화면은 받은 값만 그려요.
 * 사전 출석 · 취소 · QR 출석도 여기서 — 성공하면 오늘 스터디를 다시 받아요.
 */
import { useMutation, useQuery } from '@tanstack/react-query';

import { rewardAttendance } from '@/components/home/attendance';

import { apiConfig } from './config';
import { cancelPreCheckIn, sendCheckIn, sendPreCheckIn, type TodayCourse } from './home';
import { queryKeys, todayCoursesQuery } from './queries';
import { queryClient } from './query-client';
import { announceServerReward } from './server-rewards';

const EMPTY: TodayCourse[] = [];

const refreshToday = () => queryClient.invalidateQueries({ queryKey: queryKeys.todayCourses });

/**
 * 아직 안 끝난 수업이 있는 동안 다시 받는 주기 — 전산(관리자 · 리더)이 수업을 열면(OPEN · STANDBY → ACTION!)
 * · 끝내면(ENDED) 홈 카드가 1분 안에 따라와요. 오늘 수업이 다 끝났거나 없으면 안 받아요.
 */
export const TODAY_LIVE_POLL_MS = 60_000;
export const liveTodayInterval = (courses: readonly TodayCourse[] | undefined) => (courses?.some((c) => c.status !== 'ENDED') ? TODAY_LIVE_POLL_MS : false);

/** live: 홈 출석 카드처럼 회차가 열리고 닫히는 걸 바로 보여야 하는 곳만 (안 끝난 수업이 있을 때만 1분마다 다시 받아요) */
export function useTodayCourses({ live = false }: { live?: boolean } = {}) {
  const q = useQuery({ ...todayCoursesQuery(), refetchInterval: live ? (query) => liveTodayInterval(query.state.data?.courses) : false });
  const courses = q.data?.courses ?? EMPTY;
  return {
    /** 서버가 정한 오늘 (KST 'YYYY-MM-DD') — 받기 전엔 null */
    date: q.data?.date ?? null,
    courses,
    leading: courses.filter((c) => c.role === 'LEADER'),
    attending: courses.filter((c) => c.role === 'MEMBER'),
    isPending: q.isPending,
    isError: q.isError,
    refetch: q.refetch,
  };
}

/** 사전 출석 알리기 · 이미 알린 수업이면 취소 — canceled 로 어느 쪽이었는지 알려 줘요 */
export function useToggleRsvp() {
  return useMutation({
    mutationFn: async ({ course, date }: { course: TodayCourse; date: string }) => {
      const v = { courseId: course.courseId, date };
      if (course.preChecked) await cancelPreCheckIn(v);
      else await sendPreCheckIn(v);
      return { canceled: course.preChecked };
    },
    onSettled: refreshToday,
  });
}

/**
 * QR 출석 — 서버가 QR 로 테이블을, 배정으로 자리(LEADER/MEMBER)를 정해요.
 * 포인트 · 스파크 · 이번 주 몇 번째: 실서버는 응답 값 그대로 (스파크는 토스트 · 잔액 · 랭킹 다시 받기), 가짜 서버는 기기 장부
 */
export function useCheckIn() {
  return useMutation({
    mutationFn: async ({ sessionId, qr }: { sessionId: string; qr: string }) => {
      const res = await sendCheckIn({ sessionId, qr });
      if (apiConfig.useMock) return { ...res, ...rewardAttendance(res.sessionId) };
      const reward = { firstTime: !!res.firstTime, points: res.points ?? 0, weekCount: Math.max(res.weekCount ?? 0, 1) };
      // 포인트 · 이번 주 몇 번째는 출석 완료 시트가 보여 줘요 — 토스트엔 스파크만
      announceServerReward({ points: res.points, sparks: res.sparks }, { points: false });
      return { ...res, ...reward };
    },
    onSettled: refreshToday,
  });
}
