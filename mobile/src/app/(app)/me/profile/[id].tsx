import { useLocalSearchParams, type Href } from 'expo-router';
import { router } from '@/lib/router';
import { Stack } from 'expo-router/js-stack';
import { useEffect } from 'react';

import { SCREEN } from '@/lib/transitions';
import { ProfilePage } from '@/components/my/profile-sheet';
import { meQuery } from '@/api/queries';
import { queryClient } from '@/api/query-client';
import { getMe } from '@/state/me';

/**
 * 멤버 프로필 (프로토타입 openProfile). id = 회원 code (가짜 서버 · 예시 화면은 멤버 이름 — api/member-profile.ts).
 * 2026-11-29: 뒤 화면 위에 반쯤 겹치는 시트 대신 마이처럼 전체 화면으로 열어요 (오른쪽에서 밀려 들어와요).
 * 내 code · 내 이름이면 마이로 (프로토타입: 내 프로필 = 마이).
 */
export default function ProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const target = decodeURIComponent(String(id ?? ''));
  const mine = isMine(target);

  useEffect(() => {
    if (mine) router.replace('/my');
  }, [mine]);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/my');
  };
  const openOther = (n: string) => {
    if (isMine(n)) router.push('/my');
    else router.push({ pathname: '/me/profile/[id]', params: { id: n } });
  };

  return (
    <>
      <Stack.Screen options={SCREEN.push} />
      {!mine && <ProfilePage key={target} id={target} onGo={(href: Href) => router.push(href)} onOpen={openOther} onLeave={leave} />}
    </>
  );
}

/** 내 회원 code(GET /me) 이거나 내 이름(예시 화면) */
function isMine(id: string) {
  return id === getMe().name || id === queryClient.getQueryData(meQuery().queryKey)?.code;
}
