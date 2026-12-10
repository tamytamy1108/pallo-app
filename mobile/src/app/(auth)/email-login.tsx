import { useMutation } from '@tanstack/react-query';
import { router } from '@/lib/router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { loginWithEmail } from '@/api/auth';
import { apiErrorMessage, isApiError } from '@/api/errors';
import { PasswordField } from '@/components/auth/password-field';
import { BottomBar } from '@/components/bottom-bar';
import { KeyboardLiftView } from '@/components/ui/keyboard-lift';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Pressable } from '@/components/ui/pressable';
import { SafeAreaView } from '@/components/ui/safe-area';
import { useScrollEndPad } from '@/components/ui/scroll-end';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { TopBar } from '@/components/ui/top-bar';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { EMAIL_MAX, PASSWORD_MAX } from '@/data/signup';
import { sfx } from '@/lib/feedback';

const ERROR = '#B23A5A';
const WRONG = '이메일 또는 비밀번호가 맞지 않아요';

/**
 * 이메일 로그인 (첫 화면 [이메일로 로그인]). 백엔드 POST /auth/email-login.
 * 틀리면 서버가 가입 여부를 알려주지 않아서, 이메일이 없든 비밀번호가 틀리든 같은 문구 하나로 보여요.
 * 로그인되면 토큰이 남고, 로그인 상태(api/session.tsx)가 알아서 홈(또는 가입 과정)으로 보내요 (app/_layout.tsx).
 */
export default function EmailLoginScreen() {
  // 맨 아래 여백 = 모든 화면 같은 ScrollEnd (홈 줄 위로 — 전에는 홈 줄을 안 더했어요)
  const endPad = useScrollEndPad();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [wrong, setWrong] = useState(false);

  const login = useMutation({
    mutationFn: () => loginWithEmail({ email: email.trim(), password }),
    onSuccess: () => sfx('save'),
    onError: (e) => {
      sfx('wrong');
      if (isApiError(e) && e.status === 400) {
        setWrong(true);
        return;
      }
      showToast(apiErrorMessage(e));
    },
  });

  const filled = !!(email.trim() && password);
  const edit = (set: (v: string) => void) => (v: string) => {
    setWrong(false);
    set(v);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <TopBar title="이메일로 로그인" fallback="/" />
      {/* 키보드: 아이폰은 ScrollView 자동 여백, 안드로이드는 이 칸이 키보드만큼 줄여요 (앱 공통 KeyboardLiftView · 2026-12-08) */}
      <KeyboardLiftView iosScrollInsets>
        <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.body, { paddingBottom: endPad }]} keyboardShouldPersistTaps="handled">
          <View style={styles.field}>
            <PText style={styles.label}>이메일</PText>
            <TextField
              placeholder="example@email.com"
              value={email}
              onChangeText={edit(setEmail)}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              maxLength={EMAIL_MAX}
              accessibilityLabel="이메일"
            />
          </View>
          <View style={styles.field}>
            <PText style={styles.label}>비밀번호</PText>
            <PasswordField
              placeholder="비밀번호를 입력해 주세요"
              value={password}
              onChangeText={edit(setPassword)}
              invalid={wrong}
              autoComplete="current-password"
              textContentType="password"
              maxLength={PASSWORD_MAX}
              accessibilityLabel="비밀번호"
              onSubmitEditing={() => filled && !login.isPending && login.mutate()}
            />
            {wrong ? (
              <PText style={styles.error} color={ERROR} accessibilityLiveRegion="polite">
                {WRONG}
              </PText>
            ) : null}
          </View>

          <Pressable
            onPress={() => {
              sfx('tap');
              router.replace('/signup');
            }}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel="아직 계정이 없어요, 이메일로 회원가입"
            style={styles.linkWrap}>
            {({ pressed }) => (
              <PText style={[styles.link, pressed && styles.linkPressed]}>
                아직 계정이 없어요 · <PText style={styles.linkStrong}>회원가입</PText>
              </PText>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardLiftView>
      <BottomBar>
        <Button label={login.isPending ? '로그인하는 중…' : '로그인'} wide disabled={!filled || login.isPending} onPress={() => login.mutate()} />
      </BottomBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.cream },
  // 옆 여백 16: 아래 버튼(BottomBar)과 칸 끝이 맞게 · 다른 하위 화면과 같게 (전엔 18 · 간격 점검 2026-12-07)
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 18 },
  field: { gap: 6 },
  // 가입 화면 라벨과 같아요
  label: { fontFamily: Font.body900, fontSize: 12.5, lineHeight: 12.5 * 1.4 },
  error: { fontFamily: Font.body700, fontSize: 12, lineHeight: 12 * 1.45 },
  linkWrap: { alignSelf: 'center', paddingVertical: 4 },
  link: { fontFamily: Font.body700, fontSize: 13, lineHeight: 18, color: Colors.inkSub },
  linkStrong: { fontFamily: Font.body900, fontSize: 13, lineHeight: 18, color: Colors.ink, textDecorationLine: 'underline' },
  linkPressed: { opacity: 0.6 },
});
