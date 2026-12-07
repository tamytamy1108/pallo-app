/**
 * 꾸미기 카탈로그 동기화 — GET /asset-catalog 을 받아 state/av-catalog 에 넣어요(팔로로 · 아이템 · 배경 · 배경 효과).
 * 로그인하면(가입 중에도) 루트 레이아웃(AvatarCatalogSync)이 한 번 부르고, 꾸미기 화면은 열 때마다 다시 받아요(가진 것 owned 를 맞추려고).
 * 항목별 owned(내가 가졌는지)도 여기서 넣어요 — 가진 것의 단일 출처예요.
 * 받으면 그림을 뒤에서 미리 읽어요(preload-art). 가짜 서버는 꾸미기 목록을 안 보내서 빈 목록이에요 — 앱 번들 목록은 없어요.
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { preloadAllAvatarArt, preloadMyAvatar } from '@/components/character/preload-art';
import { applyAvatarCatalog } from '@/state/av-catalog';
import { getMyAvatar } from '@/state/avatar';

import { assetCatalogQuery } from './queries';

/**
 * @param refetchOnMount 'always' 면 화면을 열 때마다 다시 받아요(꾸미기)
 * @returns 이번에 연 뒤 받기를 마쳤는지 (실패해도 true — 그땐 가진 것 판정을 서버 저장에 맡겨요)
 */
export function useSyncAvatarCatalog(refetchOnMount: boolean | 'always' = true): boolean {
  const q = useQuery({ ...assetCatalogQuery(), refetchOnMount });
  const { data } = q;
  useEffect(() => {
    if (!data) return;
    applyAvatarCatalog(data);
    // 내 캐릭터 그림 먼저, 이어서 나머지
    void preloadMyAvatar(getMyAvatar()).then(preloadAllAvatarArt);
  }, [data]);
  return q.isFetchedAfterMount || q.isError;
}

/** 루트 레이아웃에 두는 빈 칸 — 화면 없이 카탈로그만 맞춰요 */
export function AvatarCatalogSync() {
  useSyncAvatarCatalog();
  return null;
}
