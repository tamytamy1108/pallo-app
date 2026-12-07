/**
 * PRO'S NOTE 아직 안 보낸 내 노트 훅 — 노트 목록 위 '쓰는 중' 칸.
 * 노트 쓰기 훅은 api/use-pro-note-write 예요.
 */
import { queryOptions, useQuery } from '@tanstack/react-query';

import { fetchProsNoteDrafts } from './pros-note-write';

export const prosNoteWriteKeys = {
  /** 아직 안 보낸 내 노트 목록 */
  drafts: ['me', 'pros-note-drafts'] as const,
};

export const prosNoteDraftsQuery = () =>
  queryOptions({ queryKey: prosNoteWriteKeys.drafts, queryFn: ({ signal }) => fetchProsNoteDrafts({ signal }) });

/** 노트 목록 위 '쓰는 중' 칸 — 아직 안 보낸 내 노트 (리더가 아니면 빈 목록) */
export function useProsNoteDrafts() {
  return useQuery(prosNoteDraftsQuery());
}
