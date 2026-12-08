/**
 * 라운지 '챌린지' 탭 — `GET /app/api/v2/challenges/lounge?category=` (백엔드 MobileChallengeLoungeV2Controller).
 * 핫 · 진행 중 · 참여 중 · 곧 시작과 오늘 남은 인증 수를 한 번에 받아요. 나누기 · 정렬 · 숫자(D-day · 오늘 인증 수)는 서버가 해요.
 * 분류 칩은 `GET /challenges/categories` — 마스터데이터(CHALLENGE_CATEGORY) 하나에서만 와요(앱이 분류 목록을 따로 들지 않아요).
 * 참여는 `POST /challenges/{id}/members`(승인 없이 바로 참여), 찜은 `PUT · DELETE /challenges/{id}/save`.
 * 상세 화면은 `GET /challenges/{id}`(챌린지 정보 + 최근 인증 BFF), 인증 탭은 `GET /challenges/{id}/verifications`(쪽 단위),
 * 순위 탭은 `GET /challenges/{id}/ranking` — 두 탭은 열 때 받아요.
 * 오늘 인증은 `POST /challenges/{id}/verifications` — 사진은 먼저 `POST /uploads/images/challenge-verification-photo` 로 올려요.
 * 챌린지 열기(개설 신청)는 `POST /challenges` — 대표 사진은 먼저 `POST /uploads/images/challenge-cover` 로 올려요. 지점 매니저
 * 승인제라 승인 대기(PENDING)로 만들어지고, 승인 전에는 라운지에 안 보이며 상세는 만든 사람에게만 보여요.
 * 챌린지는 지점에 묶이지 않아서 지점 값은 보내지 않아요. 인증 좋아요 · 댓글은 `/challenges/{id}/verifications/{postId}/(likes|comments)`
 * (댓글은 커뮤니티와 같은 공용 댓글 모양 — CommunityComment).
 *
 * 가짜 서버는 예시 챌린지(data/challenge CHALLENGES)와 화면 상태(참여 · 오늘 체크)로 같은 모양을 만들어요.
 */
import { Asset } from 'expo-asset';

import {
  chCat,
  CHALLENGES,
  checkinLikes,
  checkinReplies,
  dayOf,
  feedOf,
  findChallenge,
  getChallengeState,
  createDaily,
  planOf,
  posterBg,
  posterWords,
  type DailyCatKey,
  isJoined,
  isPre,
  rankingOf,
  toggleJoin,
  toggleSaved,
  addCheckin,
  addCheckinReply,
  toggleLiked,
  type Challenge,
  type ChEntry,
} from '@/data/challenge';
import { knownDesign } from '@/data/poster-colors';
import { getMe } from '@/state/me';

import { Platform } from 'react-native';

import { http } from './client';
import type { CommunityComment, CommunityCommentList } from './community';
import { ApiError } from './errors';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type ChallengeProgress = 'UPCOMING' | 'ONGOING' | 'ENDED';
/** 참여는 승인 없이 바로라 신청 · 거절 상태가 없어요. KICKED 는 호스트가 내보낸 사람 (다시 참여할 수 없어요) */
export type ChallengeViewerRole = 'HOST' | 'MEMBER' | 'KICKED' | 'NONE';
/** PER_WEEK: 주 N회 (N 은 상세의 verifyTimesPerWeek · 요일은 정하지 않아요) */
export type ChallengeVerifyCycle = 'DAILY' | 'THREE_PER_WEEK' | 'WEEKLY' | 'PER_WEEK';

/** 챌린지 카드 한 장 — 백엔드 MobileChallengeSummaryResponse 그대로 */
export type ChallengeSummary = {
  id: string;
  title: string;
  /** 분류 코드 (CHALLENGE_CATEGORY 마스터데이터) */
  category: string;
  categoryLabel: string;
  tagline: string | null;
  imagePath: string | null;
  /** 카드용 작은 그림 — 없으면 imagePath 와 같고, 그림이 없으면 null */
  thumbnailPath: string | null;
  /** 만든 대표 카드 (디자인 · 색 · 문구) — 있으면 사진보다 먼저 네모 칸에 보여요. 서버가 아직 안 보내면 undefined */
  card?: ChallengeCard | null;
  /** 'HOT' · 'NEW' · null */
  tag: string | null;
  progress: ChallengeProgress;
  startDate: string;
  endDate: string;
  /** 시작 전이면 시작까지, 진행 중이면 끝까지 남은 날 · 끝났으면 null */
  dDay: number | null;
  participantCount: number;
  todayVerifiedCount: number;
  /** 기간 대비 지난 비율 0~100 */
  elapsedPercent: number;
  verifyCycle: ChallengeVerifyCycle;
  viewerRole: ChallengeViewerRole;
  /** 내가(정식 참여자) 오늘 이미 인증했는지 */
  verifiedToday: boolean;
  /** 내가 찜했는지 (카드의 하트 · 참여 여부와 상관없어요) */
  saved: boolean;
  /** 연 사람 — 카드 네모 칸 왼쪽 아래 프로필 (상세의 hostCode · hostName · hostAvatarPath 와 같아요 · 서버 목록 응답에 2026-12-07 더함, 그 전 서버는 undefined) */
  hostCode?: string;
  hostName?: string;
  hostAvatarPath?: string | null;
};

/** 분류 칩 하나 — 마스터데이터 code · 이름. code 를 라운지 조회 category 로 그대로 보내요 */
export type ChallengeCategory = { code: string; label: string };

export type ChallengeLounge = {
  /** 지금 핫한 챌린지 (참여자 많은 순 → 오늘 인증 많은 순 · 최대 3개, 참여 여부와 상관없어요) */
  hot: ChallengeSummary[];
  /** 진행 중 · 내가 참여 안 함 */
  running: ChallengeSummary[];
  /** 내가 참여 중 (호스트 · 정식 참여, 시작 전 포함) */
  joined: ChallengeSummary[];
  /** 곧 시작 · 내가 참여 안 함 */
  upcoming: ChallengeSummary[];
  /** 참여 중 · 진행 중 가운데 오늘 아직 인증 안 한 수 */
  todayLeftCount: number;
};

// ---- 가짜 서버 ----

const DAY_MS = 24 * 60 * 60 * 1000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** 예시 사진(require 숫자) · 올린 사진(uri) → 주소 */
const coverUri = (cover: Challenge['cover']) => (typeof cover === 'string' ? cover : cover != null ? (Asset.fromModule(cover).uri || null) : null);

/** 예시 챌린지의 대표 카드: 만든 카드(pbg)면 그 디자인 · 색 · 문구, 사진이 없으면 기본 바탕색 + 카드 문구(design null = 무늬 없는 포스터) */
function mockCard(p: Challenge): ChallengeCard | null {
  if (p.pbg) return { color: p.pbg, words: posterWords(p).split('\n'), design: p.pdes ?? null };
  if (p.cover != null) return null;
  return { color: posterBg(p), words: posterWords(p).split('\n'), design: null };
}

function mockSummary(p: Challenge): ChallengeSummary {
  const s = getChallengeState();
  const pre = isPre(p);
  const of = p.dur || p.of || 7;
  const now = Date.now();
  const start = pre ? now + 3 * DAY_MS : now - p.day * DAY_MS;
  return {
    id: p.id,
    title: p.name,
    category: (p.cat ?? 'study').toUpperCase(),
    categoryLabel: chCat(p.cat).label,
    tagline: p.guide ?? null,
    imagePath: coverUri(p.cover),
    thumbnailPath: coverUri(p.cover),
    card: mockCard(p),
    tag: null,
    progress: pre ? 'UPCOMING' : 'ONGOING',
    startDate: ymd(start),
    endDate: ymd(start + (of - 1) * DAY_MS),
    dDay: pre ? 3 : Math.max(0, of - p.day - 1),
    participantCount: p.members + (s.joinedNew[p.id] ? 1 : 0),
    todayVerifiedCount: pre ? 0 : Math.round(p.members * 0.4) + (s.checked[p.id] ? 1 : 0),
    elapsedPercent: pre ? 0 : Math.round(((p.day + 1) * 100) / of),
    verifyCycle: 'DAILY',
    viewerRole: p.mine ? 'HOST' : isJoined(p, s) ? 'MEMBER' : 'NONE',
    verifiedToday: !pre && !!s.checked[p.id],
    saved: !!s.saved[p.id],
    hostCode: p.who,
    hostName: p.who,
    hostAvatarPath: null,
  };
}

function mockLounge(category: string | null): ChallengeLounge {
  const all = CHALLENGES.filter((p) => p.cat && (!category || p.cat.toUpperCase() === category)).map(mockSummary);
  const joinedRole = (c: ChallengeSummary) => c.viewerRole === 'HOST' || c.viewerRole === 'MEMBER';
  const joined = all.filter(joinedRole);
  return {
    hot: [...all].sort((a, b) => b.participantCount - a.participantCount || b.todayVerifiedCount - a.todayVerifiedCount).slice(0, 3),
    running: all.filter((c) => c.progress === 'ONGOING' && !joinedRole(c)),
    joined,
    upcoming: all.filter((c) => c.progress === 'UPCOMING' && !joinedRole(c)),
    todayLeftCount: joined.filter((c) => c.progress === 'ONGOING' && !c.verifiedToday).length,
  };
}

/** 가짜 분류: 예시 챌린지에 나오는 분류를 나온 순서대로 */
function mockCategories(): ChallengeCategory[] {
  const seen = new Map<string, string>();
  CHALLENGES.forEach((p) => p.cat && seen.set(p.cat.toUpperCase(), chCat(p.cat).label));
  return [...seen].map(([code, label]) => ({ code, label }));
}

/** GET /challenges/categories — 분류 칩 (콘솔 정렬 순서) */
export function fetchChallengeCategories({ signal }: Opts = {}): Promise<ChallengeCategory[]> {
  if (apiConfig.useMock) return mock('challengeCategories', mockCategories);
  return http.get('/challenges/categories', { signal });
}

/** GET /challenges/lounge?category= — category 가 null 이면 전 분류 */
export function fetchChallengeLounge(category: string | null, { signal }: Opts = {}): Promise<ChallengeLounge> {
  if (apiConfig.useMock) return mock('challengeLounge', () => mockLounge(category));
  return http.get('/challenges/lounge', { query: category ? { category } : undefined, signal });
}

/** 참여 뒤 내 관계 — 서버는 챌린지 상세(MobileChallengeDetailResponse)를 주는데, 화면은 viewerRole 만 써요 */
export type ChallengeJoinResult = { viewerRole: ChallengeViewerRole };

/** POST /challenges/{id}/members — 바로 MEMBER. 이미 참여 · 내보내짐 · 정원 초과 · 끝난 챌린지는 409 */
export function joinChallenge(id: string): Promise<ChallengeJoinResult> {
  if (apiConfig.useMock)
    return mock('challengeJoin', (): ChallengeJoinResult => {
      const p = findChallenge(getChallengeState(), id);
      if (p && !isJoined(p, getChallengeState())) toggleJoin(p);
      return { viewerRole: 'MEMBER' };
    });
  return http.post<ChallengeJoinResult>(`/challenges/${encodeURIComponent(id)}/members`);
}

/** PUT /challenges/{id}/save (찜) · DELETE (찜 취소) — 둘 다 여러 번 보내도 같아요 */
export function setChallengeSaved(id: string, on: boolean): Promise<void> {
  if (apiConfig.useMock)
    return mock('challengeSave', () => {
      if (!!getChallengeState().saved[id] !== on) toggleSaved(id);
    });
  const path = `/challenges/${encodeURIComponent(id)}/save`;
  return on ? http.put<void>(path) : http.delete<void>(path);
}

// ---- 상세 화면 ----

/** 백엔드 ChallengeVerifyMethod 그대로 — TEXT_ONLY 가 아니면 사진이 1장 이상 있어야 해요 */
export type ChallengeVerifyMethod = 'PHOTO_AND_TEXT' | 'PHOTO_ONLY' | 'TEXT_ONLY';

/** 정식 참여자의 내 진행 (참여 전이면 null) */
export type ChallengeMyProgress = {
  verifiedDays: number;
  totalDays: number;
  /** 연속 인증 일수 */
  streak: number;
  /** 오늘이 몇째 날인지 (시작 전 0) */
  dayNumber: number;
  verifiedToday: boolean;
};

/** 챌린지 정보 — 백엔드 MobileChallengeDetailResponse 그대로 */
export type ChallengeDetail = {
  id: string;
  title: string;
  category: string;
  categoryLabel: string;
  tagline: string | null;
  description: string | null;
  imagePath: string | null;
  thumbnailPath: string | null;
  startDate: string;
  endDate: string;
  totalDays: number;
  /** 완주에 필요한 인증 수 — 매일이면 총 일수, 주 N회면 7일마다 N번 + 남은 날은 그 날 수까지 (진행 카드 '내 인증 n/goal') */
  verifyGoal: number;
  dDay: number | null;
  progress: ChallengeProgress;
  verifyCycle: ChallengeVerifyCycle;
  verifyMethod: ChallengeVerifyMethod;
  participantCount: number;
  maxParticipants: number | null;
  todayVerifiedCount: number;
  commentsAllowed: boolean;
  targetAudience: string | null;
  participationCondition: string | null;
  guideText: string | null;
  /** 개설 상태 — ACTIVE 만 모두에게 보여요(그 밖은 호스트만) */
  status: string;
  hostCode: string;
  hostName: string;
  hostAvatarPath: string | null;
  viewerRole: ChallengeViewerRole;
  myProgress: ChallengeMyProgress | null;
  rejectionReason: string | null;
  statusReason: string | null;
  viewerCode: string;
  saved: boolean;
};

/** 인증 글 하나 — 백엔드 MobileChallengeVerificationPostResponse 그대로 */
export type ChallengeVerificationPost = {
  id: number;
  /** 몇째 날 인증인지 */
  day: number;
  content: string;
  imagePaths: string[];
  thumbnailPaths: string[];
  authorCode: string;
  authorName: string;
  authorAvatarPath: string | null;
  likeCount: number;
  viewerLiked: boolean;
  commentCount: number;
  viewerCanManage: boolean;
  /** ISO 시각 */
  createdAt: string;
};

/** 만든 카드 (백엔드 EventCardResponse · 요청도 같은 모양) — 색 '#RRGGBB' · 줄마다 글자(1~3줄) · 무늬 이름 */
export type ChallengeCard = { color: string; words: string[]; design: string | null };

/**
 * 상세 화면 첫머리 (BFF) — 챌린지 정보 + 홈 탭 최근 인증 2개 + 주당 인증 횟수(PER_WEEK 일 때만, 아니면 null) + 만든 카드(없으면 null)
 */
export type ChallengeDetailScreen = {
  challenge: ChallengeDetail;
  recentVerifications: ChallengeVerificationPost[];
  verifyTimesPerWeek: number | null;
  card: ChallengeCard | null;
};

/** 순위 한 줄 */
export type ChallengeRankEntry = {
  /** 1부터 (같은 일수여도 순서대로 다른 번호) */
  rank: number;
  memberCode: string;
  memberName: string;
  avatarPath: string | null;
  verifiedDays: number;
  host: boolean;
  me: boolean;
};

/** 순위 탭 — 인증 일수 많은 순 · 같으면 그 수에 먼저 닿은 순. top = 앞쪽 10명, me = 내가 정식 참여자면 내 줄 */
export type ChallengeRanking = { memberCount: number; top: ChallengeRankEntry[]; me: ChallengeRankEntry | null };

/** 인증 탭 한 쪽 크기 — 이보다 짧게 오면 마지막 쪽 */
export const CHALLENGE_FEED_PAGE_SIZE = 20;

// 가짜 서버: 예시 챌린지 · 예시 인증 · 예시 순위로 같은 모양

function mockDetail(p: Challenge): ChallengeDetail {
  const s = getChallengeState();
  const c = mockSummary(p);
  const pre = c.progress === 'UPCOMING';
  const member = c.viewerRole === 'HOST' || c.viewerRole === 'MEMBER';
  const total = p.dur || p.of || 7;
  const done = pre ? 0 : dayOf(p, s);
  return {
    id: c.id,
    title: c.title,
    category: c.category,
    categoryLabel: c.categoryLabel,
    tagline: null,
    description: p.guide ?? null,
    imagePath: c.imagePath,
    thumbnailPath: c.thumbnailPath,
    startDate: c.startDate,
    endDate: c.endDate,
    totalDays: total,
    verifyGoal: total,
    dDay: c.dDay,
    progress: c.progress,
    verifyCycle: c.verifyCycle,
    verifyMethod: p.way === 'photo' ? 'PHOTO_AND_TEXT' : 'TEXT_ONLY',
    participantCount: c.participantCount,
    maxParticipants: null,
    todayVerifiedCount: c.todayVerifiedCount,
    commentsAllowed: true,
    targetAudience: null,
    participationCondition: null,
    guideText: null,
    status: 'ACTIVE',
    hostCode: p.host,
    hostName: p.host,
    hostAvatarPath: null,
    viewerRole: c.viewerRole,
    myProgress: member ? { verifiedDays: done, totalDays: total, streak: done, dayNumber: pre ? 0 : p.day + 1, verifiedToday: c.verifiedToday } : null,
    rejectionReason: null,
    statusReason: null,
    viewerCode: getMe().name,
    saved: c.saved,
  };
}

const MOCK_AGO_MIN = [10, 32, 60, 120, 300];

function mockPosts(p: Challenge): ChallengeVerificationPost[] {
  const s = getChallengeState();
  const now = Date.now();
  return feedOf(p, s).map((q, i) => ({
    id: i + 1,
    day: Math.max(1, p.day + 1),
    content: q.x,
    imagePaths: (q.photos ?? []).map((ph) => ph.uri),
    thumbnailPaths: (q.photos ?? []).map((ph) => ph.uri),
    authorCode: q.n,
    authorName: q.n,
    authorAvatarPath: null,
    likeCount: checkinLikes(q, s),
    viewerLiked: !!s.liked[q.key],
    commentCount: checkinReplies(q, s).length,
    viewerCanManage: !!q.me,
    createdAt: new Date(now - (q.me ? 0 : (MOCK_AGO_MIN[i] ?? 600)) * 60_000).toISOString(),
  }));
}

function mockRanking(p: Challenge): ChallengeRanking {
  const s = getChallengeState();
  const rows = rankingOf(p, s).map(
    (r, i): ChallengeRankEntry => ({ rank: i + 1, memberCode: r.n, memberName: r.n, avatarPath: null, verifiedDays: r.d, host: r.n === p.host, me: !!r.me }),
  );
  return { memberCount: rows.length, top: rows.slice(0, 10), me: rows.find((r) => r.me) ?? null };
}

/** 가짜 서버에서 예시 챌린지를 찾아요 — 없으면 서버처럼 404 */
function mockFind(id: string): Challenge {
  const p = findChallenge(getChallengeState(), id);
  if (!p) throw new ApiError({ kind: 'client', status: 404, code: 'not_found', message: '챌린지를 찾을 수 없어요' });
  return p;
}

const challengePath = (id: string) => `/challenges/${encodeURIComponent(id)}`;

/** GET /challenges/{id} — 상세 화면 첫머리. 비활성(승인 대기 · 반려 · 중지 · 종료)은 호스트만, 아니면 404 */
export function fetchChallengeDetail(id: string, { signal }: Opts = {}): Promise<ChallengeDetailScreen> {
  if (apiConfig.useMock)
    return mock('challengeDetail', (): ChallengeDetailScreen => {
      const p = mockFind(id);
      return { challenge: mockDetail(p), recentVerifications: mockPosts(p).slice(0, 2), verifyTimesPerWeek: null, card: mockCard(p) };
    });
  return http.get(challengePath(id), { signal });
}

/** GET /challenges/{id}/verifications?page=&size= — 인증 탭, 최신순 · page 는 1부터 */
export function fetchChallengeVerifications(id: string, page: number, { signal }: Opts = {}): Promise<ChallengeVerificationPost[]> {
  if (apiConfig.useMock)
    return mock('challengeVerifications', () => mockPosts(mockFind(id)).slice((page - 1) * CHALLENGE_FEED_PAGE_SIZE, page * CHALLENGE_FEED_PAGE_SIZE));
  return http.get(`${challengePath(id)}/verifications`, { query: { page, size: CHALLENGE_FEED_PAGE_SIZE }, signal });
}

/** GET /challenges/{id}/ranking — 순위 탭 */
export function fetchChallengeRanking(id: string, { signal }: Opts = {}): Promise<ChallengeRanking> {
  if (apiConfig.useMock) return mock('challengeRanking', () => mockRanking(mockFind(id)));
  return http.get(`${challengePath(id)}/ranking`, { signal });
}

// ---- 인증 좋아요 · 댓글 ----

const verificationPath = (id: string, postId: number) => `${challengePath(id)}/verifications/${postId}`;
/** 댓글 창에서 한 번에 받는 최상위 댓글 수 (답글은 인라인) */
const CHALLENGE_COMMENT_PAGE = 50;

/** 가짜 서버: 인증 글 번호(피드 순서 + 1) → 예시 인증 */
function mockCheckin(id: string, postId: number) {
  const p = mockFind(id);
  const q = feedOf(p, getChallengeState())[postId - 1];
  if (!q) throw new ApiError({ kind: 'client', status: 404, code: 'not_found', message: '인증을 찾을 수 없어요' });
  return { p, q };
}

function mockComment(e: ChEntry, parentId: string | null): CommunityComment {
  return {
    id: e.id,
    authorCode: e.n,
    authorNickname: e.n,
    authorAvatarPath: null,
    content: e.x,
    parentId,
    likeCount: e.lk,
    viewerLiked: false,
    isMine: !!e.me,
    isDeleted: false,
    isDeletedByAdmin: false,
    isHidden: false,
    hiddenReason: null,
    isAuthor: false,
    createdAt: new Date().toISOString(),
    editedAt: null,
  };
}

/** POST · DELETE /challenges/{id}/verifications/{postId}/likes — 인증 좋아요 켜기 · 끄기(멱등). 바뀐 인증 글을 돌려줘요 */
export function setChallengeVerificationLiked(id: string, postId: number, on: boolean): Promise<ChallengeVerificationPost> {
  if (apiConfig.useMock)
    return mock('challengeVerificationLike', () => {
      const { p, q } = mockCheckin(id, postId);
      if (!!getChallengeState().liked[q.key] !== on) toggleLiked(q.key);
      return mockPosts(p)[postId - 1];
    });
  const path = `${verificationPath(id, postId)}/likes`;
  return on ? http.post(path) : http.delete(path);
}

/** GET /challenges/{id}/verifications/{postId}/comments — 최상위 최신순 + 답글 (공용 댓글 모양) */
export function fetchChallengeVerificationComments(id: string, postId: number, { signal }: Opts = {}): Promise<CommunityCommentList> {
  if (apiConfig.useMock)
    return mock('challengeVerificationComments', () => {
      const { q } = mockCheckin(id, postId);
      const list = checkinReplies(q, getChallengeState());
      return { rows: list.map((e) => ({ comment: mockComment(e, null), replies: [] })), totalCount: list.length, commentCount: list.length };
    });
  return http.get(`${verificationPath(id, postId)}/comments`, { signal, query: { page: 1, size: CHALLENGE_COMMENT_PAGE } });
}

/** POST /challenges/{id}/verifications/{postId}/comments — 정식 참여자만(403) · 댓글을 허용하는 챌린지에서만. parentId 를 주면 답글 */
export function addChallengeVerificationComment(id: string, postId: number, content: string, parentId: string | null = null): Promise<CommunityComment> {
  if (apiConfig.useMock)
    return mock('challengeVerificationAddComment', () => {
      const { q } = mockCheckin(id, postId);
      addCheckinReply(q, content);
      const list = checkinReplies(q, getChallengeState());
      return mockComment(list[list.length - 1], null);
    });
  return http.post(`${verificationPath(id, postId)}/comments`, { content, parentId: parentId == null ? null : Number(parentId) });
}

/** PUT /challenges/{id}/verifications/{postId}/comments/{commentId} — 내 댓글 고치기 */
export function editChallengeVerificationComment(id: string, postId: number, commentId: string, content: string): Promise<CommunityComment> {
  if (apiConfig.useMock) return mock('challengeVerificationEditComment', () => ({ ...mockComment({ id: commentId, n: getMe().name, c: '', x: content, t: '방금', lk: 0, me: true }, null) }));
  return http.put(`${verificationPath(id, postId)}/comments/${encodeURIComponent(commentId)}`, { content });
}

/** DELETE /challenges/{id}/verifications/{postId}/comments/{commentId} — 내 댓글 지우기 */
export function deleteChallengeVerificationComment(id: string, postId: number, commentId: string): Promise<void> {
  if (apiConfig.useMock) return mock('challengeVerificationDeleteComment', () => undefined);
  return http.delete(`${verificationPath(id, postId)}/comments/${encodeURIComponent(commentId)}`);
}

/** POST /challenges/{id}/verifications/{postId}/comments/{commentId}/like — 댓글 하트 켜고 끄기 */
export function toggleChallengeVerificationCommentLike(id: string, postId: number, commentId: string): Promise<CommunityComment> {
  if (apiConfig.useMock) return mock('challengeVerificationCommentLike', () => ({ ...mockComment({ id: commentId, n: '', c: '', x: '', t: '', lk: 1 }, null), viewerLiked: true }));
  return http.post(`${verificationPath(id, postId)}/comments/${encodeURIComponent(commentId)}/like`);
}

// ---- 오늘 인증 올리기 ----

/** 인증 한 번에 올릴 수 있는 사진 수 (서버 MobileChallengeVerificationCreateRequest 와 같게 1장) */
export const CHALLENGE_VERIFY_MAX_PHOTOS = 1;
/** 인증 글 최대 길이 (서버 500자) */
export const CHALLENGE_VERIFY_MAX_LEN = 500;

/**
 * POST /uploads/images/{purpose} — 고른 사진(기기 uri) 한 장을 올리고 서버 path 를 돌려줘요(주소는 서버가 준 그대로 써요).
 * 폰은 { uri, name, type } 를 그대로 FormData 에 넣고, 웹은 uri(blob:) 를 Blob 으로 읽어 넣어요.
 */
async function uploadImage(purpose: 'challenge-verification-photo' | 'challenge-cover', uri: string): Promise<string> {
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, `photo.${blob.type === 'image/png' ? 'png' : 'jpg'}`);
  } else {
    const png = uri.toLowerCase().endsWith('.png');
    // RN FormData 는 파일을 { uri, name, type } 로 받아요 (DOM 타입에는 없는 모양이라 넓혀 넣어요)
    form.append('file', { uri, name: png ? 'photo.png' : 'photo.jpg', type: png ? 'image/png' : 'image/jpeg' } as unknown as Blob);
  }
  const res = await http.post<{ path: string }>(`/uploads/images/${purpose}`, form);
  return res.path;
}

/** 인증 사진 한 장 올리기 (POST /uploads/images/challenge-verification-photo). 가짜 서버는 uri 를 그대로 돌려줘요 */
export function uploadChallengePhoto(uri: string): Promise<string> {
  if (apiConfig.useMock) return mock('uploadChallengePhoto', () => uri);
  return uploadImage('challenge-verification-photo', uri);
}

/**
 * POST /challenges/{id}/verifications — 오늘 인증. 정식 참여자만(403) · 진행 중에만 · 하루 한 번(409) ·
 * 사진 인증 챌린지는 사진 1장 이상(400). 만든 인증 글을 돌려줘요.
 */
export function createChallengeVerification(id: string, body: { content: string | null; imagePaths: string[] }): Promise<ChallengeVerificationPost> {
  if (apiConfig.useMock)
    return mock('challengeVerify', (): ChallengeVerificationPost => {
      const p = mockFind(id);
      if (getChallengeState().checked[id]) throw new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message: '오늘은 이미 인증했어요' });
      addCheckin(p, { x: body.content || '오늘 인증!', photos: body.imagePaths.map((uri) => ({ uri, ratio: 1 })) });
      return mockPosts(p)[0];
    });
  return http.post(`${challengePath(id)}/verifications`, body);
}

// ---- 챌린지 열기 (개설 신청) ----

/**
 * 챌린지 열기 요청 — 백엔드 ChallengeV2CreateRequest 그대로.
 * category: GET /challenges/categories 의 code · verifyTimesPerWeek: null 이면 매일, 1~6 이면 주 N회(요일은 안 정해요) · imagePath 나 card 중 하나는 꼭
 */
export type ChallengeCreateBody = {
  title: string;
  category: string;
  /** 챌린지 소개 (서버 200자) */
  description: string;
  imagePath: string | null;
  /** 'YYYY-MM-DD' */
  startDate: string;
  endDate: string;
  verifyTimesPerWeek: number | null;
  verifyMethod: ChallengeVerifyMethod;
  card: ChallengeCard | null;
};

/** 개설 신청 결과 — 신청 직후는 늘 PENDING (만든 사람 지점의 매니저 승인 대기) */
export type ChallengeApplication = { id: string; status: string };

/** 챌린지 이름 · 소개 최대 길이 (서버 30자 · 200자) */
export const CHALLENGE_TITLE_MAX = 30;
export const CHALLENGE_DESCRIPTION_MAX = 200;

/** 대표 사진 한 장 올리기 (POST /uploads/images/challenge-cover). 가짜 서버는 uri 를 그대로 돌려줘요 */
export function uploadChallengeCover(uri: string): Promise<string> {
  if (apiConfig.useMock) return mock('uploadChallengeCover', () => uri);
  return uploadImage('challenge-cover', uri);
}

const DAY_MS_LOCAL = (iso: string) => new Date(iso + 'T00:00').getTime();

/** 가짜 서버: 기기 예시 store(createDaily)에 넣어요 — 예시 분류(소문자 key)가 아니면 '자유' */
function mockCreate(body: ChallengeCreateBody): ChallengeApplication {
  const key = body.category.toLowerCase();
  const cat: DailyCatKey = (['habit', 'health', 'move', 'morning', 'free'] as const).find((k) => k === key) ?? 'free';
  const D = Math.round((DAY_MS_LOCAL(body.endDate) - DAY_MS_LOCAL(body.startDate)) / DAY_MS) + 1;
  const made = createDaily({
    cat,
    name: body.title,
    way: body.verifyMethod === 'TEXT_ONLY' ? 'cmt' : 'photo',
    guide: body.description,
    pw: body.card?.words ?? [],
    pbg: body.card?.color,
    pdes: knownDesign(body.card?.design),
    plan: planOf(body.startDate, D, body.verifyTimesPerWeek != null, body.verifyTimesPerWeek ?? 7),
    cover: body.imagePath ?? undefined,
  });
  return { id: made.id, status: 'PENDING' };
}

/** POST /challenges — 챌린지 열기(개설 신청). 없는 분류는 404, 지난 시작일 · 사진도 카드도 없음 · 카드 형식 오류는 400 */
export function createChallenge(body: ChallengeCreateBody): Promise<ChallengeApplication> {
  if (apiConfig.useMock) return mock('challengeCreate', () => mockCreate(body));
  return http.post<ChallengeApplication>('/challenges', body);
}
