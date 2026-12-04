/**
 * 동아리 만들기 · 내 설립 신청 API — 백엔드 `MobileClubCreateV2Controller` (`/app/api/v2/clubs`) ·
 * `MobileClubApplicationV2Controller` (`/app/api/v2/me/club-applications`) + 사진 업로드(`/uploads/images/club-photo`).
 * - GET    /clubs/categories                     카테고리 칩 (CLUB_CATEGORY 마스터데이터 code · 이름, 콘솔 정렬 순서)
 * - GET    /clubs/creatable-branches?scope=      지점 칸 선택지 — ALL(기본, 폐점 제외 전 지점) · MINE(내 이용 중 멤버십 지점). 거르기는 서버가 해요
 * - POST   /uploads/images/club-photo            포스터 한 장 (multipart file) → { path } — 보내기 전에 한 장씩 올려 path 만 넘겨요
 * - POST   /clubs                                설립 신청 → 동아리 상세 (검토 중 PENDING · 나는 방장)
 * - GET    /me/club-applications                 내 신청 중 검토 중 · 거절 (최근 신청 순) — 승인되면 빠져요
 * - PUT    /me/club-applications/{id}            검토 중인 신청 고치기 (이름 · 카테고리 포함 · 지점 빼고). 그새 처리됐으면 409
 * - POST   /me/club-applications/{id}/resubmit   거절된 신청을 같은 내용으로 다시 신청
 * - DELETE /me/club-applications/{id}            검토 중 취소 · 거절된 신청 지우기
 * - PUT    /clubs/{id}                           운영 중인 내 동아리 고치기 (이름 · 카테고리 · 지점 빼고, 방장만)
 * 승인 전 동아리는 라운지 목록(운영 중만)에 안 보이고, 상세(GET /clubs/{id})는 만든 나에게만 보여요. 승인 · 거절은 app-hub 에서 해요.
 *
 * 가짜 서버는 앱 예시 카테고리(data/meet CLUB_CATS)와 기기 상태(meet-store myClubs)로 지금처럼 동작해요.
 * 화면 컴포넌트는 불러오지 않아요 (jest 가 깨지지 않게).
 */
import { Platform } from 'react-native';

import { addMyClub, editMyClub, removeMyClub, resubmitMyClub } from '@/components/meet/meet-store';
import { CLUB_CATS, type Club } from '@/data/meet';
import { getMe } from '@/state/me';

import type { ClubPlanBody } from './club-plan';
import { http } from './client';
import { apiConfig } from './config';
import type { ClubDetail } from './meet-lounge';
import { mock } from './mock';
import { mockBranchOptions } from './onboarding';
import { sameBranch } from './use-lounge-branches';

type Opts = { signal?: AbortSignal };

/** 카테고리 선택지 — 서버 ClubCategoryResponse */
export type ClubCategory = { code: string; label: string };

/** 지점 칸 거르기 — ALL 전체 지점 · MINE 내 멤버십 지점만 */
export type ClubBranchScope = 'ALL' | 'MINE';

/** 지점 칸 선택지 한 줄 — 서버 MobileBranchResponse */
export type ClubBranchOption = { code: string; name: string };

/** 내 신청 한 건 — 서버 ClubV2DetailResponse (상세와 같은 모양 + 신청한 때 · 바뀐 때) */
export type ClubApplication = ClubDetail & { appliedAt: string; updatedAt: string };

/** 고치기 본문 — 서버 ClubApplicationUpdateRequest */
export type ClubApplicationBody = {
  name: string;
  /** CLUB_CATEGORY code (GET /clubs/categories 가 준 값 그대로) */
  category: string;
  /** 한 줄 소개 (라운지 목록) — 꼭 적어요 · 50자까지 */
  tagline: string;
  /** 소개 — 꼭 적어요 */
  description: string;
  /** 정원 (나 포함) · null = 인원 무관 */
  maxMembers: number | null;
  /** 포스터 전체 — 업로드 응답 path (첫 장이 대표, 비면 카드만) */
  photoPaths: string[];
  /** 지역 코드 (SEOUL …) · null = 전체 */
  region: string | null;
  plan: ClubPlanBody;
};

/** 운영 중인 동아리 고치기 본문 — 서버 ClubEditV2Request (신청 고치기에서 이름 · 카테고리를 뺀 칸 — 승인 뒤엔 못 바꿔요) */
export type ClubEditBody = Omit<ClubApplicationBody, 'name' | 'category'>;

/** 설립 신청 본문 — 서버 ClubV2CreateRequest (고치기 + 지점) */
export type ClubCreateBody = ClubApplicationBody & { branchCode: string };

const applicationPath = (id: string) => `/me/club-applications/${encodeURIComponent(id)}`;

/** GET /clubs/categories — 가짜 서버는 앱 예시 카테고리 */
export function fetchClubCategories({ signal }: Opts = {}): Promise<ClubCategory[]> {
  if (apiConfig.useMock) return mock('clubCategories', () => CLUB_CATS.map(([code, label]) => ({ code, label })));
  return http.get('/clubs/categories', { signal });
}

/** GET /clubs/creatable-branches — 가짜 서버는 앱 예시 지점 (MINE 은 내 지점 하나) */
export function fetchClubBranches(scope: ClubBranchScope, { signal }: Opts = {}): Promise<ClubBranchOption[]> {
  if (apiConfig.useMock)
    return mock('clubBranches', () =>
      mockBranchOptions()
        .filter((b) => scope === 'ALL' || sameBranch(b.name, getMe().branch))
        .map(({ code, name }) => ({ code, name })),
    );
  return http.get('/clubs/creatable-branches', { signal, query: { scope } });
}

/**
 * POST /uploads/images/{purpose} — 고른 사진(기기 uri) 한 장을 올리고 서버 path 를 돌려줘요.
 * purpose: club-photo(동아리 포스터, 기본) · club-board-photo(게시판 글 사진 — api/club-detail uploadClubBoardPhoto).
 * 폰은 { uri, name, type } 를 그대로 FormData 에 넣고, 웹은 uri(blob:) 를 Blob 으로 읽어 넣어요. 가짜 서버는 uri 를 그대로 돌려줘요.
 */
export async function uploadClubPhoto(uri: string, purpose: 'club-photo' | 'club-board-photo' = 'club-photo'): Promise<string> {
  if (apiConfig.useMock) return mock('uploadClubPhoto', () => uri);
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, `club.${blob.type === 'image/png' ? 'png' : 'jpg'}`);
  } else {
    const png = uri.toLowerCase().endsWith('.png');
    // RN FormData 는 파일을 { uri, name, type } 로 받아요 (DOM 타입에는 없는 모양이라 넓혀 넣어요)
    form.append('file', { uri, name: png ? 'club.png' : 'club.jpg', type: png ? 'image/png' : 'image/jpeg' } as unknown as Blob);
  }
  const res = await http.post<{ path: string }>(`/uploads/images/${purpose}`, form);
  return res.path;
}

/**
 * POST /clubs — 설립 신청 (검토 중). 없는 지점 · 카테고리는 404, 계획이 틀리면 400.
 * 가짜 서버는 화면이 만든 동아리(mockClub)를 기기에 그대로 남겨요.
 */
export function createClub(body: ClubCreateBody, { mockClub }: { mockClub: Club }): Promise<ClubDetail | null> {
  if (apiConfig.useMock)
    return mock('clubCreate', () => {
      addMyClub(mockClub);
      return null;
    });
  return http.post('/clubs', body);
}

/** GET /me/club-applications — 내 신청(검토 중 · 거절). 가짜 서버는 쓰지 않아요 (훅이 기기 상태를 바로 읽어요) */
export function fetchMyClubApplications({ signal }: Opts = {}): Promise<ClubApplication[]> {
  if (apiConfig.useMock) return mock('clubApplications', () => []);
  return http.get('/me/club-applications', { signal });
}

/** PUT /me/club-applications/{id} — 검토 중인 신청 고치기. 가짜 서버는 기기 동아리를 고쳐요 */
export function updateClubApplication(id: string, body: ClubApplicationBody, { mockClub }: { mockClub: Club }): Promise<ClubApplication | null> {
  if (apiConfig.useMock)
    return mock('clubApplicationUpdate', () => {
      editMyClub(id, mockClub);
      return null;
    });
  return http.put(applicationPath(id), body);
}

/**
 * PUT /clubs/{id} — 운영 중인 내 동아리 고치기 (방장만 · 이름 · 카테고리 · 지점 빼고). 정원을 지금 멤버 수보다 줄이면 409.
 * 서버 동아리만 불러요 — 기기 예시 동아리는 관리 메뉴에서 고치기가 열리지 않아요.
 */
export function editClub(id: string, body: ClubEditBody): Promise<ClubDetail> {
  return http.put(`/clubs/${encodeURIComponent(id)}`, body);
}

/** POST /me/club-applications/{id}/resubmit — 거절된 신청 다시 신청 */
export function resubmitClubApplication(id: string): Promise<ClubApplication | null> {
  if (apiConfig.useMock)
    return mock('clubApplicationResubmit', () => {
      resubmitMyClub(id);
      return null;
    });
  return http.post(`${applicationPath(id)}/resubmit`);
}

/** DELETE /me/club-applications/{id} — 검토 중 취소 · 거절된 신청 지우기 */
export function withdrawClubApplication(id: string): Promise<void> {
  if (apiConfig.useMock)
    return mock('clubApplicationWithdraw', () => {
      removeMyClub(id);
    });
  return http.delete(applicationPath(id));
}
