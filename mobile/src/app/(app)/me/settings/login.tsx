import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/ui/pressable';
import { AccountPage, Box, Head } from '@/components/account/parts';
import { toggleLogin, useLogins } from '@/components/account/store';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { PText } from '@/components/ui/text';
import { showToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { sfx } from '@/lib/feedback';

/**
 * 설정 › 로그인 계정: 로그인 방법은 카카오 · 이메일 두 가지만 (2026-11-25 · 애플 · 구글 · 휴대폰 번호 줄은 뺐어요).
 * 카카오 연결 · 해제(마지막 하나는 해제 못 함) · 이메일 등록(형식 확인). 맞는 API: `/me/auth-providers/:provider`
 */
export default function LoginAccountScreen() {
  const logins = useLogins();
  const [sheet, setSheet] = useState<null | 'email'>(null);
  const [email, setEmail] = useState('');

  return (
    <AccountPage title="로그인 계정">
      {/* 로그인 방법은 카카오 · 이메일 두 가지만 (2026-11-25) */}
      <Head style={styles.h1}>로그인 방법</Head>
      <Box style={styles.go}>
        {Object.keys(logins)
          .filter((k) => k === '카카오')
          .map((k) => {
            const on = logins[k];
            return (
              <Pressable
                key={k}
                onPress={() => {
                  sfx('tap');
                  if (!toggleLogin(k)) {
                    showToast('로그인 방법이 하나는 있어야 해요');
                    return;
                  }
                  showToast(on ? `${k} 연결을 해제했어요` : `${k} 계정을 연결했어요`);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${k} ${on ? '연결 해제' : '연결'}`}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={styles.flex}>
                  <PText style={styles.b}>{k}</PText>
                  <PText style={styles.s}>{on ? '연결됨' : '연결 안 됨'}</PText>
                </View>
                <PText style={[styles.act, { color: on ? Colors.rosePink : Colors.purple }]}>{on ? '해제' : '연결'}</PText>
              </Pressable>
            );
          })}
        <Pressable onPress={() => setSheet('email')} accessibilityRole="button" style={({ pressed }) => [styles.row, styles.line, pressed && styles.pressed]}>
          <View style={styles.flex}>
            <PText style={styles.b}>이메일</PText>
          </View>
          <PText style={styles.more}>등록 ›</PText>
        </Pressable>
      </Box>

      <Sheet
        open={sheet === 'email'}
        onClose={() => setSheet(null)}
        title="이메일 등록"
        footer={
          <View>
            <Button
              label="인증 메일 보내기"
              wide
              onPress={() => {
                const v = email.trim();
                if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) {
                  showToast('이메일 주소를 확인해 주세요');
                  return;
                }
                setSheet(null);
                showToast(`${v}로 인증 메일을 보냈어요`);
              }}
            />
          </View>
        }>
        {/* 칸 이름 → 칸 6 (닉네임 시트와 같은 TextField · 전엔 시트 간격 12 + 6 = 18 · 간격 점검 2026-12-07) */}
        <TextField label="이메일" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      </Sheet>
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  // 맨 위 머리라 위 여백 0 — 제목 줄 아래 16 은 AccountPage 가 줘요 (전엔 4 + 22 · 간격 점검 2026-12-07)
  h1: { marginTop: 0 },
  go: { paddingVertical: 2, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingVertical: 10 },
  line: { borderTopWidth: 1.5, borderColor: Colors.line },
  b: { fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  s: { fontFamily: Font.body700, fontSize: 12.5, lineHeight: 18, color: Colors.inkSub },
  act: { fontFamily: Font.body900, fontSize: 14, lineHeight: 20 },
  more: { fontFamily: Font.body900, fontSize: 13, lineHeight: 19, color: Colors.inkSub },
});
