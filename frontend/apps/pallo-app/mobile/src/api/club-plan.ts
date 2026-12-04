/**
 * 동아리 모임 계획 — 서버 칸(언어 코드 · DayOfWeek · 'HH:mm:ss' · 가입 조건 코드 · 카드)과 화면 동아리(data/meet Club: 한국어 언어 ·
 * 요일 번호 · 'HH:mm' · 가입 조건 한 줄) 사이를 오가요. 만들기 · 고치기 본문과 상세 · 목록 · 내 신청 응답이 같이 써요.
 * 화면 컴포넌트는 불러오지 않아요 (jest 가 깨지지 않게).
 */
import { branchOnly, CLUB_MEMBERS, type Club } from '@/data/meet';
import type { CardDesign, MadeCard } from '@/data/poster-colors';

/** 서버 ClubLanguage */
export type ClubLanguageCode = 'ENGLISH' | 'JAPANESE' | 'CHINESE' | 'SPANISH' | 'KOREAN';
/** 서버 DayOfWeek */
export type DayCode = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
/** 서버 ClubJoinScope */
export type ClubJoinScope = 'MEMBERS' | 'BRANCH_MEMBERS';
export type ClubCard = { color: string; words: string[]; design: string | null };

/** 만들기 · 고치기 본문의 plan — 서버 ClubPlanRequest */
export type ClubPlanBody = {
  /** 빈 목록 = 언어 무관 */
  languages: ClubLanguageCode[];
  /** 요일 · 시간은 선택 — 새 앱은 동아리에 정하지 않고 모임(회차)마다 정해요 (빈 목록 · null) */
  meetDays: DayCode[];
  /** 'HH:mm' · null = 안 정함 */
  meetStartTime: string | null;
  meetEndTime: string | null;
  /** 'YYYY-MM-DD' · null = 승인된 날부터 */
  startsOn: string | null;
  joinScope: ClubJoinScope;
  chatNotice: string | null;
  card: ClubCard | null;
};

/** 응답의 계획 칸 — 서버 ClubV2DetailResponse · ClubLoungeRowResponse (가짜 서버 상세 · 예전 응답엔 없을 수 있어요) */
export type ClubPlanFields = {
  languages?: ClubLanguageCode[];
  meetDays?: DayCode[];
  /** 'HH:mm:ss' */
  meetStartTime?: string | null;
  meetEndTime?: string | null;
  startsOn?: string | null;
  joinScope?: ClubJoinScope;
  /** 방장 · 멤버에게만 와요 */
  chatNotice?: string | null;
  card?: ClubCard | null;
  /** 포스터 전체 (첫 장이 대표) */
  photoPaths?: string[];
};

/** '언어 무관' — 혼자만 골라지고, 서버에는 빈 목록으로 가요 */
export const ANY_LANG = '언어 무관';
/** 만들기 화면 언어 칩 (이 순서로 보여요) ↔ 서버 코드 */
export const CLUB_LANG_CODE: Record<string, ClubLanguageCode> = { 영어: 'ENGLISH', 일본어: 'JAPANESE', 중국어: 'CHINESE', 스페인어: 'SPANISH', 한국어: 'KOREAN' };
export const CLUB_LANGS = [...Object.keys(CLUB_LANG_CODE), ANY_LANG];
const LANG_NAME = Object.fromEntries(Object.entries(CLUB_LANG_CODE).map(([k, v]) => [v, k])) as Record<ClubLanguageCode, string>;

/** 화면 요일 번호(0=일 … 6=토) ↔ 서버 DayOfWeek */
const DAY_CODES: DayCode[] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const DAY_KO = '일월화수목금토';
/** 보여 줄 요일 순서 (월요일부터) */
const WEEK_ORDER = ['월', '화', '수', '목', '금', '토', '일'];

/** 고른 언어 한 줄 ('영어 · 일본어' · '언어 무관') — 칩 순서대로 */
export const langLine = (langs: string[]) =>
  !langs.length || langs.includes(ANY_LANG) ? ANY_LANG : [...langs].sort((a, b) => CLUB_LANGS.indexOf(a) - CLUB_LANGS.indexOf(b)).join(' · ');

/** '매주 수 · 금 20:00~22:00' (요일을 안 고르면 시간만) */
export const clubWhenLine = (days: string[], start: string, end: string) =>
  days.length ? `매주 ${[...days].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b)).join(' · ')} ${start}~${end}` : `${start}~${end}`;

/** 가입 조건 한 줄 ↔ 서버 코드 ('○○점 멤버만' = BRANCH_MEMBERS) */
export const joinScopeOf = (cond: string): ClubJoinScope => (cond === CLUB_MEMBERS ? 'MEMBERS' : 'BRANCH_MEMBERS');
export const condOf = (scope: ClubJoinScope | undefined, br: string) => (scope === 'BRANCH_MEMBERS' ? branchOnly(br) : CLUB_MEMBERS);

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');

/** 화면 동아리 → 만들기 · 고치기 plan */
export function planBodyOf(c: Club): ClubPlanBody {
  const langs = c.langs ?? [];
  return {
    languages: langs.includes(ANY_LANG) ? [] : langs.flatMap((l) => (CLUB_LANG_CODE[l] ? [CLUB_LANG_CODE[l]] : [])),
    meetDays: c.days.map((d) => DAY_CODES[d]),
    meetStartTime: c.time?.[0] || null,
    meetEndTime: c.time?.[1] || null,
    startsOn: c.start ?? null,
    joinScope: joinScopeOf(c.cond),
    chatNotice: c.memo ?? null,
    card: c.card ? { color: c.card.color, words: c.card.words, design: c.card.design ?? null } : null,
  };
}

/**
 * 응답 계획 칸 → 화면 동아리 칸. 계획이 없는 예전 동아리(요일 · 시간이 비어 있음)는 아무것도 덮지 않아요 (목록이 지금처럼 빈 칸으로 그려요).
 * br 은 '○○점 멤버만' 줄에 쓸 지점 이름.
 */
export function planFieldsOf(p: ClubPlanFields, br: string): Partial<Club> {
  const out: Partial<Club> = {};
  if (p.languages) {
    const langs = p.languages.length ? p.languages.map((l) => LANG_NAME[l] ?? l) : [ANY_LANG];
    out.langs = langs;
    out.lang = langLine(langs);
  }
  if (p.meetDays?.length && p.meetStartTime && p.meetEndTime) {
    const nums = p.meetDays.map((d) => DAY_CODES.indexOf(d)).filter((n) => n >= 0);
    out.days = nums;
    out.time = [hm(p.meetStartTime), hm(p.meetEndTime)];
    out.when = clubWhenLine(nums.map((n) => DAY_KO[n]), hm(p.meetStartTime), hm(p.meetEndTime));
  }
  if (p.joinScope) out.cond = condOf(p.joinScope, br);
  if (p.startsOn) out.start = p.startsOn;
  if (p.chatNotice) out.memo = p.chatNotice;
  if (p.card) out.card = { color: p.card.color, words: p.card.words, design: (p.card.design ?? undefined) as CardDesign | undefined } satisfies MadeCard;
  if (p.photoPaths) out.posters = p.photoPaths.length ? p.photoPaths : undefined;
  return out;
}
