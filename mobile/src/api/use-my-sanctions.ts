/**
 * 설정 › 신고 내역 › 받은 경고 (GET /me/sanctions, 쪽 단위 · 최신순). 본사가 app-hub 에서 경고를 걸면 여기에 쌓여요.
 * 화면 줄 모양(종류 · 날짜 · 이름 · 이유)은 여기서 만들어요.
 */
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { dateLabel } from '@/lib/when';

import { queryKeys } from './queries';
import { fetchMySanctions, SANCTION_TYPE_LABEL, type MySanctionPage, type Sanction } from './reports';

const PAGE_SIZE = 30;

export type MySanctionRow = {
  id: string;
  /** '경고' */
  kind: string;
  /** '11.15' (올해가 아니면 '2025.11.15') */
  date: string;
  /** '1차 경고' */
  title: string;
  /** 본사가 남긴 이유 */
  memo: string;
  /** 신고로 받았으면 그 신고 사유 ('스팸 · 광고'), 아니면 null */
  reason: string | null;
  /** 기간이 있으면 '12.15까지', 없으면 null */
  until: string | null;
};

export const toMySanctionRow = (s: Sanction): MySanctionRow => ({
  id: s.id,
  kind: SANCTION_TYPE_LABEL[s.type] ?? '경고',
  date: dateLabel(Date.parse(s.createdAt)),
  title: s.policyName,
  memo: s.memo,
  reason: s.reasonLabel,
  until: s.endAt ? `${dateLabel(Date.parse(s.endAt))}까지` : null,
});

export function useMySanctions() {
  const q = useInfiniteQuery({
    queryKey: queryKeys.mySanctions,
    queryFn: ({ pageParam, signal }) => fetchMySanctions({ page: pageParam, size: PAGE_SIZE, signal }),
    initialPageParam: 1,
    getNextPageParam: (last: MySanctionPage, all: MySanctionPage[]) => (all.reduce((n, x) => n + x.rows.length, 0) < last.totalCount ? all.length + 1 : undefined),
  });
  const rows = useMemo(() => q.data?.pages.flatMap((x) => x.rows.map(toMySanctionRow)) ?? [], [q.data]);
  return {
    rows,
    total: q.data?.pages[0]?.totalCount ?? 0,
    isPending: q.isPending,
    isError: q.isError,
    error: q.error,
    hasNext: !!q.hasNextPage,
    isFetchingNext: q.isFetchingNextPage,
    loadMore: () => void q.fetchNextPage(),
    refetch: () => void q.refetch(),
  };
}
