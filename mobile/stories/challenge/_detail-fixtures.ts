/**
 * 챌린지 상세 스토리용 서버 응답 (api/challenges ChallengeDetailScreen · ChallengeVerificationPost · ChallengeRanking 모양 그대로).
 * `parameters.queries` 로 캐시를 미리 채워서 역할(호스트 · 미참여 · 참여 중 · 승인 대기 …)마다 같은 화면이 나와요.
 */
import type { ChallengeDetail, ChallengeRankEntry, ChallengeRanking, ChallengeVerificationPost } from '@/api/challenges';
import { queryKeys } from '@/api/queries';

const DAY_MS = 24 * 60 * 60 * 1000;
const ymd = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY_MS).toISOString().slice(0, 10);
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

export const DETAIL_ID = 'sb-detail';
const ME = 'ME001';

/** 진행 중 · 30일 중 12일째 · 미참여 (필요한 값만 덮어써요) */
export function detail(c: Partial<ChallengeDetail> = {}): ChallengeDetail {
  return {
    id: DETAIL_ID,
    title: '30일 영어 일기 3줄',
    category: 'LANGUAGE',
    categoryLabel: '어학',
    tagline: '하루 세 줄이면 충분해요',
    description: '• 오늘 있었던 일을 영어 세 줄로 적어요\n• 틀려도 괜찮아요 — 매일 쓰는 게 목표예요\n• 서로의 일기에 응원을 남겨 주세요',
    imagePath: null,
    thumbnailPath: null,
    startDate: ymd(-11),
    endDate: ymd(18),
    totalDays: 30,
    verifyGoal: 30,
    dDay: 18,
    progress: 'ONGOING',
    verifyCycle: 'DAILY',
    verifyMethod: 'TEXT_ONLY',
    joinMode: 'OPEN',
    participantCount: 24,
    maxParticipants: 50,
    todayVerifiedCount: 9,
    commentsAllowed: true,
    targetAudience: null,
    participationCondition: null,
    guideText: null,
    status: 'ACTIVE',
    hostCode: 'HOST01',
    hostName: 'Tammy',
    hostAvatarPath: null,
    viewerRole: 'NONE',
    myProgress: null,
    rejectionReason: null,
    statusReason: null,
    viewerCode: ME,
    saved: false,
    ...c,
  };
}

/** 정식 참여자의 내 진행 (12일째 · 9일 인증) */
export const progress = (verifiedToday = false) => ({ verifiedDays: verifiedToday ? 10 : 9, totalDays: 30, streak: verifiedToday ? 4 : 3, dayNumber: 12, verifiedToday });

/** 시작 전 (3일 뒤 · 14일) */
export const upcoming = (c: Partial<ChallengeDetail> = {}) =>
  detail({ progress: 'UPCOMING', startDate: ymd(3), endDate: ymd(16), totalDays: 14, verifyGoal: 14, dDay: 3, participantCount: 6, todayVerifiedCount: 0, ...c });

const POSTS: [string, string, string, number, number][] = [
  ['Leo', 'LEO01', 'Today I tried a new cafe near the office. The latte was amazing!', 12, 3],
  ['민준', 'MJ001', 'I finally finished the book I started last month. So proud of myself.', 8, 1],
  ['Sora', 'SORA1', 'Rainy day. I stayed home and watched an English movie without subtitles.', 5, 0],
  ['Jin', 'JIN01', 'My commute was long, but I listened to a podcast and learned three new words.', 3, 2],
];

/** 인증 글 n개 (최신순) — mine 이면 맨 앞이 내 글 */
export function posts(n = 4, mine = false): ChallengeVerificationPost[] {
  const list = POSTS.slice(0, n).map(([name, code, content, likes, comments], i) => ({
    id: 100 - i,
    day: 12,
    content,
    imagePaths: [],
    thumbnailPaths: [],
    authorCode: code,
    authorName: name,
    authorAvatarPath: null,
    likeCount: likes,
    viewerLiked: i === 0,
    commentCount: comments,
    viewerCanManage: false,
    createdAt: ago([10, 32, 80, 200][i] ?? 300),
  }));
  if (!mine) return list;
  return [{ ...list[0], id: 200, authorCode: ME, authorName: '나', content: 'I wrote my diary on the subway this morning.', viewerCanManage: true, createdAt: ago(2) }, ...list.slice(0, n - 1)];
}

const NAMES = ['Leo', '민준', 'Sora', 'Jin', 'Ari', 'Noah', 'Yuna', 'Ben', 'Hana', 'Eli', 'Mia', 'Dan'];

/** 순위 — 정식 참여자 count 명, meRank 가 있으면 그 자리가 나 (top 10 밖이면 me 만 따로) */
export function ranking(count = 12, meRank: number | null = null): ChallengeRanking {
  const rows: ChallengeRankEntry[] = Array.from({ length: count }, (_, i) => ({
    rank: i + 1,
    memberCode: i + 1 === meRank ? ME : `M${i}`,
    memberName: i + 1 === meRank ? '나' : (NAMES[i] ?? `멤버${i + 1}`),
    avatarPath: null,
    verifiedDays: Math.max(0, 12 - i),
    host: i === 1,
    me: i + 1 === meRank,
  }));
  return { memberCount: count, top: rows.slice(0, 10), me: rows.find((r) => r.me) ?? null };
}

/** `parameters.queries` — 상세 BFF + (열면 받을) 인증 피드 · 순위 */
export function seed(c: ChallengeDetail, o: { recent?: ChallengeVerificationPost[]; feed?: ChallengeVerificationPost[]; rank?: ChallengeRanking } = {}): [readonly unknown[], unknown][] {
  const recent = o.recent ?? (c.progress === 'UPCOMING' ? [] : posts(2));
  const feed = o.feed ?? (c.progress === 'UPCOMING' ? [] : posts(4));
  return [
    [queryKeys.challengeDetail(c.id), { challenge: c, recentVerifications: recent }],
    [queryKeys.challengeVerifications(c.id), { pages: [feed], pageParams: [1] }],
    [queryKeys.challengeRanking(c.id), o.rank ?? (c.progress === 'UPCOMING' ? { memberCount: 0, top: [], me: null } : ranking())],
  ];
}
