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
import { requestPopup } from '@/state/popup-engine';

/*
 * 지점 연동 반려 팝업 — 가운데에 떠요. '○○점에서 연동 승인이 반려됐어요.' · 지점에서 남긴 말(반려 사유)만 보여 주고 [확인]을 누르면
 * 서버에 확인했다고 남겨(POST /me/branch-link-requests/:id/acknowledge) 다시는 안 떠요.
 * 언제 띄울지 · 차례(반려가 맨 먼저)는 팝업 엔진(state/popup-engine)이 정해요.
 * 바깥을 눌러도 닫히지 않아요 (꼭 [확인]). 안드로이드 뒤로 키는 이번 실행에서만 닫고, 확인 전이라 다음에 앱을 열면 또 떠요.
 * 여러 지점이 반려됐으면 하나씩 차례로 (확인하면 다음 것).
 * 데이터: 요약 GET /me/branch-summary 의 rejectedLinks — 확인 안 한 · 다시 요청 안 한 반려만 서버가 골라 줘요 (받기 전 · 실패면 안 떠요).
 */

const selectRejected = (s: BranchSummary) => s.rejectedLinks;

/** 반려를 엔진에 맡겨요 (이번 실행 동안만 기억 — 확인 여부는 서버가 기억해요) */
export function useLinkRejectedPopups() {
  const { data } = useQuery({ ...branchSummaryQuery(), select: selectRejected });
  useEffect(() => {
    data?.forEach((link) => requestPopup({ id: `linkRejected:${link.id}`, kind: 'linkRejected', payload: { link, total: data.length }, remember: 'session' }));
  }, [data]);
}

/** 반려 한 장 (엔진이 그려요). done: 닫힌 뒤 */
export function LinkRejectedPopup({ payload, done }: { payload: { link: RejectedLink; total: number }; done: () => void }) {
  const ack = useAcknowledgeLinkRequest();
  return (
    <LinkRejectedPopupView
      request={payload.link}
      index={0}
      total={payload.total}
      busy={ack.isPending}
      onConfirm={() => ack.mutate(payload.link.id, { onSuccess: done, onError: (e) => showToast(apiErrorMessage(e)) })}
      onBack={done}
    />
  );
}

/** 팝업 한 장 (데이터 없이 그리기만 — 스토리 · 테스트도 이걸 써요) */
export function LinkRejectedPopupView({
  request,
  index = 0,
  total = 1,
  busy = false,
  onConfirm,
  onBack,
}: {
  request: Pick<RejectedLink, 'branchName' | 'rejectionReason'>;
  index?: number;
  total?: number;
  busy?: boolean;
  onConfirm: () => void;
  /** 안드로이드 뒤로 키 (확인 없이 이번만 닫기) */
  onBack: () => void;
}) {
  useEffect(() => {
    haptic('warning');
  }, []);

  const reason = request.rejectionReason?.trim();

  return (
    // 바깥을 눌러도 안 닫혀요 (꼭 [확인]) · 뒤로 키만 이번에 닫기
    <Popup look="notice" label={`${request.branchName}에서 연동 승인이 반려됐어요`} onClose={onBack} dismissOnDim={false} cardStyle={styles.card}>
      {total > 1 && (
        <View style={styles.count}>
          <PText style={styles.countText} color={Colors.inkSub}>
            {index + 1} / {total}
          </PText>
        </View>
      )}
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
        <Button label="확인" wide disabled={busy} onPress={onConfirm} />
      </View>
    </Popup>
  );
}

const styles = StyleSheet.create({
  // 틀(테두리 · 모서리 · 그림자)은 공통 Popup look='notice' — 바탕만 크림
  card: { paddingTop: 24, paddingHorizontal: 18, paddingBottom: 18, backgroundColor: Colors.cream },
  count: { position: 'absolute', top: 12, right: 14 },
  countText: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15 },
  title: { marginTop: 4, textAlign: 'center', fontFamily: Font.body900, fontSize: 19, lineHeight: 26, letterSpacing: -0.5 },
  note: { marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  noteLabel: { fontFamily: Font.body900, fontSize: 11, lineHeight: 15 },
  noteText: { marginTop: 4, fontFamily: Font.body800, fontSize: 13.5, lineHeight: 20 },
  // 남긴 말 → 확인 16 (제목 → 남긴 말 · 다른 팝업 글 → 버튼과 같게 · 전엔 18 — 간격 점검 2026-12-07)
  foot: { marginTop: 16 },
});
