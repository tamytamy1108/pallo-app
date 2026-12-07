/**
 * 연기 · 팀 · 지점 변경 신청서 훅 — GET /me/change-requests/form · /branch-courses 를 신청 화면(me/change)이 쓰는 모양(Team 등)으로 바꿔 줘요.
 * 후보(팀 바꾸기 · 돌아올 곳 · 옮길 지점 · 그 지점 수업)는 서버가 고른 그대로이고, 여기서는 모양만 바꿔요.
 * 서버 수업엔 레벨이 없어 level 은 빈 글자예요 (화면은 빈 레벨을 그리지 않아요).
 *
 * 남은 변경 횟수(changesLeft): 연기 · 변경이 같이 쓰는 합산 풀이면 그 값, 아니면 연기 · 수업 변경 중 더 적게 남은 값 (둘 다 제한 없으면 Infinity).
 * 이용권 규칙(plan)은 서버 값만 써요 (예시 이용권 data/account getMembership 은 안 써요):
 *  - 팀당 주 횟수(perWeek) = 멤버십의 주당 최대 횟수(가입 당시 상품 값 · '1팀 · 주 2회'의 2) — 없으면 null (팀을 더할 때 그 수업 요일 수로 셈)
 *  - 최대 팀 수(teams) = 서버에 팀 수 상한이 없어 Infinity (서버도 팀 수로 거르지 않아요)
 *  - 두 지점 같이 다니기(twoBranch) = 서버에 없어 늘 undefined (출시 스위치 LAUNCH.twoBranch 도 꺼져 있어요)
 */
import { useQuery } from '@tanstack/react-query';

import { teamWeekdays, type Team, type TeamLang } from '@/data/account';

import { dayChar, fetchChangeBranchCourses, fetchChangeForm, type ChangeCourseOption, type ChangeForm, type ChangeRemaining } from './change-form';

export const changeFormKeys = {
  form: ['me', 'change-requests', 'form'] as const,
  branchCourses: (code: string | null) => ['me', 'change-requests', 'branch-courses', code ?? 'none'] as const,
};

/** 'YYYY-MM-DD' → 그날 0시 (기기 시간대) */
const toDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** 서버 수업 → 화면 Team (no = 수업 id · when = '화목 19:30') */
export function toTeam(c: ChangeCourseOption, days = c.days, pro: string | null = null): Team {
  return { branch: c.branchName, no: c.courseId, lang: c.languageLabel as TeamLang, when: `${days.map(dayChar).join('')} ${c.time}`, pro: pro ?? '', level: '' };
}

/** 연기 · 변경 남은 횟수 하나 (Infinity = 제한 없음) */
export function changesLeft(r: ChangeRemaining | null): number {
  if (!r) return 0;
  if (r.combined !== null) return r.combined;
  const left = [r.holding, r.courseChange].filter((n): n is number => n !== null);
  return left.length ? Math.min(...left) : Infinity;
}

export type ChangeMembershipView = {
  name: string;
  start: Date | null;
  /** 만료일 (없으면 2년 뒤까지 고를 수 있게) */
  exp: Date;
  /** 사용 가능 기간이 끝나는 날 — 없으면 null */
  useEnd: Date | null;
  /** 남은 횟수 (Infinity = 무제한) */
  left: number;
  /** 주 참여 횟수 — 서버 값이 없으면 내 수업 요일 수 */
  wk: number;
  /** 연기 · 변경 남은 횟수 (Infinity = 무제한) */
  pp: number;
  plan: {
    /** 최대 팀 수 — 서버에 상한이 없어 늘 Infinity */
    teams: number;
    /** 팀 하나를 더하면 늘어나는 주 횟수 (멤버십 주당 최대 횟수) — 없으면 null */
    perWeek: number | null;
    /** 두 지점 같이 다니기 — 서버에 없어 늘 undefined */
    twoBranch?: 'teams' | 'oneEach';
    /** 프리미엄 (요일 자유 · 팀 추가 없음) */
    fixed: boolean;
    /** 연기할 수 없음 (연기 신청 판정이 허용이 아님) */
    noRest: boolean;
  };
};

export type ChangeFormView = {
  /** 대상 멤버십 id (연기 신청에 보내요) */
  membershipId: number;
  ms: ChangeMembershipView;
  teams: Team[];
  /** 연기 뒤 돌아올 후보 (키 = branch + no) */
  returnOptions: Record<string, Team[]>;
  /** 팀 바꾸기 · 팀 추가 후보 (내 지점) */
  teamCandidates: Team[];
  myBranch: string;
  /** 내가 수업을 듣는 지점 (등록 지점이 먼저) */
  myBranches: string[];
  /** 옮길 수 있는 지점 (key = 이름 · 지점 시트에 그대로) */
  branches: { key: string; name: string; region: string }[];
  /** 지점 이름 → code (그 지점 수업을 받을 때 · 지점 이동 신청) */
  branchCode: Record<string, string>;
  /** 연기 사유 이름 → code (DEFERRAL_REASON · 신청 때 code 를 보내요) */
  reasonCode: Record<string, string>;
};

/** 팀 하나(to)를 더하면 늘어나는 주 횟수 — 멤버십 주당 최대 횟수, 없으면 그 수업 요일 수 */
export const addedPerWeek = (plan: ChangeMembershipView['plan'], to: Pick<Team, 'when'>) => plan.perWeek ?? teamWeekdays(to).length;

const withJeom =(n: string) => (n.endsWith('점') ? n : `${n}점`);

export function toChangeFormView(d: ChangeForm): ChangeFormView | null {
  const m = d.membership;
  if (!m) return null;
  const teams = d.teams.map((t) => toTeam(t.course, t.days, t.leaderName));
  const returnOptions: Record<string, Team[]> = {};
  d.teams.forEach((t, i) => {
    returnOptions[teams[i].branch + teams[i].no] = t.returnOptions.map((c) => toTeam(c));
  });
  const exp = m.endDate ? toDate(m.endDate) : new Date(new Date().getFullYear() + 2, new Date().getMonth(), new Date().getDate());
  return {
    membershipId: m.id,
    ms: {
      name: m.name,
      start: m.startDate ? toDate(m.startDate) : null,
      exp,
      useEnd: m.maxEndDate ? toDate(m.maxEndDate) : null,
      left: m.remainingSessions ?? Infinity,
      wk: m.weeklyMaxSessions ?? d.teams.reduce((n, t) => n + t.days.length, 0),
      pp: changesLeft(d.remaining),
      plan: { teams: Infinity, perWeek: m.weeklyMaxSessions, twoBranch: undefined, fixed: m.premium, noRest: !m.deferralAllowed },
    },
    teams,
    returnOptions,
    teamCandidates: d.teamCandidates.map((c) => toTeam(c)),
    myBranch: m.branchName,
    myBranches: [...new Set([m.branchName, ...teams.map((t) => t.branch)])],
    branches: d.branches.map((b) => ({ key: b.name, name: withJeom(b.name), region: b.region ?? '기타' })),
    branchCode: Object.fromEntries(d.branches.map((b) => [b.name, b.code])),
    reasonCode: Object.fromEntries((d.reasons ?? []).map((r) => [r.label, r.code])),
  };
}

/** 신청서 — data 가 null 이면 이용 중인 이용권이 없어요 */
export function useChangeForm() {
  return useQuery({ queryKey: changeFormKeys.form, queryFn: ({ signal }) => fetchChangeForm({ signal }), select: toChangeFormView });
}

/** 옮길 지점의 수업 — 지점을 고른 뒤에 불러요 (code 가 null 이면 안 불러요) */
export function useChangeBranchCourses(code: string | null) {
  return useQuery({
    queryKey: changeFormKeys.branchCourses(code),
    queryFn: ({ signal }) => fetchChangeBranchCourses(code as string, { signal }),
    enabled: code !== null,
    select: (d) => d.courses.map((c) => toTeam(c)),
  });
}
