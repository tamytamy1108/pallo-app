/**
 * 동아리 만들기 · 내 설립 신청 훅 — 카테고리 선택지 · 설립 신청(사진 업로드 → POST /clubs) · 내 신청 목록 · 고치기 · 다시 신청 · 거두기
 * (api/club-create). 지점은 화면이 고른 이름을 서버 코드로, 지역은 한국어 이름을 서버 코드로, 언어 · 요일 · 가입 조건은 club-plan 으로
 * 바꿔 보내요. 성공하면 내 신청 · 라운지 · 내 모임 · 그 동아리 상세를 다시 받아요.
 * 가짜 서버는 기기 상태(meet-store myClubs)를 그대로 써요 — 내 신청 목록도 기기에서 바로 읽어요 (useClubDetail 과 같은 방식).
 */
import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useMeetStore } from '@/components/meet/meet-store';
import { ALL_REGIONS, NO_LIMIT, REGION_CODE, type Club, type Region } from '@/data/meet';

import {
  createClub,
  editClub,
  fetchClubCategories,
  fetchMyClubApplications,
  resubmitClubApplication,
  updateClubApplication,
  uploadClubPhoto,
  withdrawClubApplication,
  fetchClubBranches,
  type ClubApplication,
  type ClubApplicationBody,
  type ClubEditBody,
  type ClubBranchScope,
} from './club-create';
import { planBodyOf } from './club-plan';
import { apiConfig } from './config';
import { clubOfDetail, type ClubDetail } from './meet-lounge';
import { queryKeys, SLOW_CHANGING_STALE_MS } from './queries';
import { uploadNewPhotos } from './upload-many';
import { branchCodesOf, withJeom, type LoungeBranch } from './use-lounge-branches';

const clubCategoriesKey = ['clubs', 'categories'] as const;
const myClubApplicationsKey = ['me', 'club-applications'] as const;

const clubCategoriesQuery = () =>
  queryOptions({ queryKey: clubCategoriesKey, queryFn: ({ signal }) => fetchClubCategories({ signal }), staleTime: SLOW_CHANGING_STALE_MS });
const myClubApplicationsQuery = () => queryOptions({ queryKey: myClubApplicationsKey, queryFn: ({ signal }) => fetchMyClubApplications({ signal }) });

/** 카테고리 칩 — 서버 CLUB_CATEGORY (가짜 서버는 앱 예시 카테고리) */
export function useClubCategories() {
  return useQuery(clubCategoriesQuery());
}

/**
 * 동아리 만들기 지점 칸 선택지 — 거르기(scope)는 서버가 해요 (GET /clubs/creatable-branches).
 * 받은 목록은 LoungeBranch 모양으로 돌려줘요 (신청할 때 branchCodesOf 로 이름 → 코드). 받기 전 · 실패하면 빈 목록
 */
export function useClubBranches(scope: ClubBranchScope) {
  // 만들 수 있는 지점은 멤버십이 바뀔 때만 바뀌어요 — 폼을 다시 열 때마다 받지 않게
  const q = useQuery({ queryKey: ['clubs', 'creatable-branches', scope], queryFn: ({ signal }) => fetchClubBranches(scope, { signal }), staleTime: SLOW_CHANGING_STALE_MS });
  const list = useMemo<LoungeBranch[]>(
    () => (q.data ?? []).map((b) => ({ key: b.name, code: b.code, name: withJeom(b.name), region: '' })),
    [q.data],
  );
  return { list, isPending: q.isPending, isError: q.isError, refetch: () => void q.refetch() };
}

/** 서버 신청 → 화면 동아리 (보낸 날 · 고친 날 포함) */
export function clubOfApplication(a: ClubApplication): Club {
  const at = Date.parse(a.appliedAt);
  const updated = Date.parse(a.updatedAt);
  const c = clubOfDetail(a);
  return { ...c, at, editedAt: c.wait && updated - at > 1000 ? updated : undefined };
}

/**
 * 내가 신청한 동아리 (검토 중 · 거절) — 서버는 GET /me/club-applications, 가짜 서버는 기기 상태.
 * isPending: 처음 받는 중 (가짜 서버는 늘 false)
 */
export function useMyClubApplications() {
  const device = useMeetStore((s) => s.myClubs);
  const q = useQuery({ ...myClubApplicationsQuery(), enabled: !apiConfig.useMock });
  const list = useMemo(
    () => (apiConfig.useMock ? device.filter((c) => c.wait || c.rejected) : (q.data ?? []).map(clubOfApplication)),
    [device, q.data],
  );
  return { list, isPending: !apiConfig.useMock && q.isPending, isError: !apiConfig.useMock && q.isError, refetch: () => void q.refetch() };
}

/** 화면 지역 → 서버 지역 코드 ('전체' = null) */
const regionCode = (r: Club['reg']) => (r === ALL_REGIONS ? null : REGION_CODE[r as Region]);

/** 서버가 준 사진 주소인지 (고칠 때 그대로 두는 사진 — 다시 올리지 않아요). 기기 사진은 file: · blob: · content: · data: */

/**
 * 고칠 때 보낼 포스터에서 배너를 빼요 — 옛 앱 동아리의 배너는 상세가 포스터 맨 앞에 붙여 그려서(meet-lounge clubOfDetail) 고치기 폼에도
 * 딸려 와요. 배너는 사진(CLUB_PHOTO)이 아니라 photoPaths 로 보내면 서버가 400(invalid_image) 으로 막고, 배너는 고치기와 상관없이 그대로 남아요.
 */
const withoutBanner = (uris: string[], banner: string | null | undefined) => (banner ? uris.filter((u) => u !== banner) : uris);

/** 포스터를 화면 순서대로 path 로 (기기 사진만 두 장씩 올려요). 하나라도 실패하면 멈춰요 */
function photoPathsOf(uris: string[]) {
  return uploadNewPhotos(uris, uploadClubPhoto);
}

/** 화면 동아리 → 신청 고치기 본문 (신청은 여기에 지점을 더해요) */
async function bodyOf(club: Club, category: string, photoUris: string[]): Promise<ClubApplicationBody> {
  return { name: club.name, category, ...(await editBodyOf(club, photoUris)) };
}

/** 화면 동아리 → 운영 중 고치기 본문 (이름 · 카테고리 빼고 — 신청 본문도 이걸 써요) */
async function editBodyOf(club: Club, photoUris: string[]): Promise<ClubEditBody> {
  return {
    tagline: club.tagline ?? '',
    description: club.intro ?? '',
    maxMembers: club.max === NO_LIMIT ? null : club.max,
    photoPaths: await photoPathsOf(photoUris),
    region: regionCode(club.reg),
    plan: planBodyOf(club),
  };
}

/** 신청이 바뀌면 다시 받을 것 — 내 신청 · 라운지(승인되면 보여요) · 내 모임 · 그 동아리 상세 */
function invalidateClub(qc: QueryClient, id?: string) {
  qc.invalidateQueries({ queryKey: myClubApplicationsKey });
  qc.invalidateQueries({ queryKey: queryKeys.meetLoungeAll });
  qc.invalidateQueries({ queryKey: ['me', 'meets'] });
  if (id) qc.invalidateQueries({ queryKey: queryKeys.clubDetail(id) });
}

export type CreateClubInput = {
  /** 화면이 만든 동아리 — 서버로 보낼 칸을 여기서 뽑고, 가짜 서버는 이걸 그대로 기기에 남겨요 */
  club: Club;
  /** 서버 CLUB_CATEGORY code (가짜 서버는 앱 예시 code) */
  category: string;
  /** 라운지 지점 목록 — club.br(지점 이름)를 서버 지점 코드로 바꿀 때 써요 */
  branches: LoungeBranch[];
  /** 고른 사진(기기 uri) — 화면 순서대로 올려요 (첫 장이 대표) */
  photoUris: string[];
};

/** 설립 신청 — 포스터를 한 장씩 올리고(순서 유지) 그 path 로 신청해요. 사진이 실패하면 신청은 보내지 않아요 */
export function useCreateClub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ club, category, branches, photoUris }: CreateClubInput) => {
      // 지점 목록을 아직 못 받았거나 목록에 없는 지점이면 보내지 않아요 (가짜 서버는 지점 코드를 쓰지 않아요)
      const branchCode = branchCodesOf(branches, [club.br])[0] ?? (apiConfig.useMock ? club.br : null);
      if (!branchCode) throw new Error('지점 목록을 불러오지 못했어요 · 잠시 뒤 다시 해 주세요');
      const body = await bodyOf(club, category, photoUris);
      return createClub({ ...body, branchCode }, { mockClub: club });
    },
    onSuccess: () => invalidateClub(qc),
  });
}

export type EditClubApplicationInput = Omit<CreateClubInput, 'branches'> & {
  /** 고치는 신청 (검토 중일 때만) */
  id: string;
};

/** 검토 중인 신청 고치기 — 그대로 둔 사진(서버 주소)은 다시 올리지 않아요. 그새 처리됐으면 서버가 409 로 막아요 */
export function useEditClubApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, club, category, photoUris }: EditClubApplicationInput) => {
      const banner = qc.getQueryData<ClubApplication[]>(myClubApplicationsKey)?.find((a) => a.id === id)?.bannerImagePath;
      return updateClubApplication(id, await bodyOf(club, category, withoutBanner(photoUris, banner)), { mockClub: club });
    },
    onSettled: (_r, _e, v) => invalidateClub(qc, v.id),
  });
}

export type EditClubInput = { id: string; club: Club; photoUris: string[] };

/**
 * 운영 중인 내 동아리 고치기 (PUT /clubs/{id}) — 신청 고치기와 같은 칸에서 이름 · 카테고리를 빼고 보내요.
 * 그대로 둔 사진(서버 주소)은 다시 올리지 않아요. 바뀐 상세는 상세 캐시에 바로 넣어요.
 */
export function useEditClub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, club, photoUris }: EditClubInput) => {
      const banner = qc.getQueryData<ClubDetail>(queryKeys.clubDetail(id))?.bannerImagePath;
      return editClub(id, await editBodyOf(club, withoutBanner(photoUris, banner)));
    },
    onSuccess: (d, v) => {
      qc.setQueryData(queryKeys.clubDetail(v.id), d);
      invalidateClub(qc, v.id);
    },
  });
}

/** 거절된 신청 다시 신청 */
export function useResubmitClubApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => resubmitClubApplication(id),
    onSettled: (_r, _e, id) => invalidateClub(qc, id),
  });
}

/** 검토 중 취소 · 거절된 신청 지우기 */
export function useWithdrawClubApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => withdrawClubApplication(id),
    onSettled: (_r, _e, id) => invalidateClub(qc, id),
  });
}
