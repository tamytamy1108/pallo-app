/**
 * 번개 열기 훅 (api/hangout-open.ts — v2 POST /hangouts · GET /hangouts/creatable-branches).
 * - 폼 준비(useHangoutOpenForm): 열 수 있는 지점 · 고를 기본 지점(내 지점이 있으면 그것).
 * - 열기(useCreateHangout): 서버면 포스터를 두 장씩 올린 뒤(순서 유지) POST — 끝 시간 · 상세 주소 · 카드 · 정원 무관(-1)까지 보내요.
 *   만든 상세를 캐시에 넣고 탭 · 마이 › 내 모임을 다시 받아요. 사진 하나라도 실패하면 번개는 열지 않아요.
 *   가짜 서버면 지금처럼 기기 상태(meet-store)에 남겨요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { ALL_REGIONS, REGION_CODE, regionOfCode, type Meet, type Region } from '@/data/meet';

import { apiConfig } from './config';
import { ApiError } from './errors';
import { capToServer, cardToServer, endToServer } from './hangout-fields';
import { fetchCreatableBranches, openHangout, openHangoutMock, uploadHangoutPhoto, type CreatableBranch } from './hangout-open';
import type { HangoutDetail } from './meet-lounge';
import { queryKeys, SLOW_CHANGING_STALE_MS } from './queries';
import { uploadInOrder } from './upload-many';
import { sameBranch } from './use-lounge-branches';

const CREATABLE_BRANCHES_KEY = ['hangout-open', 'creatable-branches'] as const;
const NO_BRANCHES: CreatableBranch[] = [];
const CREATABLE_STALE_MS = SLOW_CHANGING_STALE_MS;

/** 번개 열기 폼 준비 — myBranch: 내 지점 이름(me.branch). 서버 지점 중 같은 이름이 있으면 그걸 기본으로 */
export function useHangoutOpenForm(myBranch: string) {
  const server = !apiConfig.useMock;
  // 열 수 있는 지점은 멤버십이 바뀔 때만 바뀌어요 — 폼을 다시 열 때마다 받지 않게
  const q = useQuery({ queryKey: CREATABLE_BRANCHES_KEY, queryFn: ({ signal }) => fetchCreatableBranches({ signal }), enabled: server, staleTime: CREATABLE_STALE_MS });
  const branches = server ? (q.data ?? NO_BRANCHES) : NO_BRANCHES;
  const defaultBranchCode = useMemo(() => branches.find((b) => sameBranch(b.name, myBranch))?.code ?? branches[0]?.code ?? null, [branches, myBranch]);
  return {
    /** 서버 지점 후보 (가짜 서버는 빈 목록 — 지점을 고르지 않아요) */
    branches,
    defaultBranchCode,
    /** 2곳 이상이면 화면이 지점을 고르게 해요 */
    pickBranch: branches.length > 1,
    branchesPending: server && q.isPending,
    branchesError: server && q.isError,
    /** 서버: 활성 멤버십 지점이 없어 번개를 못 열어요 */
    noBranch: server && q.isSuccess && branches.length === 0,
    refetchBranches: () => void q.refetch(),
  };
}

export type CreateHangoutInput = {
  /** 화면이 만든 번개 모양 (가짜 서버는 이걸 그대로 기기에 남겨요) */
  draft: Meet;
  /** 만나는 날 (기기 시간대 기준 그날) */
  on: Date;
  /** 시작 'HH:mm' */
  time: string;
  /** 끝 'HH:mm' (자정 '24:00') */
  endTime: string;
  /** 서버 지점 코드 (가짜 서버는 null) */
  branchCode: string | null;
  /** 장소 검색에서 고른 곳의 좌표 (없으면 안 보내요) */
  coords?: { lat: number; lng: number } | null;
};

/** 열고 나서 — 만든 번개 id · 서버가 장소 주소에서 뽑은 지역(못 뽑으면 null) */
export type CreatedHangout = { id: string; region: Region | null };

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const refuse = (message: string) => new ApiError({ kind: 'server', status: 400, code: 'hangout_open_invalid', message });

async function create({ draft, on, time, endTime, branchCode, coords }: CreateHangoutInput): Promise<CreatedHangout & { detail: HangoutDetail | null }> {
  if (apiConfig.useMock) {
    const r = await openHangoutMock(draft, draft.reg === ALL_REGIONS ? null : REGION_CODE[draft.reg]);
    return { id: r.id, region: regionOfCode(r.region), detail: null };
  }
  if (!branchCode) throw refuse('번개를 열 수 있는 지점이 없어요 · 이용 중인 멤버십이 있는 지점에서 열 수 있어요');
  if (!draft.addr) throw refuse('장소를 검색해서 골라 주세요');
  // 사진은 두 장씩 함께 올려 path 로 (순서 유지)
  const photoPaths = await uploadInOrder(draft.posters ?? [], uploadHangoutPhoto);
  const r = await openHangout({
    branchCode,
    title: draft.title,
    meetDate: ymd(on),
    meetTime: time,
    meetEndTime: endToServer(endTime),
    placeName: draft.place,
    placeAddress: draft.addr,
    placeDetail: draft.addr2 ?? null,
    latitude: coords?.lat ?? null,
    longitude: coords?.lng ?? null,
    maxCapacity: capToServer(draft.max),
    photoPaths,
    card: cardToServer(draft.card),
  });
  return { id: r.id, region: regionOfCode(r.region), detail: r.detail };
}

/** 번개 열기 — 성공하면 상세 캐시를 채우고 탭 · 내 모임 · 마이를 다시 받아요 */
export function useCreateHangout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: create,
    onSuccess: ({ id, detail }) => {
      if (detail) queryClient.setQueryData(queryKeys.hangoutDetail(id), detail);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.meetLoungeAll }),
        queryClient.invalidateQueries({ queryKey: ['me', 'meets'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      ]);
    },
  });
}
