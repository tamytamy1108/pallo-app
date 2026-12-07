/**
 * 캐릭터 그림 미리 읽기 — 캐릭터 한 명은 서버 그림 여러 장(몸 · 눈 · 옷 · 모자 · 헤어 …)을 겹쳐 그려요.
 * 처음 보일 때 장마다 따로 읽으면 눈 → 몸 → 팔 → 아이템 순으로 조각조각 늦게 떠서(프로필 · 꾸미기 랜덤),
 * 카탈로그를 받으면 한 번 읽어 메모리에 올려 둬요 (avatar.tsx 의 그림은 모두 cachePolicy 'memory-disk' 라 바로 꺼내 써요).
 * 그림은 모두 서버 에셋 카탈로그(state/av-catalog)에 있어요 — 카탈로그를 받기 전에는 읽을 그림이 없어요.
 * 1) 내 캐릭터 그림 → 스플래시 동안 (preloadMyAvatar: 다 읽거나 시간이 다 되면 끝나요)
 * 2) 나머지 아이템 · 몸 (다른 사람 프사 · 꾸미기 랜덤) → 바로 이어서
 * 3) 무대 배경 · 효과 (크고 꾸미기 · 마이 카드에서만) → 마지막에
 */
import type { Avatar } from '@/data/my';
import { prefetchImages } from '@/lib/prefetch-images';
import { avatarImageUrls, catalogImageUrls } from '@/state/av-catalog';

/** 내 캐릭터 그림(+ also: 첫 화면에 바로 보여야 하는 다른 그림)을 읽어요. ms 안에 안 끝나도 기다리지 않아요 (스플래시를 오래 잡지 않게) */
export function preloadMyAvatar(a: Avatar, ms = 1500, also: number[] = []): Promise<void> {
  const done = prefetchImages([...avatarImageUrls(a), ...also]).then(() => undefined);
  return Promise.race([done, new Promise<void>((r) => setTimeout(r, ms))]);
}

/** 이미 읽은 주소 — 카탈로그를 다시 받아도 새로 생긴 그림만 읽어요 */
const seen = new Set<string>();

/** 카탈로그의 나머지 캐릭터 그림을 뒤에서 읽어요 (카탈로그를 받을 때마다 · 새 그림만) */
export function preloadAllAvatarArt() {
  const { character, stage } = catalogImageUrls();
  const fresh = (list: string[]) => list.filter((u) => !seen.has(u) && seen.add(u));
  const parts = fresh(character);
  const bgs = fresh(stage);
  if (!parts.length && !bgs.length) return;
  void prefetchImages(parts).then(() => prefetchImages(bgs));
}
