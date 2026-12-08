import { Stack } from 'expo-router/js-stack';
import { useState } from 'react';

import { SCREEN, STACK_OPTIONS } from '@/lib/transitions';
import { settleLastWeek } from '@/state/weekly-rank';

/**
 * 로그인 · 가입까지 마친 사람의 화면 전부 (app/_layout.tsx 의 Stack.Protected). 탭 화면 위로 다른 화면이 쌓여요.
 * 새 화면은 이 폴더에 파일만 만들면 저절로 등록돼요. 화면별 옵션(아래에서 올라오기 등)은 여기나 그 화면 파일 안의 <Stack.Screen options /> 로 정해요.
 */
/** 화면을 그리다 오류가 나면 흰 화면 대신 [다시 시도] · [홈으로] 칸 (components/common/screen-error) */
export { ScreenError as ErrorBoundary } from '@/components/common/screen-error';

export const unstable_settings = { anchor: '(tabs)' };

export default function AppLayout() {
  // 주가 바뀐 뒤 처음 켜면 지난주 랭킹 TOP 3 정산 (가짜 서버 · 같은 주는 한 번만).
  // 화면들보다 먼저(첫 그리기 때) 해야 알림함 · 마이가 처음부터 정산된 값을 받아요 (useEffect 는 화면들 뒤에 돌아요)
  useState(settleLastWeek);
  return (
    <Stack screenOptions={STACK_OPTIONS}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="design" />
      <Stack.Screen name="notice/[id]" />
      {/* 레슨 · 듣기는 아래에서 올라와요 (탭 바 없이) */}
      <Stack.Screen name="lesson/[step]" options={SCREEN.rise} />
      <Stack.Screen name="lesson0/[step]" options={SCREEN.rise} />
      <Stack.Screen name="lesson34/[step]" options={SCREEN.rise} />
      <Stack.Screen name="lessonja/[step]" options={SCREEN.rise} />
      <Stack.Screen name="listening" options={SCREEN.rise} />
      <Stack.Screen name="skip-test" options={SCREEN.rise} />
      <Stack.Screen name="story/[id]" options={SCREEN.fade} />
      {/* 뒤 화면 위에 시트 · 창만 겹쳐요 */}
      <Stack.Screen name="me/profile/[id]" options={SCREEN.overlay} />
      <Stack.Screen name="challenge/new" options={SCREEN.overlay} />
      <Stack.Screen name="compose" options={SCREEN.overlay} />
      <Stack.Screen name="club/new" options={SCREEN.overlayFade} />
      <Stack.Screen name="meet/new" options={SCREEN.overlayFade} />
      <Stack.Screen name="trip/[id]" options={SCREEN.overlay} />
      {/* 스토리 올리기는 카메라부터 — 전체 화면 */}
      <Stack.Screen name="story/new" options={SCREEN.fade} />
      <Stack.Screen name="events/propose" options={SCREEN.overlayFade} />
    </Stack>
  );
}
