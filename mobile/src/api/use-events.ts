/**
 * 이벤트 탭 훅 — 서버 이벤트(GET /events · /events/past · /events/{id})를 이벤트 한 줄(EventItem) 모양으로.
 * 지점 · 종류 거르기와 순서는 서버가 정해요 (화면은 받은 순서 그대로 그려요).
 * 참여 신청 · 취소 · 함께하는 멤버 · 인사도 여기 (POST · DELETE /events/{id}/application, GET /events/{id}/members).
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { CATEGORY_OF_KIND, fromServer, withSampleExtras } from '@/components/event/event-model';
import type { Member } from '@/components/meet/model';
import type { EventKind } from '@/data/events';

import {
  applyEvent,
  cancelEventApplication,
  greetEvent,
  type EventListParams,
  type EventMember,
  type EventPage,
  type ServerEvent,
  type ServerSurveyAnswers,
} from './events';
import { apiConfig } from './config';
import { eventMembersQuery, eventQuery, eventsQuery, pastEventsQuery, queryKeys } from './queries';
import { branchCodesOf, useLoungeBranchesQuery } from './use-lounge-branches';
import { loadedOnly } from './query-client';

const ALL: EventListParams = { branchCodes: [], category: null };
/** 서버 이벤트 → 한 줄. 가짜 서버 모드면 서버에 없는 값(예시 데이터)까지 얹어 화면이 쓰는 값이 다 보이게 */
const itemOf = (r: ServerEvent) => (apiConfig.useMock ? withSampleExtras(fromServer(r)) : fromServer(r));
const rowsOf = (rows: ServerEvent[]) => rows.map(itemOf);
const pageOf = (p: EventPage) => ({ rows: p.rows.map(itemOf), totalCount: p.totalCount });

/**
 * 고른 지점 이름들 · 종류 칩 → 서버에 보낼 값. 지점 이름은 서버 지점 목록으로 코드로 바꿔요.
 * ready: 지점을 골랐는데 지점 목록을 아직 못 받았으면 false (그사이 전 지점 목록을 받지 않게).
 */
export function useEventListParams(branchNames: string[], kind: EventKind | 'all'): { params: EventListParams; ready: boolean } {
  // 지점 목록을 못 받으면(실패) 기다리지 않고 전 지점으로 받아요 — 기다리면 다시 시도할 곳 없이 회색 칸에 갇혀요
  const { branches, isError: branchesFailed } = useLoungeBranchesQuery();
  const key = branchNames.join(',');
  return useMemo(() => {
    const names = key ? key.split(',') : [];
    return {
      params: { branchCodes: branchCodesOf(branches, names), category: kind === 'all' ? null : CATEGORY_OF_KIND[kind] },
      ready: !names.length || branches.length > 0 || branchesFailed,
    };
  }, [branches, key, kind, branchesFailed]);
}

/** 다가오는 이벤트 — 가까운 날짜 · 시작 시각 순 (서버 순서) */
export function useUpcomingEvents(p: EventListParams, enabled = true) {
  return useQuery({ ...eventsQuery(p), enabled, select: rowsOf });
}

/** 지난 이벤트 첫 쪽 — 최근에 끝난 순 (서버 순서) · 총 개수 */
export function usePastEvents(p: EventListParams, enabled = true) {
  return useQuery({ ...pastEventsQuery(p), enabled, select: pageOf });
}

/** 다가오는 이벤트 전부 (지점 · 종류 거르기 없이) */
export function useServerEvents() {
  return useUpcomingEvents(ALL);
}

/** 이미 받아 둔 목록(다가오는 · 지난)에서 이 이벤트 줄 — 목록 줄도 같은 서버 이벤트 모양이에요 */
function findListedEvent(qc: QueryClient, id: string): ServerEvent | undefined {
  for (const [, rows] of qc.getQueriesData<ServerEvent[]>({ queryKey: [...queryKeys.events, 'upcoming'] })) {
    const hit = rows?.find((r) => r.id === id);
    if (hit) return hit;
  }
  for (const [, page] of qc.getQueriesData<EventPage>({ queryKey: [...queryKeys.events, 'past'] })) {
    const hit = page?.rows.find((r) => r.id === id);
    if (hit) return hit;
  }
  return undefined;
}

/**
 * 이벤트 하나 — 예시 이벤트 id(e1 …)면 부르지 않아요.
 * 목록에서 받아 둔 줄이 있으면 그걸 먼저 보여 주고(placeholder) 상세가 오면 바꿔요. 목록 줄엔 신청 설문 · 계좌 · 문의 전화가 없어서
 * 먼저 보이는 동안(isPlaceholderData)은 화면이 신청을 받지 않아요.
 */
export function useServerEvent(id: string, enabled: boolean) {
  const qc = useQueryClient();
  return useQuery({ ...eventQuery(id), enabled, select: itemOf, placeholderData: () => findListedEvent(qc, id) });
}

/** 이벤트 줄 · 배너를 누르기 시작할 때 상세를 미리 받아요 — 손을 떼고 화면이 열릴 때쯤 와 있게 */
export function usePrefetchEvent() {
  const qc = useQueryClient();
  return useCallback((id: string) => void qc.prefetchQuery(eventQuery(id)), [qc]);
}

/** 멤버 얼굴 색 (주최 = 분홍, 나 = 노랑, 나머지는 회원 code 로 고정) */
const FACE = ['#8FA6DC', '#CDEBD0', '#E3EAF8', '#E5DDF6'];
const faceOf = (code: string) => FACE[[...code].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % FACE.length];

/** 함께하는 멤버 한 줄 → 멤버 칸 모양 (이름 · 색 · 지점 · 호스트/나 · 인사) */
export const memberOf = (m: EventMember): Member => ({
  n: m.displayName,
  c: m.me ? '#FFE200' : m.host ? '#D0798E' : faceOf(m.code),
  b: m.branchName ?? '',
  t: m.host ? (m.me ? '호스트 · 나' : '호스트') : m.me ? '나' : '',
  hi: m.greeting ?? '',
  me: m.me,
  uri: m.avatarPath,
  code: m.code,
});

/** 함께하는 멤버 — 주최가 맨 앞, 그다음 먼저 신청한 순 (서버 순서) */
export function useEventMembers(id: string, enabled = true) {
  return useQuery({ ...eventMembersQuery(id), enabled, select: (rows: EventMember[]) => rows.map(memberOf) });
}

/**
 * 참여 신청 · 취소 — 서버가 돌려준 이벤트로 상세를 바로 바꾸고, 목록 · 함께하는 멤버 · 마이 내 모임 · 마이 숫자는 다시 받아요.
 * 마감 · 끝난 이벤트 · 이미 신청은 서버가 409 로 막아요.
 */
export function useEventApplication(id: string) {
  const qc = useQueryClient();
  const done = (ev: ServerEvent) => {
    qc.setQueryData(queryKeys.event(id), ev);
    void qc.invalidateQueries({ queryKey: queryKeys.events });
    // 마이 '참여한 이벤트' · 찜한 모임의 '참여 완료' · '참여 중' 숫자도 바뀌어요
    void qc.invalidateQueries({ queryKey: queryKeys.myMeets('JOINED') });
    void qc.invalidateQueries({ queryKey: queryKeys.myMeets('SAVED') });
    void qc.invalidateQueries({ queryKey: queryKeys.myPage });
  };
  // 참여 전 설문 답(서버 설문이 있을 때)을 신청과 함께 보내요 — 틀리면 400 이라 신청도 안 돼요
  const apply = useMutation({ mutationFn: (surveyAnswers?: ServerSurveyAnswers) => applyEvent(id, surveyAnswers), onSuccess: done });
  const cancel = useMutation({ mutationFn: () => cancelEventApplication(id), onSuccess: done });
  return { apply, cancel, busy: apply.isPending || cancel.isPending };
}

/** 함께하는 멤버 칸 한마디 인사 — 빈 글이면 지워요. 내 줄은 누르자마자 바꾸고, 실패하면 되돌려요 */
export function useEventGreeting(id: string) {
  const qc = useQueryClient();
  const key = queryKeys.eventMembers(id);
  return useMutation({
    mutationFn: (greeting: string) => greetEvent(id, greeting),
    onMutate: async (greeting) => {
      await qc.cancelQueries({ queryKey: key, ...loadedOnly });
      const prev = qc.getQueryData<EventMember[]>(key);
      const t = greeting.trim();
      if (prev) qc.setQueryData<EventMember[]>(key, prev.map((m) => (m.me ? { ...m, greeting: t || null } : m)));
      return { prev };
    },
    onError: (_e, _g, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
