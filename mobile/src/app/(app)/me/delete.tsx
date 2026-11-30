import { Image } from 'expo-image';
import { Stack } from 'expo-router/js-stack';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { logout } from '@/api/auth';
import { apiErrorMessage } from '@/api/errors';
import { useDeleteAccount } from '@/api/use-delete-account';
import { AccountPage } from '@/components/account/parts';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/field';
import { PText } from '@/components/ui/text';
import { showWarnToast } from '@/components/ui/toast';
import { Font } from '@/constants/fonts';
import { Colors } from '@/constants/theme';
import { LEAVE_REASONS } from '@/data/account';
import { haptic } from '@/lib/feedback';

/**
 * 회원 탈퇴 (애플 '앱 안에서 계정 삭제' 요구). 프로토타입은 설정 맨 아래 확인 시트 하나('정말 탈퇴할까요?')뿐이라,
 * 그 문구를 그대로 쓰고 이유 고르기 → 확인 창(되돌릴 수 없음) → 끝 화면을 공통 부품으로 더했어요.
 * 확인하면 서버에 `DELETE /me`(고른 이유 함께)를 보내고, 성공하면 이 기기 기록을 지운 뒤 끝 화면으로 가요 (api/use-delete-account).
 * 실패하면 알림만 띄우고 이 화면에 남아요.
 */
export default function DeleteAccountScreen() {
  const [why, setWhy] = useState<string[]>([]);
  const [ask, setAsk] = useState(false);
  const [done, setDone] = useState(false);
  const remove = useDeleteAccount();

  if (done) {
    return (
      <View style={styles.done}>
        <Stack.Screen options={{ gestureEnabled: false }} />
        <Image source={require('@/assets/characters/c-upright-yellow.png')} style={styles.img} contentFit="contain" />
        <PText style={styles.doneB}>탈퇴했어요</PText>
        <PText style={styles.doneS}>그동안 함께해 줘서 고마워요.</PText>
        <View style={styles.doneBtn}>
          <Button
            label="처음으로"
            wide
            // 토큰을 지우면 로그인 상태(api/session.tsx)가 캐시를 비우고 app/_layout.tsx 가 첫 화면으로 보내요
            onPress={() => void logout()}
          />
        </View>
      </View>
    );
  }

  return (
    <AccountPage title="회원 탈퇴" bodyStyle={styles.body} footer={<Button label={remove.isPending ? '탈퇴하는 중…' : '탈퇴하기'} variant="secondary" wide disabled={remove.isPending} onPress={() => setAsk(true)} />}>
      <PText style={styles.h}>정말 탈퇴할까요?</PText>
      <PText style={styles.ds}>탈퇴하면 이 계정으로 다시 들어올 수 없고, 스파크 · 아이템 · 랭킹 기록도 다시 볼 수 없어요. 되돌릴 수 없어요. 남은 이용권은 지점에서 먼저 정리해 주세요.</PText>
      <PText style={styles.lb}>탈퇴하는 이유</PText>
      {LEAVE_REASONS.map((r) => (
        <Checkbox key={r} label={r} checked={why.includes(r)} onChange={(on) => setWhy(on ? [...why, r] : why.filter((x) => x !== r))} />
      ))}
      <ConfirmDialog
        open={ask}
        title="정말 탈퇴할까요?"
        message="되돌릴 수 없어요."
        confirmLabel="탈퇴하기"
        destructive
        onCancel={() => setAsk(false)}
        onConfirm={() => {
          setAsk(false);
          if (remove.isPending) return;
          haptic('warning');
          // 서버 탈퇴가 성공해야 끝 화면으로 가요 (이 기기 기록 지우기는 훅이 성공 뒤에 해요). 실패하면 이 화면에 남아요
          remove.mutate(why, {
            onSuccess: () => setDone(true),
            onError: (e) => showWarnToast(apiErrorMessage(e)),
          });
        }}
      />
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 18, gap: 4 },
  h: { fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  ds: { marginTop: 6, fontFamily: Font.body700, fontSize: 15, lineHeight: 23, color: Colors.inkSub },
  lb: { marginTop: 22, marginBottom: 4, fontFamily: Font.body900, fontSize: 15, lineHeight: 21 },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: Colors.cream },
  img: { width: 120, height: 77 },
  doneB: { marginTop: 18, fontFamily: Font.display, fontSize: 22, lineHeight: 28 },
  doneS: { marginTop: 6, fontFamily: Font.body700, fontSize: 15, lineHeight: 23, color: Colors.inkSub },
  doneBtn: { alignSelf: 'stretch', marginTop: 28 },
});
