/**
 * 마이 B 가짜 데이터: 멤버십 · 수강 팀 · 지점 · PRO'S NOTE · 설정 기본값 · 이용권 · 결제 · 고객센터 · 약관.
 * 값은 프로토타입(prototype/index.html 의 PLANS · MS · MY_TEAMS · teamsOf · PN · SET0 · PASS_LOG · PAYS · FAQ · ASKS · TERMS · MYREP)과 같아요.
 * 맞는 API (docs/appendix/api-inventory.md): 30 `/me/settings` · 37 `/me/membership` · `/me/teams` · 38 `/branches/:id/teams`
 *   · 39 `/me/change-requests` · 40 `/me/membership/hold` · 42 `/me/pass-usage` · 44 `/me/pro-notes`
 *   · 45 `/pro-notes/:id/thanks` · 46 `/me/level-change-requests` · 93 `/faq` · 94 `/me/inquiries` · 95 `/terms` · `DELETE /me`
 * 금액 · 횟수 · 약관 문안은 모두 예시예요 (docs/appendix/prototype-only.md 6).
 */
import { Colors } from '@/constants/theme';
import { devProfile } from '@/lib/dev-profile';

// ---------- 날짜 도우미 ----------

/**
 * 오늘 (기기 날짜의 0시). 예전엔 프로토타입 기준일(11/11)로 고정해서, 실제 오늘(11/25)에 '2주 뒤(11/25)부터'처럼 오늘이 2주 뒤로 보였어요.
 * 서버가 생기면 서버 시각으로 바꿔요.
 */
const NOW = new Date();
export const TODAY = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
export const DOW = ['일', '월', '화', '수', '목', '금', '토'] as const;

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** 2026.07.01 */
export const ymd = (d: Date) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
/** 11/25(수) */
export const fmtDay = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]})`;

// ---------- 이용권 (멤버십) ----------

export type PlanKey = 'plus' | 'pro' | 'promax' | 'cvvip' | 'premium';
export type Plan = {
  name: string;
  /** 총 기간 = 유료 + 무료 (개월) */
  months: number;
  paidMonths: number;
  freeMonths: number;
  /** 팀 1개의 주 참여 횟수 (프리미엄은 늘 주 4회) */
  perWeek: number;
  total: number;
  /** 연기 · 변경 가능 횟수 (Infinity = 무제한) */
  changes: number;
  /**
   * 사용 가능 기간 (개월) — 이 기간 안에 남은 횟수 · 연기 · 변경을 다 써요 (멤버십마다 달라요).
   * 정해진 값 (2026-11-28): PLUS 7.5개월 · PRO 15개월 · PRO MAX 3년 · PREMIUM 3년 · CVVIP+ 무제한(Infinity).
   */
  usableMonths: number;
  /** 연기(잠깐 쉬어가기)를 할 수 없는 멤버십 (CVVIP+ · 2026-11-28) — 버튼은 흐리게 · 누르면 안내 */
  noRest?: boolean;
  /** 최대 팀 수 */
  teams: number;
  /** 프리미엄: 늘 3팀 · 팀은 바꾸기만 */
  fixed?: boolean;
  perWeekText?: string;
  /**
   * 두 지점 같이 다니기 (지점 이동 때 '아예 옮기기' · '두 지점 같이' 중에서 골라요 · 지점은 2곳까지)
   * teams: 지점마다 최대 팀 수까지 (프리미엄 3팀 · 출석은 두 지점 합쳐 주 MULTI_BRANCH_WEEK_MAX회까지)
   * oneEach: 지점마다 1팀씩 (CVVIP+ · 원래 2팀을 두 지점에 나눠 들어요)
   */
  twoBranch?: 'teams' | 'oneEach';
};
/** 두 지점을 같이 다닐 때 출석은 합쳐서 주 4회까지 */
export const MULTI_BRANCH_WEEK_MAX = 4;

// 프로토타입 PLANS: 한 달 = 주 참여 × 4회, 유료분부터 써요 · 금액은 앱에 보여 주지 않아요
export const PLANS: Record<PlanKey, Plan> = {
  plus: { name: 'PLUS', months: 5, paidMonths: 4, freeMonths: 1, perWeek: 2, total: 40, changes: 3, usableMonths: 7.5, teams: 3 },
  pro: { name: 'PRO', months: 10, paidMonths: 6, freeMonths: 4, perWeek: 2, total: 80, changes: 6, usableMonths: 15, teams: 3 },
  promax: { name: 'PRO MAX', months: 18, paidMonths: 10, freeMonths: 8, perWeek: 2, total: 144, changes: Infinity, usableMonths: 36, teams: 3 },
  // CVVIP+: 2팀 · 기간 · 횟수 · 변경 횟수는 아직 정해지지 않아 프로맥스와 같게 둔 예시예요
  cvvip: { name: 'CVVIP+', months: 18, paidMonths: 10, freeMonths: 8, perWeek: 2, total: 144, changes: Infinity, usableMonths: Infinity, noRest: true, teams: 2, twoBranch: 'oneEach' },
  premium: { name: 'PREMIUM', months: 24, paidMonths: 13, freeMonths: 11, perWeek: 4, total: 384, changes: Infinity, usableMonths: 36, teams: 3, fixed: true, perWeekText: '주 4회 · 꼭 3팀에서', twoBranch: 'teams' },
};

/** 이용권 하나 (프로토타입 MS) */
export type MembershipSeed = { plan: PlanKey; start: Date; used: number; changesUsed: number };
/** 내 이용권 (프로토타입 MS) — 개발용 '지점마다 멤버십'은 하남점 PRO (잠실점 PLUS 는 MY_MEMBERSHIPS) */
export const MEMBERSHIP: MembershipSeed =
  devProfile === 'two-ms' ? { plan: 'pro', start: new Date(2026, 2, 1), used: 30, changesUsed: 3 } : { plan: 'premium', start: new Date(2026, 6, 1), used: 40, changesUsed: 2 };

// ---------- 팀 · 지점 ----------

export type TeamLang = '영어' | '일본어' | '중국어' | '스페인어';
export type Team = {
  branch: string;
  /** 지점 안 팀 번호 (예: 3팀) */
  no: string;
  lang: TeamLang;
  /** '화목 19:30' — 요일 글자 + 시작 시각 */
  when: string;
  pro: string;
  level: string;
  /** 남은 자리 (0이면 못 골라요) */
  seats?: number;
};

export const TEAM_LANGS: TeamLang[] = ['영어', '일본어', '중국어', '스페인어'];
/** 언어 색 (DESIGN.md · 프로토타입 LG_LANGC) */
export const LANG_COLOR: Record<TeamLang, string> = { 영어: Colors.langEn, 일본어: Colors.langJa, 중국어: Colors.langZh, 스페인어: Colors.langEs };

export const MY_BRANCH = '하남점';

/** 회원 예시 팀 (프리미엄 · 하남점 2팀 + 잠실점 1팀) */
const MEMBER_TEAMS: Team[] = [
  { branch: MY_BRANCH, no: '3팀', lang: '영어', when: '화목 19:30', pro: 'Julie', level: 'Intermediate 2' },
  { branch: MY_BRANCH, no: '5팀', lang: '영어', when: '월수 21:00', pro: 'Sunny', level: 'Intermediate 2' },
  { branch: '잠실점', no: '8팀', lang: '일본어', when: '토 11:00', pro: 'Ken', level: 'Intermediate 2' },
];

/**
 * 수강 중인 팀 — 개발용 사람마다 (lib/dev-profile): 회원 = 프리미엄 두 지점 3팀 · 지점마다 멤버십 = 하남점 1팀 + 잠실점 1팀
 * · 프로(멤버였어요) = 등록된 멤버 팀 1팀 · 프로(처음부터) · 서포터 스텝 = 등록된 팀 없음 (팀 상관없이 출석)
 */
export const MY_TEAMS: Team[] =
  devProfile === 'two-ms'
    ? [
        { branch: MY_BRANCH, no: '5팀', lang: '영어', when: '월수 21:00', pro: 'Sunny', level: 'Intermediate 2' },
        { branch: '잠실점', no: '8팀', lang: '일본어', when: '화목 20:00', pro: 'Ken', level: 'Beginner 1' },
      ]
    : devProfile === 'pro-member'
      ? [{ branch: MY_BRANCH, no: '11팀', lang: '영어', when: '월수 20:00', pro: 'Sunny', level: 'Intermediate 2' }]
      : devProfile === 'pro' || devProfile === 'supporter'
        ? []
        : MEMBER_TEAMS;

/** 지점마다 따로 가진 멤버십 (개발용 '지점마다 멤버십') — 없으면 MEMBERSHIP 하나 */
export const MY_MEMBERSHIPS: { branch: string; seed: MembershipSeed }[] =
  devProfile === 'two-ms'
    ? [
        { branch: MY_BRANCH, seed: MEMBERSHIP },
        { branch: '잠실점', seed: { plan: 'plus', start: new Date(2026, 8, 1), used: 12, changesUsed: 1 } },
      ]
    : [];

/** 프로 (개발용 프로 두 사람): 리딩 시작한 날 · 리딩 팀 · 본인 레벨(멤버로 참여하는 레벨) · 홀딩 중인 멤버십 */
export const IS_DEV_PRO = devProfile === 'pro' || devProfile === 'pro-member';
export const LEAD_SINCE = new Date(2025, 2, 4);
export const MY_LEAD_TEAMS: Team[] = IS_DEV_PRO
  ? [
        { branch: MY_BRANCH, no: '5팀', lang: '영어', when: '월수 21:00', pro: '', level: 'Intermediate 2' },
        { branch: MY_BRANCH, no: '3팀', lang: '영어', when: '화목 19:30', pro: '', level: 'Intermediate 2' },
        { branch: MY_BRANCH, no: '8팀', lang: '일본어', when: '토 11:00', pro: '', level: 'Beginner 2' },
      ]
  : [];
export const MY_OWN_LEVEL = 'Intermediate 2';
/** 멤버였다가 프로가 되면 멤버십은 무한 홀딩 (2026-12-01 사용자) */
export const HELD_MEMBERSHIP: { plan: PlanKey; since: Date; leftText: string } | null = devProfile === 'pro-member' ? { plan: 'premium', since: new Date(2026, 10, 1), leftText: '1년 8개월' } : null;
/** 서버 멤버십 종류: 보통 · 프로 혜택(프로) · 서포터 스텝(워킹 · 기타 스텝) */
export const STUDY_KIND: 'MEMBERSHIP' | 'PRO_BENEFIT' | 'SUPPORTER' = IS_DEV_PRO ? 'PRO_BENEFIT' : devProfile === 'supporter' ? 'SUPPORTER' : 'MEMBERSHIP';

/** 내 지점: 수업을 듣는 지점 모두 (두 지점을 같이 다니면 둘 다 · 등록 지점이 먼저) */
export const MY_BRANCHES: string[] = [...new Set([MY_BRANCH, ...MY_TEAMS.map((t) => t.branch)])];

/** 지점 목록 [이름, 권역] (프로토타입 LG_BRS · LG_BREG) */
export const BRANCH_REGIONS = ['서울', '경기', '충청', '경상'] as const;
export const BRANCHES: [string, (typeof BRANCH_REGIONS)[number]][] = [
  ['가산', '서울'], ['연신내', '서울'], ['영등포', '서울'], ['잠실점', '서울'],
  ['구리다산점', '경기'], ['김포점', '경기'], ['범계', '경기'], ['부천', '경기'], ['분당점', '경기'], ['수원영통점', '경기'], ['수지점', '경기'], ['일산', '경기'], ['하남점', '경기'],
  ['대전 둔산점', '충청'], ['대전 은행점', '충청'], ['천안 불당점', '충청'], ['천안 신부점', '충청'],
  ['구미점', '경상'], ['대구 달서점', '경상'], ['대구동성로', '경상'], ['대구일본어중국어점', '경상'], ['부산 수영점', '경상'], ['부산대점', '경상'], ['울산점', '경상'], ['창원', '경상'],
];

const MY_BRANCH_TEAMS: [string, TeamLang, string, string, number][] = [
  ['1팀', '영어', '월수 19:30', 'Leo', 2], ['2팀', '영어', '화목 10:00', 'Emma', 3], ['3팀', '영어', '화목 19:30', 'Julie', 1], ['4팀', '영어', '토 14:00', 'Alex', 0],
  ['5팀', '영어', '월수 21:00', 'Sunny', 2], ['6팀', '영어', '화목 21:00', 'Mia', 4], ['7팀', '일본어', '월수 20:00', 'Yuki', 3], ['8팀', '일본어', '토 11:00', 'Ken', 2],
  ['9팀', '중국어', '화목 20:00', 'Lin', 2], ['10팀', '스페인어', '토 15:00', 'Ana', 3],
];

/** 그 지점의 팀 · 남은 자리 (프로토타입 teamsOf: 다른 지점은 이름으로 늘 같은 예시를 만들어요) */
export function teamsOf(branch: string): Team[] {
  if (branch === MY_BRANCH) return MY_BRANCH_TEAMS.map(([no, lang, when, pro, seats]) => ({ branch, no, lang, when, pro, level: 'Intermediate 2', seats }));
  const h = [...branch].reduce((a, c) => a + c.charCodeAt(0), 0);
  const T = ['월수 10:00', '월수 19:30', '월수 21:00', '화목 10:00', '화목 19:30', '화목 21:00', '토 10:00', '토 14:00'];
  const P = ['Chloe', 'Noah', 'Hana', 'Ryan', 'Jin', 'Kate', 'Tom', 'Yuna', 'Ben', 'Sora'];
  return Array.from({ length: 5 + (h % 3) }, (_, k) => ({
    branch,
    no: `${k + 1}팀`,
    lang: k < 3 ? '영어' : TEAM_LANGS[(h + k) % 4],
    when: T[(h + k * 3) % 8],
    pro: P[(h + k) % 10],
    level: (h + k) % 3 ? 'Intermediate 2' : 'Intermediate 1',
    seats: (h + k * 2) % 5,
  }));
}

/** 19:30 → '7시 30분' · 10:00 → '오전 10시' (프로토타입 cgHour) */
export function hourLabel(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${h < 12 ? '오전 ' : ''}${h > 12 ? h - 12 : h}시${m ? ` ${m}분` : ''}`;
}
/** 전산 표기 팀 이름 · 예) 영어 화목 7시 30분 (프로토타입 tLabel) */
export function teamLabel(t: Pick<Team, 'lang' | 'when'>) {
  const [days, time] = t.when.split(' ');
  return `${t.lang} ${days} ${hourLabel(time)}`;
}
/** '화목 19:30' → [2, 4] (요일 번호) */
export const teamWeekdays = (t: Pick<Team, 'when'>) =>
  [...t.when.split(' ')[0]].map((c) => (DOW as readonly string[]).indexOf(c)).filter((i) => i >= 0);
/** 레벨 짧은 이름 · 'Intermediate 2' → 'Lv.2' (숫자가 없으면 그대로) */
export const levelShort = (level: string) => {
  const n = level.match(/(\d+)\s*$/);
  return n ? `Lv.${n[1]}` : level;
};
/** 레벨 숫자 · 'Intermediate 2' → 2 (숫자가 없으면 null) */
export const levelNo = (level: string) => {
  const n = level.match(/(\d+)\s*$/);
  return n ? Number(n[1]) : null;
};
/** 가장 낮은 · 높은 레벨 */
export const LEVEL_MIN = 0;
export const LEVEL_MAX = 4;
/**
 * 들어갈 수 있는 레벨인지. 기본은 내 레벨과 같은 팀만.
 * 지점 이동(wide)만 맨 끝 레벨을 한 칸 넓혀요 — 레벨 0은 1까지, 레벨 4는 3까지.
 * 다른 지점엔 맨 끝 레벨 팀이 없을 수 있어서예요 (UI 에는 이 설명을 보여 주지 않아요 · 서버도 같은 규칙으로 걸러 주세요).
 */
export function levelFits(mine: string, team: string, wide = false) {
  if (mine === team) return true;
  const a = levelNo(mine);
  const b = levelNo(team);
  if (!wide || a == null || b == null) return false;
  return (a === LEVEL_MIN && b === LEVEL_MIN + 1) || (a === LEVEL_MAX && b === LEVEL_MAX - 1);
}
/** 같은 지점 · 같은 언어 · 같은 레벨 스터디가 있는 다른 팀 (연기 뒤 옮겨 돌아갈 곳 · 자리 수는 보지 않아요 · 이미 듣는 팀은 빼요) */
export function sameLevelTeams(t: Team, mine: Team[]): Team[] {
  return teamsOf(t.branch).filter((x) => x.lang === t.lang && x.level === t.level && !mine.some((m) => m.branch === x.branch && m.no === x.no));
}
/** 팀 번호 → 이름 (내 팀 · 내 지점 팀) */
export function teamNameByNo(no: string) {
  const t = MY_TEAMS.find((x) => x.no === no) ?? teamsOf(MY_BRANCH).find((x) => x.no === no);
  return t ? teamLabel(t) : '';
}

// ---------- 연기 · 팀 · 지점 변경 ----------

export type ChangeKind = 'rest' | 'team' | 'branch' | 'add';
/** [고르는 카드 이름, 신청 종류] (프로토타입 CG_KIND) */
export const CHANGE_KIND: Record<ChangeKind, [string, string]> = {
  rest: ['잠깐 쉬어가기', '연기'],
  team: ['팀 바꾸기', '팀 변경'],
  branch: ['지점 옮기기', '지점 이동'],
  add: ['팀 하나 더하기', '팀 추가'],
};
/** 연기는 시작일 ~ 복귀일로 골라요 · 최소 2주 (14일 · 16일 · 19일 다 돼요) */
export const REST_MIN_DAYS = 14;
/** 금요일은 휴무라 시작 · 복귀로 고를 수 없어요 */
export const CLOSED_WEEKDAY = 5;
/** 연기 사유 (2주 ~ 1달 · 고른 뒤 자세한 내용을 꼭 적어요) */
export const REST_REASONS = ['출장', '여행', '바쁜 일정', '건강', '그 밖의 사유'] as const;
/** 1달 넘게 쉬는 사유 (출산 · 군 입대 같은 특별한 경우만 · 고른 뒤 자세한 내용을 꼭 적고, 운영진이 확인해요) */
export const REST_LONG_REASONS = ['출산', '군 입대', '그 밖의 사유'] as const;
export type RestLongReason = (typeof REST_LONG_REASONS)[number];
/** 1달 넘게 쉴 때 적는 사유의 최소 글자 수 */
export const REST_REASON_MIN = 5;
/** 1달 넘게 쉴 때 고를 수 있는 가장 긴 기간 (개월) */
export const REST_LONG_MAX_MONTHS = 24;
/** 새 일정(팀 · 지점 변경 · 팀 추가)은 오늘 + 2주부터 */
export const CHANGE_MIN = addDays(TODAY, 14);
/** 쉬어가기는 내일부터 (오늘은 고를 수 없어요) */
export const REST_MIN = addDays(TODAY, 1);
/** n달 뒤 같은 날 (말일이 없으면 그 달 말일로) */
export function addMonths(d: Date, n: number) {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
}
/** 사용 가능 기간이 끝나는 날 (시작 + usableMonths · 7.5개월은 7달 + 15일) · 무제한이면 null */
export function usableEnd(start: Date, months: number): Date | null {
  if (months === Infinity) return null;
  const whole = Math.floor(months);
  return addDays(addMonths(start, whole), Math.round((months - whole) * 30));
}
/** 달력 달 번호: 2026년 1월 = 0 (2027년 1월 = 12) */
export const monIdx = (d: Date) => (d.getFullYear() - 2026) * 12 + d.getMonth();

// ---------- PRO'S NOTE ----------

export type ProNoteTag = '표현' | '바로잡기' | '뜻' | '질문';
/** [태그, 제목, 설명, 예문들] */
export type ProNoteItem = [ProNoteTag, string, string, string[]];
export type ProNote = { id: string; m: number; d: number; wd: string; team: string; when: string; pro: string; isNew?: boolean; items: ProNoteItem[]; bye: string };

/** 오늘 준비 중인 노트 (프로토타입 PN_WAIT) */
export const PN_WAIT = { team: '5팀', when: '월수 21:00', pro: 'Sunny', end: '22:20' };

export const PRO_NOTES: ProNote[] = [
  {
    id: 'pn4', m: 11, d: 10, wd: '월', team: '5팀', when: '월수 21:00', pro: 'Sunny', isNew: true,
    items: [
      ['표현', "I'm running late", "약속에 늦을 것 같을 때 미리 알리는 말이에요. 이미 늦었으면 I'm late.", ["Sorry, I'm running late. I'll be there in 10 minutes."]],
      ['바로잡기', 'I very like it → I really like it', 'very는 like 같은 동사 앞에 못 와요. really나 a lot을 써요.', ['I really like it.', 'I like it a lot.']],
      ['뜻', 'commute', '출퇴근(하다) · 명사와 동사 둘 다 돼요.', ['My commute takes about an hour.', '출퇴근하는 데 한 시간쯤 걸려요.']],
      ['질문', 'Long time no see, 써도 돼요?', "네, 친한 사이에서 편하게 써요. 격식 있는 자리에선 It's been a while.", []],
    ],
    bye: '오늘 출퇴근 이야기 정말 재밌었어요! 수요일엔 주말 계획 하나씩 준비해 와요.',
  },
  {
    id: 'pn3', m: 11, d: 6, wd: '목', team: '3팀', when: '화목 19:30', pro: 'Julie',
    items: [
      ['표현', 'Could you ~?', 'Can you ~?보다 한 단계 정중하게 부탁할 때 써요.', ['Could you say that again?', 'Could you recommend a good place?']],
      ['바로잡기', "I'm exciting → I'm excited", '내가 느끼는 감정은 -ed, 감정을 주는 쪽은 -ing예요.', ["I'm excited about the trip.", 'The trip is exciting.']],
      ['뜻', 'grab a bite', '간단히 뭘 좀 먹다', ['Want to grab a bite after class?']],
    ],
    bye: '다음 주 화요일엔 여행 이야기로 시작해요. 사진 한 장씩 가져오면 더 좋아요!',
  },
  {
    id: 'pn2', m: 11, d: 5, wd: '수', team: '5팀', when: '월수 21:00', pro: 'Sunny',
    items: [
      ['표현', 'How was your day?', '하루 안부를 물을 때 가장 자연스러운 말이에요. 대답은 한 문장 더 붙여요.', ['It was busy, but I finished my project!']],
      ['뜻', 'exhausted', '완전히 지친 (tired보다 훨씬 강해요)', ["I'm exhausted after the long meeting."]],
    ],
    bye: '다들 피곤한 수요일에 와 줘서 고마워요. 푹 쉬어요!',
  },
  {
    id: 'pn1', m: 11, d: 4, wd: '화', team: '3팀', when: '화목 19:30', pro: 'Julie',
    items: [
      ['표현', 'Let me think', '바로 대답이 안 나올 때 시간을 버는 말이에요. 침묵보다 훨씬 자연스러워요.', ['Hmm, let me think... maybe Saturday?']],
      ['바로잡기', 'a question to you → a question for you', '질문을 "누구에게" 할 땐 for를 써요.', ['I have a question for you.']],
      ['질문', 'on the weekend, at the weekend 차이?', '둘 다 맞아요. 미국은 on, 영국은 at을 더 많이 써요.', []],
    ],
    bye: '첫 수업 다들 수고했어요! 자기소개 한 문장씩 더 늘려 봐요.',
  },
];

/** 태그 글자색 (프로토타입 PN_TAG_C) */
export const PN_TAG_COLOR: Record<ProNoteTag, string> = { 표현: Colors.purple, 바로잡기: '#D2477A', 뜻: '#2F6FD0', 질문: '#2E8B57' };

/** 감사 인사 고르기 (프로토타입 PN_THX) */
export const PN_THANKS = ['오늘 수업 정말 재밌었어요!', '설명이 쉬워서 이해가 잘 됐어요.', '고쳐 주신 표현 꼭 써 볼게요.', '노트 정리해 주셔서 감사해요.', '다음 수업도 기대돼요!'];

/** 스터디 일기 스티커 [키, 이름, 아이콘 path] (프로토타입 PN_ST) */
export const DIARY_STICKERS: [string, string, string][] = [
  ['new', '새 표현 써 봤어요', 'M12 3l2.6 5.6 6 .7-4.4 4.1 1.2 6L12 16.6 6.6 19.4l1.2-6L3.4 9.3l6-.7z'],
  ['talk', '많이 말했어요', 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z'],
  ['ask', '질문했어요', 'M9 9a3 3 0 1 1 4 2.8c-.8.3-1 1-1 1.7M12 17h.01'],
  ['friend', '새 친구', 'M16 11a4 4 0 1 0-8 0M3 21a7 7 0 0 1 9-6.7M17 15l2 2 3-4'],
  ['fun', '재밌었어요', 'M12 20s-7-4.3-8.7-8.9C2 7.6 4.2 4.5 7.3 4.5c1.9 0 3.4 1.1 4.7 2.6 1.3-1.5 2.8-2.6 4.7-2.6 3.1 0 5.3 3.1 4 6.6C19 15.7 12 20 12 20z'],
];
export const DIARY_QUESTIONS = ['오늘 가장 뿌듯했던 순간은?', '오늘 새로 써 본 표현은?', '다음 수업에서 해 보고 싶은 건?', '오늘의 나를 칭찬한다면?'];

export type Diary = { st: string[]; q: number; t: string; at?: string };
/** 예시: 지난 수업 일기 (내가 그 노트에 쓰면 내 일기로 바뀌어요) */
export const DIARY_EXAMPLES: Record<string, Diary> = {
  pn3: { st: ['ask'], q: 0, t: 'Could you ~?로 세 번이나 질문했다. 점점 입이 트이는 느낌.', at: '11.6 22:40' },
  pn2: { st: ['new', 'fun'], q: 1, t: 'exhausted를 처음 써 봤다. 다들 웃어 줘서 좋았다!', at: '11.5 22:30' },
  pn1: { st: ['friend', 'fun'], q: 0, t: '새로 온 Mina님이랑 출퇴근 얘기. 다음 주에 같이 번개 가기로!', at: '11.4 22:35' },
};

/** 같은 팀 멤버 (프로토타입 LG_MEMS 이름 · 색) */
export const TEAM_MEMBERS: [string, string][] = [
  ['지우', Colors.sky], ['소라', '#CDEBD0'], ['Leo', Colors.rosePink], ['민준', Colors.skyMist],
  ['유키', Colors.lavender], ['태오', Colors.yellow], ['하람', Colors.sky], ['수아', Colors.lavender],
];

/** 노트마다 같은 팀 멤버가 보낸 마음 (프로토타입 pnReacts: 고마워요 누른 사람 · 감사 인사 쓴 사람) */
export function noteReactions(id: string) {
  const h = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const M = TEAM_MEMBERS;
  const hearts = Array.from({ length: 3 + (h % 3) }, (_, i) => M[(h + i * 3) % M.length]).filter((x, i, a) => a.indexOf(x) === i);
  const TM = ['22:41', '22:58', '23:10', '어제'];
  const msgs = hearts.slice(0, 1 + (h % 2)).map(([who, color], i) => ({ who, color, text: PN_THANKS[(h + i * 2) % PN_THANKS.length], time: TM[i] }));
  return { hearts, msgs };
}

/**
 * 내가 보낸 노트(프로)에 온 마음 — 고마워요 누른 멤버(thanksN명) · 감사 인사.
 * 보낸 노트 화면과 프로 알림함 줄(data/home)이 같은 이름 · 같은 인사를 써요. 보낸 노트 예시가 아니면 noteReactions 로.
 */
export function sentNoteReactions(id: string) {
  const s = PRO_SENT_NOTES.find((x) => x.id === id);
  if (!s) return noteReactions(id);
  const h = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const M = TEAM_MEMBERS;
  const hearts = Array.from({ length: Math.min(s.thanksN, M.length) }, (_, i) => M[(h + i) % M.length]);
  const TM = ['22:41', '22:58', '23:10'];
  const msgs = hearts.slice(0, 2).map(([who, color], i) => ({ who, color, text: PN_THANKS[(h + i * 2) % PN_THANKS.length], time: TM[i] }));
  return { hearts, msgs };
}

// ---------- 설정 ----------

/** 설정 기본값 (프로토타입 SET0 · 효과음은 @/lib/feedback 이 따로 가져요) */
export const SETTINGS_DEFAULT = {
  nSession: true,
  nSession1h: true,
  nMeet: true,
  nClubChat: true,
  nFriend: true,
  nCmt: true,
  nRank: false,
  nMkt: false,
  profile: '전체 공개',
  rankName: true,
  showBr: true,
  /** 내 퀘스트 성공(레슨 단계 · 상황 장면)을 팔로워에게 알리기 (A 추가 · shareProgress). 예전 저장에 없으면 켜진 걸로 봐요 */
  shareProgress: true,
  goal: 2,
  lang: '영어',
  bio: '',
  /** 광고 수신 동의 날짜 (켜면 기록) */
  mktAt: '',
  /** 내 지점 변경 요청 (매니저가 확인하면 바뀌어요). 비어 있으면 지금 지점 */
  branches: [] as string[],
};
export type Settings = typeof SETTINGS_DEFAULT;
export const PROFILE_SCOPES = ['전체 공개', '같은 지점만', '함께한 모임 멤버만'];

/** 간편 로그인 연결 (프로토타입 LOGINS) */
export const LOGINS_DEFAULT: Record<string, boolean> = { 카카오: true, 애플: false, 구글: false };

export const OSS_LICENSES: [string, string][] = [['Noto Sans KR', 'SIL Open Font License 1.1'], ['Unbounded', 'SIL Open Font License 1.1'], ['React Native', 'MIT'], ['Lottie', 'Apache 2.0']];

/** 학습 언어 · 레벨 (프로토타입 langlvHTML) */
export const MY_LEVEL = { book: 'Lv.1 · EVERYDAY ENGLISH', since: '2026.07.01 시작 · 지금 3과', weeks: '12주째' };
export const OTHER_LANGS: [string, string, string][] = [['일본어', '레벨 0부터 · 영등포 · 잠실', 'ja'], ['중국어', '입문반 · 연신내', 'zh'], ['스페인어', '기초반 · 대구 달서', 'es']];

// ---------- 이용권 사용 내역 ----------

export const PASS_LOG = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(2026, 10, 13 - i * 3);
  return { d: `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')} ${'일월화수목금토'[d.getDay()]}`, br: i % 4 === 2 ? '잠실점' : '영등포점', ls: `Lv.1 · ${Math.max(1, 6 - Math.floor(i / 2))}과`, ok: i !== 5 };
});

// ---------- 고객센터 ----------

/**
 * 가짜 서버의 FAQ 분류 (api/support · GET /faq). 실제 분류는 app-hub FAQ 관리에서 본사가 정해요 — 1:1 문의 분류도 이 목록을 같이 써요.
 * 결제 내역 화면의 '문의하기'는 PAYMENT 를 미리 골라요 (app-hub 에 같은 코드가 있어야 맞게 골라져요).
 */
export const MOCK_FAQ_CATEGORIES = [
  { code: 'CLASS', label: '수업 · 예약' },
  { code: 'PAYMENT', label: '이용권 · 결제' },
  { code: 'LEVEL', label: '레벨 · 교재' },
  { code: 'LOUNGE', label: '라운지' },
  { code: 'ACCOUNT', label: '계정' },
  { code: 'APP_ERROR', label: '앱 오류' },
] as const;

/** 결제 내역 '문의하기'가 미리 고르는 문의 분류 코드 */
export const PAYMENT_INQUIRY_CATEGORY = 'PAYMENT';

/**
 * 가짜 서버의 FAQ [분류 라벨, 질문, 답]. 이 앱에 꼭 필요한 것만 (2026-11-26 줄임 — 이용권 · 환불 · 레벨 질문은 뺐어요).
 * 화면은 분류를 안 보여 줘요. 실제 질문은 app-hub FAQ 관리에서 본사가 정해요.
 */
export const MOCK_FAQ: [string, string, string][] = [
  ['수업 · 예약', '세션을 빠지면 어떻게 돼요?', '하루 전 22시까지 연기하면 회차가 차감되지 않아요. 그 뒤에 빠지면 1회 차감돼요. 마이 > 내 스터디에서 연기를 신청해요.'],
  ['라운지', '동아리와 번개는 뭐가 달라요?', '동아리는 정기 모임으로 꾸준히 함께해요. 번개는 한 번 만나는 모임이에요. 지점 회원이면 둘 다 참여할 수 있어요.'],
  ['라운지', '동아리는 어떻게 만들어요?', '라운지에서 동아리 만들기를 신청하면 관리자가 1~3일 안에 확인해요. 승인되면 내가 그 동아리의 호스트가 돼요.'],
  ['라운지', '이벤트는 어떻게 참여해요?', '이벤트 탭에서 마음에 드는 이벤트를 골라 신청해요. 지점 회원이면 새 이벤트를 제안할 수도 있어요. 지점이 승인하면 열려요.'],
  ['계정', '스파크는 어디에 써요?', '캐릭터 꾸미기 아이템을 살 때 써요. 세션에 출석하면 스파크를 받아요.'],
  ['계정', '알림이 안 와요', '마이 > 설정 > 알림에서 받고 싶은 알림을 켜 주세요. 휴대폰 설정에서 PALLO 알림이 허용돼 있는지도 확인해 주세요.'],
];

// ---------- 회원 탈퇴 ----------

/** 탈퇴 이유 — 프로토타입은 확인 시트 하나뿐이라, 애플 '앱 안 계정 삭제' 흐름에 맞춰 앱에서 더한 단계 */
export const LEAVE_REASONS = ['스터디를 그만 다녀요', '앱을 잘 안 써요', '알림이 너무 많아요', '다른 계정으로 쓸게요', '기타'];

// ---------- 이용권 계산 (프로토타입 MS 의 getter 들) ----------

/** 남은 횟수 · 유료/무료 · 주 참여 · 만료일. 만료일 = 오늘부터 남은 횟수를 주 참여 횟수로 다 쓰는 날 (연기하면 밀려요) */
export function getMembership(ms: MembershipSeed = MEMBERSHIP, teamCount = MY_TEAMS.length) {
  const P = PLANS[ms.plan];
  const { used, start } = ms;
  // 프리미엄은 늘 주 4회, 나머지는 팀 1개마다 주 2회
  const wk = P.fixed ? P.perWeek : P.perWeek * Math.max(1, teamCount);
  const left = P.total - used;
  const paidN = P.paidMonths * P.perWeek * 4;
  const paidL = Math.max(0, paidN - used);
  const exp = addDays(TODAY, Math.ceil(left / wk) * 7);
  const pp = P.changes === Infinity ? Infinity : Math.max(0, P.changes - ms.changesUsed);
  return {
    plan: P,
    name: P.name,
    start,
    exp,
    period: `${ymd(start)} ~ ${ymd(exp)}`,
    used,
    total: P.total,
    left,
    wk,
    paidN,
    freeN: P.total - paidN,
    paidL,
    freeL: left - paidL,
    /** 연기 · 변경 남은 횟수 (Infinity = 무제한) */
    pp,
  };
}
export type MembershipInfo = ReturnType<typeof getMembership>;
/** 멤버십 정책 한 줄 · PREMIUM = 3팀 · 주 4회 (합쳐서) · 나머지 = 1팀 · 주 2회 (팀마다) */
/** 사용 가능 기간 글 — 12달 단위면 'n년', 아니면 'n개월' (7.5개월 · 3년) · 무제한이면 null (기간 글 없이 횟수만) */
export const usableText = (months: number) => (months === Infinity ? null : months % 12 === 0 ? `${months / 12}년` : `${months}개월`);
export const planRuleText = (p: Plan) => (p.fixed ? `${p.teams}팀 · 주 ${p.perWeek}회` : `1팀 · 주 ${p.perWeek}회`);

/** 연기 · 변경 남은 횟수 글자 (프로토타입 ppT) */
export const changesLeftText = (pp: number) => (pp === Infinity ? '무제한' : `${pp}번`);

/* ───────── 프로 마이 (10-roles '마이' · 시안 my-pro) ───────── */

/** 내가 보낸 노트 (프로) — 반 몇 명이 읽었는지 · 고마워요 수. pro 이름은 화면이 내 이름으로 채워요 */
export type SentNote = ProNote & { readN: number; total: number; thanksN: number };
export const PRO_SENT_NOTES: SentNote[] = [
  {
    id: 'ps3', m: 11, d: 24, wd: '월', team: '1팀', when: '월수 19:30', pro: '', readN: 7, total: 8, thanksN: 5,
    items: [
      ['표현', "I'm on my way", '가는 중이라고 알릴 때 가장 많이 써요.', ["I'm on my way. See you in 5!"]],
      ['바로잡기', 'I am agree → I agree', 'agree는 동사라 be를 붙이지 않아요.', ['I agree with you.']],
      ['뜻', 'tight schedule', '빡빡한 일정', ['I have a tight schedule this week.']],
    ],
    bye: '다들 바쁜 월요일에 와 줘서 고마워요. 수요일엔 주말 이야기로 시작해요!',
  },
  {
    id: 'ps2', m: 11, d: 22, wd: '토', team: '8팀', when: '토 11:00', pro: '', readN: 6, total: 6, thanksN: 4,
    items: [
      ['표현', 'お疲れさまです', '하루 일을 마친 사람에게 하는 인사예요.', ['今日もお疲れさまです。']],
      ['질문', 'すみません vs ごめんなさい', 'すみません이 더 넓게 써요. ごめんなさい는 가까운 사이.', []],
    ],
    bye: '다음 주엔 좋아하는 음식 이야기를 해 봐요!',
  },
  {
    id: 'ps1', m: 11, d: 19, wd: '수', team: '1팀', when: '월수 19:30', pro: '', readN: 8, total: 8, thanksN: 6,
    items: [
      ['표현', 'Sounds good', '제안에 좋다고 할 때 가볍게 써요.', ['Pizza tonight? — Sounds good!']],
      ['뜻', 'run errands', '이런저런 볼일을 보다', ['I need to run some errands after work.']],
    ],
    bye: '오늘 롤플레이 정말 자연스러웠어요!',
  },
];

