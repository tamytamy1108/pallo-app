import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { checkClientVersion, type ClientPlatform, type ClientVersionCheck } from './client-version';

/** 스플래시를 이보다 오래 붙잡지 않아요 — 서버가 늦으면 앱을 먼저 열고, 답이 오면 그때 안내해요 */
export const CLIENT_VERSION_WAIT_MS = 2000;

const platformOf = (): ClientPlatform | null => (Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : null);

/**
 * 앱을 켤 때 한 번 — 이 앱 버전이 업데이트를 받아야 하는지 (GET /client-version, 판정은 서버).
 * - settled: 답을 받았거나 · 실패했거나 · 기다릴 만큼 기다렸어요 (스플래시를 내려도 돼요)
 * - check: 서버 답 — 실패하면 null 이라 앱을 막지 않아요 (버전 확인 때문에 못 쓰게 되면 안 돼서)
 * 웹은 늘 최신 화면을 받아서 묻지 않아요. 앱 버전은 app.json version (마이 › 설정의 앱 버전과 같아요).
 */
export function useClientVersionCheck(): { settled: boolean; check: ClientVersionCheck | null } {
  const platform = platformOf();
  const version = Constants.expoConfig?.version ?? null;
  const enabled = !!platform && !!version;
  const q = useQuery({
    queryKey: ['client-version', platform, version],
    queryFn: ({ signal }) => checkClientVersion(platform as ClientPlatform, version as string, { signal }),
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), CLIENT_VERSION_WAIT_MS);
    return () => clearTimeout(t);
  }, []);
  return { settled: !enabled || waited || q.isFetched, check: q.data ?? null };
}
