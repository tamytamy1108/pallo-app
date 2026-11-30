/**
 * 설정 › 신고 내역 — 내가 한 신고 (GET /me/reports, 쪽 단위 · 최신 접수 순). 신고하기(useCreateReport)가 끝나면 다시 받아요.
 * 화면 줄 모양(종류 · 날짜 · 상태 글 · 처리 결과)은 여기서 만들어요. 반려는 처리 완료와 따로 '반려'로 보여요.
 */
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { dateLabel } from '@/lib/when';

import { queryKeys } from './queries';
import { fetchMyReports, REPORT_KIND_LABEL, REPORT_STATUS_LABEL, type MyReportPage, type Report } from './reports';

const PAGE_SIZE = 30;

export type MyReportRow = {
  id: string;
  /** '댓글' */
  kind: string;
  /** '11.12' (올해가 아니면 '2025.11.12') */
  date: string;
  /** 대상 이름 — 대상 사용자를 알면 서버가 그 사람의 지금 표시명을 줘요 */
  name: string;
  reason: string;
  /** '접수' · '처리 완료' · '반려' */
  status: string;
  pending: boolean;
  rejected: boolean;
  /** 처리 결과 메모(반려 사유 · 처리 메모) — 없으면 null */
  result: string | null;
};

export const toMyReportRow = (r: Report): MyReportRow => ({
  id: r.id,
  kind: REPORT_KIND_LABEL[r.targetKind] ?? '신고',
  date: dateLabel(Date.parse(r.createdAt)),
  name: r.targetName,
  reason: r.reasonLabel,
  status: REPORT_STATUS_LABEL[r.status] ?? '접수',
  pending: r.status === 'PENDING',
  rejected: r.status === 'REJECTED',
  result: r.resultMemo?.trim() || null,
});

export function useMyReports() {
  const q = useInfiniteQuery({
    queryKey: queryKeys.myReports,
    queryFn: ({ pageParam, signal }) => fetchMyReports({ page: pageParam, size: PAGE_SIZE, signal }),
    initialPageParam: 1,
    getNextPageParam: (last: MyReportPage, all: MyReportPage[]) => (all.reduce((n, x) => n + x.rows.length, 0) < last.totalCount ? all.length + 1 : undefined),
  });
  const rows = useMemo(() => q.data?.pages.flatMap((x) => x.rows.map(toMyReportRow)) ?? [], [q.data]);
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
