/**
 * 내 리워드 '스파크 모으기' · '이번 주 포인트' 칸의 서버 값 — 스파크 받은 기록(GET /me/sparks/history) · 이번 주 사유별 포인트(GET /me/points).
 * 스파크 기록은 기기 장부 모양(state/ledger RewardEvent)으로 바꿔서 줘요 — 방법마다 상태를 세는 규칙(state/rewards-overview)은 그대로 써요.
 * '오늘 목표 n/2개' · '연속 n일'은 서버가 센 오늘 학습(GET /me/progress 의 today) — 가짜 서버만 기기 값.
 * 가짜 서버도 같은 길(api/sparks · api/points 의 mock 이 기기 장부로 만들어요) — 기기 장부가 바뀌면 다시 받아요.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';

import { useRewards as useLedger, type RewardEvent, type RewardType } from '@/state/ledger';
import { myStudyStreak, useStudyDays } from '@/state/progress';
import { dayKey, useTodayDone } from '@/state/today-goal';

import { apiConfig } from './config';
import { fetchLearnProgress, type ServerTodayGoal } from './learn-progress';
import type { PointReason } from './points';
import { myPointsQuery, queryKeys, sparkHistoryQuery } from './queries';
import type { SparkEarnReason } from './sparks';

/** 서버 사유 → 스파크 모으는 방법 (프로 출석률 우수는 줄이 없어요) */
const WAY_OF: Partial<Record<SparkEarnReason, RewardType>> = {
  DAILY_GOAL: 'goal',
  STUDY_STREAK: 'streak',
  SESSION_ATTEND: 'attend',
  PRO_ATTEND: 'attend',
  HANGOUT_JOIN: 'meet',
  CLUB_MEETING_ATTEND: 'meet',
  FIRST_POST: 'post',
  MONTHLY_TALK: 'post',
  WEEKLY_RANK_TOP: 'rank',
};

/** 화면으로 돌아올 때 오래된 값이면 다시 · 가짜 서버는 기기 장부가 바뀌면 바로 다시 (queryKey 는 queryKeys 의 고정 값) */
function useFreshOnFocus(queryKey: readonly unknown[]) {
  const queryClient = useQueryClient();
  const events = useLedger();
  useFocusEffect(
    useCallback(() => {
      void queryClient.refetchQueries({ queryKey, stale: true });
    }, [queryClient, queryKey]),
  );
  useEffect(() => {
    if (apiConfig.useMock) void queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey, events]);
}

/** 스파크 받은 기록 → 장부 줄 (최근 것부터) */
export function useSparkEvents(): RewardEvent[] {
  const q = useQuery(sparkHistoryQuery());
  useFreshOnFocus(queryKeys.sparkHistory);
  return useMemo(
    () =>
      (q.data?.rows ?? []).flatMap((r, i): RewardEvent[] => {
        const type = WAY_OF[r.reason];
        const at = Date.parse(r.occurredAt);
        return type ? [{ id: `${r.reason}:${at}:${i}`, type, currency: 'sparks', amount: r.amount, at }] : [];
      }),
    [q.data],
  );
}

/** 이번 주 사유별 포인트 (아직 못 받았으면 null) */
export function useWeekPointWays(): Record<PointReason, number> | null {
  const q = useQuery(myPointsQuery());
  useFreshOnFocus(queryKeys.myPoints);
  return useMemo(() => (q.data ? (Object.fromEntries(q.data.weekWays.map((w) => [w.reason, w.points])) as Record<PointReason, number>) : null), [q.data]);
}

/** 학습 진행 쿼리 키 — api/use-learn-progress-sync 의 learnProgressKey 와 같은 값 (그 파일이 기기 store 를 끌어와서 키만 같이 써요) */
const LEARN_PROGRESS_KEY = ['learn-progress'] as const;

/**
 * 서버가 센 오늘 학습을 오늘 기준으로 — 받은 뒤 자정이 지났으면 오늘은 0개, 연속은 어제까지 이어졌을 때만 남아요.
 * @param today 기기 오늘 'YYYY-MM-DD' (KST 기기)
 */
export function studyTodayOf(s: ServerTodayGoal, today: string): { done: number; streak: number } {
  if (s.date === today) return { done: s.done, streak: s.streak };
  const [y, m, d] = today.split('-').map(Number);
  const yesterday = dayKey(new Date(y, m - 1, d - 1).getTime());
  return { done: 0, streak: s.date === yesterday && s.done > 0 ? s.streak : 0 };
}

/** 오늘 끝낸 단계 수 · 연속 학습 일수 — 실서버는 서버 값, 가짜 서버는 기기 값 */
export function useStudyToday(): { done: number; streak: number } {
  const server = !apiConfig.useMock;
  const q = useQuery({ queryKey: LEARN_PROGRESS_KEY, queryFn: ({ signal }) => fetchLearnProgress({ signal }), enabled: server });
  useFreshOnFocus(LEARN_PROGRESS_KEY);
  const deviceDone = useTodayDone();
  const days = useStudyDays();
  const today = dayKey();
  if (server) return q.data ? studyTodayOf(q.data.today, today) : { done: 0, streak: 0 };
  return { done: deviceDone, streak: myStudyStreak(days) };
}
