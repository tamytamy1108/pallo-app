/**
 * 연기 · 팀 변경 · 지점 이동 신청서 — `GET /app/api/v2/me/change-requests/form` · `GET /me/change-requests/branch-courses?branchCode=`
 * (백엔드 MobileChangeFormV2Controller · ChangeFormV2Response · BranchCoursesV2Response). 신청 보내기는 api/change-requests.ts (그대로).
 *
 * 대상 멤버십은 연기 신청서와 같은 '가장 최근에 가입한 이용 중 멤버십' — 없으면 membership 이 null.
 * 남은 횟수(remaining)는 연기 신청서와 같은 값이에요 (연기 · 변경이 같이 쓰는 합산 풀이면 combined · 수업 변경은 대기 중인 예약분을 뺀 값 · null = 제한 없음).
 * '팀'은 회원의 수업 참여 배정이에요 (마이 내 스터디 study.teams 와 같은 출처). 수업엔 레벨 · 정원이 없어 서버가 그것으로 거르지 않아요.
 * 팀 바꾸기 후보 · 돌아올 후보 · 옮길 지점 · 그 지점 수업은 서버가 골라 줘요 — 화면이 다시 거르지 않아요.
 *
 * 가짜 서버는 data/account 의 예시(getMembership · MY_TEAMS · teamsOf · BRANCHES)로 같은 모양을 만들어요 — 예시는 가짜 서버에서만 쓰고,
 * 훅(use-change-form)은 이 응답 칸만 봐요. 서버에 최대 팀 수 · 두 지점 같이 다니기 칸은 없어요(주당 최대 횟수 = 팀당 주 횟수).
 */
import { BRANCHES, DOW, getMembership, MY_BRANCH, MY_BRANCHES, MY_TEAMS, REST_LONG_REASONS, REST_REASONS, sameLevelTeams, teamLabel, teamsOf, teamWeekdays, usableEnd, type Team } from '@/data/account';

import { http } from './client';
import { apiConfig } from './config';
import type { DayOfWeekName } from './my-page';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 수업 한 줄 (백엔드 ChangeFormV2Response.CourseOption) */
export type ChangeCourseOption = {
  courseId: string;
  title: string;
  languageLabel: string;
  /** 여는 요일 (월요일부터) */
  days: DayOfWeekName[];
  /** 'HH:mm' */
  time: string;
  branchCode: string;
  branchName: string;
};

export type ChangeFormTeam = {
  course: ChangeCourseOption;
  /** 내가 오는 요일 (수업 전체가 아니라 내 참여 요일) */
  days: DayOfWeekName[];
  leaderName: string | null;
  /** 연기 뒤 옮겨 돌아갈 수 있는 수업 (같은 지점 · 같은 언어 · 안 듣는 수업) */
  returnOptions: ChangeCourseOption[];
};

export type ChangeFormMembership = {
  id: number;
  name: string;
  branchCode: string;
  branchName: string;
  status: 'ACTIVE' | 'PENDING' | 'DEFERRED' | 'SUSPENDED' | 'EXHAUSTED' | 'REFUNDED' | 'REPLACED' | 'REVOKED' | 'TRANSFERRED';
  /** 'YYYY-MM-DD' — 없으면 null */
  startDate: string | null;
  endDate: string | null;
  /** 사용 가능 기간이 끝나는 날 (연기해도 넘지 못해요) — 없으면 null */
  maxEndDate: string | null;
  /** 남은 횟수 — 무제한이면 null */
  remainingSessions: number | null;
  /** 주당 최대 참여 — 없으면 null */
  weeklyMaxSessions: number | null;
  premium: boolean;
  /** 연기 신청 판정이 허용인지 (연기할 수 없는 멤버십 · 횟수를 다 쓴 경우 false) */
  deferralAllowed: boolean;
  branchTransferAllowed: boolean;
};

/** 남은 횟수 — null 이면 제한 없음 (백엔드 DeferralRemainingResponse · 연기 신청서와 같은 값) */
export type ChangeRemaining = { holding: number | null; courseChange: number | null; combined: number | null };

export type ChangeFormBranch = { code: string; name: string; region: string | null };

/** 연기 사유 선택지 (DEFERRAL_REASON 마스터데이터 · 연기 신청서와 같은 목록) — 신청 때 code 를 보내요 */
export type ChangeFormReason = { code: string; label: string };

export type ChangeForm = {
  membership: ChangeFormMembership | null;
  remaining: ChangeRemaining | null;
  teams: ChangeFormTeam[];
  teamCandidates: ChangeCourseOption[];
  branches: ChangeFormBranch[];
  reasons: ChangeFormReason[];
};

// ---------- 가짜 서버 ----------

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DAY_NAME: DayOfWeekName[] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
/** 요일 번호들 → 서버 요일 이름 (월요일부터) */
const dayNames = (idx: number[]) => [...idx].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((i) => DAY_NAME[i]);

function mockOption(t: Team): ChangeCourseOption {
  return {
    courseId: t.branch + t.no,
    title: teamLabel(t),
    languageLabel: t.lang,
    days: dayNames(teamWeekdays(t)),
    time: t.when.split(' ')[1] ?? '',
    branchCode: t.branch,
    branchName: t.branch,
  };
}

function mockForm(): ChangeForm {
  const ms = getMembership();
  const end = usableEnd(ms.start, ms.plan.usableMonths);
  const pp = ms.pp === Infinity ? null : ms.pp;
  const mine = MY_TEAMS.map((t) => t.branch + t.no);
  return {
    membership: {
      id: 1,
      name: ms.name,
      branchCode: MY_BRANCH,
      branchName: MY_BRANCH,
      status: 'ACTIVE',
      startDate: iso(ms.start),
      endDate: iso(ms.exp),
      maxEndDate: end ? iso(end) : null,
      remainingSessions: ms.left,
      weeklyMaxSessions: ms.wk,
      premium: !!ms.plan.fixed,
      deferralAllowed: !ms.plan.noRest && pp !== 0,
      branchTransferAllowed: true,
    },
    remaining: { holding: pp, courseChange: pp, combined: pp },
    teams: MY_TEAMS.map((t) => ({ course: mockOption(t), days: dayNames(teamWeekdays(t)), leaderName: t.pro, returnOptions: sameLevelTeams(t, MY_TEAMS).map(mockOption) })),
    teamCandidates: teamsOf(MY_BRANCH)
      .filter((x) => (x.seats ?? 0) > 0 && !mine.includes(x.branch + x.no))
      .map(mockOption),
    branches: BRANCHES.filter(([key]) => !MY_BRANCHES.includes(key)).map(([key, region]) => ({ code: key, name: key, region })),
    reasons: [...new Set<string>([...REST_REASONS, ...REST_LONG_REASONS])].map((label, i) => ({ code: `R${i}`, label })),
  };
}

function mockBranchCourses(code: string): { courses: ChangeCourseOption[] } {
  return { courses: teamsOf(code).filter((x) => (x.seats ?? 0) > 0).map(mockOption) };
}

// ---------- API ----------

/** GET /me/change-requests/form */
export function fetchChangeForm({ signal }: Opts = {}): Promise<ChangeForm> {
  if (apiConfig.useMock) return mock('changeForm', mockForm);
  return http.get('/me/change-requests/form', { signal });
}

/** GET /me/change-requests/branch-courses?branchCode= — 옮길 지점의 수업 (옮길 수 없는 지점은 404) */
export function fetchChangeBranchCourses(branchCode: string, { signal }: Opts = {}): Promise<{ courses: ChangeCourseOption[] }> {
  if (apiConfig.useMock) return mock('changeBranchCourses', () => mockBranchCourses(branchCode));
  return http.get('/me/change-requests/branch-courses', { query: { branchCode }, signal });
}

/** 서버 요일 이름 → 화면 요일 글자 ('MONDAY' → '월') */
export const dayChar = (d: DayOfWeekName) => DOW[DAY_NAME.indexOf(d)];
