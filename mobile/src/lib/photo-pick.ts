/**
 * 올릴 사진을 앨범에서 고를 때 같이 넘기는 옵션 (사진을 고르는 화면마다 펼쳐 넣어요).
 * 아이폰 사진 앱이 HEIC 를 JPEG 로 바꿔 넘겨줘요 — expo-image-picker 기본값(current)은 HEIC 를 그대로 줘서,
 * 서버(JPEG · PNG 만 읽어요)에 그대로 가면 실패해요. 올릴 때 lib/upload-photo 가 한 번 더 맞추지만,
 * 그 모듈이 없는 옛 빌드에서도 아이폰 사진이 올라가게 해요. 안드로이드는 quality < 1 이면 이미 JPEG 로 줘요.
 */
import {
  getPendingResultAsync,
  UIImagePickerPreferredAssetRepresentationMode,
  type ImagePickerAsset,
  type ImagePickerErrorResult,
  type ImagePickerOptions,
  type ImagePickerResult,
} from 'expo-image-picker';
import { useEffect, useRef } from 'react';

import { flushWrites, readRaw, writeLater } from './device-storage';

export const UPLOAD_PICK_OPTIONS: ImagePickerOptions = {
  preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

/**
 * 사진 고르기 · 찍기를 부르는 곳 (앨범 · 카메라). 고른 사진(없거나 취소면 빈 목록)을 돌려줘요.
 * 실패하면(권한 · 저장 공간 · 카메라 앱 문제) 던지지 않고 한 줄로 알려요 — 전엔 오류가 삼켜져 눌러도 아무 일이 없어 보였어요 (2026-12-10).
 */
export async function pickPhotos(launch: () => Promise<ImagePickerResult>, warn: (text: string) => void, from?: PhotoScreen): Promise<ImagePickerAsset[]> {
  // 어느 화면에서 열었는지 바로 적어 둬요 — 찍는 동안 앱이 꺼졌다 켜지면 그 화면만 사진을 되찾게 (다른 화면에 들어가지 않게)
  if (from) markOpener(from);
  try {
    const r = await launch();
    return r.canceled ? [] : r.assets;
  } catch {
    warn('사진을 가져오지 못했어요 · 다시 시도해 주세요');
    return [];
  } finally {
    if (from) markOpener(null);
  }
}

/** 사진을 고르는 화면 (되찾은 사진을 넣을 곳) */
export type PhotoScreen = 'compose' | 'challenge-check';
const OPENER_KEY = 'photo-pick-opener';
const markOpener = (from: PhotoScreen | null) => {
  writeLater(OPENER_KEY, () => from);
  flushWrites(); // 바로 써요 — 앱이 곧 꺼질 수 있어요
};

/**
 * 안드로이드는 메모리가 적은 폰(갤럭시 등)에서 카메라로 찍는 동안 앱을 꺼 버려요 — 앱이 다시 켜지면 찍은 사진이 사라졌어요 (2026-12-10).
 * 시스템이 남겨 둔 결과(getPendingResultAsync)를 사진을 고르는 화면이 열릴 때 받아 다시 넣어요. 없거나 다른 플랫폼이면 빈 목록.
 */
export async function recoverPendingPhotos(
  from: PhotoScreen,
  getPending: () => Promise<ImagePickerResult | ImagePickerErrorResult | null> = getPendingResultAsync,
  opener: () => string | null = () => readRaw(OPENER_KEY),
): Promise<ImagePickerAsset[]> {
  // 다른 화면에서 찍은 사진이면 남겨 둬요 (시스템 결과는 한 번만 받을 수 있어요 — 그 화면이 열릴 때 받게)
  const who = opener();
  if (who && who !== from) return [];
  try {
    const r = await getPending();
    if (!r || !('canceled' in r) || r.canceled) return [];
    if (who) markOpener(null);
    return r.assets ?? [];
  } catch {
    return [];
  }
}

/** 화면이 열릴 때(when 이 처음 true 일 때) 한 번 되찾아 onGot 으로 넘겨요 — 글쓰기 · 챌린지 인증이 같이 써요 */
export function useRecoverPendingPhotos(from: PhotoScreen, onGot: (assets: ImagePickerAsset[]) => void, when = true) {
  const got = useRef(onGot);
  useEffect(() => {
    got.current = onGot;
  });
  const done = useRef(false);
  useEffect(() => {
    if (!when || done.current) return;
    done.current = true;
    void recoverPendingPhotos(from).then((assets) => assets.length && got.current(assets));
  }, [when, from]);
}
