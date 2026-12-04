/**
 * 마이 › 내 활동 목록 — 줄의 개수는 마이 탭 집계(GET /me/mypage activity), 줄을 눌러 여는 목록은 여기 (백엔드 MobileMyActivityV2Controller).
 *   GET /app/api/v2/me/meets?box=JOINED|SAVED  → 내 모임 · 찜한 모임 (동아리 · 번개 · 이벤트 칸별)
 *   GET /app/api/v2/me/saved-challenges         → 찜한 챌린지
 *   GET /app/api/v2/me/expressions?page=&size=  → 내 표현함 (page 는 1부터)
 *   GET /app/api/v2/me/saved-posts?page=&size=  → 라운지 저장함 (스크랩한 커뮤니티 글, 피드 카드 모양)
 *   GET /app/api/v2/me/posts?page=&size=        → 내가 쓴 글 (최신순, 피드 카드 모양 · 관리자가 숨긴 내 글도 나와요)
 * 바꾸기:
 *   PUT · DELETE /clubs|hangouts|events/{id}/save → 모임 찜 · 찜 취소 (멱등, 204)
 *   POST /me/expressions                         → 표현 넣기 (200, 같은 표현이면 그 줄 그대로). 본문 둘 중 하나:
 *                                                  · 첨삭 요청 id + 표현 → 방금 뺀 AI 첨삭 표현 되돌리기 (뜻은 서버가 채워요)
 *                                                  · 나온 곳 종류 + 표현 · 뜻 · 고친 문장 · 나온 곳 이름 → 학습 화면(교재 · 상황 · 프리토킹 · 리스닝 룸)에서 저장
 *   DELETE /me/expressions/{id}                  → 표현함에서 빼기 (멱등, 204)
 * 챌린지 찜은 api/challenges(setChallengeSaved), 글 스크랩은 api/community(toggleCommunityScrap) 를 그대로 써요.
 *
 * 서버가 지금 채우는 것: 내 모임의 동아리(방장 · 정식 멤버) · 번개(연 것 · 참여한 것), 찜한 동아리 · 번개 · 이벤트, 찜한 챌린지, 내 표현함(표현 노트).
 * 이벤트 참여는 도메인이 없어 빈 목록이에요.
 *
 * 가짜 서버는 기기 상태로 같은 모양을 만들어요 (id 는 기기 데이터 id 그대로 — 훅이 그 id 로 기기 데이터를 다시 찾아 그려요).
 */
import { findClub, findMeet, myClubRoles } from '@/components/meet/club-roles';
import { getMeetStore, toggleIn } from '@/components/meet/meet-store';
import { chCat, findChallenge, getChallengeState, isExpr, type Challenge } from '@/data/challenge';
import type { EventItem } from '@/data/events';
import { CLUB_CATS, CLUBS, MEETS, MONTHS, type Club, type Meet } from '@/data/meet';
import { exprFrom, getSavedExpressions, removeExpression, restoreExpression, saveExpression, type ExpressionFrom, type SavedExpression } from '@/state/expressions';
import { getMe } from '@/state/me';
import { findEvent } from '@/components/event/event-model';
import { mockEventById, mockJoinedEvents, type ServerEvent } from './events';

import { http } from './client';
import { ApiError } from './errors';
import type { CommunityPost } from './community';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type MyMeetBox = 'JOINED' | 'SAVED';
export type MyClubRole = 'HOST' | 'MEMBER';

/** 동아리 한 줄 (다음 모임이 없으면 nextMeet* = null) */
export type MyClubItem = {
  id: string;
  name: string;
  categoryLabel: string | null;
  imageUrl: string | null;
  memberCount: number;
  /** null = 인원 제한 없음 */
  maxMembers: number | null;
  /** 'YYYY-MM-DD' */
  nextMeetDate: string | null;
  /** 'HH:mm' 또는 'HH:mm:ss' */
  nextMeetTime: string | null;
  nextMeetPlace: string | null;
  myRole: MyClubRole;
};

/** 날짜가 있는 모임 한 줄 (번개 · 이벤트 공통) */
export type MyGatheringItem = {
  id: string;
  title: string;
  /** 이벤트 분류 이름 (파티 · 클래스 …) — 번개는 null */
  categoryLabel: string | null;
  branchName: string | null;
  /** 'YYYY-MM-DD' */
  date: string;
  time: string | null;
  place: string | null;
  participantCount: number;
  /** null = 인원 제한 없음 */
  capacity: number | null;
  /** 1인 참가비(원) — null 이면 무료 · 각자 계산 */
  fee: number | null;
  imageUrl: string | null;
  hostedByMe: boolean;
  /** 이벤트: 내가 참여 신청했는지 (주최면 false) — 번개는 늘 false */
  applied: boolean;
};

export type MyMeets = { clubs: MyClubItem[]; meetups: MyGatheringItem[]; events: MyGatheringItem[] };

export type ChallengeVerifyCycle = 'DAILY' | 'THREE_PER_WEEK' | 'WEEKLY' | 'PER_WEEK';

export type SavedChallengeItem = {
  id: string;
  title: string;
  categoryCode: string | null;
  categoryLabel: string | null;
  imageUrl: string | null;
  startDate: string | null;
  endDate: string | null;
  verifyCycle: ChallengeVerifyCycle | null;
  participantCount: number;
  hostedByMe: boolean;
};

export type SavedChallenges = { challenges: SavedChallengeItem[] };

export type ExpressionSourceKind = 'BOOK' | 'SITUATION' | 'FREE_TALK' | 'LISTENING';

export type MyExpression = {
  id: string;
  /** 핵심 표현 */
  expression: string;
  meaning: string | null;
  /** 예문 (저장한 문장) */
  example: string | null;
  /** 고친 문장 */
  fixedSentence: string | null;
  sourceKind: ExpressionSourceKind | null;
  /** 나온 곳 이름 (예: 'Lv.1 · 6챕터 No Spoilers!') */
  sourceTitle: string | null;
  /** ISO 시각 */
  savedAt: string;
  /** 나온 AI 첨삭 요청 id — 빼기를 되돌릴 때 그대로 보내요. null 이면 되돌릴 수 없어요 */
  correctionRequestId: string | null;
};

export type MyExpressionPage = { rows: MyExpression[]; totalCount: number };

/** 되돌리기 본문 (POST /me/expressions) */
export type MyExpressionRestoreBody = { correctionRequestId: string; expression: string };

/** 표현 길이 한도 — 서버 expression 칸(VARCHAR 500, 회원당 한 줄 유니크)과 같아요 */
export const EXPRESSION_MAX_LENGTH = 500;

/**
 * 내 표현함 최대 개수 — 서버 ExpressionNote.MAX_PER_MEMBER 와 같아요. 서버가 이 개수를 넘는 새 저장을 409(문구 그대로 보여 줘요)로 막으니,
 * 목록 첫 쪽을 이 크기로 받으면 늘 전부 들어와요 (저장했는지 판단 · 내 표현함 화면 모두 첫 쪽만 봐요)
 */
export const EXPRESSION_MAX_COUNT = 100;

/**
 * 학습 화면 저장 본문 (POST /me/expressions, 첨삭 요청 id 없이) — expression 500자(EXPRESSION_MAX_LENGTH) · meaning 300자 ·
 * fixedSentence 500자 · sourceTitle 200자까지. 첨삭 요청 id 와 나온 곳 종류를 같이 보내면 서버가 400 이에요
 */
export type MyExpressionSaveBody = {
  expression: string;
  meaning: string | null;
  fixedSentence: string | null;
  sourceKind: ExpressionSourceKind;
  sourceTitle: string | null;
};

/** 찜하는 모임 종류 → 경로 (PUT · DELETE /{path}/{id}/save) */
export type MeetSaveKind = 'CLUB' | 'HANGOUT' | 'EVENT';
const MEET_SAVE_PATH: Record<MeetSaveKind, string> = { CLUB: '/clubs', HANGOUT: '/hangouts', EVENT: '/events' };

/** 라운지 저장함 한 쪽 — 줄은 커뮤니티 피드 카드(api/community CommunityPost)와 같은 모양 */
export type SavedPostPage = { rows: CommunityPost[]; totalCount: number };
/** 라운지 저장함 캐시 키 — 저장함(use-my-activity)과 글 하나 보기(use-community useCommunityPost: 받아 둔 카드를 먼저 보여 주고, 하트 · 스크랩이 맞춰 바꿔요)가 같이 써요 */
export const SAVED_POSTS_KEY = ['me', 'saved-posts'] as const;
/** 내가 쓴 글 캐시 키 — 저장함처럼 글 하나 보기가 받아 둔 카드를 먼저 보여 줘요 */
export const MY_POSTS_KEY = ['me', 'posts'] as const;

// ---------- 가짜 서버 (기기 상태 → 서버 모양) ----------

const pad = (n: number) => String(n).padStart(2, '0');
/** 예시 모임 날짜(mon · day · year) → 'YYYY-MM-DD' */
const isoDay = (it: { mon: string; day: string; year?: number }) => `${it.year ?? 2026}-${pad(MONTHS.indexOf(it.mon) + 1)}-${pad(Number(it.day))}`;
/** '토 19:30' → '19:30' */
const timeOf = (wd: string) => wd.split(' ')[1] ?? null;

const clubToItem = (c: Club, myRole: MyClubRole): MyClubItem => ({
  id: c.id,
  name: c.name,
  categoryLabel: CLUB_CATS.find((k) => k[0] === c.cc)?.[1] ?? null,
  imageUrl: c.posters?.[0] ?? null,
  memberCount: c.n,
  maxMembers: c.max > 0 ? c.max : null,
  nextMeetDate: null,
  nextMeetTime: null,
  nextMeetPlace: null,
  myRole,
});

const meetToItem = (m: Meet): MyGatheringItem => ({
  id: m.id,
  title: m.title,
  categoryLabel: null,
  branchName: m.br,
  date: isoDay(m),
  time: timeOf(m.wd),
  place: m.place,
  participantCount: m.cur,
  capacity: m.max,
  fee: null,
  imageUrl: m.posters?.[0] ?? null,
  hostedByMe: !!m.mine,
  applied: false,
});

const eventToItem = (e: EventItem): MyGatheringItem => ({
  id: e.id,
  title: e.title,
  categoryLabel: e.kind,
  branchName: e.br,
  date: isoDay(e),
  time: timeOf(e.wd),
  place: e.place,
  participantCount: e.cur,
  capacity: e.noCap ? null : e.max,
  fee: e.fee ?? null,
  imageUrl: e.posters?.[0] ?? null,
  hostedByMe: !!e.mine,
  applied: !!e.applied,
});

/** 서버 이벤트 → 내 모임 한 줄 (가짜 서버 이벤트 목록에서 — 인원 · 주최는 서버 값) */
const serverEventToItem = (e: ServerEvent): MyGatheringItem => ({
  id: e.id,
  title: e.title,
  categoryLabel: e.categoryLabel,
  branchName: e.branchName,
  date: e.date,
  time: e.startTime,
  place: e.placeName,
  participantCount: e.participantCount,
  capacity: e.capacity,
  fee: e.fee || null,
  imageUrl: e.photos[0] ?? null,
  hostedByMe: e.mine,
  applied: e.applied,
});

/** 내 모임: 동아리 · 번개는 기기 상태로 (운영 중 동아리 → 가입한 동아리 · 참여한 번개), 이벤트는 가짜 서버 이벤트(주최 → 신청)로 */
function mockJoined(): MyMeets {
  const st = getMeetStore();
  const { hostOf } = myClubRoles(st.myClubs);
  const run = hostOf.map((c) => clubToItem(c, 'HOST'));
  const runIds = new Set(run.map((c) => c.id));
  const joined = CLUBS.filter((c) => st.club[c.id] === 'in' && !runIds.has(c.id)).map((c) => clubToItem(c, 'MEMBER'));
  return {
    clubs: [...run, ...joined],
    meetups: MEETS.filter((m) => st.joined[m.id]).map(meetToItem),
    events: mockJoinedEvents().map(serverEventToItem),
  };
}

/** 찜한 모임: 찜한 순서 그대로 이벤트 · 번개 · 동아리로 나눠요 */
function mockSaved(): MyMeets {
  const st = getMeetStore();
  const out: MyMeets = { clubs: [], meetups: [], events: [] };
  for (const id of Object.keys(st.saved)) {
    // 이벤트는 가짜 서버 이벤트(인원 · 내 신청 여부가 신청 · 취소로 바뀌어요) → 없으면 예시 이벤트
    const se = mockEventById(id);
    const e = se ? undefined : findEvent(id);
    if (se || e) {
      out.events.push(se ? serverEventToItem(se) : eventToItem(e!));
      continue;
    }
    const m = findMeet(id, st.myMeets);
    if (m) {
      out.meetups.push(meetToItem(m));
      continue;
    }
    const c = findClub(id, st.myClubs);
    if (c) out.clubs.push(clubToItem(c, 'MEMBER'));
  }
  return out;
}

const challengeToItem = (p: Challenge): SavedChallengeItem => ({
  id: p.id,
  title: isExpr(p) ? p.hl || p.name : p.name,
  categoryCode: p.cat ?? 'study',
  categoryLabel: chCat(p.cat).label,
  imageUrl: typeof p.cover === 'string' ? p.cover : null,
  startDate: p.start ?? null,
  endDate: null,
  verifyCycle: null,
  participantCount: p.members,
  hostedByMe: !!p.mine,
});

const SOURCE_KIND: Record<ExpressionFrom, ExpressionSourceKind> = { book: 'BOOK', trip: 'SITUATION', free: 'FREE_TALK', listen: 'LISTENING' };
/** 서버 나온 곳 종류 → 기기 카드의 나온 곳 */
export const EXPRESSION_FROM: Record<ExpressionSourceKind, ExpressionFrom> = { BOOK: 'book', SITUATION: 'trip', FREE_TALK: 'free', LISTENING: 'listen' };

/** 기기 카드 → 학습 저장 본문 (POST /me/expressions). 나온 곳 종류가 없으면 저장한 곳 글자로 짐작해요 (exprFrom) */
export const expressionSaveBody = (x: Omit<SavedExpression, 'id' | 'savedAt'>): MyExpressionSaveBody => ({
  expression: x.en,
  meaning: x.ko || null,
  fixedSentence: x.fixed || null,
  sourceKind: SOURCE_KIND[exprFrom(x)],
  sourceTitle: x.source || null,
});

const expressionToItem = (x: SavedExpression): MyExpression => ({
  id: x.id,
  expression: x.core ?? x.en,
  meaning: x.coreKo ?? x.ko ?? null,
  example: x.en,
  fixedSentence: x.fixed ?? null,
  sourceKind: x.from ? SOURCE_KIND[x.from] : null,
  sourceTitle: x.source || null,
  savedAt: new Date(x.savedAt).toISOString(),
  correctionRequestId: x.correctionRequestId ?? null,
});

// ---------- API ----------

/** GET /me/meets?box= */
export function fetchMyMeets(box: MyMeetBox, { signal }: Opts = {}): Promise<MyMeets> {
  if (apiConfig.useMock) return mock('myMeets', box === 'SAVED' ? mockSaved : mockJoined);
  return http.get('/me/meets', { query: { box }, signal });
}

/** GET /me/saved-challenges */
export function fetchSavedChallenges({ signal }: Opts = {}): Promise<SavedChallenges> {
  if (apiConfig.useMock)
    return mock('savedChallenges', () => {
      // 최근 찜한 게 앞 · 없어진 챌린지는 빼요
      const s = getChallengeState();
      const list = Object.keys(s.saved)
        .reverse()
        .map((id) => findChallenge(s, id))
        .filter((p): p is Challenge => !!p);
      return { challenges: list.map(challengeToItem) };
    });
  return http.get('/me/saved-challenges', { signal });
}

/** GET /me/expressions?page=&size= (page 는 1부터) */
export function fetchMyExpressions({ page = 1, size = EXPRESSION_MAX_COUNT, signal }: Opts & { page?: number; size?: number } = {}): Promise<MyExpressionPage> {
  if (apiConfig.useMock)
    return mock('myExpressions', () => {
      const all = getSavedExpressions().map(expressionToItem);
      return { rows: all.slice((page - 1) * size, page * size), totalCount: all.length };
    });
  return http.get('/me/expressions', { query: { page, size }, signal });
}

/**
 * POST /me/expressions (첨삭 요청 id 없이) — 학습 화면에서 저장. 같은 표현(대소문자 · 앞뒤 공백 무시)이 이미 있으면 그 줄을 그대로 돌려줘요.
 * 레슨 · 상황 · 리스닝 룸의 저장 버튼은 state/expressions 가 부르고(ExpressionsSync 가 이어 줌), 표현함 [되돌리기] 는 첨삭 요청 id 가 없는 줄에 써요.
 * 표현이 500자(EXPRESSION_MAX_LENGTH)를 넘으면 보내지 않고 400 오류로 끝내요 (서버도 같은 한도). 가짜 서버는 기기 표현함에 넣어요.
 */
export function saveMyExpression(body: MyExpressionSaveBody): Promise<MyExpression> {
  if (body.expression.trim().length > EXPRESSION_MAX_LENGTH)
    return Promise.reject(new ApiError({ kind: 'client', status: 400, code: 'too_long', message: `표현은 ${EXPRESSION_MAX_LENGTH}자까지 저장할 수 있어요` }));
  if (apiConfig.useMock)
    return mock('saveMyExpression', () => {
      saveExpression({ en: body.expression, ko: body.meaning ?? '', fixed: body.fixedSentence ?? undefined, source: body.sourceTitle ?? '', from: EXPRESSION_FROM[body.sourceKind] });
      const saved = getSavedExpressions().find((x) => x.en === body.expression);
      if (!saved) throw new Error(`저장한 표현을 찾지 못했어요: ${body.expression}`);
      return expressionToItem(saved);
    });
  return http.post<MyExpression>('/me/expressions', body);
}

/** DELETE /me/expressions/{id} — 표현함에서 빼기. 없거나 이미 뺐어도 성공(204) */
export function removeMyExpression(id: string): Promise<void> {
  if (apiConfig.useMock)
    return mock('removeMyExpression', () => {
      const x = getSavedExpressions().find((y) => y.id === id);
      if (x) removeExpression(x.en);
    });
  return http.delete<void>(`/me/expressions/${encodeURIComponent(id)}`);
}

/**
 * POST /me/expressions — 방금 뺀 표현 되돌리기. 돌려주는 한 장은 id · 저장 시각이 새로 생겨요(목록 맨 위).
 * 가짜 서버는 뺀 카드를 원래 자리(at)에 그대로 다시 넣어요.
 */
export function restoreMyExpression(body: MyExpressionRestoreBody, local: { card: SavedExpression; at: number }): Promise<MyExpression> {
  if (apiConfig.useMock)
    return mock('restoreMyExpression', () => {
      restoreExpression(local.card, local.at);
      return expressionToItem(local.card);
    });
  return http.post<MyExpression>('/me/expressions', body);
}

/** PUT /{clubs|hangouts|events}/{id}/save (찜) · DELETE (찜 취소) — 둘 다 여러 번 보내도 같아요 (204) */
export function setMeetSaved(kind: MeetSaveKind, id: string, on: boolean): Promise<void> {
  if (apiConfig.useMock)
    return mock('meetSave', () => {
      if (!!getMeetStore().saved[id] !== on) toggleIn('saved', id);
    });
  const path = `${MEET_SAVE_PATH[kind]}/${encodeURIComponent(id)}/save`;
  return on ? http.put<void>(path) : http.delete<void>(path);
}

/**
 * GET /me/saved-posts?page=&size= — 라운지 저장함 (최근 스크랩한 순, page 는 1부터). 활성 멤버십이 없으면 403.
 * 가짜 서버일 때 저장함 화면은 기기 라운지 저장(data/lounge-store)을 그대로 그려서 이 함수를 부르지 않아요 — 빈 쪽을 돌려줘요.
 */
export function fetchSavedPosts({ page = 1, size = 50, signal }: Opts & { page?: number; size?: number } = {}): Promise<SavedPostPage> {
  if (apiConfig.useMock) return mock('savedPosts', (): SavedPostPage => ({ rows: [], totalCount: 0 }));
  return http.get('/me/saved-posts', { query: { page, size }, signal });
}

/**
 * GET /me/posts?page=&size= — 내가 쓴 글 (최신순, page 는 1부터). 지운 글은 빠지고 관리자가 숨긴 글은 남아요. 활성 멤버십이 없으면 403.
 * 가짜 서버일 때 화면은 기기 라운지 글(data/lounge-store 의 mine)을 그려서 이 함수를 부르지 않아요 — 빈 쪽을 돌려줘요.
 */
export function fetchMyPosts({ page = 1, size = 50, signal }: Opts & { page?: number; size?: number } = {}): Promise<SavedPostPage> {
  if (apiConfig.useMock) return mock('myPosts', (): SavedPostPage => ({ rows: [], totalCount: 0 }));
  return http.get('/me/posts', { query: { page, size }, signal });
}
