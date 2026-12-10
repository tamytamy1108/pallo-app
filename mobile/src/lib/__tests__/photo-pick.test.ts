/**
 * 사진 고르기 도우미 (lib/photo-pick): 고르기 · 찍기가 실패하면 알리고 빈 목록, 안드로이드가 앱을 껐다 켜며 남긴 사진은 되찾아요.
 */
import type { ImagePickerAsset } from 'expo-image-picker';

import { pickPhotos, recoverPendingPhotos } from '../photo-pick';

const asset = { uri: 'file:///shot.jpg', width: 1200, height: 900 } as ImagePickerAsset;

it('고른 사진은 그대로 · 취소면 빈 목록', async () => {
  const warn = jest.fn();
  await expect(pickPhotos(async () => ({ canceled: false, assets: [asset] }), warn)).resolves.toEqual([asset]);
  await expect(pickPhotos(async () => ({ canceled: true, assets: null }), warn)).resolves.toEqual([]);
  expect(warn).not.toHaveBeenCalled();
});

it('카메라 · 앨범이 실패하면 던지지 않고 한 줄로 알려요 (전엔 눌러도 아무 일이 없어 보였어요)', async () => {
  const warn = jest.fn();
  await expect(pickPhotos(() => Promise.reject(new Error('no space')), warn)).resolves.toEqual([]);
  expect(warn).toHaveBeenCalledWith('사진을 가져오지 못했어요 · 다시 시도해 주세요');
});

it('찍는 동안 앱이 꺼졌다 켜졌으면 남은 사진을 되찾아요 · 없거나 오류 결과 · 실패면 빈 목록', async () => {
  const none = () => null;
  await expect(recoverPendingPhotos('compose', async () => ({ canceled: false, assets: [asset] }), none)).resolves.toEqual([asset]);
  await expect(recoverPendingPhotos('compose', async () => null, none)).resolves.toEqual([]);
  await expect(recoverPendingPhotos('compose', async () => ({ code: 'E', message: 'x' }), none)).resolves.toEqual([]);
  await expect(recoverPendingPhotos('compose', async () => ({ canceled: true, assets: null }), none)).resolves.toEqual([]);
  await expect(recoverPendingPhotos('compose', () => Promise.reject(new Error('x')), none)).resolves.toEqual([]);
});

it('다른 화면에서 찍은 사진은 이 화면에 넣지 않고 남겨 둬요 (그 화면이 열릴 때 받게)', async () => {
  const getPending = jest.fn(async () => ({ canceled: false as const, assets: [asset] }));
  await expect(recoverPendingPhotos('compose', getPending, () => 'challenge-check')).resolves.toEqual([]);
  expect(getPending).not.toHaveBeenCalled();
  await expect(recoverPendingPhotos('challenge-check', getPending, () => 'challenge-check')).resolves.toEqual([asset]);
});
