/**
 * 내 표현함 동기화 (실서버만) — 레슨 · 상황 · 리스닝 룸 · AI 토크 · 프로 노트의 저장 버튼이 쓰는 state/expressions 를 서버와 이어요.
 * - GET /me/expressions(첫 쪽 100개, 내 표현함 화면과 같은 쿼리)를 받을 때마다 가게를 서버 목록으로 갈아 끼워요 → 저장했는지(useIsSaved)가 서버 기준
 * - 저장 · 빼기 버튼(toggleExpression 등)은 가게가 누르자마자 바꾸고 여기서 이어 준 곳으로 보내요:
 *   POST /me/expressions(학습 화면 저장 — 첨삭 요청 id 없이) · DELETE /me/expressions/{id}. 끝나면 표현함 · 마이 개수를 다시 받아요.
 *   실패하면 가게가 누른 값을 되돌리고(저장 버튼은 '저장 안 함' 으로) 경고 토스트로 서버 문구를 그대로 알려요 — 예: 100개가 찼을 때
 *   '표현은 100개까지 저장할 수 있어요. 안 쓰는 표현을 빼 주세요.' (409). 토스트엔 내 표현함으로 가는 [보러 가기] 를 달아요
 * 로그인 · 가입을 마친 뒤 루트 레이아웃(ExpressionsSync)이 불러요. 가짜 서버는 잇지 않아요 (기기 표현함 = 가짜 서버).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { showWarnToast } from '@/components/ui/toast';
import { SEE, seeAt } from '@/lib/see';
import { connectExpressionRemote, replaceExpressions } from '@/state/expressions';

import { apiConfig } from './config';
import { apiErrorMessage } from './errors';
import { expressionSaveBody, removeMyExpression, saveMyExpression } from './my-activity';
import { myExpressionsQuery, queryKeys } from './queries';
import { expressionOf } from './use-my-activity';

export function useSyncExpressions() {
  const queryClient = useQueryClient();
  const enabled = !apiConfig.useMock;
  const { data } = useQuery({ ...myExpressionsQuery(), enabled });

  useEffect(() => {
    if (enabled && data) replaceExpressions(data.rows.map(expressionOf));
  }, [enabled, data]);

  useEffect(() => {
    if (!enabled) return;
    return connectExpressionRemote({
      save: async (e) => expressionOf(await saveMyExpression(expressionSaveBody(e))),
      remove: (id) => removeMyExpression(id),
      settled: () => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.myExpressions });
        void queryClient.invalidateQueries({ queryKey: queryKeys.myPage });
      },
      // 저장 실패(한도 409 · 너무 긴 표현 400 등)는 서버 문구를 그대로 — 내 표현함에서 정리할 수 있게 링크를 달아요
      failed: (e, saving) => showWarnToast(saving ? apiErrorMessage(e) : `표현을 빼지 못했어요 · ${apiErrorMessage(e)}`, seeAt(SEE.expressions)),
    });
  }, [enabled, queryClient]);
}

/** 루트 레이아웃에 두는 빈 칸 — 화면 없이 내 표현함만 맞춰요 */
export function ExpressionsSync() {
  useSyncExpressions();
  return null;
}
