/**
 * 화면이 쓰는 서버 데이터 목록 (TanStack Query). 키는 여기 한 곳에서만 만들어요.
 * 화면: const { data, isPending, isError, refetch } = useQuery(noticesQuery());
 * 바꾼 뒤 다시 받기: queryClient.invalidateQueries({ queryKey: queryKeys.me })
 */
import { queryOptions } from '@tanstack/react-query';

import { toSituationMaps, type MapRow } from '@/data/maps';

import { fetchAiTalkQuota, type AiTalkBook } from './ai-talk';
import { fetchSignupOptions } from './auth';
import type { PageParams } from './client';
import { fetchLearnProgress } from './learn-progress';
import { fetchBasicLesson, fetchBookShelf, fetchJaLesson, fetchPatternLesson, fetchSceneContent, fetchSituationMaps, fetchUnit34, lessonContentId } from './learn';
import { fetchStudyMap } from './study-map';
import { fetchLaunchPopups,fetchLoungeHighlights, fetchNotice, fetchNotices, fetchTodayCourses, fetchUnreadNotificationCount } from './home';
import { fetchMyAvatar } from './avatar';
import { fetchMyBadges } from './badges';
import { fetchMe } from './me';
import { fetchNotification, type NotificationCategory } from './notifications';
import { fetchMyLinkRequests } from './branch-link';
import { fetchBranchSummary } from './branch-summary';
import { fetchMyPopups } from './my-popups';
import { fetchClassProgress } from './class-progress';
import { fetchChallengeCategories, fetchChallengeDetail, fetchChallengeLounge, fetchChallengeRanking } from './challenges';
import { fetchMyExpressions, fetchMyMeets, fetchSavedChallenges, type MyMeetBox } from './my-activity';
import { fetchMemberProfile } from './member-profile';
import { fetchMyPage } from './my-page';
import { fetchMyPoints } from './points';
import { fetchMyRewards } from './rewards';
import { fetchMySparks, fetchSparkHistory } from './sparks';
import { fetchBranchRanking, fetchMemberRanking, type RankingPeriod } from './ranking';
import { fetchProsNote, type ProsNoteBox } from './pros-notes';
import { fetchBranchGuides } from './branch-guide';
import { fetchFaq, fetchMyInquiries, type InquiryKind } from './support';
import { fetchReportReasons } from './reports';
import { fetchEventCategories, fetchMyEventProposals } from './event-proposals';
import { fetchEvent, fetchEventMembers, fetchEvents, fetchPastEvents, type EventListParams } from './events';
import { fetchClubDetail, fetchHangoutDetail, fetchHangoutJoinRequests, fetchMeetLounge, fetchMyHangoutJoinRequests, type MeetLoungeParams } from './meet-lounge';
import { fetchLoungeUnreadCounts, type LoungeUnreadCounts, type LoungeUnreadSince } from './lounge';
import { fetchMyTrialApplications } from './trial-applications';
import { fetchNotificationSettings } from './notification-settings';
import { fetchPreferences } from './preferences';
import { fetchAssetCatalog, fetchBranchOptions, fetchBranchPublicGuide, fetchOnboardingInfo, fetchTrialSlots } from './onboarding';

export const queryKeys = {
  me: ['me'] as const,
  /** GET /me/progress — 진도 동기화(use-learn-progress-sync) · 보상 장부(use-reward-ledgers) · 로그인 상태(session — /me 와 같이 미리 받기) */
  learnProgress: ['learn-progress'] as const,
  linkRequests: ['me', 'branch-link-requests'] as const,
  branchSummary: ['me', 'branch-summary'] as const,
  /** 내 반 진도 (지점 진도 관리 값 · 서버 계산) — 스터디 맵 이번 주 진도 · 전체 진도 달력 */
  classProgress: ['me', 'week-lessons'] as const,
  myPage: ['me', 'mypage'] as const,
  /** 내 스파크 잔액 · 모으는 방법 — 스파크가 움직이는 동작(구매 등) 뒤에 다시 받아요 */
  mySparks: ['me', 'sparks'] as const,
  /** 스파크 받은 기록 — 내 리워드 '스파크 모으기' (api/sparks fetchSparkHistory) */
  sparkHistory: ['me', 'sparks', 'history'] as const,
  /** 내 보상 아이템 — 내 리워드 보상 칸 · 받은 창 · 꾸미기 잠긴 칸 (api/rewards) */
  myRewards: ['me', 'rewards'] as const,
  /** 내 포인트 — 이번 주 사유별 (api/points) */
  myPoints: ['me', 'points'] as const,
  /** 내 배지 — 모두 보기 · 안 본 배지(축하 시트). badgesAll 로 둘 다 다시 받아요 */
  badgesAll: ['me', 'badges'] as const,
  myBadges: ['me', 'badges', 'list'] as const,
  /** 남의 프로필 시트 (회원 code) */
  memberProfile: (code: string) => ['members', code, 'profile'] as const,
  /** 남의 프로필 '참여 중' 동아리 · 번개 · 챌린지 (회원 code) — 팔로우하면 ['members'] 로 같이 다시 받아요 */
  memberMeets: (code: string) => ['members', code, 'meets'] as const,
  /** PALLO 랭킹 — 포인트가 바뀌면 ranking 으로 둘 다 다시 받아요 */
  ranking: ['ranking'] as const,
  memberRanking: (period: RankingPeriod) => ['ranking', 'members', period] as const,
  branchRanking: (period: RankingPeriod) => ['ranking', 'branches', period] as const,
  /** 내 캐릭터 — 저장한 모습 · 가진 것 (api/use-my-avatar 가 state/avatar 에 넣어요) */
  myAvatar: ['me', 'avatar'] as const,
  /** 내 알림 설정 (설정 › 알림 · 안전) */
  notificationSettings: ['me', 'notification-settings'] as const,
  /** 내 앱 개인 설정 ('함께 가자' 쉬기 · 효과음 · 리스닝 룸) — api/preferences */
  preferences: ['me', 'preferences'] as const,
  /** 마이 › 내 활동 목록 (내 모임 · 찜한 모임 · 찜한 챌린지 · 내 표현함) */
  myMeets: (box: MyMeetBox) => ['me', 'meets', box] as const,
  savedChallenges: ['me', 'saved-challenges'] as const,
  myExpressions: ['me', 'expressions'] as const,
  prosNote: (id: string) => ['me', 'pros-notes', id] as const,
  /** 그 노트의 내 스터디 일기 — 노트 한 장(prosNote) 키 아래라 노트를 무효화하면 같이 다시 받아요 */
  prosNoteDiary: (id: string) => ['me', 'pros-notes', id, 'diary'] as const,
  /** 내 스터디 일기 모아 보기 */
  studyDiaries: ['me', 'pros-notes', 'diaries'] as const,
  /** 오늘 내가 받게 될, 리더가 쓰는 중인 노트 ('오늘 ○○ 노트 준비 중') */
  prosNotesPreparing: ['me', 'pros-notes', 'preparing'] as const,
  /** 노트 목록 — 열람 뒤 'list' 아래를 통째로 다시 받아요 (NEW 표시) */
  prosNotesAll: ['me', 'pros-notes', 'list'] as const,
  prosNotes: (box: ProsNoteBox, courseId: string | null) => ['me', 'pros-notes', 'list', box, courseId ?? 'all'] as const,
  /** 프로스 노트 쓰기 (프로) — 'pro-note' 아래를 통째로 다시 받아요 */
  proNoteAll: ['pro-note'] as const,
  proNoteDraft: ['pro-note', 'draft'] as const,
  proNoteUnsent: ['pro-note', 'unsent'] as const,
  proNoteWrite: (id: string) => ['pro-note', 'write', id] as const,
  branchGuides: ['me', 'branch-guides'] as const,
  trialApplications: ['me', 'trial-applications'] as const,
  onboardingInfo: ['onboarding'] as const,
  /** 지점 시트 (지점 좌표까지 — 내 위치 거리 · 정렬은 앱에서) */
  branchOptions: ['branches'] as const,
  trialSlots: (branchCode: string) => ['trial-slots', branchCode] as const,
  branchPublicGuide: (branchCode: string) => ['branch-public-guide', branchCode] as const,
  assetCatalog: ['asset-catalog'] as const,
  todayCourses: ['me', 'courses', 'today'] as const,
  unreadNotifications: ['me', 'notifications', 'unread-count'] as const,
  /** 알림함 목록 — 읽음 뒤 'list' 아래(모든 탭)를 통째로 다시 받아요 */
  notificationsAll: ['me', 'notifications', 'list'] as const,
  notifications: (category: NotificationCategory | null) => ['me', 'notifications', 'list', category ?? 'all'] as const,
  /** 알림 한 건 (알림 상세) */
  notification: (id: string) => ['me', 'notifications', 'detail', id] as const,
  notices: (params: PageParams = {}) => ['notices', 'list', params] as const,
  notice: (id: string) => ['notices', 'detail', id] as const,
  loungeHighlights: ['lounge', 'highlights'] as const,
  popups: ['popups'] as const,
  /** 알림 팝업 — ['me'] 아래라 /me 를 다시 받을 때(연동 · 신청 결과 푸시 등) 같이 받아요 */
  myPopups: ['me', 'popups'] as const,
  faq: ['faq'] as const,
  /** 종류별 키(myInquiriesOf)의 앞부분 — 보내고 나면 이걸로 두 종류를 함께 다시 받아요 */
  myInquiries: ['me', 'inquiries'] as const,
  myInquiriesOf: (kind: InquiryKind) => ['me', 'inquiries', kind] as const,
  reportReasons: ['reports', 'reasons'] as const,
  /** 설정 › 신고 내역 (GET /me/reports, 쪽 단위) */
  myReports: ['me', 'reports'] as const,
  /** 설정 › 신고 내역 › 받은 경고 (GET /me/sanctions, 쪽 단위) */
  mySanctions: ['me', 'sanctions'] as const,
  eventProposals: ['me', 'event-proposals'] as const,
  eventCategories: ['event-proposals', 'categories'] as const,
  /** 이벤트 탭 — 목록 · 상세가 이 키 아래라 이걸로 다시 받으면 다 새로 받아요 */
  events: ['events'] as const,
  /** 다가오는 · 지난 목록 — 고른 지점 코드 · 분류가 키에 들어가요 */
  eventsUpcoming: (p: EventListParams) => ['events', 'upcoming', p.branchCodes.join(','), p.category ?? ''] as const,
  eventsPast: (p: EventListParams) => ['events', 'past', p.branchCodes.join(','), p.category ?? ''] as const,
  event: (id: string) => ['events', id] as const,
  eventMembers: (id: string) => ['events', id, 'members'] as const,
  /** 라운지 탭 '새 글' 배지 — 보내는 기준 시각은 키에 넣지 않아요 (탭을 바꿀 때마다 다시 받지 않게) */
  loungeUnreadCounts: ['lounge', 'unread-counts'] as const,
  /** 커뮤니티 탭 (글 · 댓글 모두 — 하트 · 스크랩 · 댓글을 단 뒤 한 번에 다시 받을 때) */
  communityAll: ['community'] as const,
  communityPosts: (topic: string | null, branchCodes: string[]) => ['community', 'posts', topic ?? 'all', branchCodes.join(',')] as const,
  /** 추천 탭 — 커뮤니티 글 캐시 아래에 둬요 (하트 · 스크랩을 누르면 두 탭 캐시를 함께 바꾸게) */
  communityRecommended: (pick: string, branchCodes: string[]) => ['community', 'posts', 'recommended', pick, branchCodes.join(',')] as const,
  communityComments: (postId: string) => ['community', 'comments', postId] as const,
  /** 좋아요 누른 사람 시트 — 하트를 누르면 다시 받아요 */
  communityLikers: (postId: string) => ['community', 'likers', postId] as const,
  /** 라운지 챌린지 탭 — 참여 · 인증 뒤 challengesAll 로 모든 분류를 다시 받아요 */
  challengesAll: ['challenges'] as const,
  /** 라운지 목록 전체(모든 분류) — 찜 하트를 캐시에서 바로 고칠 때 */
  challengeLoungeAll: ['challenges', 'lounge'] as const,
  challengeLounge: (category: string | null) => ['challenges', 'lounge', category ?? 'all'] as const,
  /** 챌린지 분류 칩 — challengesAll(['challenges']) 밖에 둬요: 참여 · 인증 뒤 목록을 다시 받을 때 안 바뀌는 분류까지 다시 받지 않게 */
  challengeCategories: ['challenge-categories'] as const,
  /** 챌린지 상세 첫머리 (BFF) */
  challengeDetail: (id: string) => ['challenges', 'detail', id] as const,
  /** 상세 › 인증 탭 (쪽 단위) */
  challengeVerifications: (id: string) => ['challenges', 'verifications', id] as const,
  /** 상세 › 순위 탭 */
  challengeRanking: (id: string) => ['challenges', 'ranking', id] as const,
  /** 인증 한 개의 댓글 창 */
  challengeVerificationComments: (id: string, postId: number) => ['challenges', 'verification-comments', id, postId] as const,
  /** 라운지 번개 · 동아리 탭 — 첫 화면(BFF) · 동아리 목록이 이 키 아래라 참여 · 닫기 뒤 이걸로 다시 받아요 */
  meetLoungeAll: ['meet-lounge'] as const,
  meetLounge: (p: MeetLoungeParams) => ['meet-lounge', 'tab', p.branchCodes.join(','), p.branchNames.join(','), p.region ?? 'all'] as const,
  clubLoungeAll: ['meet-lounge', 'clubs'] as const,
  /** 같은 카테고리 추천 동아리 (동아리 상세 홈) — 목록(쪽 단위)과 다른 모양이라 키를 따로 둬요 */
  similarClubs: (category: string) => ['meet-lounge', 'clubs', 'similar', category] as const,
  clubLounge: (p: MeetLoungeParams, category: string | null, sort: string) => ['meet-lounge', 'clubs', p.branchCodes.join(','), p.branchNames.join(','), p.region ?? 'all', category ?? 'all', sort] as const,
  /** 번개 상세 · 호스트가 보는 참여 신청 */
  hangoutDetail: (id: string) => ['hangouts', id] as const,
  hangoutJoinRequests: (id: string) => ['hangouts', id, 'join-requests'] as const,
  /** 마이 › 번개 참여 신청 관리 (내 번개들의 신청 모아 보기) */
  myHangoutJoinRequests: ['me', 'hangout-join-requests'] as const,
  /** 동아리 상세 첫머리 */
  clubDetail: (id: string) => ['clubs', id] as const,
  situationMaps: ['library', 'maps'] as const,
  bookShelf: ['library', 'books'] as const,
  /** 홈 스터디 맵 한 레벨의 과(칩) 목록 */
  studyMap: (level: number) => ['study-map', level] as const,
  lesson: (id: string) => ['lessons', id] as const,
  /** 오늘 이 과의 AI 프리토킹 횟수 (lessonId = '레벨-과') */
  aiTalkQuota: (lessonId: string, book: AiTalkBook | null) => ['ai-talks', 'quota', lessonId, book?.textbookId ?? null, book?.setNumber ?? null] as const,
  signupOptions: ['auth', 'signup-options'] as const,
  /** 장소 검색 (검색어별 · 쪽은 무한 목록 안) */
  places: (query: string) => ['places', query] as const,
};

/**
 * 교재 · 맵 · 과 · 선택지 같은 콘텐츠는 자주 안 바뀌어요: 30분 안에는 받아 둔 값을 그대로 쓰고,
 * 화면을 닫아도 1시간 동안 캐시에 남겨요 (기본은 5분 뒤 버려서 다시 열면 '불러오는 중'부터 다시 봤어요 · 2026-12-09 속도 점검).
 */
const CONTENT_STALE_MS = 30 * 60_000;
const CONTENT_GC_MS = 60 * 60_000;
/** 앱 안에 든 콘텐츠(상황 맵 · 일본어 교재 · Lv.3·4 · 장면) — 앱을 새로 깔아야만 바뀌어서 다시 받을 일이 없어요 */
const BUNDLED = { staleTime: Infinity, gcTime: Infinity } as const;
/** 콘텐츠 캐시 한 벌 (30분 그대로 · 닫아도 1시간 남김) */
const CONTENT = { staleTime: CONTENT_STALE_MS, gcTime: CONTENT_GC_MS } as const;
/**
 * 가끔만 바뀌는 값 (10분 안에는 받아 둔 값) — 내 설정(이 기기에서 바꾸면 캐시를 바로 고쳐요 · 다른 기기에서 바꾼 건 10분 안에) ·
 * 운영 팝업 · 만들기 화면의 지점 · 분류 목록. 앱으로 돌아올 때마다 다시 받지 않게
 */
export const SLOW_CHANGING_STALE_MS = 10 * 60_000;
const SETTINGS_STALE_MS = SLOW_CHANGING_STALE_MS;

/** /auth/signup/options — 가입 화면 연령대 (자주 안 바뀌어요) */
export const signupOptionsQuery = () =>
  queryOptions({ queryKey: queryKeys.signupOptions, queryFn: ({ signal }) => fetchSignupOptions({ signal }), ...CONTENT });

/** 3 /me — 앱 맨 바깥(session)이 들고 있어서 탭 순서(tab-queries)를 안 타요: 앱으로 돌아올 때마다 다시 받지 않게 2분 */
export const meQuery = () => queryOptions({ queryKey: queryKeys.me, queryFn: ({ signal }) => fetchMe({ signal }), staleTime: 2 * 60_000 });

/** GET /me/branch-link-requests — 내 지점 연동 요청 이력 전체 (최신 순) */
export const linkRequestsQuery = () => queryOptions({ queryKey: queryKeys.linkRequests, queryFn: ({ signal }) => fetchMyLinkRequests({ signal }) });

/** GET /me/branch-summary — 연동 대기 · 확인 안 한 반려 · 다가오는 체험 (홈 · 마이 · 잠김 칸이 나눠 써요) */
export const branchSummaryQuery = () => queryOptions({ queryKey: queryKeys.branchSummary, queryFn: ({ signal }) => fetchBranchSummary({ signal }) });

/** GET /me/week-lessons — 내 반 진도 (api/class-progress.ts · 화면은 api/use-class-progress) */
export const classProgressQuery = () => queryOptions({ queryKey: queryKeys.classProgress, queryFn: ({ signal }) => fetchClassProgress({ signal }) });

/** GET /me/mypage — 마이 탭 숫자 · 랭킹 요약 · 배지 · 내 활동 개수 (api/my-page.ts) */
export const myPageQuery = () => queryOptions({ queryKey: queryKeys.myPage, queryFn: ({ signal }) => fetchMyPage({ signal }) });
/** GET /me/sparks — 스파크 잔액 · 모으는 방법 (api/sparks.ts) */
export const mySparksQuery = () => queryOptions({ queryKey: queryKeys.mySparks, queryFn: ({ signal }) => fetchMySparks({ signal }) });
/** GET /me/sparks/history — 스파크 받은 기록 (api/sparks.ts) */
export const sparkHistoryQuery = () => queryOptions({ queryKey: queryKeys.sparkHistory, queryFn: ({ signal }) => fetchSparkHistory({ signal }) });
/** GET /me/points — 이번 주 · 이번 달 포인트 · 이번 주 사유마다 (api/points.ts) */
export const myPointsQuery = () => queryOptions({ queryKey: queryKeys.myPoints, queryFn: ({ signal }) => fetchMyPoints({ signal }) });
/** GET /me/rewards — 내 보상 아이템 (실서버만 · api/rewards.ts) */
export const myRewardsQuery = () => queryOptions({ queryKey: queryKeys.myRewards, queryFn: ({ signal }) => fetchMyRewards({ signal }) });
/** GET /me/badges — 배지 모두 보기 (api/badges.ts) */
export const myBadgesQuery = () => queryOptions({ queryKey: queryKeys.myBadges, queryFn: ({ signal }) => fetchMyBadges({ signal }) });
/** PALLO 랭킹 — 내 포인트가 바뀌면 server-rewards 가 ranking 을 다시 받게 해요. 남의 순위 변화는 5분 안에 */
const RANKING_LIST_STALE_MS = 5 * 60_000;
/** GET /ranking/members — 개인 랭킹 (api/ranking.ts) */
export const memberRankingQuery = (period: RankingPeriod) =>
  queryOptions({ queryKey: queryKeys.memberRanking(period), queryFn: ({ signal }) => fetchMemberRanking(period, { signal }), staleTime: RANKING_LIST_STALE_MS });
/** GET /ranking/branches — 지점 대항전 (api/ranking.ts) */
export const branchRankingQuery = (period: RankingPeriod) =>
  queryOptions({ queryKey: queryKeys.branchRanking(period), queryFn: ({ signal }) => fetchBranchRanking(period, { signal }), staleTime: RANKING_LIST_STALE_MS });
/** GET /members/{code}/profile — 남의 프로필 시트 한 장 (api/member-profile.ts) */
export const memberProfileQuery = (code: string) => queryOptions({ queryKey: queryKeys.memberProfile(code), queryFn: ({ signal }) => fetchMemberProfile(code, { signal }) });
/** 34 GET /me/avatar — 내 캐릭터 (api/use-my-avatar) */
export const myAvatarQuery = () => queryOptions({ queryKey: queryKeys.myAvatar, queryFn: ({ signal }) => fetchMyAvatar({ signal }), staleTime: SETTINGS_STALE_MS });
/**
 * GET /me/notification-settings — 앱 맨 바깥 동기화는 10분 동안 받아 둔 값을 써요 (앱으로 돌아올 때마다 다시 받지 않게).
 * 설정 화면은 열 때마다 새로 받아요 (다른 기기에서 바꿨을 수 있어요 — api/use-notification-settings 가 refetchOnMount 'always')
 */
export const notificationSettingsQuery = () =>
  queryOptions({ queryKey: queryKeys.notificationSettings, queryFn: ({ signal }) => fetchNotificationSettings({ signal }), staleTime: SETTINGS_STALE_MS });
/** GET /me/preferences — 로그인 뒤 PreferencesSync 가 받아 가게에 넣어요 (api/use-preferences) */
export const preferencesQuery = () =>
  queryOptions({ queryKey: queryKeys.preferences, queryFn: ({ signal }) => fetchPreferences({ signal }), staleTime: SETTINGS_STALE_MS });
/** 마이 › 내 모임 · 찜한 모임 (api/my-activity) */
export const myMeetsQuery = (box: MyMeetBox) => queryOptions({ queryKey: queryKeys.myMeets(box), queryFn: ({ signal }) => fetchMyMeets(box, { signal }) });
/** GET /challenges/lounge — 라운지 챌린지 탭 (api/challenges.ts) */
export const challengeLoungeQuery = (category: string | null) =>
  queryOptions({ queryKey: queryKeys.challengeLounge(category), queryFn: ({ signal }) => fetchChallengeLounge(category, { signal }) });
/** GET /meet-lounge — 라운지 번개 · 동아리 탭 첫 화면 (api/meet-lounge.ts) */
export const meetLoungeQuery = (p: MeetLoungeParams) => queryOptions({ queryKey: queryKeys.meetLounge(p), queryFn: ({ signal }) => fetchMeetLounge(p, { signal }) });
/** GET /hangouts/{id} — 번개 상세 */
export const hangoutDetailQuery = (id: string) => queryOptions({ queryKey: queryKeys.hangoutDetail(id), queryFn: ({ signal }) => fetchHangoutDetail(id, { signal }) });
/** GET /hangouts/{id}/join-requests — 호스트만 */
export const hangoutJoinRequestsQuery = (id: string) => queryOptions({ queryKey: queryKeys.hangoutJoinRequests(id), queryFn: ({ signal }) => fetchHangoutJoinRequests(id, { signal }) });
/** GET /me/hangout-join-requests */
export const myHangoutJoinRequestsQuery = () => queryOptions({ queryKey: queryKeys.myHangoutJoinRequests, queryFn: ({ signal }) => fetchMyHangoutJoinRequests({ signal }) });
/** GET /clubs/{id} — 동아리 상세 첫머리 */
export const clubDetailQuery = (id: string) => queryOptions({ queryKey: queryKeys.clubDetail(id), queryFn: ({ signal }) => fetchClubDetail(id, { signal }) });
/** GET /challenges/categories — 챌린지 분류 칩 (자주 안 바뀌어요) */
export const challengeCategoriesQuery = () =>
  queryOptions({ queryKey: queryKeys.challengeCategories, queryFn: ({ signal }) => fetchChallengeCategories({ signal }), ...CONTENT });
/** GET /challenges/{id} — 챌린지 상세 첫머리 (챌린지 정보 + 최근 인증) */
export const challengeDetailQuery = (id: string) =>
  queryOptions({ queryKey: queryKeys.challengeDetail(id), queryFn: ({ signal }) => fetchChallengeDetail(id, { signal }) });
/**
 * 챌린지 순위는 인증이 하루 한 번이라 자주 안 바뀌어요: 10분 안에는 탭을 다시 열어도 받아 둔 값을 그대로 쓰고(서버를 다시 부르지 않아요),
 * 30분 동안 캐시에 남겨요. 내가 참여하면 challengesAll 무효화로 다음에 열 때 새로 받아요.
 */
const RANKING_STALE_MS = 10 * 60_000;
const RANKING_GC_MS = 30 * 60_000;
/** GET /challenges/{id}/ranking — 상세 › 순위 탭 */
export const challengeRankingQuery = (id: string) =>
  queryOptions({ queryKey: queryKeys.challengeRanking(id), queryFn: ({ signal }) => fetchChallengeRanking(id, { signal }), staleTime: RANKING_STALE_MS, gcTime: RANKING_GC_MS });
/** 마이 › 찜한 챌린지 */
export const savedChallengesQuery = () => queryOptions({ queryKey: queryKeys.savedChallenges, queryFn: ({ signal }) => fetchSavedChallenges({ signal }) });
/** 마이 › 내 표현함 (첫 쪽 100개 — 찾기 · 나온 곳 거르기를 서버로 옮기면 쪽 넘기기로 바꿔요) */
export const myExpressionsQuery = () => queryOptions({ queryKey: queryKeys.myExpressions, queryFn: ({ signal }) => fetchMyExpressions({ signal }), staleTime: SETTINGS_STALE_MS });

/** GET /me/pros-notes/{id} — PRO'S NOTE 한 장 (api/pros-notes.ts) */
export const prosNoteQuery = (id: string) => queryOptions({ queryKey: queryKeys.prosNote(id), queryFn: ({ signal }) => fetchProsNote(id, { signal }) });

/** GET /trial-applications — 내 체험 상담 신청 전부 (상담 신청 내역) */
export const trialApplicationsQuery = () => queryOptions({ queryKey: queryKeys.trialApplications, queryFn: ({ signal }) => fetchMyTrialApplications({ signal }) });

/* ───────── 가입 단계 · 체험 예약 (api/onboarding) ───────── */

/** GET /onboarding — 약관 · 미리 채울 값 · 닉네임 규칙 · 언어 · 이유 (가입 중엔 안 바뀌어요) */
export const onboardingInfoQuery = () => queryOptions({ queryKey: queryKeys.onboardingInfo, queryFn: ({ signal }) => fetchOnboardingInfo({ signal }), ...CONTENT });

/**
 * GET /branches — 지점 목록 (라운지 · 커뮤니티 · 이벤트가 지점 코드를 이걸로 찾아서, 늦게 오면 그 목록들도 늦어요) — 30분 · 1시간 캐시.
 * 지점 시트는 연동 상태가 바뀌니 열 때마다 새로 받아요 (화면 쪽 refetchOnMount). 내 위치는 보내지 않아요 — 거리 · 방위는 useBranchOptions 가 붙여요
 */
export const branchOptionsQuery = () =>
  queryOptions({ queryKey: queryKeys.branchOptions, queryFn: ({ signal }) => fetchBranchOptions({ signal }), ...CONTENT });

/** GET /branches/{code}/guide — 고른 지점 안내 (지점이 콘솔에서 고칠 때만 바뀌어요) */
export const branchPublicGuideQuery = (branchCode: string) =>
  queryOptions({ queryKey: queryKeys.branchPublicGuide(branchCode), queryFn: ({ signal }) => fetchBranchPublicGuide(branchCode, { signal }), ...CONTENT });

/** GET /trial-slots?branchCode= — 체험 상담 희망 시간표 */
export const trialSlotsQuery = (branchCode: string) => queryOptions({ queryKey: queryKeys.trialSlots(branchCode), queryFn: ({ signal }) => fetchTrialSlots(branchCode, { signal }) });

/** GET /asset-catalog — 고를 수 있는 팔로로 */
export const assetCatalogQuery = () => queryOptions({ queryKey: queryKeys.assetCatalog, queryFn: ({ signal }) => fetchAssetCatalog({ signal }), ...CONTENT });

/** GET /me/branch-guides — 연동된 지점마다 지점 안내 (마이 › 지점 안내 보드). 자주 안 바뀌어요 */
export const branchGuidesQuery = () =>
  queryOptions({ queryKey: queryKeys.branchGuides, queryFn: ({ signal }) => fetchBranchGuides({ signal }), ...CONTENT });

/** GET /me/courses/today — 오늘 내 수업 (멤버 참여 · 리더 담당, api/use-today-courses.ts) */
export const todayCoursesQuery = () => queryOptions({ queryKey: queryKeys.todayCourses, queryFn: ({ signal }) => fetchTodayCourses({ signal }) });


/** 안 읽은 알림을 다시 세는 주기 (1분) */
export const UNREAD_POLL_MS = 60_000;

/**
 * GET /me/notifications/unread-count — 홈 종 배지. 1분마다 다시 받아요.
 * 앱이 뒤로 가 있는 동안은 쉬고(focusManager · query-client.ts), 앞으로 돌아오면 바로 다시 받아요.
 */
export const unreadNotificationsQuery = () =>
  queryOptions({
    queryKey: queryKeys.unreadNotifications,
    queryFn: ({ signal }) => fetchUnreadNotificationCount({ signal }),
    refetchInterval: UNREAD_POLL_MS,
    staleTime: UNREAD_POLL_MS,
  });

/** GET /me/notifications/{id} — 알림 상세 (상세형 알림 · 상세형 푸시를 열 때) */
export const notificationQuery = (id: string) =>
  queryOptions({ queryKey: queryKeys.notification(id), queryFn: ({ signal }) => fetchNotification(id, { signal }) });

/** 12 /notices (첫 페이지) */
export const noticesQuery = (params: PageParams = {}) => queryOptions({ queryKey: queryKeys.notices(params), queryFn: ({ signal }) => fetchNotices(params, { signal }) });

/** 홈 Notice board 띠: 공지 앞의 3개 */
export const noticeBoardQuery = () => noticesQuery({ limit: 3 });

/** 12 /notices/:id */
export const noticeQuery = (id: string) => queryOptions({ queryKey: queryKeys.notice(id), queryFn: ({ signal }) => fetchNotice(id, { signal }) });

/** 15 /lounge/highlights */
export const loungeHighlightsQuery = () => queryOptions({ queryKey: queryKeys.loungeHighlights, queryFn: ({ signal }) => fetchLoungeHighlights({ signal }) });

/** A1 /popups */
export const popupsQuery = () => queryOptions({ queryKey: queryKeys.popups, queryFn: ({ signal }) => fetchLaunchPopups({ signal }) });
/** GET /me/popups — 알림 팝업, 띄우는 차례대로 (api/my-popups.ts). 켤 때 · 앞으로 올 때 · 탭을 옮길 때 · 푸시에 다시 받아요 (api/use-my-popups) */
export const myPopupsQuery = () => queryOptions({ queryKey: queryKeys.myPopups, queryFn: ({ signal }) => fetchMyPopups({ signal }) });

/* ───────── 고객센터 (93 · 94) ───────── */

/** 93 /faq — 자주 안 바뀌어요 */
export const faqQuery = () => queryOptions({ queryKey: queryKeys.faq, queryFn: ({ signal }) => fetchFaq({ signal }), ...CONTENT });

/** 94 GET /me/inquiries?kind= — 내 1:1 문의 또는 버그 보고 (최신 순) */
export const myInquiriesQuery = (kind: InquiryKind) =>
  queryOptions({ queryKey: queryKeys.myInquiriesOf(kind), queryFn: ({ signal }) => fetchMyInquiries(kind, { signal }) });

/* ───────── 신고 ───────── */

/**
 * GET /event-proposals — 내 이벤트 제안 전부 (이벤트 탭 '내가 제안한 이벤트').
 * 매니저 승인 · 반려는 서버에서 바뀌어서 받아 둔 값을 믿지 않아요 (staleTime 0) — 화면에 올 때마다 다시 받아요 (useRefetchProposalsOnFocus)
 */
export const eventProposalsQuery = () => queryOptions({ queryKey: queryKeys.eventProposals, queryFn: ({ signal }) => fetchMyEventProposals({ signal }), staleTime: 0 });

/** GET /events — 이벤트 탭 다가오는 이벤트 (지점 · 분류는 서버가 걸러요) */
export const eventsQuery = (p: EventListParams) => queryOptions({ queryKey: queryKeys.eventsUpcoming(p), queryFn: ({ signal }) => fetchEvents(p, { signal }) });

/** GET /events/past — 이벤트 탭 지난 이벤트 첫 쪽 */
export const pastEventsQuery = (p: EventListParams) => queryOptions({ queryKey: queryKeys.eventsPast(p), queryFn: ({ signal }) => fetchPastEvents(p, 1, undefined, { signal }) });

/** 받은 수 + 그때 보낸 기준 시각 (보낸 뒤 그 탭을 열었으면 화면은 0 으로 봐요) */
export type LoungeUnreadResult = LoungeUnreadCounts & { sent: LoungeUnreadSince };

/**
 * GET /lounge/unread-counts — 라운지 탭 배지. 부를 때마다 getSince() 로 그때의 '마지막으로 본 때'를 읽어 보내요.
 * 주기적으로 다시 세지 않아요 — 라운지로 돌아올 때 · 당겨서 새로고침할 때만 (api/use-lounge-new-counts).
 */
export const loungeUnreadCountsQuery = (getSince: () => LoungeUnreadSince) =>
  queryOptions({
    queryKey: queryKeys.loungeUnreadCounts,
    queryFn: async ({ signal }): Promise<LoungeUnreadResult> => {
      const sent = getSince();
      return { ...(await fetchLoungeUnreadCounts(sent, { signal })), sent };
    },
  });

/** GET /events/{id} — 이벤트 상세 */
export const eventQuery = (id: string) => queryOptions({ queryKey: queryKeys.event(id), queryFn: ({ signal }) => fetchEvent(id, { signal }) });

/** GET /events/{id}/members — 이벤트 상세 '함께하는 멤버' */
export const eventMembersQuery = (id: string) => queryOptions({ queryKey: queryKeys.eventMembers(id), queryFn: ({ signal }) => fetchEventMembers(id, { signal }) });

/** GET /event-proposals/categories — 이벤트 분류 선택지 (자주 안 바뀌어요) */
export const eventCategoriesQuery = () =>
  queryOptions({ queryKey: queryKeys.eventCategories, queryFn: ({ signal }) => fetchEventCategories({ signal }), ...CONTENT });

/** GET /reports/reasons — 신고 사유 선택지 (자주 안 바뀌어요) */
export const reportReasonsQuery = () =>
  queryOptions({ queryKey: queryKeys.reportReasons, queryFn: ({ signal }) => fetchReportReasons({ signal }), ...CONTENT });

/* ───────── 학습 (16 · 17 · 18) ───────── */

/** 서버 줄 → 화면 모양 (열린 맵 · 곧 열릴 맵). 함수가 늘 같아야 Query 가 결과를 기억해요 */
const selectSituationMaps = (rows: MapRow[]) => toSituationMaps(rows);

/** GET /me/progress — 내 학습 진도 (실서버만 · 가짜 서버는 기기 가게가 곧 진도) */
export const learnProgressQuery = () => queryOptions({ queryKey: queryKeys.learnProgress, queryFn: ({ signal }) => fetchLearnProgress({ signal }) });

/** 16 상황 맵 (앱에 든 값) → { maps, soon } */
export const situationMapsQuery = () =>
  queryOptions({ queryKey: queryKeys.situationMaps, queryFn: () => fetchSituationMaps(), select: selectSituationMaps, ...BUNDLED });

/** 17 /library/books — 언어별 책장 */
export const bookShelfQuery = () => queryOptions({ queryKey: queryKeys.bookShelf, queryFn: ({ signal }) => fetchBookShelf({ signal }), ...CONTENT });

/** GET /study-map — 홈 스터디 맵 한 레벨의 과 목록 (레벨 3 · 4 는 최근 교재 10권) */
export const studyMapQuery = (level: number) =>
  queryOptions({ queryKey: queryKeys.studyMap(level), queryFn: ({ signal }) => fetchStudyMap(level, { signal }), ...CONTENT });

/** 18 /lessons/:id — Lv.0 한 과 */
export const basicLessonQuery = (unit: number) =>
  queryOptions({ queryKey: queryKeys.lesson(lessonContentId(0, unit)), queryFn: ({ signal }) => fetchBasicLesson(unit, { signal }), ...CONTENT });

/** 18 /lessons/:id — Lv.1 · 2 한 과 */
export const patternLessonQuery = (lv: number, unit: number) =>
  queryOptions({ queryKey: queryKeys.lesson(lessonContentId(lv, unit)), queryFn: ({ signal }) => fetchPatternLesson(lv, unit, { signal }), ...CONTENT });

/** 18 /lessons/:id — 일본어 교재 한 과 (레벨 코드 10 ~) */
export const jaLessonQuery = (lv: number, unit: number) =>
  queryOptions({ queryKey: queryKeys.lesson(lessonContentId(lv, unit)), queryFn: () => fetchJaLesson(lv, unit), ...BUNDLED });

/** 18 /lessons/:id — Lv.3 · 4 한 회차 */
export const unit34Query = (lv: 3 | 4, no: number) =>
  queryOptions({ queryKey: queryKeys.lesson(lessonContentId(lv, no)), queryFn: () => fetchUnit34(lv, no), ...BUNDLED });

/** 상황 장면 콘텐츠 (앱에 든 값) — 다시 받을 일은 없지만 한 장면이 커서(전부 약 2MB) 닫고 30분 지나면 캐시에서 내려요 */
export const sceneContentQuery = (contentId: string) =>
  queryOptions({ queryKey: queryKeys.lesson(contentId), queryFn: () => fetchSceneContent(contentId), staleTime: Infinity, gcTime: 30 * 60_000 });

/** GET /ai-talks/quota — 오늘 이 과의 AI 프리토킹 횟수 · 그 교재 세트로 시작할 수 있는지. 날이 바뀌면 달라지니 늘 새로 받아요 */
export const aiTalkQuotaQuery = (lessonId: string, book: AiTalkBook | null) =>
  queryOptions({ queryKey: queryKeys.aiTalkQuota(lessonId, book), queryFn: ({ signal }) => fetchAiTalkQuota(lessonId, book, { signal }), staleTime: 0 });
