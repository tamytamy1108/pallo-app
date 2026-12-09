/**
 * 꾸미기 카탈로그 동기화 — GET /asset-catalog 을 받아 state/av-catalog 에 넣어요(팔로로 · 아이템 · 배경 · 배경 효과).
 * 로그인하면(가입 중에도) 루트 레이아웃(AvatarCatalogSync)이 한 번 부르고, 꾸미기 화면은 열 때마다 다시 받아요(가진 것 owned 를 맞추려고).
 * 항목별 owned(내가 가졌는지)도 여기서 넣어요 — 가진 것의 단일 출처예요.
 * 받으면 그림을 뒤에서 미리 읽어요(내 캐릭터 preload-art · 나머지 preloadAvatarArtWhenQuiet). 가짜 서버는 꾸미기 목록을 안 보내서 빈 목록이에요 — 앱 번들 목록은 없어요.
 */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useEffect } from 'react';

import { preloadMyAvatar } from '@/components/character/preload-art';
import { imageUris } from '@/lib/prefetch-images';
import { quietFor } from '@/lib/quiet';
import { applyAvatarCatalog, catalogImageUrls } from '@/state/av-catalog';
import { getMyAvatar } from '@/state/avatar';

import { assetCatalogQuery } from './queries';
import { queryClient } from './query-client';

/** 처음 기다리는 시간 · 화면을 안 만진 시간 · 아직 바쁘면 다시 볼 간격 · 서버 요청이 계속 있어도 이만큼 지나면 시작 */
const ART_AFTER_MS = 1200;
const ART_QUIET_MS = 1200;
const ART_WAIT_MS = 400;
const ART_MAX_WAIT_MS = 10_000;

/** 이미 읽은 주소 — 카탈로그를 다시 받아도 새로 생긴 그림만 읽어요 */
const seen = new Set<string>();
let artTimer: ReturnType<typeof setTimeout> | null = null;

/** 디스크에만 받아 둬요 — 카탈로그 전체(수백 장)를 메모리에 올리면 첫 화면 그림과 메모리를 다퉈요. 그릴 때 디스크에서 바로 꺼내요 */
const prefetchToDisk = (urls: string[]) => {
  const list = imageUris(urls);
  return list.length ? Image.prefetch(list, { cachePolicy: 'disk' }).catch(() => false) : Promise.resolve(true);
};

/**
 * 카탈로그의 나머지 캐릭터 그림(다른 사람 프사 · 꾸미기 랜덤 → 무대 배경 · 효과)을 뒤에서 읽어요.
 * 바로 읽으면 첫 화면 요청(홈 약 10개)과 줄을 서서 — 안드로이드는 한 서버에 5개쯤씩만 — 홈이 늦게 떠요 (2026-12-09).
 * 그래서 화면을 안 만지고(quiet) 받는 중인 서버 요청이 없을 때 시작해요. 기다리는 중에 또 부르면 그 한 번으로 합쳐요 (그때 최신 카탈로그로).
 */
export function preloadAvatarArtWhenQuiet() {
  if (artTimer) return;
  const since = Date.now();
  const check = () => {
    const quiet = quietFor();
    const busy = queryClient.isFetching() > 0 && Date.now() - since < ART_MAX_WAIT_MS;
    if (quiet < ART_QUIET_MS || busy) {
      artTimer = setTimeout(check, Math.max(ART_WAIT_MS, ART_QUIET_MS - quiet + 30));
      return;
    }
    artTimer = null;
    const { character, stage } = catalogImageUrls();
    const fresh = (list: string[]) => list.filter((u) => !seen.has(u) && seen.add(u));
    const parts = fresh(character);
    const bgs = fresh(stage);
    if (!parts.length && !bgs.length) return;
    void prefetchToDisk(parts).then(() => prefetchToDisk(bgs));
  };
  artTimer = setTimeout(check, ART_AFTER_MS);
}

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
    // 내 캐릭터 그림 먼저(메모리까지), 나머지는 조용할 때 디스크로
    void preloadMyAvatar(getMyAvatar()).then(preloadAvatarArtWhenQuiet);
  }, [data]);
  return q.isFetchedAfterMount || q.isError;
}

/** 루트 레이아웃에 두는 빈 칸 — 화면 없이 카탈로그만 맞춰요 */
export function AvatarCatalogSync() {
  useSyncAvatarCatalog();
  return null;
}
