/**
 * 신고하기 (POST /reports) — 접수되면 설정 › 신고 내역(GET /me/reports)을 다시 받아요.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from './queries';
import { createReport } from './reports';

export function useCreateReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createReport,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.myReports }),
  });
}
