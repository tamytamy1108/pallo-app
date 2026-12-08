/**
 * 마이 탭 집계 (BFF) — `GET /app/api/v2/me/mypage` (백엔드 MobileMyPageV2Controller · MyPageV2Response).
 * 마이 화면의 칸을 한 번에 받아요: 캐릭터 · 스파크 · 팔로우 수 · 숫자 4칸 · PRO'S NOTE · 내 수업(프로) · 내 스터디 · 랭킹 요약 · 배지 · 내 활동 개수.
 * 숫자 · 순위 · 누구에게 어떤 칸을 보일지는 서버가 정해요. 이름 · 지점 · 회원 등급은 GET /me, 연동 대기 · 체험은 GET /me/branch-summary, 지점 안내는 각자 API.
 *
 * branchMember 가 false 면 랭킹 · 배지 아래를 '지점 회원이 되면 열려요' 칸으로 가려요 (GET /me memberAccessLevel 과 같은 판정 · UNREGISTERED 만 비회원).
 * 칸(proStats · proNote · myClasses · study · badges)이 null 이면 화면이 그 칸을 그리지 않아요 —
 * proStats · myClasses 가 오면 프로 마이(숫자 4칸 · 내 수업), proNote.sent 가 오면 [보낸 노트] 탭. 배지 칸은 앱에 보이는 배지가 하나도 없을 때만 null.
 * 칸 안의 숫자는 모두 서버 실제 값이에요 (0 이면 정말 0) — 스파크 = 장부 잔액(GET /me/sparks 와 같음) · 팔로우 = 팔로우 목록과 같은 수 ·
 * 연속 학습 = 학습 진도 오늘 목표(GET /me/progress today.streak)와 같은 값 · 찜한 모임 · 찜한 챌린지 = 내 활동 목록과 같은 수.
 * 칸 안의 null 은 '없음'일 때만 — 캐릭터 안 고름(avatar) · 이번 주 순위 없음 · 노트 없음(latest) · 테이블 모름(tableName) · 제한 없음(remaining*).
 * 랭킹 요약은 랭킹 화면(GET /ranking/members?period=WEEK · api/ranking.ts)과 같은 집계의 1~3위 · 내 순위예요.
 *
 * 가짜 서버는 기기에 남은 값(state/me · state/expressions · data/my · data/account)으로 같은 모양을 만들어요. 프로 숫자(proStats)는 프로(state/me pro)일 때 예시 값(mockProStats), proNote.sent 는 프로(state/me pro)일 때 예시 보낸 노트로 채워요.
 */
import { getNoteState } from '@/components/account/store';
import { addDays, getMembership, HELD_MEMBERSHIP, LANG_COLOR, LEAD_SINCE, MEMBERSHIP, MY_BRANCH, MY_LEAD_TEAMS, MY_OWN_LEVEL, MY_MEMBERSHIPS, MY_TEAMS, planRuleText, PLANS, PRO_NOTES, PRO_SENT_NOTES, STUDY_KIND, teamLabel, teamNameByNo, teamWeekdays, TODAY, usableText, type MembershipSeed, type Team } from '@/data/account';
import { findChallenge, getChallengeState } from '@/data/challenge';
import { followLists, MY_BADGES, rankPeople } from '@/data/my';
import { isMember } from '@/state/access';
import { getSavedExpressions } from '@/state/expressions';
import { getMe } from '@/state/me';
import { getStudyStreak } from '@/state/progress';

import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

export type MyPageRankEntry = {
  rank: number;
  /** 회원 code — 가짜 서버 예시 줄만 null (그땐 이름으로 프로필을 찾아요) */
  code: string | null;
  displayName: string;
  /** 연동된 지점 — 없으면 null */
  branchName: string | null;
  /** 서버가 합성한 아바타 얼굴 이미지 주소 (받은 그대로 써요) — 없으면 null 이라 이름으로 지은 기본 얼굴 */
  avatarPath: string | null;
  points: number;
};

export type MyPage = {
  /** 지점 회원인지 — false 면 마이 아래쪽 잠김 칸 · '이용권 · 결제 내역' 줄 · 지점 안내를 안 그려요 */
  branchMember: boolean;
  /** 내 캐릭터 (몸 = 팔로로 code). 가입 단계에서 아직 안 골랐으면 null */
  avatar: { palloloCode: string } | null;
  sparks: number;
  follow: { following: number; followers: number };
  stats: {
    streakDays: number;
    /** = ranking.me.rank (이번 주 포인트 0이면 null) */
    weekRank: number | null;
    /** 아직 안 끝난 번개(호스트 · 일반) + 정식 멤버인 활동 중 동아리 + 아직 안 끝난 이벤트(주최 · 참여 신청) */
    joinedMeetCount: number;
    badgeCount: number;
  };
  ranking: {
    period: 'WEEK';
    /** 이번 주 시작 (KST 월요일, 'YYYY-MM-DD') */
    weekStart: string;
    /** 1~3위 */
    podium: MyPageRankEntry[];
    me: { rank: number | null; points: number };
  };
  /** 프로 숫자 4칸 — 수업을 이끌 수 있는 사람이 아니면 null (회원 숫자 4칸을 그려요) */
  proStats: MyPageProStats | null;
  /** PRO'S NOTE 카드 — 지점 회원이 아니고 노트도 없으면 null */
  proNote: MyPageProNote | null;
  /** 내 수업 (이번 주 맡은 세션) — 프로가 아니면 null */
  myClasses: { weekStart: string; thisWeek: MyPageProClass[] } | null;
  /** 내 스터디 (이용권 · 듣는 팀) — 이용 중인 멤버십이 없으면 null. 멤버십이 여럿이면 studies 의 첫 번째 */
  study: MyPageStudy | null;
  /** 지점마다 따로 가진 멤버십 모두 (예: 하남점 PRO · 잠실점 PLUS) — 둘 이상이면 카드 위 지점 탭. 없으면(null · 빠짐) study 하나 */
  studies?: MyPageStudy[] | null;
  /** 리딩 팀 (프로) — 프로가 아니면 null. 프로가 스터디도 들으면(study) 카드 위 [리딩 팀 · 내 스터디] 탭 */
  leading?: MyPageLeading | null;
  /** 배지 미리보기 — 배지 모두 보기(GET /me/badges)와 같은 순서의 앞 4칸 (받은 것 · 못 받은 것). 보이는 배지가 없으면 null (칸을 안 그려요) */
  badges: { code: string; name: string; description: string; imageUrl: string | null; earned: boolean }[] | null;
  activity: {
    joinedMeetCount: number;
    savedMeetCount: number;
    savedChallengeCount: number;
    postCount: number;
    savedExpressionCount: number;
  };
};

/** 마이 화면은 지금 보낸 노트 · 받은 고마워요만 그려요 — 앞 두 칸은 참여 중(stats.joinedMeetCount) · 앱 학습(기기 진도)으로 바꿨어요 (2026-11-26) */
export type MyPageProStats = {
  /** 이번 달(KST) 리더로 출석한 세션 */
  sessionsThisMonth: number;
  /** 출석 체크 — 리더로 앱 QR 체크인해 실제 출석한 회차 수, 전체 기간 (관리자 대리 출석은 빠짐 · 연동된 지점 합산) */
  attendanceChecks: number;
  /** 출석률(%) — 이번 달 맡은 세션 중 '프로로 참여'로 출석한 비율 (0~100). 서버에 아직 없으면 null → '–' (2026-11-26) */
  attendanceRate?: number | null;
  /** 참여한 세션(누적) — 테이블 QR 에서 '프로로 참여'로 출석 체크한 세션 수, 전체 기간. 스텝 마이에 보여요 (2026-11-26) */
  sessionsTotal?: number | null;
  /** 보낸 노트 (전체 기간) */
  notesSent: number;
  /** 받은 고마워요 — 내가 보낸 노트들에 받은 고마워요 수, 전체 기간 (거두면 빠져요) */
  thanksReceived: number;
};

export type MyPageNotePreview = {
  id: string;
  /** 수업 날짜 KST 'YYYY-MM-DD' */
  date: string;
  courseTitle: string;
  branchName: string;
  /** 리더의 앱 표시명 (앱 미연동 리더면 회원 이름) */
  leaderName: string;
  questionCount: number;
  /** 첫 질문 — 질문이 없으면 null */
  previewQuestion: string | null;
  /** 받은 사람 수 */
  recipientCount: number;
  /** 그중 연 사람 수 — 보낸 노트에서만 (받은 노트는 0) */
  readCount: number;
  /** 고마워요 수 — 보낸 노트에서만 (받은 노트는 0) */
  thanksCount: number;
};

/** 받은 · 보낸 노트 상자 — latest 는 가장 최근 것, 하나도 없으면 null */
export type MyPageNoteBox = { total: number; latest: MyPageNotePreview | null };

export type MyPageProNote = {
  /** 받은 노트 중 안 연 것 ('새 노트 n') */
  unreadCount: number;
  received: MyPageNoteBox;
  /** 보낸 노트 — 프로가 아니면 null ([보낸 노트] [받은 노트] 탭을 안 그려요) */
  sent: MyPageNoteBox | null;
};

export type MyPageProClass = {
  courseId: string;
  /** KST 'YYYY-MM-DD' */
  date: string;
  /** 'HH:mm' */
  time: string;
  courseTitle: string;
  /** 서버가 실어 주는 언어 이름 (예: 영어) */
  languageLabel: string;
  branchName: string;
  /** 앉은 테이블 — 아직 안 열린 회차라 모르면 null */
  tableName: string | null;
  /** 그날 오는 참여자 수 */
  studentCount: number;
};

export type DayOfWeekName = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

export type MyPageStudyTeam = {
  courseId: string;
  courseTitle: string;
  languageLabel: string;
  /** 내가 오는 요일 (월요일부터) */
  days: DayOfWeekName[];
  /** 'HH:mm' */
  time: string;
  /** 맡은 리더 — 없으면 null */
  leaderName: string | null;
  /** 이 팀의 지점 (두 지점을 같이 다니는 프리미엄 · CVVIP+) — 없으면 study.branchName */
  branchName?: string | null;
};

/** 멤버십 종류 — 보통 멤버십 · 프로 혜택(프로가 멤버로 스터디를 들어요) · 서포터 스텝(워킹 · 기타 스텝으로 등록된 사람) */
export type MyPageStudyKind = 'MEMBERSHIP' | 'PRO_BENEFIT' | 'SUPPORTER';

/** 리딩 팀 (프로) — 리딩 시작한 날 · 지점 · 맡은 팀 (요일 · 시간) */
export type MyPageLeading = {
  /** 리딩 시작한 날 KST 'YYYY-MM-DD' */
  since: string;
  branchName: string;
  teams: MyPageStudyTeam[];
};

export type MyPageStudy = {
  /** 멤버십 종류 — 없으면 MEMBERSHIP. 프로 혜택 · 서포터 스텝은 앱에서 연기 · 팀 · 지점 이동을 신청하지 않아요 (매니저에게 직접) */
  kind?: MyPageStudyKind;
  /** 프로 혜택: 멤버였다가 프로가 된 사람의 원래 멤버십 (무한 홀딩) — 처음부터 프로면 null */
  heldMembership?: { name: string; since: string; leftText: string } | null;
  /** 프로 혜택 · 서포터 스텝: 본인 레벨 (멤버로 참여하는 레벨 · 예: 'Intermediate 2' → Lv.2) */
  level?: string | null;
  membershipId: number;
  membershipName: string;
  branchName: string;
  /** 'YYYY-MM-DD' */
  startDate: string;
  endDate: string;
  /** 남은 연기 · 팀 변경 횟수 — null 이면 제한 없음 */
  remainingHoldingCount: number | null;
  remainingCourseChangeCount: number | null;
  /** 사용 가능 기간 글 ('3년' · '7.5개월') — 남은 횟수 · 연기 · 변경을 이 기간 안에 써요. 없으면 기간 글 없이 횟수만 */
  usablePeriod?: string | null;
  /** 멤버십 정책 한 줄 (예: '최대 3팀 · 주 4회') — 없으면 팀 수 · 요일 수로 보여요 */
  planRule?: string | null;
  teams: MyPageStudyTeam[];
};

/** 언어 이름 → 점 색 (모르는 언어는 영어 색) */
export const langColor = (label: string): string => (LANG_COLOR as Record<string, string>)[label] ?? LANG_COLOR.영어;

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** 예시 노트 · 수업의 '월/일'을 올해 날짜로 */
const isoMD = (m: number, d: number) => `${TODAY.getFullYear()}-${pad(m)}-${pad(d)}`;
/** data/account DOW 번호(일=0) → 서버 요일 이름 */
const DOW_NAME: DayOfWeekName[] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
/** 월요일 = 0 */
const monFirst = (d: DayOfWeekName) => (DOW_NAME.indexOf(d) + 6) % 7;

/** 가짜 서버: PRO'S NOTE 카드 (예시 노트 · 기기에 남은 읽음 표시) */
/** 가짜 서버: 프로 숫자 — 출석 체크는 예시 값, 보낸 노트 · 받은 고마워요는 예시 보낸 노트에서 */
export function mockProStats(): MyPageProStats {
  return {
    sessionsThisMonth: 6,
    attendanceChecks: 23,
    notesSent: PRO_SENT_NOTES.length,
    thanksReceived: PRO_SENT_NOTES.reduce((a, n) => a + n.thanksN, 0),
  };
}

export function mockProNote(): MyPageProNote {
  const read = getNoteState().read;
  const got = PRO_NOTES[0];
  return {
    unreadCount: PRO_NOTES.filter((n) => n.isNew && !read[n.id]).length,
    received: {
      total: PRO_NOTES.length,
      latest: got
        ? {
            id: got.id,
            date: isoMD(got.m, got.d),
            courseTitle: teamNameByNo(got.team),
            branchName: MY_BRANCH,
            leaderName: got.pro,
            questionCount: got.items.length,
            previewQuestion: got.items[0]?.[1] ?? null,
            recipientCount: 0,
            readCount: 0,
            thanksCount: 0,
          }
        : null,
    },
    sent: getMe().pro ? mockSentBox() : null,
  };
}

/** 가짜 서버: 프로가 보낸 노트 상자 (예시 보낸 노트 · 읽은 사람 · 고마워요) */
function mockSentBox(): MyPageNoteBox {
  const s = PRO_SENT_NOTES[0];
  return {
    total: PRO_SENT_NOTES.length,
    latest: s
      ? {
          id: s.id,
          date: isoMD(s.m, s.d),
          courseTitle: teamNameByNo(s.team),
          branchName: MY_BRANCH,
          leaderName: getMe().name,
          questionCount: s.items.length,
          previewQuestion: s.items[0]?.[1] ?? null,
          recipientCount: s.total,
          readCount: s.readN,
          thanksCount: s.thanksN,
        }
      : null,
  };
}

/** 팀 예시 → 서버 팀 칸 */
const studyTeam = (t: Team): MyPageStudyTeam => ({
  courseId: t.branch + t.no,
  courseTitle: teamLabel(t),
  languageLabel: t.lang,
  days: teamWeekdays(t)
    .map((i) => DOW_NAME[i])
    .sort((a, b) => monFirst(a) - monFirst(b)),
  time: t.when.split(' ')[1] ?? '',
  leaderName: t.pro || null,
  branchName: t.branch,
});

/** 가짜 서버: 멤버십 하나 (예시 이용권 · 그 멤버십으로 듣는 팀) */
function membershipStudy(id: number, seed: MembershipSeed, branch: string, teams: Team[]): MyPageStudy {
  const ms = getMembership(seed, teams.length);
  const left = ms.pp === Infinity ? null : ms.pp;
  return {
    membershipId: id,
    membershipName: ms.name,
    branchName: branch,
    startDate: iso(ms.start),
    endDate: iso(ms.exp),
    remainingHoldingCount: left,
    remainingCourseChangeCount: left,
    usablePeriod: usableText(ms.plan.usableMonths),
    planRule: planRuleText(ms.plan),
    teams: teams.map(studyTeam),
  };
}

/** 가짜 서버: 내 스터디 (개발용 사람마다 · data/account) — 지점마다 멤버십이면 여럿, 프로는 프로 혜택, 서포터 스텝은 서포터 스텝 멤버십 */
export function mockStudies(): MyPageStudy[] {
  if (MY_MEMBERSHIPS.length) {
    return MY_MEMBERSHIPS.map((m, i) =>
      membershipStudy(
        i + 1,
        m.seed,
        m.branch,
        MY_TEAMS.filter((t) => t.branch === m.branch),
      ),
    );
  }
  const base = membershipStudy(1, MEMBERSHIP, MY_BRANCH, MY_TEAMS);
  if (STUDY_KIND === 'PRO_BENEFIT') {
    return [
      {
        ...base,
        kind: 'PRO_BENEFIT',
        membershipName: '프로 혜택',
        startDate: iso(LEAD_SINCE),
        remainingHoldingCount: null,
        remainingCourseChangeCount: null,
        planRule: null,
        heldMembership: HELD_MEMBERSHIP ? { name: PLANS[HELD_MEMBERSHIP.plan].name, since: iso(HELD_MEMBERSHIP.since), leftText: HELD_MEMBERSHIP.leftText } : null,
        level: MY_OWN_LEVEL
      },
    ];
  }
  if (STUDY_KIND === 'SUPPORTER') {
    return [{ ...base, kind: 'SUPPORTER', membershipName: '서포터 스텝', remainingHoldingCount: null, remainingCourseChangeCount: null, planRule: null, level: MY_OWN_LEVEL }];
  }
  return [base];
}

/** 가짜 서버: 내 스터디 하나 (첫 멤버십) */
export function mockStudy(): MyPageStudy {
  return mockStudies()[0] ?? membershipStudy(1, MEMBERSHIP, MY_BRANCH, MY_TEAMS);
}

/** 가짜 서버: 리딩 팀 (개발용 프로) */
export function mockLeading(): MyPageLeading | null {
  if (!MY_LEAD_TEAMS.length) return null;
  return { since: iso(LEAD_SINCE), branchName: MY_BRANCH, teams: MY_LEAD_TEAMS.map(studyTeam) };
}

/** 가짜 서버: 이번 주 맡은 세션 (리딩 팀의 이번 주 요일마다) */
export function mockMyClasses(monday: Date): NonNullable<MyPage['myClasses']> {
  const thisWeek = MY_LEAD_TEAMS.flatMap((t, ti) =>
    teamWeekdays(t).map((dow) => {
      const day = addDays(monday, (dow + 6) % 7);
      return { courseId: t.branch + t.no, date: iso(day), time: t.when.split(' ')[1] ?? '', courseTitle: teamLabel(t), languageLabel: t.lang, branchName: t.branch, tableName: `${ti + 1}번 테이블`, studentCount: 0 };
    }),
  ).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { weekStart: iso(monday), thisWeek };
}

/** 가짜 서버: 기기에 남은 값으로 같은 모양을 만들어요 */
export function mockMyPage(): MyPage {
  const me = getMe();
  const rows = rankPeople('w', me);
  const myRank = me.weekPoints > 0 ? rows.findIndex((r) => r.me) + 1 : null;
  // 팔로우 수는 팔로우 목록 시트(followLists)와 같은 수
  const lists = followLists(me.name, me, me.following);
  // 서버처럼 배지 모두 보기와 같은 순서의 앞 4칸
  const badges = MY_BADGES;
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  const member = isMember(me);
  const chal = getChallengeState();
  return {
    branchMember: member,
    avatar: null,
    sparks: me.sparks,
    follow: { following: lists.fing.length, followers: lists.fer.length },
    stats: { streakDays: getStudyStreak(), weekRank: myRank, joinedMeetCount: me.joinedMeets, badgeCount: MY_BADGES.filter((b) => b.on).length },
    // 서버처럼 유저 정보로 정해요 — 프로(GET /me pro)면 프로 숫자, 아니면 null (앱은 판정하지 않고 받은 대로 그려요)
    proStats: me.pro ? mockProStats() : null,
    proNote: member ? mockProNote() : null,
    myClasses: member && MY_LEAD_TEAMS.length ? mockMyClasses(monday) : null,
    study: member ? mockStudy() : null,
    studies: member ? mockStudies() : null,
    leading: member ? mockLeading() : null,
    ranking: {
      period: 'WEEK',
      weekStart: iso(monday),
      podium: rows
        .filter((r) => !r.me)
        .slice(0, 3)
        .map((r, i) => ({ rank: i + 1, code: null, displayName: r.n, branchName: r.b, avatarPath: null, points: r.pt })),
      me: { rank: myRank, points: me.weekPoints },
    },
    badges: badges.slice(0, 4).map((b) => ({ code: b.code, name: b.name, description: b.desc, imageUrl: null, earned: b.on })),
    activity: {
      joinedMeetCount: me.joinedMeets,
      savedMeetCount: me.savedMeets,
      savedChallengeCount: Object.keys(chal.saved).filter((id) => findChallenge(chal, id)).length,
      postCount: me.postCount,
      savedExpressionCount: getSavedExpressions().length,
    },
  };
}

/**
 * 서버 멤버십 이용 기간은 정하지 않으면 null 이에요 (백엔드 UsagePeriod — 날짜 없이 바로 이용 중인 멤버십).
 * 화면은 늘 날짜 글로 그려서(replaceAll) null 이면 마이 탭이 멈춰요 → 빈 글로 바꿔 받아요.
 */
type ServerStudy = Omit<MyPageStudy, 'startDate' | 'endDate'> & { startDate: string | null; endDate: string | null };
const withDates = (s: ServerStudy): MyPageStudy => ({ ...s, startDate: s.startDate ?? '', endDate: s.endDate ?? '' });

/** GET /me/mypage */
export function fetchMyPage({ signal }: Opts = {}): Promise<MyPage> {
  if (apiConfig.useMock) return mock('myPage', mockMyPage);
  return http
    .get<Omit<MyPage, 'study' | 'studies'> & { study: ServerStudy | null; studies?: ServerStudy[] | null }>('/me/mypage', { signal })
    .then((p) => ({ ...p, study: p.study ? withDates(p.study) : null, studies: p.studies ? p.studies.map(withDates) : p.studies }));
}

/** 내 스터디 칸의 탭 하나 — 리딩 팀(프로) 또는 멤버십 하나 */
export type StudyTab = { key: string; label: string } & ({ kind: 'lead'; lead: MyPageLeading } | { kind: 'study'; study: MyPageStudy });

/**
 * 마이 · 내 스터디 전체 보기의 탭: 리딩 팀(프로) → 멤버십(지점마다 따로면 지점 이름, 하나면 '내 스터디').
 * 탭이 하나면 카드 위 탭 없이 그 카드만. 아무것도 없으면 빈 목록 (칸을 안 그려요).
 */
export function studyTabsOf(page: Pick<MyPage, 'study' | 'studies' | 'leading'>): StudyTab[] {
  const studies = page.studies?.length ? page.studies : page.study ? [page.study] : [];
  const lead: StudyTab[] = page.leading ? [{ key: 'lead', label: '리딩 팀', kind: 'lead', lead: page.leading }] : [];
  return [...lead, ...studies.map((s): StudyTab => ({ key: `ms-${s.membershipId}`, label: studies.length > 1 ? s.branchName : '내 스터디', kind: 'study', study: s }))];
}

/** 칸 제목: 리딩 팀만 · 리딩 팀 · 내 스터디 · 내 스터디 */
export function studySectionTitle(tabs: StudyTab[]): string {
  const lead = tabs.some((t) => t.kind === 'lead');
  const study = tabs.some((t) => t.kind === 'study');
  return lead && study ? '리딩 팀 · 내 스터디' : lead ? '리딩 팀' : '내 스터디';
}
