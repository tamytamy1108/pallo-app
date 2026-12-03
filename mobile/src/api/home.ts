/**
 * 홈 · 출석 API (api-inventory 8 · 9 · 10 · 12 · 13 · 14 · 15 + 추가 A1 시작 팝업).
 * 가짜 서버 값은 data/home.ts · data/mock.ts · components/home/attendance.ts 에 있어요.
 */
import { minuteOfTime, nowDate } from '@/components/home/attendance';
import { countDeviceUnread } from '@/components/home/noti-state';
import { MY_TEAMS, teamWeekdays } from '@/data/account';
import { LANGS, LAUNCH_POPUPS, type LaunchPopup } from '@/data/home';
import { NOTICE_DETAILS, NOTICES, type Notice, type NoticeDetail } from '@/data/mock';

import { http, type Page, type PageParams } from './client';
import { apiConfig } from './config';
import { mock, mockNotFound } from './mock';

type Opts = { signal?: AbortSignal };

/** 가짜 목록 나눠 주기: cursor = 다음 시작 위치 */
function pageOf<T>(all: T[], { cursor, limit = 20 }: PageParams = {}): Page<T> {
  const start = cursor ? Number(cursor) || 0 : 0;
  const items = all.slice(start, start + limit);
  const next = start + limit;
  return { items, nextCursor: next < all.length ? String(next) : null };
}

/* ───────── 오늘 세션 · 출석 ───────── */

/** 이 수업에서 나의 자리 — MEMBER: 수업 참여(member_courses) · LEADER: 리딩 담당(leader_partition_assignments) */
export type CourseRole = 'MEMBER' | 'LEADER';
/** 오늘 회차 상태 — SCHEDULED: 아직 안 열림(사전 출석) · OPEN: 열림(QR 출석) · ENDED: 끝남 */
export type CourseSessionStatus = 'SCHEDULED' | 'OPEN' | 'ENDED';
export type DayOfWeekCode = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

/** 백엔드 TodayCourseResponse 와 1:1 */
export type TodayCourse = {
  courseId: string;
  /** 오늘 회차 id — 출석체크는 이 값으로. 아직 안 열렸으면 null (사전 출석은 courseId + 날짜) */
  sessionId: string | null;
  branchCode: string;
  branchName: string;
  /** 비어 있으면 '' — 앱이 언어 · 요일 · 시간으로 이름을 만들어요 */
  title: string;
  /** 학습 언어 마스터데이터 코드 (en · ja …) */
  languageCode: string;
  languageLabel: string;
  /** 내가 이 수업에 오는 요일 (월→일) — 멤버면 참여 요일 · 리더면 담당 요일 */
  days: DayOfWeekCode[];
  /** 'HH:mm' */
  time: string;
  endTime: string;
  /** 오늘 회차 시작 (KST, 'YYYY-MM-DDTHH:mm:ss') */
  scheduledAt: string;
  role: CourseRole;
  status: CourseSessionStatus;
  preChecked: boolean;
  checkedIn: boolean;
};

/** 백엔드 TodayCoursesResponse — date 는 서버가 정한 오늘(KST) */
export type TodayCourses = { date: string; courses: TodayCourse[] };

const DOW_CODES: DayOfWeekCode[] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const pad2 = (n: number) => String(n).padStart(2, '0');

/** 수업 길이 (서버 Course.SESSION_DURATION 110분) */
const MOCK_SESSION_MINUTES = 110;
/** 가짜 서버 출석 기록 — 날짜별 courseId (실서버는 pre_course_check_ins · user_course_sessions) */
const mockPreChecked = new Set<string>();
const mockCheckedIn = new Set<string>();
const mockKey = (date: string, courseId: string) => `${date}|${courseId}`;
const mockSessionId = (courseId: string) => `mock-session-${courseId}`;

/** 가짜 서버: 마이의 내 팀(MY_TEAMS) 중 오늘 요일 수업 — 개발용 ?now= 기준. 두 번째 팀은 리더로 담당하는 걸로 흉내 내요.
 *  회차는 실서버처럼 시작 시각에 열리고 110분 뒤 닫혀요 */
function mockTodayCourses(): TodayCourses {
  const now = nowDate();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const date = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const courses = MY_TEAMS.map((t, i) => ({ t, i, days: teamWeekdays(t) }))
    .filter(({ days }) => days.includes(now.getDay()))
    .map(({ t, i, days }): TodayCourse => {
      const time = t.when.split(' ')[1];
      const lang = LANGS.find((l) => l.ko === t.lang) ?? LANGS[0];
      const courseId = `mock-course-${t.branch}-${t.no}`;
      const start = minuteOfTime(time);
      const end = start + MOCK_SESSION_MINUTES;
      const status = nowMin < start ? 'SCHEDULED' : nowMin < end ? 'OPEN' : 'ENDED';
      return {
        courseId,
        sessionId: status === 'SCHEDULED' ? null : mockSessionId(courseId),
        branchCode: t.branch,
        branchName: t.branch,
        title: `${t.no} ${t.lang}`,
        languageCode: lang.key,
        languageLabel: lang.ko,
        // 월→일 순 (일요일이 맨 뒤)
        days: [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DOW_CODES[d]),
        time,
        endTime: `${pad2(Math.floor(end / 60) % 24)}:${pad2(end % 60)}`,
        scheduledAt: `${date}T${time}:00`,
        role: i === 1 ? 'LEADER' : 'MEMBER',
        status,
        preChecked: mockPreChecked.has(mockKey(date, courseId)),
        checkedIn: mockCheckedIn.has(mockKey(date, courseId)),
      };
    })
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  return { date, courses };
}

/** GET /me/courses/today — 오늘 내가 멤버로 참여하거나 리더로 담당하는 수업 (지점 수업 전체가 아니라 내 배정 기준). 백엔드 MobileTodayCourseV2Controller */
export function fetchTodayCourses({ signal }: Opts = {}): Promise<TodayCourses> {
  if (apiConfig.useMock) return mock('todayCourses', mockTodayCourses);
  return http.get('/me/courses/today', { signal });
}

/** 가짜 서버의 오늘 수업 한 건 (없으면 404 · 실서버와 같게) */
function mockCourse(find: (c: TodayCourse) => boolean) {
  const today = mockTodayCourses();
  const c = today.courses.find(find);
  if (!c) throw mockNotFound();
  return { date: today.date, course: c };
}

/** POST /me/courses/:courseId/pre-check-in — 사전 출석 (아직 안 열린 회차 · date 는 오늘 스터디 응답의 date). 백엔드 MobileCourseAttendanceV2Controller */
export function sendPreCheckIn({ courseId, date }: { courseId: string; date: string }): Promise<void> {
  if (apiConfig.useMock)
    return mock('preCheckIn', () => {
      mockCourse((c) => c.courseId === courseId);
      mockPreChecked.add(mockKey(date, courseId));
    });
  return http.post(`/me/courses/${encodeURIComponent(courseId)}/pre-check-in`, { date });
}

/** DELETE /me/courses/:courseId/pre-check-in?date= — 사전 출석 취소 (회차가 이미 열렸으면 409) */
export function cancelPreCheckIn({ courseId, date }: { courseId: string; date: string }): Promise<void> {
  if (apiConfig.useMock) return mock('preCheckInCancel', () => void mockPreChecked.delete(mockKey(date, courseId)));
  return http.delete(`/me/courses/${encodeURIComponent(courseId)}/pre-check-in`, undefined, { query: { date } });
}

/**
 * 백엔드 SessionCheckInV2Response — role 은 서버가 배정으로 정한 이번 출석의 자리.
 * 보상(실서버만 · 백엔드 RewardService): firstTime 이번 출석으로 받았는지 · points 멤버 +30 (프로 0) · sparks +50 ·
 * weekCount 이번 주 몇 번째 출석 · weekPoints 반영 뒤 이번 주 포인트. 가짜 서버는 안 주고 기기 장부가 셈해요
 */
export type SessionCheckIn = {
  courseId: string;
  sessionId: string;
  role: CourseRole;
  prosNoteId: string | null;
  firstTime?: boolean;
  points?: number;
  sparks?: number;
  weekCount?: number;
  weekPoints?: number;
};

/** POST /me/sessions/:sessionId/check-in — 열린 회차에 테이블 QR 로 출석. qr 은 카메라가 읽은 값 그대로 (테이블 · 자리는 서버가 정해요) */
export function sendCheckIn({ sessionId, qr }: { sessionId: string; qr: string }): Promise<SessionCheckIn> {
  if (apiConfig.useMock)
    return mock('checkIn', () => {
      const { date, course } = mockCourse((c) => c.sessionId === sessionId);
      mockCheckedIn.add(mockKey(date, course.courseId));
      if (__DEV__) console.info('[mock] POST /me/sessions/:id/check-in', { sessionId, qr });
      return { courseId: course.courseId, sessionId, role: course.role, prosNoteId: null };
    });
  return http.post(`/me/sessions/${encodeURIComponent(sessionId)}/check-in`, { qr });
}

/* ───────── 공지 ───────── */

// 가짜 서버의 고정 기록 (실서버는 사용자마다 DB 에). 처음엔 n1 이 고정돼 있어요.
const mockPins = new Set<string>(['n1']);

/** 가짜 서버 목록: 내가 고정한 것 먼저, 그다음 최신순 (서버와 같은 순서) */
function mockNotices(): Notice[] {
  const withPin = NOTICES.map((n) => ({ ...n, pinned: mockPins.has(n.id) }));
  return [...withPin.filter((n) => n.pinned), ...withPin.filter((n) => !n.pinned)];
}

/** 12 GET /notices — 내가 고정한 공지 먼저, 그다음 최신순. 홈 Notice board 띠는 앞의 3개 (limit=3). 백엔드 MobileNoticeController */
export function fetchNotices(params: PageParams = {}, { signal }: Opts = {}): Promise<Page<Notice>> {
  if (apiConfig.useMock) return mock('notices', () => pageOf(mockNotices(), params));
  return http.get('/notices', { query: params, signal });
}

/** 12 GET /notices/:id — 앱에 안 보이는 공지(숨김 · 기간 밖 · 삭제)는 ApiError(404 · isNotFound) */
export function fetchNotice(id: string, { signal }: Opts = {}): Promise<NoticeDetail> {
  if (apiConfig.useMock)
    return mock('notice', () => {
      const n = NOTICE_DETAILS.find((x) => x.id === id);
      if (!n) throw mockNotFound();
      return { ...n, pinned: mockPins.has(n.id) };
    });
  return http.get(`/notices/${encodeURIComponent(id)}`, { signal });
}

/** PUT /notices/:id/pin · DELETE /notices/:id/pin — 내 목록 맨 위 고정 / 풀기 (둘 다 여러 번 눌러도 같아요) */
export function setNoticePinned({ id, pinned }: { id: string; pinned: boolean }): Promise<void> {
  if (apiConfig.useMock)
    return mock('noticePin', () => {
      if (pinned) mockPins.add(id);
      else mockPins.delete(id);
    });
  const path = `/notices/${encodeURIComponent(id)}/pin`;
  return pinned ? http.put(path) : http.delete(path);
}

/* ───────── 알림함 (목록 · 읽음은 api/notifications.ts) ───────── */

export type UnreadNotificationCount = { count: number };

/** GET /me/notifications/unread-count — 안 읽은 내 알림 수 (홈 종 배지 · 1분마다). 백엔드 MobileNotificationV2Controller */
export function fetchUnreadNotificationCount({ signal }: Opts = {}): Promise<UnreadNotificationCount> {
  if (apiConfig.useMock) return mock('notificationsUnreadCount', () => ({ count: countDeviceUnread() }));
  return http.get('/me/notifications/unread-count', { signal });
}

/* ───────── 라운지 미리보기 · 시작 팝업 ───────── */

/* ───────── 라운지 미리보기 (백엔드 MobileLoungeHighlightsV2Controller) ───────── */

export type LoungeChannel = 'COMMUNITY' | 'CHALLENGE' | 'HANGOUT';

/** 미리보기 카드 한 장 (백엔드 LoungeHighlightResponse) — 채널마다 없는 칸은 null */
export type LoungeHighlightItem = {
  channel: LoungeChannel;
  /** 채널 안의 id (글 · 챌린지 · 번개) */
  id: string;
  /** 글 본문 · 챌린지 제목 · 번개 제목 */
  text: string;
  /** 글쓴이 · 번개 호스트 — 챌린지는 null */
  whoCode: string | null;
  whoName: string | null;
  /** 글 · 번개 지점 — 챌린지는 null */
  branchName: string | null;
  /** 글 쓴 시각 (UTC ISO) — 글만 */
  createdAt: string | null;
  /** 하트 수 — 글만 */
  likeCount: number | null;
  /** 대표 사진 주소 — 없으면 null */
  imagePath: string | null;
  photoCount: number;
  /** 챌린지 분류 이름 — 챌린지만 */
  tag: string | null;
  /** 챌린지 · 번개 참여 인원 */
  participantCount: number | null;
  /** 번개 날짜 (YYYY-MM-DD) · 시각 (HH:mm:ss) — 번개만 */
  meetDate: string | null;
  meetTime: string | null;
};

const HL_NONE = { whoCode: null, whoName: null, branchName: null, createdAt: null, likeCount: null, imagePath: null, photoCount: 0, tag: null, participantCount: null, meetDate: null, meetTime: null };

/** 가짜 서버: 서버와 같은 순서(글 → 챌린지 → 번개 → 글 → 번개) · 시각은 지금 기준 */
function mockLoungeHighlights(now = Date.now()): LoungeHighlightItem[] {
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  // KST 날짜 (YYYY-MM-DD) — 가짜 서버라 간단히
  const day = (d: number) => new Date(now + 9 * 3_600_000 + d * 86_400_000).toISOString().slice(0, 10);
  return [
    { ...HL_NONE, channel: 'COMMUNITY', id: 'p1', text: '이번 주 세션 주제는 주말 이야기! 다들 20분 동안 주말 얘기만 했어요', whoCode: '하나', whoName: '하나', branchName: '영등포', createdAt: ago(10), likeCount: 128, photoCount: 4 },
    { ...HL_NONE, channel: 'CHALLENGE', id: 'c5', text: '아침 7시 기상', tag: '생활', participantCount: 128 },
    { ...HL_NONE, channel: 'HANGOUT', id: 'm1', text: '퇴근 후 영어 맥주 번개', whoCode: '하나', whoName: '하나', branchName: '영등포', participantCount: 4, meetDate: day(2), meetTime: '20:00:00' },
    { ...HL_NONE, channel: 'COMMUNITY', id: 'p2', text: '세션에서 연습한 표현, 후쿠오카에서 진짜 열 번은 썼어요.', whoCode: 'Leo', whoName: 'Leo', branchName: '연신내', createdAt: ago(60 * 26), likeCount: 342, photoCount: 3 },
    { ...HL_NONE, channel: 'HANGOUT', id: 'm9', text: '홍대 이자카야 번개', whoCode: '소라', whoName: '소라', branchName: '가산', participantCount: 6, meetDate: day(5), meetTime: '19:30:00' },
  ];
}

/** GET /lounge/highlights — 홈 라운지 미리보기 (커뮤니티 인기 글 · 인기 챌린지 · 모집 중 번개를 서버가 골라 섞어요) */
export function fetchLoungeHighlights({ signal }: Opts = {}): Promise<LoungeHighlightItem[]> {
  if (apiConfig.useMock) return mock('loungeHighlights', () => mockLoungeHighlights());
  return http.get('/lounge/highlights', { signal });
}

/** A1 GET /popups — 본사 관리자가 app-hub 에서 올린 앱 시작 팝업 (지금 띄울 것만 · 노출 순서대로, 백엔드 MobilePopupController) */
export function fetchLaunchPopups({ signal }: Opts = {}): Promise<LaunchPopup[]> {
  if (apiConfig.useMock) return mock('popups', () => LAUNCH_POPUPS);
  return http.get('/popups', { signal });
}

/* ───────── 함께 가자 · 퀘스트 성공 알리기 (추가 제안 · docs/frontend/api-additions.md) ───────── */

/**
 * POST /me/courses/:id/invites — 사전 출석한 수업에 팔로우한 멤버를 불러요 → 받는 사람마다 푸시 + 알림함 '같이 갈래요? · ○○님이 오늘 19:30 영어 세션에 가요'.
 * 사전 출석하지 않은 회차 · 지난 날짜는 409. 팔로우하지 않는 code 는 서버가 빼고, 실제로 간 수를 sent 로 줘요 (백엔드 MobileSessionInviteV2Controller).
 */
export function sendSessionInvite({ courseId, date, codes }: { courseId: string; date: string; codes: string[] }): Promise<{ sent: number }> {
  if (apiConfig.useMock)
    return mock('sessionInvite', () => {
      if (__DEV__) console.info('[mock] POST /me/courses/:id/invites', { courseId, date, codes });
      return { sent: codes.length };
    });
  return http.post(`/me/courses/${encodeURIComponent(courseId)}/invites`, { date, memberCodes: codes });
}

/** 퀘스트(레슨 단계 · 상황 장면) 성공 → 서버가 내 팔로워에게 알려요 (설정 shareProgress · 서버가 묶어 보내기). 보내고 잊어요 */
export function sendQuestDone({ key, title, href }: { key: string; title: string; href: string }): Promise<void> {
  if (apiConfig.useMock)
    return mock('questDone', () => {
      if (__DEV__) console.info('[mock] POST /me/progress/events', { key, title, href });
    });
  return http.post('/me/progress/events', { type: 'quest_completed', key, title, deepLink: href });
}
