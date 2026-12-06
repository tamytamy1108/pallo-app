/**
 * 나(로그인한 회원) — 가짜 데이터. 맞는 API: 3 `/me` · 32 `/me/summary`.
 * 담당: 마이 A. 다른 화면은 읽기만 해요 (useMe). 필드는 늘릴 수 있지만 이름 · 뜻은 바꾸지 않아요.
 * 기기에 남아요 (가짜 서버 · 스파크 · 포인트 · 팔로우 · 소개). 서버가 생기면 로그인 상태(api/session.tsx)가 받은 /me 로 덮어써요.
 */
import { mockAddPendingLinkRequest, mockApproveLinkRequest, mockRejectLinkRequest } from '@/api/branch-link';
import { apiConfig } from '@/api/config';
import { mockAddTrialApplication } from '@/api/trial-applications';
import { ME } from '@/data/mock';
import { devProfile, LINKED_PERSONAS, type DevPersona } from '@/lib/dev-profile';
import { createStore } from '@/lib/store';
import { weekKey } from '@/state/today-goal';

export type StudyLang = 'en' | 'ja' | 'zh' | 'es';
/** 활성 멤버십 있음 · 지점 회원이지만 활성 멤버십 없음 · 지점 회원 아님 (백엔드 MemberAccessLevel) */
export type MemberAccessLevel = 'ACTIVE_MEMBER' | 'INACTIVE_MEMBER' | 'UNREGISTERED';

export type Me = {
  id: string;
  name: string;
  /**
   * 내 지점 이름 (예시: 하남점). 활성 멤버십이 있으면 서버 `GET /me` 의 branches 첫 지점(이름순)으로 덮여요 (api/session.tsx).
   * 비회원은 가입 때 고른 가까운 지점(onboarding/near) — 서버에 없는 기기 값이에요.
   */
  branch: string;
  /** 활성 멤버십이 있는 지점 이름들 — 서버 `GET /me` 의 branches 그대로 (이름순 · 없으면 빈 목록) */
  branches: string[];
  lang: StudyLang;
  /**
   * 지점 회원 등급 — 서버 `GET /me` 의 memberAccessLevel 그대로 (백엔드 MemberAccessLevelResolver 가 판정).
   * 회원인지(state/access userKind)는 이 값 하나로 봐요. 연동 대기 · 반려 · 체험 예약은 여기 없고 서버 요약(api/use-branch-progress)에 있어요.
   */
  memberAccessLevel: MemberAccessLevel;
  /**
   * 프로인지 — 서버 `GET /me` 의 pro 그대로 (백엔드가 판정: 리더 전용 멤버십을 이용 중인 멤버).
   * 앱은 이 값으로만 프로를 가려요 (state/access isPro). 프로면 멤버십 유저(ACTIVE_MEMBER)이기도 해요.
   */
  pro: boolean;
  /** 관리자가 호스트 뱃지를 뗐어요 (A32 · 동아리 운영은 그대로). 없으면 운영 중인 동아리에 따라 붙어요 */
  roleBadgeOff?: boolean;
  /** 꾸미기 상점 재화 */
  sparks: number;
  /** 이번 주 포인트 */
  weekPoints: number;
  /** 지난주 마감 기록 (가짜 서버: 주가 바뀐 뒤 처음 켤 때 남겨요 → state/weekly-rank 가 TOP 3 스파크를 줘요) */
  lastWeek?: { wk: string; points: number };
  /** 한 줄 소개 (없으면 '한 줄 소개를 남겨 보세요') */
  bio: string;
  /** 연속 학습 일수 (오늘 퀘스트를 1개 이상 하면 이어져요) */
  streak: number;
  /** 참여 중인 모임 (번개 · 동아리) 수 */
  joinedMeets: number;
  /** 찜한 모임 수 */
  savedMeets: number;
  /** 내가 쓴 글 수 */
  postCount: number;
  /** 내가 팔로우하는 멤버 (이름 → true) */
  following: Record<string, boolean>;
};

const ME0: Me = {
  id: 'me',
  name: ME.name,
  branch: '하남점',
  branches: ['하남점'],
  lang: 'en',
  memberAccessLevel: 'ACTIVE_MEMBER',
  // 가짜 서버에선 프로 칸까지 모두 보이게 (진짜 서버면 /me 값으로 덮여요)
  pro: true,
  // 처음 스파크: 아이템 하나(중간 300)엔 조금 모자라게 — 첫 출석 · 오늘 목표로 채워 사게
  sparks: 200,
  weekPoints: 0,
  bio: '',
  streak: 0,
  joinedMeets: 0,
  savedMeets: 0,
  postCount: 0,
  following: {},
};

// 기기에 남아요. 이번 주 포인트는 주가 바뀌면 0부터 (가짜 서버가 하는 일)
const meStore = createStore<Me>(ME0, {
  persist: {
    key: 'me',
    save: (s) => ({ ...s, wk: weekKey() }),
    load: (saved, initial) => {
      if (!saved || typeof saved !== 'object') return initial;
      const { wk, ...me } = saved as Partial<Me> & { wk?: string };
      const next = { ...initial, ...me };
      if (wk === weekKey()) return next;
      // 주가 바뀌었어요: 지난주 포인트를 마감 기록으로 남기고 0부터 (wk 가 없던 예전 저장은 기록 없이)
      return { ...next, weekPoints: 0, lastWeek: wk ? { wk, points: next.weekPoints } : next.lastWeek };
    },
  },
});

// 개발용 '사람 바꾸기'(lib/dev-profile): 앱을 열 때마다 고른 사람으로 돌려놔요 (가입 · 연동 · 체험 단계를 건너뛰고 바로 그 화면을 보게)
const devWho = devProfile;
if (devWho) {
  meStore.set((s) => ({ ...s, ...devMe(devWho) }));
  seedDevSummary(devWho);
}

/** 개발용 사람의 연동 대기 · 반려 · 체험 예약은 가짜 서버(연동 요청 · 상담 신청)에 한 건씩 — 홈 · 마이 · 잠김 칸은 서버 요약을 봐요 */
function seedDevSummary(who: DevPersona) {
  if (!apiConfig.useMock) return;
  if (who === 'pending') mockAddPendingLinkRequest('하남점', '하남점', '', '');
  // 연동된 사람: 설정 › 내 지점 '연동 이력'에 보이게 연동됨 요청 하나
  if (LINKED_PERSONAS.includes(who)) {
    mockRejectLinkRequest('잠실점', '등록된 번호가 달라요. 등록할 때 쓴 번호로 다시 요청해 주세요.', true); // 이력용 — 이미 확인한 반려라 홈 팝업은 안 떠요
    mockApproveLinkRequest('하남점');
  }
  if (who === 'rejected') mockRejectLinkRequest('하남점', '등록된 번호가 달라요. 등록할 때 쓴 번호로 다시 요청해 주세요.');
  if (who === 'trial') {
    // 체험 예약: 내일 저녁 (홈 출석 카드 자리에 체험 카드)
    const d = new Date(Date.now() + 86400000);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    mockAddTrialApplication({ branchCode: '하남점', branchName: '하남점', languageCode: 'en', languageLabel: '영어', date, time: '19:30', realName: '', phone: '', note: null });
  }
}

/** 개발용 사람마다 회원 등급 · 프로 (프로 = 프로 두 사람만 · 서포터 스텝은 프로가 아니에요). 연동 대기 · 반려 · 체험은 가짜 서버 요약 쪽 (seedDevSummary) */
function devMe(who: DevPersona): Pick<Me, 'memberAccessLevel' | 'pro'> {
  const linked = LINKED_PERSONAS.includes(who);
  return { memberAccessLevel: linked ? 'ACTIVE_MEMBER' : 'UNREGISTERED', pro: who === 'pro' || who === 'pro-member' };
}

/** 등록된 지점 이름들 — 서버가 준 활성 지점들, 아직 못 받았으면 내 지점 하나 */
export function myBranches(me: Pick<Me, 'branch' | 'branches'>): string[] {
  return me.branches?.length ? me.branches : [me.branch].filter(Boolean);
}
export const useMe = meStore.useStore;
export const getMe = meStore.get;
export const updateMe = (patch: Partial<Me>) => meStore.set((s) => ({ ...s, ...patch }));

/** 팔로우 ↔ 취소. 팔로우하게 되면 true */
export function toggleFollow(name: string) {
  const on = !meStore.get().following[name];
  meStore.set((s) => {
    const following = { ...s.following };
    if (on) following[name] = true;
    else delete following[name];
    return { ...s, following };
  });
  return on;
}
