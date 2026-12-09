import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import type { BranchSummary, RejectedLink } from '@/api/branch-summary';
import { apiErrorMessage } from '@/api/errors';
import { branchSummaryQuery } from '@/api/queries';
import { useAcknowledgeLinkRequest } from '@/api/use-acknowledge-link-request';
import { Button } from '@/components/ui/button';
import { Popup } from '@/components/ui/popup';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { haptic } from '@/lib/feedback';
import { usePopups } from '@/state/popup-engine';

/*
 * 지점 연동 반려 팝업 — 가운데에 떠요. '○○점에서 연동 승인이 반려됐어요.' · 지점에서 남긴 말(반려 사유).
 * 다른 알림 팝업처럼 한 번 뜨면 끝이에요 (사용자 결정 2026-12-09): 뜨는 순간 서버에 확인했다고 남기고
 * (POST /me/branch-link-requests/:id/acknowledge — 다른 기기 · 웹에서도 다시 안 떠요), [확인] · 바깥 · 뒤로 키 어느 것으로 닫아도 돼요.
 * 언제 띄울지 · 차례(반려가 맨 먼저) · 두 번 안 띄우기는 팝업 엔진(state/popup-engine)이 해요. 여러 지점이 반려됐으면 하나씩 차례로.
 * 데이터: 요약 GET /me/branch-summary 의 rejectedLinks — 확인 안 한 · 다시 요청 안 한 반려만 서버가 골라 줘요 (받기 전 · 실패면 안 떠요).
 */

const selectRejected = (s: BranchSummary) => s.rejectedLinks;

/** 반려를 엔진에 맡겨요 */
export function useLinkRejectedPopups() {
  const { data } = useQuery({ ...branchSummaryQuery(), select: selectRejected });
  const popups = usePopups();
  useEffect(() => {
    data?.forEach((link) => popups.request({ id: `linkRejected:${link.id}`, kind: 'linkRejected', payload: link }));
  }, [data, popups]);
}

/** 반려 한 장 (엔진이 그려요) — 뜨면 바로 서버에 확인 표시. done: 닫힌 뒤 */
export function LinkRejectedPopup({ payload: link, done }: { payload: RejectedLink; done: () => void }) {
  const ack = useAcknowledgeLinkRequest();
  const { mutate } = ack;
  useEffect(() => {
    mutate(link.id, { onError: (e) => showToast(apiErrorMessage(e)) });
  }, [mutate, link.id]);
  return <LinkRejectedPopupView request={link} onClose={done} />;
}

/** 팝업 한 장 (데이터 없이 그리기만 — 스토리 · 테스트도 이걸 써요) */
export function LinkRejectedPopupView({
  request,
  onClose,
}: {
  request: Pick<RejectedLink, 'branchName' | 'rejectionReason'>;
  /** 닫힌 뒤 ([확인] · 바깥 · 뒤로 키) */
  onClose: () => void;
}) {
  useEffect(() => {
    haptic('warning');
  }, []);

  const reason = request.rejectionReason?.trim();

  return (
    <Popup look="notice" label={`${request.branchName}에서 연동 승인이 반려됐어요`} onClose={onClose} cardStyle={styles.card}>
      {(close) => (
        <>
          <PText style={styles.title} accessibilityRole="header">
            {request.branchName}에서{'\n'}연동 승인이 반려됐어요.
          </PText>
          {reason ? (
            <View style={styles.note}>
              <PText style={styles.noteLabel} color={Colors.inkSub}>
                지점에서 남긴 말
              </PText>
              <PText style={styles.noteText}>{reason}</PText>
            </View>
          ) : null}
          <View style={styles.foot}>
            <Button label="확인" wide onPress={close} />
          </View>
        </>
      )}
    </Popup>
  );
}

const styles = StyleSheet.create({
  // 틀(테두리 · 모서리 · 그림자)은 공통 Popup look='notice' — 바탕만 크림
  card: { paddingTop: 24, paddingHorizontal: 18, paddingBottom: 18, backgroundColor: Colors.cream },
  title: { marginTop: 4, textAlign: 'center', fontFamily: Font.body900, fontSize: 19, lineHeight: 26, letterSpacing: -0.5 },
  note: { marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  noteLabel: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15 },
  noteText: { marginTop: 4, fontFamily: Font.body800, fontSize: 13.5, lineHeight: 20 },
  // 남긴 말 → 확인 16 (제목 → 남긴 말 · 다른 팝업 글 → 버튼과 같게 · 전엔 18 — 간격 점검 2026-12-07)
  foot: { marginTop: 16 },
});
