import { useQuery } from '@tanstack/react-query';
import { router } from '@/lib/router';
import { StyleSheet, View } from 'react-native';

import { apiErrorMessage } from '@/api/errors';
import { onboardingInfoQuery } from '@/api/queries';
import { Pressable } from '@/components/ui/pressable';
import { AccountPage } from '@/components/account/parts';
import { ErrorState, LoadingState } from '@/components/ui/state-view';
import { PText } from '@/components/ui/text';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';

/** '2026-09-01' → '2026.09.01' */
const termDate = (d: string) => d.split('-').join('.');

/**
 * 설정 › 약관 · 개인정보 처리방침: 가입 때 동의한 문서의 지금 시행본 (이름 · 시행일 → 본문).
 * 맞는 API: `GET /onboarding` 의 consents — 가입을 마친 뒤에도 현행 버전을 그대로 내려줘요 (2026-11-30 앱 안 예시 문안 대신)
 */
export default function TermsScreen() {
  const info = useQuery(onboardingInfoQuery());
  // 본문이 있는 문서만 (만 14세 · 소식 받기처럼 체크만 하는 동의 항목은 빼요 — 가입 화면과 같은 기준)
  const docs = (info.data?.consents ?? []).filter((d) => d.body.trim());
  return (
    <AccountPage title="약관 · 개인정보 처리방침" bodyStyle={styles.body}>
      {info.isPending ? (
        <LoadingState />
      ) : info.isError ? (
        <ErrorState message={apiErrorMessage(info.error)} onRetry={() => info.refetch()} />
      ) : (
        docs.map((d) => (
          <Pressable
            key={d.versionId}
            onPress={() => {
              sfx('tap');
              router.push({ pathname: '/me/settings/term', params: { id: d.versionId } });
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View>
              <PText style={styles.b}>{d.title}</PText>
              <PText style={styles.s}>{`시행일 ${termDate(d.effectiveFrom)}`}</PText>
            </View>
          </Pressable>
        ))
      )}
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  // 첫 줄 글이 제목 줄 아래 16 = 줄 안쪽 16 (전엔 20 · 간격 점검 2026-12-07)
  body: { paddingTop: 0 },
  pressed: { opacity: 0.7 },
  row: { gap: 3, paddingVertical: 16, borderBottomWidth: 1.5, borderColor: Colors.line },
  b: { fontFamily: Font.body900, fontSize: 15.5, lineHeight: 22 },
  s: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
});
