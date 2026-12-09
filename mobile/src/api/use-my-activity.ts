/**
 * 마이 › 내 활동 목록 훅 (api/my-activity) — 서버 모양을 지금 화면 부품(ClubRow · EventRow · ChCover · 표현 카드)이 쓰는 모양으로 바꿔 줘요.
 *
 * 라운지 동아리 · 번개 · 챌린지 · 이벤트 화면은 아직 기기 데이터라서, 같은 id 의 기기 데이터가 있으면 그걸 그대로 쓰고(가짜 서버는 늘 이 경우),
 * 없으면(진짜 서버 id) 받은 값으로 최소한의 모양을 만들어요. 라운지 화면이 서버를 쓰게 되면 기기 데이터 찾기는 빼요.
 *
 * 시트는 늘 그려져 있어서 열 때마다 다시 받아요. 가짜 서버는 기기 값(찜 · 참여 · 표현 저장)이 mutation 없이 바뀌어서, 그 값이 바뀌면 바로 다시 받아요.
 *
 * 바꾸기(mutation): 모임 찜(useMeetSave) · 표현 빼기 · 되돌리기 · 라운지 저장함 빼기. 누르자마자 캐시를 바꾸고, 실패하면 되돌려요.
 * 끝나면(성공 · 실패 모두) 목록과 마이 탭 개수를 다시 받아요. 챌린지 찜은 api/use-challenge-lounge(useSetChallengeSaved) 를 그대로 써요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { joinDots } from '@/lib/join-dots';
import type { Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { findEvent, NO_CAP } from '@/components/event/event-model';
import { findClub, findMeet } from '@/components/meet/club-roles';
import { toggleIn, useMeetStore } from '@/components/meet/meet-store';
import { CH_CATS, findChallenge, useChallengeState, type ChCatKey, type Challenge } from '@/data/challenge';
import type { EventItem } from '@/data/events';
import { ALL_REGIONS, CLUB_CATS, MONTHS, NO_LIMIT, WEEK, type Club, type Meet } from '@/data/meet';
import { useSavedExpressions, type SavedExpression } from '@/state/expressions';

import type { ChallengeSummary } from './challenges';
import { toggleCommunityScrap } from './community';
import { apiConfig } from './config';
import {
  fetchMyPosts,
  fetchSavedPosts,
  EXPRESSION_FROM,
  expressionSaveBody,
  removeMyExpression,
  MY_POSTS_KEY,
  SAVED_POSTS_KEY,
  restoreMyExpression,
  saveMyExpression,
  setMeetSaved,
  type ExpressionSourceKind,
  type MeetSaveKind,
  type MyClubItem,
  type MyExpression,
  type MyExpressionPage,
  type MyGatheringItem,
  type MyMeetBox,
  type MyMeets,
  type SavedChallengeItem,
  type SavedPostPage,
} from './my-activity';
import { challengeLoungeQuery, myExpressionsQuery, myMeetsQuery, queryKeys, savedChallengesQuery } from './queries';
import { patchCachedPost } from './use-community';
import { loadedOnly } from './query-client';

// ---------- 서버 모양 → 화면 모양 ----------

/** 'YYYY-MM-DD' → 예시 데이터 날짜 칸 (year · mon · day · 요일) */
function dayParts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, mon: MONTHS[m - 1], day: String(d), wdName: WEEK[new Date(y, m - 1, d).getDay()] };
}
const hm = (t: string | null) => (t ? t.slice(0, 5) : '');

/** 번개 · 이벤트 한 줄 → EventRow 모양 */
function gatheringRow(g: MyGatheringItem, kind: string): EventItem {
  const p = dayParts(g.date);
  return {
    id: g.id,
    ev: 'etc',
    kind,
    br: g.branchName ?? '',
    year: p.year,
    mon: p.mon,
    day: p.day,
    wd: `${p.wdName} ${hm(g.time)}`.trim(),
    title: g.title,
    place: g.place ?? '장소는 곧 알려 드려요',
    host: '',
    cur: g.participantCount,
    max: g.capacity ?? NO_CAP,
    noCap: g.capacity == null,
    fee: g.fee ?? undefined,
    posters: g.imageUrl ? [g.imageUrl] : undefined,
    mine: g.hostedByMe,
  };
}

/** 번개를 이벤트 한 줄 모양으로 (내 모임 시트가 쓰던 asRow 와 같아요) */
const meetRow = (m: Meet): EventItem => ({ id: m.id, ev: 'party', kind: '번개', br: m.br, day: m.day, mon: m.mon, wd: m.wd, title: m.title, place: m.place, host: m.host, cur: m.cur, max: m.max });

/** 동아리 한 줄 → ClubRow 모양 (기기 데이터가 없을 때만) */
function clubOf(x: MyClubItem): Club {
  const cc = CLUB_CATS.find((k) => k[1] === x.categoryLabel)?.[0] ?? 'study';
  const next = x.nextMeetDate ? dayParts(x.nextMeetDate) : null;
  const when = next ? `${MONTHS.indexOf(next.mon) + 1}월 ${next.day}일 ${next.wdName} ${hm(x.nextMeetTime)}`.trim() : '모임 일정 미정';
  return {
    id: x.id,
    cc,
    reg: ALL_REGIONS,
    name: x.name,
    lang: '무관',
    br: '',
    when,
    n: x.memberCount,
    max: x.maxMembers ?? NO_LIMIT,
    cond: '',
    host: '',
    days: [],
    posters: x.imageUrl ? [x.imageUrl] : undefined,
    intro: next ? `다음 모임 ${when}${x.nextMeetPlace ? ` · ${x.nextMeetPlace}` : ''}` : '다음 모임 일정은 곧 정해져요',
  };
}

const CYCLE_TEXT: Record<NonNullable<SavedChallengeItem['verifyCycle']>, string> = { DAILY: '매일', THREE_PER_WEEK: '주 3회', WEEKLY: '매주', PER_WEEK: '주 몇 회' };

/** 챌린지 한 줄 → ChCover · 한 줄 설명 모양 (기기 데이터가 없을 때만) */
function challengeOf(x: SavedChallengeItem): Challenge {
  const code = x.categoryCode?.toLowerCase();
  const cat: ChCatKey = CH_CATS.find((c) => c.key === code)?.key ?? 'free';
  const dur = x.startDate && x.endDate ? Math.round((Date.parse(x.endDate) - Date.parse(x.startDate)) / 864e5) + 1 : 0;
  return {
    id: x.id,
    cat,
    who: '',
    av: '',
    br: '',
    time: '',
    name: x.title,
    cover: x.imageUrl ?? undefined,
    freqT: x.verifyCycle ? CYCLE_TEXT[x.verifyCycle] : undefined,
    dur,
    host: '',
    members: x.participantCount,
    day: 0,
    of: dur,
    unit: '',
    lang: '',
    likes: 0,
    start: x.startDate ?? undefined,
    mine: x.hostedByMe,
  };
}

/** 라운지 챌린지 카드 → 찜한 챌린지 줄과 같은 모양 (내 모임 › 챌린지) */
const summaryItem = (c: ChallengeSummary): SavedChallengeItem => ({
  id: c.id,
  title: c.title,
  categoryCode: c.category,
  categoryLabel: c.categoryLabel,
  imageUrl: c.thumbnailPath ?? c.imagePath,
  startDate: c.startDate,
  endDate: c.endDate,
  verifyCycle: c.verifyCycle,
  participantCount: c.participantCount,
  hostedByMe: c.viewerRole === 'HOST',
});

/**
 * 표현 한 장 → 표현 카드 모양 (기기 데이터가 없을 때 · 실서버 표현함 가게 state/expressions).
 * 학습 화면에서 저장한 줄(나온 곳 있음)은 기기에서 저장한 카드와 같은 모양 — 핵심 표현은 문장에서 뽑아요(exprCard).
 * AI 첨삭에서 저장한 줄(나온 곳 없음)은 짧은 표현이라 그대로 핵심 표현 · 뜻이에요.
 */
export const expressionOf = (x: MyExpression): SavedExpression => ({
  id: x.id,
  en: x.example ?? x.expression,
  ko: x.meaning ?? '',
  fixed: x.fixedSentence ?? undefined,
  source: x.sourceTitle ?? '',
  savedAt: Date.parse(x.savedAt),
  from: x.sourceKind ? EXPRESSION_FROM[x.sourceKind] : undefined,
  core: x.sourceKind ? undefined : x.expression,
  coreKo: x.sourceKind ? undefined : (x.meaning ?? undefined),
  correctionRequestId: x.correctionRequestId ?? undefined,
});

/** 표현 카드 → 표현 한 장 (expressionOf 의 거꾸로) — 되돌리기를 누르자마자 목록에 다시 넣을 때 */
const sourceKindOf = (from: SavedExpression['from']): ExpressionSourceKind | null =>
  (Object.keys(EXPRESSION_FROM) as ExpressionSourceKind[]).find((k) => EXPRESSION_FROM[k] === from) ?? null;
export const expressionRowOf = (x: SavedExpression): MyExpression => ({
  id: x.id,
  expression: x.core ?? x.en,
  meaning: x.coreKo ?? (x.ko || null),
  example: x.en,
  fixedSentence: x.fixed ?? null,
  sourceKind: x.from ? sourceKindOf(x.from) : null,
  sourceTitle: x.source || null,
  savedAt: new Date(x.savedAt).toISOString(),
  correctionRequestId: x.correctionRequestId ?? null,
});

// ---------- 훅 ----------

/** 가짜 서버만: 첫 그림 뒤 기기 값이 바뀌면 다시 받아요 (진짜 서버는 그 값을 바꾸는 mutation 이 무효화해요) */
function useMockChanged(changed: unknown, invalidate: () => void) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (apiConfig.useMock) invalidate();
  }, [changed, invalidate]);
}

export type MyClubRow = { c: Club; role?: 'host' };
export type MyMeetsView = {
  /** 운영 중(방장) 먼저, 그다음 가입 · 찜한 동아리 */
  clubs: MyClubRow[];
  /** 번개 — EventRow 모양 */
  meetups: EventItem[];
  events: EventItem[];
};

/** 내 모임(JOINED) · 찜한 모임(SAVED). open: 시트가 열려 있는지 (열 때마다 다시 받아요) */
export function useMyMeets(box: MyMeetBox, open: boolean) {
  const queryClient = useQueryClient();
  const q = useQuery({ ...myMeetsQuery(box), enabled: open });
  const myMeets = useMeetStore((s) => s.myMeets);
  const myClubs = useMeetStore((s) => s.myClubs);
  const invalidate = useMemo(() => () => void queryClient.invalidateQueries({ queryKey: queryKeys.myMeets(box) }), [queryClient, box]);
  useEffect(() => {
    if (open) invalidate();
  }, [open, invalidate]);
  const st = useMeetStore((s) => s);
  useMockChanged(box === 'SAVED' ? st.saved : [st.joined, st.club, st.myClubs], invalidate);

  const view = useMemo<MyMeetsView | undefined>(() => {
    const d: MyMeets | undefined = q.data;
    if (!d) return undefined;
    return {
      clubs: d.clubs.map((x) => ({
        c: findClub(x.id, myClubs) ?? clubOf(x),
        role: x.myRole === 'HOST' ? 'host' : undefined,
      })),
      meetups: d.meetups.map((x) => {
        const m = findMeet(x.id, myMeets);
        return m ? meetRow(m) : gatheringRow(x, '번개');
      }),
      // 인원 · 내가 주최 · 내 신청 여부('참여 완료')는 서버 값 (내 모임 · 찜한 모임 같아요)
      events: d.events.map((x) => ({
        ...(findEvent(x.id) ?? gatheringRow(x, x.categoryLabel ?? '이벤트')),
        cur: x.participantCount,
        mine: x.hostedByMe,
        applied: x.applied,
      })),
    };
  }, [q.data, myClubs, myMeets]);
  return { ...q, view };
}

/**
 * 마이 '참여중' 칸의 역할 표시 — 내 모임(GET /me/meets?box=JOINED) 동아리 가운데 방장이 있으면 'host', 없으면 null.
 * 내 모임 화면과 같은 캐시를 써요.
 */
export function useMyClubRoleBadge(): 'host' | null {
  const { data } = useQuery({
    ...myMeetsQuery('JOINED'),
    select: (d: MyMeets) => (d.clubs.some((c) => c.myRole === 'HOST') ? ('host' as const) : null),
  });
  return data ?? null;
}

/** 찜한 모임 시트 한 줄 (동아리 · 번개 · 이벤트) */
export type MeetLine = { id: string; tag: string; title: string; sub: string; href: Href };
const md = (it: { mon: string; day: string }) => `${MONTHS.indexOf(it.mon) + 1}월 ${Number(it.day)}일`;

/** 찜한 모임 · 내 모임 목록을 한 줄 목록으로 (동아리 → 번개 → 이벤트, 같은 종류 안에서는 받은 순서) */
export function meetLines(v: MyMeetsView): MeetLine[] {
  return [
    ...v.clubs.map(({ c }): MeetLine => ({ id: c.id, tag: '동아리', title: c.name, sub: joinDots(c.when, c.br), href: { pathname: '/club/[id]', params: { id: c.id } } })),
    ...v.meetups.map((m): MeetLine => ({ id: m.id, tag: '번개', title: m.title, sub: joinDots(`${md(m)} ${m.wd}`, m.br), href: { pathname: '/meet/[id]', params: { id: m.id } } })),
    ...v.events.map((e): MeetLine => ({ id: e.id, tag: `이벤트 · ${e.kind}`, title: e.title, sub: joinDots(`${md(e)} ${e.wd}`, e.br), href: { pathname: '/events/[id]', params: { id: e.id } } })),
  ];
}

/**
 * 내 모임 › 참여 중인 챌린지 (호스트 · 정식 참여, 시작 전 포함 · 최근 참여 순) — GET /challenges/lounge 의 joined 를 그대로 써요.
 * 라운지 챌린지 탭 '전체'와 같은 캐시라 참여 · 나가기 뒤엔 그쪽 mutation 이 다시 받게 해요. open: 탭을 보고 있을 때만.
 */
export function useMyJoinedChallenges(open: boolean) {
  const queryClient = useQueryClient();
  // 열 때마다 새로: 이 화면만 '바로 낡음'(staleTime 0) — 열면(enabled) 한 번만 받아요.
  // 예전엔 열 때 무효화도 해서, 막 시작한 받기를 멈추고 다시 보냈어요 (2026-12-09 속도 점검)
  const q = useQuery({ ...challengeLoungeQuery(null), enabled: open, staleTime: 0 });
  const s = useChallengeState();
  const invalidate = useMemo(() => () => void queryClient.invalidateQueries({ queryKey: queryKeys.challengeLounge(null) }), [queryClient]);
  useMockChanged(s, invalidate);
  const list = useMemo(() => q.data?.joined.map((c) => findChallenge(s, c.id) ?? challengeOf(summaryItem(c))), [q.data, s]);
  return { ...q, list };
}

/** 찜한 챌린지 (최근 찜한 게 위) */
export function useSavedChallenges(open: boolean) {
  const queryClient = useQueryClient();
  // 열 때마다 새로 — useMyJoinedChallenges 와 같아요 (열면 한 번만 받아요)
  const q = useQuery({ ...savedChallengesQuery(), enabled: open, staleTime: 0 });
  const s = useChallengeState();
  const invalidate = useMemo(() => () => void queryClient.invalidateQueries({ queryKey: queryKeys.savedChallenges }), [queryClient]);
  useMockChanged(s.saved, invalidate);
  const list = useMemo(() => q.data?.challenges.map((x) => findChallenge(s, x.id) ?? challengeOf(x)), [q.data, s]);
  return { ...q, list };
}

/** 내 표현함 (최근 저장한 게 위) — 화면에 있는 동안 받아요 */
export function useMyExpressions() {
  const queryClient = useQueryClient();
  const q = useQuery(myExpressionsQuery());
  const local = useSavedExpressions();
  const invalidate = useMemo(() => () => void queryClient.invalidateQueries({ queryKey: queryKeys.myExpressions }), [queryClient]);
  useMockChanged(local, invalidate);
  const list = useMemo(() => q.data?.rows.map((x) => local.find((l) => l.id === x.id) ?? expressionOf(x)), [q.data, local]);
  return { ...q, list };
}

/* ───────── 바꾸기 ───────── */

const SAVED_MEETS_KEY = queryKeys.myMeets('SAVED');

/** 찜한 모임 칸 셋에서 이 id 를 빼요 (찜 취소를 누르자마자) */
const dropMeet = (d: MyMeets, id: string): MyMeets => ({
  clubs: d.clubs.filter((x) => x.id !== id),
  meetups: d.meetups.filter((x) => x.id !== id),
  events: d.events.filter((x) => x.id !== id),
});

/** 모임 찜 · 찜 취소 (PUT · DELETE /{clubs|hangouts|events}/{id}/save) — 취소는 찜한 모임 목록에서 바로 빼고, 실패하면 되돌려요 */
export function useSetMeetSaved() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, id, on }: { kind: MeetSaveKind; id: string; on: boolean }) => setMeetSaved(kind, id, on),
    onMutate: async ({ id, on }) => {
      await queryClient.cancelQueries({ queryKey: SAVED_MEETS_KEY, ...loadedOnly });
      const prev = queryClient.getQueryData<MyMeets>(SAVED_MEETS_KEY);
      if (!on && prev) queryClient.setQueryData<MyMeets>(SAVED_MEETS_KEY, dropMeet(prev, id));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(SAVED_MEETS_KEY, ctx.prev);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: SAVED_MEETS_KEY }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      ]),
  });
}

/**
 * 상세 화면(동아리 · 번개 · 이벤트) 하트 하나. server: 서버에서 받은 모임인지 — 실서버에서 기기 예시 모임(e1 · 예시 동아리 …)은
 * 서버에 없어서 지금처럼 기기에만 남겨요. 가짜 서버는 모두 api(가짜 서버 = 기기 찜)로 보내요.
 * 찜했는지는 찜한 모임 목록(GET /me/meets?box=SAVED)으로 보고, 누른 뒤 서버가 답할 때까지는 누른 값을 먼저 보여 줘요.
 * toggle(onError) 은 바뀐 값(찜했으면 true)을 돌려줘요 — 실패하면 원래 값으로 돌아가고 onError 를 불러요.
 */
export function useMeetSave(kind: MeetSaveKind, id: string, server: boolean) {
  const remote = server && !apiConfig.useMock;
  const device = useMeetStore((s) => !!s.saved[id]);
  const list = useQuery({ ...myMeetsQuery('SAVED'), enabled: remote });
  const listed = useMemo(() => {
    const d = list.data;
    return !!d && [...d.clubs, ...d.meetups, ...d.events].some((x) => x.id === id);
  }, [list.data, id]);
  const [pressed, setPressed] = useState<boolean | null>(null);
  const save = useSetMeetSaved();
  const on = pressed ?? (remote ? listed : device);
  const { mutate } = save;
  const toggle = useCallback(
    (onError: (e: unknown) => void) => {
      const next = !on;
      // 실서버의 기기 예시 모임: 서버에 없으니 기기에만
      if (!server && !apiConfig.useMock) {
        toggleIn('saved', id);
        return next;
      }
      setPressed(next);
      mutate(
        { kind, id, on: next },
        {
          onError,
          // 목록을 다시 받은 뒤(훅의 onSettled) 서버 값으로 돌아가요
          onSettled: () => setPressed(null),
        },
      );
      return next;
    },
    [on, server, id, kind, mutate],
  );
  return { on, toggle, pending: save.isPending };
}

/** 표현함에서 빼기 (DELETE /me/expressions/{id}) — 목록에서 바로 빼고, 실패하면 되돌려요 */
export function useRemoveMyExpression() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (x: SavedExpression) => removeMyExpression(x.id),
    onMutate: async (x) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.myExpressions, ...loadedOnly });
      const prev = queryClient.getQueryData<MyExpressionPage>(queryKeys.myExpressions);
      if (prev) queryClient.setQueryData<MyExpressionPage>(queryKeys.myExpressions, { rows: prev.rows.filter((r) => r.id !== x.id), totalCount: Math.max(0, prev.totalCount - 1) });
      return { prev };
    },
    onError: (_e, _x, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKeys.myExpressions, ctx.prev);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.myExpressions }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      ]),
  });
}

/**
 * 뺄 때 되돌릴 수 있는지 — 실서버는 AI 첨삭에서 저장한 줄(첨삭 요청 id)이나 학습 화면에서 저장한 줄(나온 곳)이어야 다시 넣을 수 있어요
 * (둘 다 없는 옛 줄은 못 해요). 가짜 서버는 늘 돼요
 */
export const canRestoreExpression = (x: SavedExpression) => apiConfig.useMock || !!x.correctionRequestId || !!x.from;

/**
 * 방금 뺀 표현 되돌리기 — at: 뺄 때 목록 자리 (가짜 서버만 그 자리에 다시 넣어요).
 * 실서버: AI 첨삭 줄은 POST /me/expressions(첨삭 요청 id + 표현), 학습 화면 줄은 POST /me/expressions 학습 저장(카드 그대로 다시 저장)
 */
export function useRestoreMyExpression() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ x, at }: { x: SavedExpression; at: number }) =>
      apiConfig.useMock || x.correctionRequestId
        ? restoreMyExpression({ correctionRequestId: x.correctionRequestId ?? '', expression: x.core ?? x.en }, { card: x, at })
        : saveMyExpression(expressionSaveBody(x)),
    // 뺀 자리에 바로 다시 넣어요 (서버 id 가 새로 생기면 끝날 때 다시 받는 목록이 맞춰요). 실패하면 되돌려요
    onMutate: async ({ x, at }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.myExpressions, ...loadedOnly });
      const prev = queryClient.getQueryData<MyExpressionPage>(queryKeys.myExpressions);
      if (prev && !prev.rows.some((r) => r.id === x.id)) {
        const rows = [...prev.rows];
        rows.splice(Math.max(0, Math.min(at, rows.length)), 0, expressionRowOf(x));
        queryClient.setQueryData<MyExpressionPage>(queryKeys.myExpressions, { rows, totalCount: prev.totalCount + 1 });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKeys.myExpressions, ctx.prev);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.myExpressions }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      ]),
  });
}

/** 라운지 저장함 (실서버만 — 가짜 서버는 화면이 기기 저장을 그려요). open: 화면이 열려 있는지 (열 때마다 다시 받아요) */
export function useSavedPosts(open: boolean) {
  const enabled = open && !apiConfig.useMock;
  // 열 때마다 새로 — 바로 낡음(staleTime 0)이라 열면(enabled) 한 번만 받아요 (무효화를 또 하면 받기가 두 번이었어요)
  return useQuery({ queryKey: SAVED_POSTS_KEY, queryFn: ({ signal }) => fetchSavedPosts({ signal }), enabled, staleTime: 0 });
}

/** 내가 쓴 글 (실서버만 — 가짜 서버는 화면이 기기 라운지 글을 그려요). open: 화면이 열려 있는지 (열 때마다 다시 받아요) */
export function useMyPosts(open: boolean) {
  const enabled = open && !apiConfig.useMock;
  // 열 때마다 새로 — useSavedPosts 와 같아요
  return useQuery({ queryKey: MY_POSTS_KEY, queryFn: ({ signal }) => fetchMyPosts({ signal }), enabled, staleTime: 0 });
}

/**
 * 저장함에서 빼기 — 스크랩 API(POST /community/posts/{id}/scrap)가 켜고 끄는 토글이라, 이미 빠져 있어 다시 켜졌으면 한 번 더 눌러 꺼요.
 * 저장함에서 바로 빼고, 실패하면 되돌려요. 끝나면 저장함 · 커뮤니티 피드(카드의 저장 표시) · 마이 탭을 다시 받아요.
 */
export function useUnsaveSavedPost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (postId: string) => {
      const r = await toggleCommunityScrap(postId);
      if (r.on) await toggleCommunityScrap(postId);
    },
    onMutate: async (postId) => {
      await queryClient.cancelQueries({ queryKey: SAVED_POSTS_KEY, ...loadedOnly });
      const prev = queryClient.getQueryData<SavedPostPage>(SAVED_POSTS_KEY);
      if (prev) queryClient.setQueryData<SavedPostPage>(SAVED_POSTS_KEY, { rows: prev.rows.filter((p) => p.id !== postId), totalCount: Math.max(0, prev.totalCount - 1) });
      // 피드 · 글 하나 카드의 저장 표시도 바로 끄기 (실패하면 끝날 때 다시 받는 피드가 맞춰요)
      patchCachedPost(queryClient, postId, (p) => ({ ...p, scrappedByMe: false }));
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(SAVED_POSTS_KEY, ctx.prev);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: SAVED_POSTS_KEY }),
        queryClient.invalidateQueries({ queryKey: queryKeys.communityAll }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      ]),
  });
}
