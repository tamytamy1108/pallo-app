/**
 * 연기 · 팀 · 지점 변경 신청서 (api/change-form.ts · api/use-change-form.ts) — 서버 남은 횟수 → 한 숫자(무제한 · 남음 · 0),
 * 서버 수업 → 화면 Team 모양, 신청서 → 화면 값, 가짜 서버 모양.
 */
import { fetchChangeBranchCourses, fetchChangeForm, type ChangeCourseOption, type ChangeForm } from '../change-form';
import { addedPerWeek, changesLeft, toChangeFormView, toTeam } from '../use-change-form';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

const COURSE: ChangeCourseOption = {
  courseId: 'c-1',
  title: '회화 영어',
  languageLabel: '영어',
  days: ['MONDAY', 'WEDNESDAY'],
  time: '19:00',
  branchCode: 'CF-A',
  branchName: '변경 지점',
};
const OTHER: ChangeCourseOption = { ...COURSE, courseId: 'c-2', title: '저녁 영어', days: ['TUESDAY', 'THURSDAY'], time: '20:00' };

/** 백엔드 ChangeFormV2Response 모양 */
const SERVER: ChangeForm = {
  membership: {
    id: 7,
    name: '변경권',
    branchCode: 'CF-A',
    branchName: '변경 지점',
    status: 'ACTIVE',
    startDate: '2026-07-01',
    endDate: '2026-10-29',
    maxEndDate: '2026-12-29',
    remainingSessions: 24,
    weeklyMaxSessions: 2,
    premium: false,
    deferralAllowed: true,
    branchTransferAllowed: true,
  },
  remaining: { holding: 2, courseChange: 1, combined: 2 },
  teams: [{ course: COURSE, days: ['WEDNESDAY'], leaderName: 'Julie', returnOptions: [OTHER] }],
  teamCandidates: [OTHER],
  branches: [{ code: 'CF-B', name: '옮길', region: '서울시' }],
  reasons: [{ code: 'TRAVEL', label: '여행' }],
};

describe('남은 변경 횟수 하나', () => {
  it('합산 풀이면 그 값 · 0 도 그대로', () => {
    expect(changesLeft({ holding: 2, courseChange: 1, combined: 2 })).toBe(2);
    expect(changesLeft({ holding: 0, courseChange: 0, combined: 0 })).toBe(0);
  });
  it('종류별이면 더 적게 남은 쪽 · 제한 없는 쪽은 빼요', () => {
    expect(changesLeft({ holding: 3, courseChange: 1, combined: null })).toBe(1);
    expect(changesLeft({ holding: null, courseChange: 2, combined: null })).toBe(2);
  });
  it('모두 null 이면 무제한 · remaining 이 없으면 0', () => {
    expect(changesLeft({ holding: null, courseChange: null, combined: null })).toBe(Infinity);
    expect(changesLeft(null)).toBe(0);
  });
});

describe('서버 신청서 → 화면', () => {
  it('수업 → Team (요일 글자 + 시간 · id · 레벨 없음)', () => {
    expect(toTeam(COURSE)).toEqual({ branch: '변경 지점', no: 'c-1', lang: '영어', when: '월수 19:00', pro: '', level: '' });
  });

  it('내 스터디는 내 참여 요일 · 리더 · 돌아올 후보는 팀 키로', () => {
    const v = toChangeFormView(SERVER)!;
    expect(v.teams).toEqual([{ branch: '변경 지점', no: 'c-1', lang: '영어', when: '수 19:00', pro: 'Julie', level: '' }]);
    expect(v.returnOptions['변경 지점c-1'].map((t) => t.no)).toEqual(['c-2']);
    expect(v.teamCandidates.map((t) => t.no)).toEqual(['c-2']);
  });

  it('멤버십 · 남은 횟수 · 지점', () => {
    const v = toChangeFormView(SERVER)!;
    expect(v.ms.pp).toBe(2);
    expect(v.ms.left).toBe(24);
    expect(v.ms.wk).toBe(2);
    expect(v.ms.exp).toEqual(new Date(2026, 9, 29));
    expect(v.ms.useEnd).toEqual(new Date(2026, 11, 29));
    expect(v.ms.plan.noRest).toBe(false);
    expect(v.myBranch).toBe('변경 지점');
    expect(v.myBranches).toEqual(['변경 지점']);
    expect(v.branches).toEqual([{ key: '옮길', name: '옮길점', region: '서울시' }]);
    expect(v.branchCode).toEqual({ 옮길: 'CF-B' });
    expect(v.membershipId).toBe(7);
    expect(v.reasonCode).toEqual({ 여행: 'TRAVEL' });
  });

  it('무제한 횟수 · 연기 불가 · 없는 값', () => {
    const v = toChangeFormView({
      ...SERVER,
      membership: { ...SERVER.membership!, deferralAllowed: false, remainingSessions: null, weeklyMaxSessions: null, maxEndDate: null },
      remaining: { holding: null, courseChange: null, combined: null },
    })!;
    expect(v.ms.pp).toBe(Infinity);
    expect(v.ms.plan.noRest).toBe(true);
    expect(v.ms.left).toBe(Infinity);
    expect(v.ms.wk).toBe(1);
    expect(v.ms.useEnd).toBeNull();
    expect(v.ms.plan.perWeek).toBeNull();
  });

  it('이용권 규칙은 서버 값만 — 팀당 주 횟수 = 주당 최대 횟수 · 팀 수 상한 없음 · 두 지점 없음 · 프리미엄', () => {
    const v = toChangeFormView({ ...SERVER, membership: { ...SERVER.membership!, weeklyMaxSessions: 3, premium: true } })!;
    expect(v.ms.plan).toEqual({ teams: Infinity, perWeek: 3, twoBranch: undefined, fixed: true, noRest: false });
  });

  it('팀을 더하면 늘어나는 주 횟수 — 주당 최대 횟수, 없으면 그 수업 요일 수', () => {
    const team = toTeam(OTHER);
    expect(addedPerWeek(toChangeFormView(SERVER)!.ms.plan, team)).toBe(2);
    const noWeekly = toChangeFormView({ ...SERVER, membership: { ...SERVER.membership!, weeklyMaxSessions: null } })!;
    expect(addedPerWeek(noWeekly.ms.plan, { when: '월수금 19:00' })).toBe(3);
  });

  it('이용 중인 멤버십이 없으면 null', () => {
    expect(toChangeFormView({ membership: null, remaining: null, teams: [], teamCandidates: [], branches: [], reasons: [] })).toBeNull();
  });
});

describe('가짜 서버', () => {
  it('신청서 — 내 스터디 · 남은 횟수 · 옮길 지점(내 지점 빼고)', async () => {
    const d = await fetchChangeForm();
    const v = toChangeFormView(d)!;
    expect(v.teams.length).toBeGreaterThan(0);
    expect(v.teamCandidates.every((c) => !v.teams.some((t) => t.when === c.when && t.branch === c.branch && t.no === c.no))).toBe(true);
    expect(v.branches.some((b) => v.myBranches.includes(b.key))).toBe(false);
  });

  it('지점 수업 — 고른 지점 수업만', async () => {
    const d = await fetchChangeForm();
    const code = d.branches[0].code;
    const { courses } = await fetchChangeBranchCourses(code);
    expect(courses.every((c) => c.branchCode === code)).toBe(true);
  });
});
