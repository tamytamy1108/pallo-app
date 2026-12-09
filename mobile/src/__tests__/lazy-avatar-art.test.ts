/**
 * 카탈로그 캐릭터 그림 미리 읽기는 첫 화면 요청이 끝나고 화면을 안 만질 때, 디스크로만 (api/use-avatar-catalog · 2026-12-09).
 * 예전엔 스플래시 직후 바로 memory-disk 로 읽어서 홈 요청(약 10개)과 줄을 섰어요.
 */
import { Image } from 'expo-image';

import { queryClient } from '@/api/query-client';
import { preloadAvatarArtWhenQuiet } from '@/api/use-avatar-catalog';

let mockQuiet = 10_000;
jest.mock('@/lib/quiet', () => ({ ...jest.requireActual('@/lib/quiet'), quietFor: () => mockQuiet }));
const mockUrls = { character: ['https://cdn/a.png', 'https://cdn/b.png'], stage: ['https://cdn/bg.png'] };
jest.mock('@/state/av-catalog', () => ({ ...jest.requireActual('@/state/av-catalog'), catalogImageUrls: () => mockUrls }));

let prefetch: jest.SpyInstance;
let fetching: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
  fetching = jest.spyOn(queryClient, 'isFetching').mockReturnValue(0);
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  prefetch.mockRestore();
  fetching.mockRestore();
});

it('바로 읽지 않고, 서버 요청이 끝나고 손을 뗀 뒤 디스크로 읽어요 · 이미 읽은 건 다시 안 읽어요', async () => {
  fetching.mockReturnValue(3);
  mockQuiet = 0;
  preloadAvatarArtWhenQuiet();
  preloadAvatarArtWhenQuiet(); // 기다리는 중이면 한 번으로
  jest.advanceTimersByTime(1200);
  expect(prefetch).not.toHaveBeenCalled();
  fetching.mockReturnValue(0);
  jest.advanceTimersByTime(2000);
  expect(prefetch).not.toHaveBeenCalled(); // 아직 만지는 중
  mockQuiet = 5000;
  jest.advanceTimersByTime(2000);
  expect(prefetch).toHaveBeenCalledTimes(1);
  expect(prefetch).toHaveBeenLastCalledWith(mockUrls.character, { cachePolicy: 'disk' });
  await Promise.resolve();
  await Promise.resolve();
  expect(prefetch).toHaveBeenLastCalledWith(mockUrls.stage, { cachePolicy: 'disk' });

  prefetch.mockClear();
  preloadAvatarArtWhenQuiet();
  jest.advanceTimersByTime(1500);
  expect(prefetch).not.toHaveBeenCalled();
});
