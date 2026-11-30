/**
 * 라운지 '번개 · 동아리' 탭 · 번개 상세 · 동아리 상세 훅 (api/meet-lounge.ts).
 * - 탭: 지점 · 지역이 바뀌면 BFF 를 다시 받아요. 전체/번개/동아리 칩 · 날짜 고르기는 받은 걸 나눠 보여 주기만 해요(다시 안 받아요).
 * - 동아리 목록: 기본(추천 순 · 전체 카테고리 · 더보기 전)은 BFF 첫 쪽 그대로, 카테고리 · 정렬 · 더보기는 GET /clubs/lounge 쪽 단위.
 * - 상세: 기기에 있는 번개 · 동아리(예시 · 내가 연 것)는 기기 데이터로, 아니면(서버 id) 서버 상세로 그려요.
 * - 참여 · 취소 · 수락 · 거절 · 모집 닫기 뒤에는 상세를 돌려받은 값으로 바꾸고, 탭 · 신청 목록 · 마이 › 내 모임을 다시 받아요.
 * 가짜 서버일 때는 기기 상태(meet-store)가 바뀌면 탭을 다시 받아요 (가짜 응답이 그 상태로 만들어져서).
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';

import { findClub, findMeet } from '@/components/meet/club-roles';
import { CLUB_REQ_SAMPLE, useMeetStore } from '@/components/meet/meet-store';
import { daysUntil, REGION_CODE, REGIONS, type Club, type Meet, type Region } from '@/data/meet';

import { apiConfig } from './config';
import { isApiError } from './errors';
import {
  approveHangoutJoin,
  clubOfDetail,
  clubOfRow,
  closeHangoutRecruit,
  fetchClubLounge,
  joinHangout,
  leaveHangout,
  meetOfCard,
  meetOfDetail,
  rejectHangoutJoin,
  type ClubCategoryCount,
  type ClubPage,
  type ClubSort,
  type HangoutDetail,
  type HangoutRejectBody,
  type MeetLoungeParams,
  type MeetLoungeResponse,
} from './meet-lounge';
import { askClubLocal, approveClubJoin, decideClubReqLocal, joinClub, leaveClub, clubReqsOf, leaveClubLocal, rejectClubJoin, type ClubJoinRequest } from './club-members';
import { clubDetailQuery, clubJoinRequestsQuery, hangoutDetailQuery, hangoutJoinRequestsQuery, meetLoungeQuery, queryKeys } from './queries';
import { branchCodesOf, useLoungeBranches } from './use-lounge-branches';

/** 화면이 그리는 모양 — 서버 카드를 화면 번개 · 동아리로 바꾼 것 */
export type MeetLoungeView = {
  /** 칩 숫자 (지점만 적용) */
  counts: { meet: number; club: number };
  /** 지도 지역별 [번개, 동아리] (지점만 적용) */
  map: Record<Region, [number, number]>;
  upcoming: Meet[];
  past: Meet[];
  /** 다가오는 번개 중 모집 중인 수 */
  openCount: number;
  clubs: { categories: ClubCategoryCount[]; total: number; items: Club[] };
};

function toView(r: MeetLoungeResponse): MeetLoungeView {
  const map = Object.fromEntries(REGIONS.map(([name]) => [name, [0, 0]])) as Record<Region, [number, number]>;
  r.map.forEach((x) => {
    const name = REGIONS.find(([n]) => REGION_CODE[n] === x.region)?.[0];
    if (name) map[name] = [x.meet, x.club];
  });
  return {
    counts: r.counts,
    map,
    upcoming: r.hangouts.upcoming.map(meetOfCard),
    past: r.hangouts.past.map(meetOfCard),
    openCount: r.hangouts.openCount,
    clubs: { categories: r.clubs.categories, total: r.clubs.total, items: r.clubs.items.map(clubOfRow) },
  };
}

/** 고른 지점 이름들 + 지역 → 요청 값 (지점 이름은 서버 코드로 바꿔요) */
export function useMeetLoungeParams(branchNames: string[], region: Region | null): MeetLoungeParams {
  const branches = useLoungeBranches();
  const key = branchNames.join(',');
  return useMemo(() => {
    const names = key ? key.split(',') : [];
    return { branchCodes: branchCodesOf(branches, names), branchNames: names, region };
  }, [branches, key, region]);
}

/** 가짜 서버: 기기 상태가 바뀌면(번개 열기 · 참여 · 동아리 가입 …) 탭을 다시 받아요 */
function useMockRefresh() {
  const queryClient = useQueryClient();
  const state = useMeetStore((s) => s);
  // 처음 그릴 때는 안 해요 (스토리가 미리 채운 캐시를 덮지 않게) — 상태가 바뀐 뒤부터
  const first = useRef(state);
  useEffect(() => {
    if (apiConfig.useMock && state !== first.current) queryClient.invalidateQueries({ queryKey: queryKeys.meetLoungeAll });
  }, [state, queryClient]);
}

/** 라운지 번개 · 동아리 탭 첫 화면 */
export function useMeetLounge(p: MeetLoungeParams) {
  useMockRefresh();
  return useQuery({ ...meetLoungeQuery(p), select: toView });
}

/** 고른 날(오늘부터 n일 뒤)의 번개만 — null 이면 전부 */
export const meetsOnDay = (ms: Meet[], day: number | null) => (day == null ? ms : ms.filter((m) => daysUntil(m) === day));

const CLUB_PAGE = 20;

/**
 * 동아리 목록 — base: BFF 첫 쪽(추천 순 · 전체 카테고리 · 5개). 카테고리 · 정렬을 바꾸거나 더보기를 누르면 서버에서 쪽 단위로 받아요.
 * 더보기 전에는 앞 5개만 보여 줘요 (show). hasNext 면 '더보기'로 다음 쪽을 받아요.
 */
export function useClubLoungeList(p: MeetLoungeParams, base: MeetLoungeView['clubs'] | undefined, category: string | null, sort: ClubSort, more: boolean) {
  const isDefault = !category && sort === 'REC' && !more;
  const q = useInfiniteQuery({
    queryKey: queryKeys.clubLounge(p, category, sort),
    queryFn: ({ pageParam, signal }) => fetchClubLounge({ ...p, category, sort, page: pageParam, size: CLUB_PAGE }, { signal }),
    initialPageParam: 1,
    getNextPageParam: (last: ClubPage, all: ClubPage[]) => (all.reduce((n, x) => n + x.rows.length, 0) < last.totalCount ? all.length + 1 : undefined),
    enabled: !isDefault,
  });
  const clubs = useMemo(() => q.data?.pages.flatMap((x) => x.rows.map(clubOfRow)) ?? [], [q.data]);
  if (isDefault) return { clubs: base?.items ?? [], total: base?.total ?? 0, hasNext: false, isPending: !base, isError: false, loadMore: () => {}, refetch: () => {} };
  return {
    clubs: more ? clubs : clubs.slice(0, 5),
    total: q.data?.pages[0]?.totalCount ?? 0,
    hasNext: more && !!q.hasNextPage,
    isPending: q.isPending,
    isError: q.isError,
    loadMore: () => void q.fetchNextPage(),
    refetch: () => void q.refetch(),
  };
}

/* ───────── 번개 상세 ───────── */

/** 없는 모임 · 볼 수 없는 모임(검토 중 동아리 등) — 서버는 404 로 답해요 */
const isNotFound = (e: unknown) => isApiError(e) && e.status === 404;

/**
 * 번개 상세 — 기기에 있는 번개(예시 · 내가 연 것)면 그대로, 아니면 서버 상세(GET /hangouts/{id}).
 * server 가 있으면 화면은 참여 상태 · 기한 · 거절 · 멤버를 서버 값으로 그려요.
 */
export function useMeetDetail(id: string) {
  const myMeets = useMeetStore((s) => s.myMeets);
  const device = findMeet(id, myMeets);
  const q = useQuery({ ...hangoutDetailQuery(id), enabled: !device });
  const server: HangoutDetail | undefined = device ? undefined : q.data;
  const meet = useMemo(() => device ?? (server ? meetOfDetail(server) : undefined), [device, server]);
  return { meet, server, isPending: !device && q.isPending, notFound: !device && isNotFound(q.error), refetch: () => void q.refetch() };
}

/** 호스트: 내 번개에 들어온 참여 신청 (서버 번개 · 내가 호스트일 때만) */
export function useHangoutJoinRequests(id: string, enabled: boolean) {
  return useQuery({ ...hangoutJoinRequestsQuery(id), enabled });
}

function afterHangoutChange(queryClient: QueryClient, id: string, d: HangoutDetail) {
  queryClient.setQueryData(queryKeys.hangoutDetail(id), d);
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.meetLoungeAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.hangoutJoinRequests(id) }),
    queryClient.invalidateQueries({ queryKey: ['me', 'meets'] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
  ]);
}

function useHangoutMutation<V>(id: string, fn: (v: V) => Promise<HangoutDetail>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: (d) => afterHangoutChange(queryClient, id, d) });
}

/** 참여 신청 (승인 대기) */
export const useJoinHangout = (id: string) => useHangoutMutation<void>(id, () => joinHangout(id));
/** 신청 취소 · 참여 취소 */
export const useLeaveHangout = (id: string) => useHangoutMutation<void>(id, () => leaveHangout(id));
/** 호스트: 참여 신청 수락 (participantId = 참여 행 id) */
export const useApproveHangoutJoin = (id: string) => useHangoutMutation<number>(id, (pid) => approveHangoutJoin(id, pid));
/** 호스트: 참여 신청 거절 (사유 코드 필수) */
export const useRejectHangoutJoin = (id: string) => useHangoutMutation<{ participantId: number; body: HangoutRejectBody }>(id, ({ participantId, body }) => rejectHangoutJoin(id, participantId, body));
/** 호스트: 모집 닫기 (되돌릴 수 없어요) */
export const useCloseHangoutRecruit = (id: string) => useHangoutMutation<void>(id, () => closeHangoutRecruit(id));

/* ───────── 동아리 상세 ───────── */

/** 동아리 상세 — 기기에 있는 동아리면 그대로, 아니면 서버 첫머리(GET /clubs/{id})를 화면 동아리로 */
export function useClubDetail(id: string) {
  const myClubs = useMeetStore((s) => s.myClubs);
  const device = findClub(id, myClubs);
  const q = useQuery({ ...clubDetailQuery(id), enabled: !device });
  const club = useMemo(() => device ?? (q.data ? clubOfDetail(q.data) : undefined), [device, q.data]);
  return { club, isServer: !device, isPending: !device && q.isPending, notFound: !device && isNotFound(q.error), refetch: () => void q.refetch() };
}

/* ───────── 동아리 가입 신청 · 승인 · 거절 (api/club-members) ───────── */

/** 가입 관계가 바뀌면: 상세(내 관계 · 멤버 수) · 신청 목록 · 탭 · 마이 › 내 모임을 다시 받아요 */
function afterClubChange(queryClient: QueryClient, id: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.clubDetail(id) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.meetLoungeAll }),
    queryClient.invalidateQueries({ queryKey: ['me', 'meets'] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
  ]);
}

/** 서버 동아리면 서버로, 기기 동아리(예시 · 가짜 서버)면 기기 상태로 */
function useClubMutation<V>(id: string, server: (v: V) => Promise<void>, local: (v: V) => void, isServer: boolean) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => (isServer ? server(v) : Promise.resolve(local(v))),
    onSuccess: () => afterClubChange(queryClient, id),
  });
}

/** 가입 신청 (호스트가 승인하면 멤버) · 거절 · 내보내진 뒤 다시 신청도 같아요 */
export const useJoinClub = (id: string, isServer: boolean) => useClubMutation<void>(id, () => joinClub(id), () => askClubLocal(id), isServer);
/** 신청 취소 · 동아리 나가기 */
export const useLeaveClub = (id: string, isServer: boolean) => useClubMutation<void>(id, () => leaveClub(id), () => leaveClubLocal(id), isServer);

/** 호스트: 기다리는 가입 신청 (on = 호스트로 볼 때만 불러요) */
export function useClubJoinRequests(id: string, on: boolean, isServer: boolean) {
  const local = useMeetStore((s) => s.creq[id]);
  const q = useQuery({ ...clubJoinRequestsQuery(id), enabled: on && isServer });
  const device = useMemo(() => (on && !isServer ? clubReqsOf(local ?? CLUB_REQ_SAMPLE) : []), [on, isServer, local]);
  const rows: ClubJoinRequest[] = isServer ? q.data ?? [] : device;
  return { rows, isPending: isServer && on && q.isPending, isError: isServer && q.isError, refetch: () => void q.refetch() };
}

/** 호스트: 승인 · 거절 — 처리한 뒤 신청 목록도 다시 받아요 */
function useClubDecision<V>(id: string, isServer: boolean, server: (v: V) => Promise<void>, membershipOf: (v: V) => number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => (isServer ? server(v) : Promise.resolve(decideClubReqLocal(id, membershipOf(v)))),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.clubJoinRequests(id) }), afterClubChange(queryClient, id)]),
  });
}

/** 호스트: 가입 승인 (꽉 찼으면 409) */
export const useApproveClubJoin = (id: string, isServer: boolean) => useClubDecision<number>(id, isServer, (mid) => approveClubJoin(id, mid), (mid) => mid);
/** 호스트: 가입 거절 (사유는 신청자에게 알림으로 가요) */
export const useRejectClubJoin = (id: string, isServer: boolean) =>
  useClubDecision<{ membershipId: number; reason: string }>(id, isServer, ({ membershipId, reason }) => rejectClubJoin(id, membershipId, reason), (v) => v.membershipId);
