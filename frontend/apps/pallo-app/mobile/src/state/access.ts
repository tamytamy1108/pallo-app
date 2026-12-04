/**
 * 회원 · 비회원 권한 — docs/pages/09-onboarding.md '회원 · 비회원 권한' 표와 같아요.
 * 누가 누구인지(userKind)는 회원(member) · 비회원(guest) 둘뿐이에요. 회원 = 지점 회원인 사람 — 서버 /me 의 memberAccessLevel 이
 * UNREGISTERED 가 아니면 (활성 멤버십이 없는 INACTIVE_MEMBER 도 회원). 누가 지점 회원인지는 서버(MemberAccessLevelResolver)가 정해요.
 * 지점이 연동해 주기 전(가입 직후 · 연동 대기 · 못 찾음 · 체험 예약)은 모두 guest 예요.
 * 비회원이 지금 무엇을 기다리는지(연동 대기 · 반려 · 체험 예약)는 상태가 아니라 서버 요약에서 봐요 (api/use-branch-progress).
 * 프로(isPro)는 회원 안의 한 갈래예요 — 리더 전용 멤버십을 이용 중인 멤버. 서버 /me 의 pro 로만 가려요(앱이 따로 판정하지 않아요).
 */
import { levelOf, unitOrder } from '@/data/library';
import type { Me } from '@/state/me';

/** 회원 · 비회원 */
export type UserKind = 'member' | 'guest';

type AccessFields = Pick<Me, 'memberAccessLevel'>;

export function userKind(me: AccessFields): UserKind {
  return me.memberAccessLevel !== 'UNREGISTERED' ? 'member' : 'guest';
}

export const isMember = (me: AccessFields) => userKind(me) === 'member';

/** 프로인지 — 서버 /me 의 pro 그대로 (백엔드 판정: 리더 전용 멤버십 이용 중) */
export const isPro = (me: Pick<Me, 'pro'>) => me.pro;

/** 회원만: 지점 전산과 이어져야 쓸 수 있는 것 · 다른 사람과 함께하는 것 */
export const MEMBER_FEATURES = {
  attendance: '출석 · 사전 출석',
  myStudy: '내 스터디 · 팀 · 연기 · 변경',
  pass: '이용권',
  proNote: "PRO'S NOTE",
  branchBoard: '지점 안내 게시판',
  loungeWrite: '라운지 글쓰기 · 댓글 · 모임 참여',
  eventJoin: '이벤트 참여 · 제안',
  challengeCreate: '챌린지 만들기',
  fullScroll: '라운지 · 이벤트 · 마이 끝까지 보기',
  allChapters: '스터디 맵 둘째 과(회) · 상황 맵 둘째 퀘스트부터',
} as const;

/** 누구나: 혼자 하는 학습 · 구경 · 내 꾸미기 */
export const OPEN_FEATURES = {
  lesson: '레슨 · 라이브러리 (첫 과 · 첫 퀘스트)',
  studyMap: '스터디 맵 첫 과(회) · 상황 맵 첫 퀘스트',
  loungeBrowse: '라운지 · 이벤트 위쪽 구경',
  like: '좋아요',
  customize: '캐릭터 꾸미기',
  settings: '설정 (계정 · 알림 · 차단 · 로그아웃) — 회원 전용 줄(스터디 세션 알림)은 그 안에서 숨겨요',
} as const;

export type Feature = keyof typeof MEMBER_FEATURES | keyof typeof OPEN_FEATURES;

export function canUse(me: AccessFields, feature: Feature) {
  return !(feature in MEMBER_FEATURES) || isMember(me);
}

/** 비회원이 끝까지 해 볼 수 있는 것: 교재마다 첫 과(회) · 상황 맵마다 첫 퀘스트 */
export const FREE_CHAPTER = 1;
/** 상황 맵 퀘스트 (번호가 1부터) */
export const isFreeChapter = (no: number) => no <= FREE_CHAPTER;
/** 교재의 과 — 과 번호가 아니라 교재 목록 순서로 (Lv.3 · 4 는 과 번호가 101 부터라 번호로 보면 첫 회도 잠겨요) */
export const isFreeLesson = (lv: number, no: number) => {
  const L = levelOf(lv);
  const at = L ? unitOrder(L, no) : no;
  return at > 0 && at <= FREE_CHAPTER;
};
