import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { onboardingInfoQuery } from '@/api/queries';
import { AccountPage } from '@/components/account/parts';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';

/** '2026-09-01' → '2026.09.01' */
const termDate = (d: string) => d.split('-').join('.');

/** 약관 본문: 시행일 · 본문 (서버 문안 그대로 · 줄바꿈 유지). 맞는 API: `GET /onboarding` 의 consents */
export default function TermScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const info = useQuery(onboardingInfoQuery());
  const doc = info.data?.consents.find((d) => d.versionId === id) ?? info.data?.consents[0];
  return (
    <AccountPage title={doc?.title ?? '약관'} bodyStyle={styles.body}>
      {info.isPending ? (
        <LoadingState />
      ) : info.isError || !doc ? (
        <ErrorState message={info.isError ? apiErrorMessage(info.error) : undefined} onRetry={() => info.refetch()} />
      ) : (
        <>
          <PText style={styles.s}>{`시행일 ${termDate(doc.effectiveFrom)}`}</PText>
          <PText style={styles.p}>{doc.body}</PText>
        </>
      )}
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  // 제목 줄 아래 16 · 양옆 16 — 다른 하위 화면과 같게 (전엔 14 · 18 · 간격 점검 2026-12-07)
  body: { paddingTop: 16, paddingHorizontal: 16 },
  s: { marginBottom: 6, fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  p: { marginTop: 10, fontFamily: Font.body700, fontSize: 15, lineHeight: 25 },
});
