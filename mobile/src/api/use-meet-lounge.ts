/**
 * 라운지 '번개 · 동아리' 탭 · 번개 상세 · 동아리 상세 훅 (api/meet-lounge.ts).
 * - 탭: 지점 · 지역이 바뀌면 BFF 를 다시 받아요. 전체/번개/동아리 칩 · 날짜 고르기는 받은 걸 나눠 보여 주기만 해요(다시 안 받아요).
 * - 동아리 목록: 기본(추천 순 · 전체 카테고리 · 더보기 전)은 BFF 첫 쪽 그대로, 카테고리 · 정렬 · 더보기는 GET /clubs/lounge 쪽 단위.
 * - 상세: 기기에 있는 번개 · 동아리(예시 · 내가 연 것)는 기기 데이터로, 아니면(서버 id) 서버 상세로 그려요.
 * - 참여 · 취소 · 수락 · 거절 · 모집 닫기 뒤에는 상세를 돌려받은 값으로 바꾸고, 탭 · 신청 목록 · 마이 › 내 모임을 다시 받아요.
 * 가짜 서버일 때는 기기 상태(meet-store)가 바뀌면 탭을 다시 받아요 (가짜 응답이 그 상태로 만들어져서).
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient, keepPreviousData } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { PREFETCH_AFTER_MS } from './use-challenge-lounge';

import { findClub, findMeet } from '@/components/meet/club-roles';
import { getMeetStore, useMeetStore } from '@/components/meet/meet-store';
import type { Member } from '@/components/meet/model';
import { C, daysUntil, dday, MONTHS, REGION_CODE, REGIONS, type Club, type Meet, type Region } from '@/data/meet';

import { apiConfig } from './config';
import { isApiError } from './errors';
import {
  approveHangoutJoin,
  clubOfDetail,
  clubOfRow,
  closeHangoutRecruit,
  dateParts,
  greetHangout,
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
  type HangoutJoinRequest,
  type HangoutRejectBody,
  type MeetLoungeParams,
  type MeetLoungeResponse,
  type MyHangoutJoinRequests,
} from './meet-lounge';
import { clubDetailQuery, hangoutDetailQuery, hangoutJoinRequestsQuery, meetLoungeQuery, myHangoutJoinRequestsQuery, queryKeys } from './queries';
import { branchCodesOf, useLoungeBranchesQuery } from './use-lounge-branches';
import { useMyCode } from './use-my-code';
import { loadedOnly } from './query-client';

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

/**
 * 고른 지점 이름들 + 지역 → 요청 값 (지점 이름은 서버 코드로 바꿔요).
 * ready: 지점을 골랐는데 지점 목록(GET /branches)을 아직 못 받았으면 false — 그사이 전 지점으로 받았다가 다시 받지 않게 (useEventListParams 와 같아요)
 */
export function useMeetLoungeParams(branchNames: string[], region: Region | null): { params: MeetLoungeParams; ready: boolean } {
  // 지점 목록을 못 받으면(실패) 기다리지 않고 전 지점으로 받아요 — 기다리면 다시 시도할 곳 없이 회색 칸에 갇혀요
  const { branches, isError: branchesFailed } = useLoungeBranchesQuery();
  const key = branchNames.join(',');
  return useMemo(() => {
    const names = key ? key.split(',') : [];
    return { params: { branchCodes: branchCodesOf(branches, names), branchNames: names, region }, ready: !names.length || branches.length > 0 || branchesFailed };
  }, [branches, key, region, branchesFailed]);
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

/** 라운지 번개 · 동아리 탭 첫 화면 — enabled = useMeetLoungeParams 의 ready */
export function useMeetLounge(p: MeetLoungeParams, enabled = true) {
  useMockRefresh();
  // 지점 · 지역을 바꾸면 새 답이 올 때까지 지도는 그대로 둬요 (isPlaceholderData 면 지도 아래는 회색 칸) · 2026-12-07
  return useQuery({ ...meetLoungeQuery(p), select: toView, placeholderData: keepPreviousData, enabled });
}

/** 고른 날(오늘부터 n일 뒤)의 번개만 — null 이면 전부 */
export const meetsOnDay = (ms: Meet[], day: number | null) => (day == null ? ms : ms.filter((m) => daysUntil(m) === day));

const CLUB_PAGE = 20;

/**
 * 동아리 목록 — base: BFF 첫 쪽(추천 순 · 전체 카테고리 · 5개). 카테고리 · 정렬을 바꾸거나 더보기를 누르면 서버에서 쪽 단위로 받아요.
 * 더보기 전에는 앞 5개만 보여 줘요 (show). hasNext 면 '더보기'로 다음 쪽을 받아요.
 */
/** 동아리 목록 한 분류 · 정렬의 쿼리 (목록 · 미리 받기가 같이 써요) */
const clubLoungeInfinite = (p: MeetLoungeParams, category: string | null, sort: ClubSort) => ({
  queryKey: queryKeys.clubLounge(p, category, sort),
  queryFn: ({ pageParam, signal }: { pageParam: number; signal: AbortSignal }) => fetchClubLounge({ ...p, category, sort, page: pageParam, size: CLUB_PAGE }, { signal }),
  initialPageParam: 1,
  getNextPageParam: (last: ClubPage, all: ClubPage[]) => (all.reduce((n, x) => n + x.rows.length, 0) < last.totalCount ? all.length + 1 : undefined),
});

export function useClubLoungeList(p: MeetLoungeParams, base: MeetLoungeView['clubs'] | undefined, category: string | null, sort: ClubSort, more: boolean) {
  const isDefault = !category && sort === 'REC' && !more;
  const q = useInfiniteQuery({ ...clubLoungeInfinite(p, category, sort), enabled: !isDefault });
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

/**
 * 번개 · 동아리 탭이 다 그려지고 쉬는 틈(1초 뒤)에 한 번 미리 받아 둬요 — 칩 · 지역을 누르면 기다림 없이 바로 바뀌어요.
 * 동아리가 있는 분류의 첫 쪽(추천 순) · 지도에 숫자가 있는 지역. 이미 받아 둔(30초 안) 것은 다시 받지 않아요 · 2026-12-07 사용자 결정
 */
export function usePrefetchMeetLounge(p: MeetLoungeParams, v: MeetLoungeView | undefined) {
  const queryClient = useQueryClient();
  const cats = (v?.clubs.categories ?? []).filter((c) => c.count > 0).map((c) => c.code).join(',');
  const regions = v ? REGIONS.filter(([r]) => v.map[r] && v.map[r][0] + v.map[r][1] > 0).map(([r]) => r).join(',') : '';
  // 지역을 고른 화면에서는 지역 미리 받기를 하지 않아요 (고른 지역 안에서 다시 지역을 고르지 않으니까)
  const atRegion = p.region != null;
  useEffect(() => {
    if (!cats && !regions) return;
    const t = setTimeout(() => {
      cats.split(',').filter(Boolean).forEach((c) => void queryClient.prefetchInfiniteQuery(clubLoungeInfinite(p, c, 'REC')));
      if (!atRegion) regions.split(',').filter(Boolean).forEach((r) => void queryClient.prefetchQuery(meetLoungeQuery({ ...p, region: r as Region })));
    }, PREFETCH_AFTER_MS);
    return () => clearTimeout(t);
  }, [cats, regions, atRegion, p, queryClient]);
}

/** 지점 · 지역을 거르지 않은 목록 (추천 동아리) */
const NO_FILTER: MeetLoungeParams = { branchCodes: [], branchNames: [], region: null };

/**
 * 같은 카테고리 추천 동아리 (동아리 상세 홈 아래 — 서버 동아리만, on = 서버 동아리 && 가짜 서버 아님).
 * GET /clubs/lounge?category= 추천 순 첫 쪽에서 이 동아리를 빼고 앞 3개 — 지점 · 지역은 거르지 않아요.
 */
export function useSimilarClubs(c: Club | undefined, on: boolean) {
  const cc = c?.cc ?? '';
  const q = useQuery({
    queryKey: queryKeys.similarClubs(cc),
    queryFn: ({ signal }) => fetchClubLounge({ ...NO_FILTER, category: cc, sort: 'REC', page: 1, size: 4 }, { signal }),
    enabled: on && !!cc,
  });
  return useMemo(() => (q.data?.rows ?? []).filter((r) => r.id !== c?.id).slice(0, 3).map(clubOfRow), [q.data, c?.id]);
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

/**
 * 카드를 누르기 시작할 때(onPressIn) 상세를 미리 받아요 — 손을 떼고 화면이 열리는 동안 받아서 빙글빙글이 짧아져요.
 * 기기에 있는 번개 · 동아리(예시 · 내가 연 것)는 서버에 없어서 받지 않아요 (useMeetDetail · useClubDetail 의 device 와 같아요)
 */
export function usePrefetchMeetDetail() {
  const queryClient = useQueryClient();
  return useCallback(
    (id: string) => {
      if (findMeet(id, getMeetStore().myMeets)) return;
      void queryClient.prefetchQuery(hangoutDetailQuery(id));
    },
    [queryClient],
  );
}

export function usePrefetchClubDetail() {
  const queryClient = useQueryClient();
  return useCallback(
    (id: string) => {
      if (findClub(id, getMeetStore().myClubs)) return;
      void queryClient.prefetchQuery(clubDetailQuery(id));
    },
    [queryClient],
  );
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
    queryClient.invalidateQueries({ queryKey: queryKeys.myHangoutJoinRequests }),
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
/**
 * 수락 · 거절한 신청을 두 신청 목록(번개 상세 · 마이 신청 관리)에서 바로 빼요 — 같은 줄을 두 번 누르지 않게. 빈 번개 묶음도 빼요.
 * 되돌릴 때 쓰는 앞 값을 돌려줘요
 */
async function dropJoinRequest(queryClient: QueryClient, hangoutId: string, participantId: number) {
  const one = queryKeys.hangoutJoinRequests(hangoutId);
  const mine = queryKeys.myHangoutJoinRequests;
  await Promise.all([queryClient.cancelQueries({ queryKey: one, ...loadedOnly }), queryClient.cancelQueries({ queryKey: mine, ...loadedOnly })]);
  const ctx = { one: queryClient.getQueryData<HangoutJoinRequest[]>(one), mine: queryClient.getQueryData<MyHangoutJoinRequests[]>(mine) };
  if (ctx.one) queryClient.setQueryData<HangoutJoinRequest[]>(one, ctx.one.filter((r) => r.id !== participantId));
  if (ctx.mine)
    queryClient.setQueryData<MyHangoutJoinRequests[]>(
      mine,
      ctx.mine
        .map((g) => (g.hangoutId === hangoutId ? { ...g, requests: g.requests.filter((r) => r.id !== participantId) } : g))
        .filter((g) => g.requests.length > 0),
    );
  return ctx;
}

function restoreJoinRequests(queryClient: QueryClient, hangoutId: string, ctx: Awaited<ReturnType<typeof dropJoinRequest>> | undefined) {
  if (ctx?.one) queryClient.setQueryData(queryKeys.hangoutJoinRequests(hangoutId), ctx.one);
  if (ctx?.mine) queryClient.setQueryData(queryKeys.myHangoutJoinRequests, ctx.mine);
  // 되돌린 앞 값에는 그사이 답한 다른 줄도 들어 있어요 (A 다음 B 를 눌렀는데 A 만 실패) — 서버 값으로 다시 맞춰요
  void queryClient.invalidateQueries({ queryKey: queryKeys.hangoutJoinRequests(hangoutId) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.myHangoutJoinRequests });
}

/** 수락 · 거절 — 신청 줄을 먼저 빼고, 실패하면 되돌려요 (오류 토스트는 부른 쪽). 끝나면 상세는 돌려받은 값으로 */
function useAnswerJoinMutation<V>(id: string, pidOf: (v: V) => number, fn: (v: V) => Promise<HangoutDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: (v: V) => dropJoinRequest(queryClient, id, pidOf(v)),
    onSuccess: (d) => afterHangoutChange(queryClient, id, d),
    onError: (_e, _v, ctx) => restoreJoinRequests(queryClient, id, ctx),
  });
}

/** 호스트: 참여 신청 수락 (participantId = 참여 행 id) */
export const useApproveHangoutJoin = (id: string) => useAnswerJoinMutation<number>(id, (pid) => pid, (pid) => approveHangoutJoin(id, pid));
/** 호스트: 참여 신청 거절 (사유 코드 필수) */
export const useRejectHangoutJoin = (id: string) =>
  useAnswerJoinMutation<{ participantId: number; body: HangoutRejectBody }>(id, (v) => v.participantId, ({ participantId, body }) => rejectHangoutJoin(id, participantId, body));
/* ───────── 마이 › 번개 참여 신청 관리 ───────── */

/** 신청자 얼굴 바탕 (번개 상세 참여 신청 줄과 같은 색 차례) */
const REQ_COLORS = [C.sky, C.pk, '#CDEBD0', C.lsky];

export type HostRequestGroup = {
  hangoutId: string;
  title: string;
  /** '12월 5일 금 19:00 · D-3' */
  when: string;
  /** JoinRequestSection 줄 */
  members: Member[];
  /** 서버 신청 (수락 · 거절할 때 참여 행 id 를 찾아요) */
  rows: HangoutJoinRequest[];
};

/**
 * 내가 연 번개들에 들어온 참여 신청 — GET /me/hangout-join-requests (번개별 · 모임 일시 순). total = 답할 신청 수.
 * 마이 '번개 참여 신청 관리' 줄 숫자와 신청 관리 화면이 같이 써요.
 */
export function useMyHangoutJoinRequests() {
  const q = useQuery(myHangoutJoinRequestsQuery());
  const groups = useMemo<HostRequestGroup[]>(
    () =>
      (q.data ?? []).map((g) => {
        const p = dateParts(g.date, g.time);
        return {
          hangoutId: g.hangoutId,
          title: g.title,
          when: `${MONTHS.indexOf(p.mon) + 1}월 ${Number(p.day)}일 ${p.wd} · ${dday(p)}`,
          // rid: 수락 · 거절은 신청 id 로 (닉네임은 겹칠 수 있어요)
          members: g.requests.map((r, i) => ({ n: r.memberName, c: REQ_COLORS[i % REQ_COLORS.length], b: g.branchName, t: '참여 신청', hi: '', uri: r.avatarPath, rid: r.id, code: r.memberCode })),
          rows: g.requests,
        };
      }),
    [q.data],
  );
  return { ...q, groups, total: groups.reduce((n, g) => n + g.rows.length, 0) };
}

/** 신청 관리 화면: 여러 번개의 신청에 답해요 — reject 가 있으면 거절(사유 코드 필수), 없으면 수락. 줄을 먼저 빼고 실패하면 되돌려요 */
export function useDecideHangoutJoin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { hangoutId: string; participantId: number; reject?: HangoutRejectBody }) =>
      v.reject ? rejectHangoutJoin(v.hangoutId, v.participantId, v.reject) : approveHangoutJoin(v.hangoutId, v.participantId),
    onMutate: (v) => dropJoinRequest(queryClient, v.hangoutId, v.participantId),
    onSuccess: (d, v) => afterHangoutChange(queryClient, v.hangoutId, d),
    onError: (_e, v, ctx) => restoreJoinRequests(queryClient, v.hangoutId, ctx),
  });
}

/** 호스트: 모집 닫기 (되돌릴 수 없어요) */
export const useCloseHangoutRecruit = (id: string) => useHangoutMutation<void>(id, () => closeHangoutRecruit(id));
/** 인사말 남기기 · 고치기 · 지우기(빈 글) — 호스트 · 확정 참여자만 */
export const useGreetHangout = (id: string) => useHangoutMutation<string>(id, (t) => greetHangout(id, t));

const MEMBER_COLORS = [C.sky, C.pk, '#CDEBD0', C.lsky];

/**
 * 번개 상세 '함께하는 멤버' 줄 — 서버 참여자(호스트 · 확정 참여자) 그대로. 나는 GET /me 코드로 찾아요(me — 인사 칸이 내 줄에 붙어요).
 * 인사말(hi)은 내가 함께하는 사람일 때만 서버가 줘요 — 아니면 빈 글.
 */
export function useHangoutMembers(d: HangoutDetail): Member[] {
  const myCode = useMyCode();
  return useMemo(
    () =>
      d.participants.map((p, i) => ({
        n: p.nickname,
        c: MEMBER_COLORS[i % MEMBER_COLORS.length],
        b: d.branchName,
        t: p.role === 'HOST' ? '호스트' : '멤버',
        hi: p.greeting ?? '',
        me: (!!myCode && p.code === myCode) || (d.viewerRole === 'HOST' && p.role === 'HOST') || undefined,
        uri: p.avatarPath,
        code: p.code,
      })),
    [d.participants, d.branchName, d.viewerRole, myCode],
  );
}

/* ───────── 동아리 상세 ───────── */

/** 동아리 상세 — 기기에 있는 동아리면 그대로, 아니면 서버 첫머리(GET /clubs/{id})를 화면 동아리로 */
export function useClubDetail(id: string) {
  const myClubs = useMeetStore((s) => s.myClubs);
  const device = findClub(id, myClubs);
  const q = useQuery({ ...clubDetailQuery(id), enabled: !device });
  const club = useMemo(() => device ?? (q.data ? clubOfDetail(q.data) : undefined), [device, q.data]);
  return { club, isServer: !device, isPending: !device && q.isPending, notFound: !device && isNotFound(q.error), refetch: () => void q.refetch() };
}
