/**
 * 이벤트 제안 훅 — 내 제안 목록 · 분류 선택지 · 보내기(사진 업로드 → 제안) · 고치기 · 취소.
 * 보내기 · 고치기 · 취소가 끝나면 내 제안 목록을 다시 받아요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import {
  cancelEventProposal,
  createEventProposal,
  hideEventProposal,
  updateEventProposal,
  uploadEventPhoto,
  type EventProposal,
  type EventProposalBody,
} from './event-proposals';
import { eventCategoriesQuery, eventProposalsQuery, queryKeys } from './queries';
import { uploadNewPhotos } from './upload-many';
import { loadedOnly } from './query-client';

/** 이벤트 탭에 보여 줄 내 제안 — 내가 취소한 건 빼요 (최근 보낸 순은 서버 그대로) */
export const visibleProposals = (rows: EventProposal[]): EventProposal[] => rows.filter((r) => r.status !== 'CANCELED');

/** 내가 제안한 이벤트 (취소한 건 빼고) */
export function useMyEventProposals() {
  return useQuery({ ...eventProposalsQuery(), select: visibleProposals });
}

/**
 * 화면에 올 때마다(탭 이동 · 다른 화면에서 돌아올 때) 내 제안을 다시 받아요 — 탭 화면은 한 번 그려진 채 남아서
 * 처음 그릴 때만 받으면 매니저가 승인 · 반려해도 '검토 중'에 머물렀어요. 받는 중이면 하나 더 보내지 않아요.
 */
export function useRefetchProposalsOnFocus() {
  const qc = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      void qc.refetchQueries({ queryKey: queryKeys.eventProposals }, { cancelRefetch: false });
    }, [qc]),
  );
}

/** 이벤트 분류 선택지 */
export function useEventCategories() {
  return useQuery(eventCategoriesQuery());
}

export type SubmitEventProposalInput = {
  body: Omit<EventProposalBody, 'photoPaths'>;
  /** 고른 사진(기기 uri) — 화면 순서대로 올려요 (0번이 대표) */
  photoUris: string[];
  /** 가짜 서버가 남길 지점 이름 */
  branchName: string;
  /** 반려된 제안을 고쳐 다시 보낼 때 그 제안 id — 서버가 새 제안과 함께 그 제안을 목록에서 지워요 (한 번에) */
  replaces?: string;
};

/** 사진을 두 장씩 함께 올려 path 로 (순서 유지 · api/upload-many). 이미 서버에 있는 사진(keep)은 그대로 써요 */
function photoPathsOf(uris: string[], keep: readonly string[] = []) {
  return uploadNewPhotos(uris, uploadEventPhoto, (uri) => keep.includes(uri));
}

/**
 * 제안 보내기 — 사진을 올린 뒤(순서 유지) 그 path 로 제안을 보내요. 다시 제안(replaces)이면 서버가 반려 제안을 같이 지워요.
 * 사진 하나라도 실패하면 제안은 보내지 않아요 (이미 올라간 사진은 서버에 쓰이지 않은 채 PENDING 으로 남아요).
 */
export function useSubmitEventProposal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, photoUris, branchName, replaces, keepPhotos }: SubmitEventProposalInput & { keepPhotos?: string[] }) => {
      const photoPaths = await photoPathsOf(photoUris, keepPhotos);
      return createEventProposal({ ...body, photoPaths, replacesProposalId: replaces ?? null }, { branchName });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.eventProposals }),
  });
}

export type EditEventProposalInput = SubmitEventProposalInput & {
  /** 고치는 제안 (매니저 검토 중일 때만) */
  id: string;
  /** 원래 제안의 사진 path — 다시 올리지 않고 그대로 붙여요 */
  keepPhotos: string[];
};

/**
 * 검토 중인 제안 고치기 — PUT /event-proposals/{id} 한 번 (id · 보낸 날은 그대로).
 * 원래 사진(keepPhotos)은 다시 올리지 않고 그 path 그대로 보내요. 그사이 매니저가 처리했으면 서버가 409 로 막아요.
 */
export function useEditEventProposal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, keepPhotos, body, photoUris, branchName }: EditEventProposalInput) => {
      const photoPaths = await photoPathsOf(photoUris, keepPhotos);
      return updateEventProposal(id, { ...body, photoPaths }, { branchName });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.eventProposals }),
  });
}

/** 카드를 누르자마자 내 제안 목록에서 빼고, 실패하면 되돌려요 — 끝나면 서버 목록으로 맞춰요 */
function useDropProposal(send: (id: string) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: send,
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: queryKeys.eventProposals, ...loadedOnly });
      const prev = qc.getQueryData<EventProposal[]>(queryKeys.eventProposals);
      if (prev) qc.setQueryData<EventProposal[]>(queryKeys.eventProposals, prev.filter((r) => r.id !== id));
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKeys.eventProposals, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.eventProposals }),
  });
}

/** 대기 중인 내 제안 취소 */
export const useCancelEventProposal = () => useDropProposal(cancelEventProposal);

/** 확정 · 반려된 내 제안을 '내가 제안한 이벤트'에서 지우기 (서버 기록은 남아요) */
export const useHideEventProposal = () => useDropProposal(hideEventProposal);
