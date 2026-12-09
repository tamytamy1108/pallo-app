/**
 * 사진 한 장 올리기 — 바꾼 파일을 목적 주소로 어떤 모양으로 보내는지(폰 { uri, name, type } · 웹 Blob + 이름),
 * 목적마다 파일 이름, 올린 뒤(실패해도) 바꾸며 만든 파일만 지우는지.
 */
import { Platform } from 'react-native';

import { blobOf, discardSavedPhoto, toUploadPhoto } from '@/lib/upload-photo';

import { http } from '../client';
import { uploadImage, type UploadImagePurpose } from '../upload-image';

jest.mock('../client', () => ({ http: { post: jest.fn() } }));
jest.mock('@/lib/upload-photo', () => ({ toUploadPhoto: jest.fn(), discardSavedPhoto: jest.fn(), blobOf: jest.fn() }));

const mockPost = http.post as jest.Mock;
const mockToUploadPhoto = toUploadPhoto as jest.Mock;
const mockDiscard = discardSavedPhoto as jest.Mock;
const mockBlobOf = blobOf as jest.Mock;

const realOS = Platform.OS;
const setOS = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

let appended: unknown[][];
beforeEach(() => {
  jest.clearAllMocks();
  appended = [];
  jest.spyOn(FormData.prototype, 'append').mockImplementation((...args: unknown[]) => {
    appended.push(args);
  });
  mockPost.mockResolvedValue({ path: 'uploads/abc.jpg' });
});
afterEach(() => {
  jest.restoreAllMocks();
  setOS(realOS);
});

it('폰: 바꾼 파일을 { uri, name, type } 로 목적 주소에 올리고, 올린 뒤 그 파일을 지워요', async () => {
  mockToUploadPhoto.mockResolvedValue({ uri: 'file:///cache/ImageManipulator/1.jpg', name: 'post.jpg', type: 'image/jpeg' });
  await expect(uploadImage('community-post-image', 'file:///picker/IMG_0001.heic')).resolves.toBe('uploads/abc.jpg');
  expect(mockToUploadPhoto).toHaveBeenCalledWith('file:///picker/IMG_0001.heic', 'post');
  expect(appended).toEqual([['file', { uri: 'file:///cache/ImageManipulator/1.jpg', name: 'post.jpg', type: 'image/jpeg' }]]);
  expect(mockPost).toHaveBeenCalledWith('/uploads/images/community-post-image', expect.any(FormData));
  expect(mockDiscard).toHaveBeenCalledWith('file:///cache/ImageManipulator/1.jpg');
});

it('올리기가 실패해도 바꾸며 만든 파일은 지워요', async () => {
  mockToUploadPhoto.mockResolvedValue({ uri: 'file:///cache/ImageManipulator/1.jpg', name: 'photo.jpg', type: 'image/jpeg' });
  mockPost.mockRejectedValue(new Error('Network request failed'));
  await expect(uploadImage('challenge-verification-photo', 'file:///picker/a.heic')).rejects.toThrow('Network request failed');
  expect(mockDiscard).toHaveBeenCalledWith('file:///cache/ImageManipulator/1.jpg');
});

it('바꾸지 못해 원본을 보낼 때는 원본을 지우지 않아요 (화면이 아직 보여 줘요)', async () => {
  mockToUploadPhoto.mockResolvedValue({ uri: 'file:///picker/logo.png', name: 'club.png', type: 'image/png' });
  await uploadImage('club-board-photo', 'file:///picker/logo.png');
  expect(mockPost).toHaveBeenCalledWith('/uploads/images/club-board-photo', expect.any(FormData));
  expect(mockDiscard).not.toHaveBeenCalled();
});

it('웹: 바꾼 파일을 Blob 으로 읽어 이름과 함께 넣어요', async () => {
  setOS('web');
  const blob = { type: 'image/jpeg', size: 10 };
  mockToUploadPhoto.mockResolvedValue({ uri: 'blob:http://localhost/2', name: 'event.jpg', type: 'image/jpeg' });
  mockBlobOf.mockResolvedValue(blob);
  await uploadImage('event-photo', 'blob:http://localhost/1');
  expect(mockBlobOf).toHaveBeenCalledWith('blob:http://localhost/2');
  expect(appended).toEqual([['file', blob, 'event.jpg']]);
  expect(mockPost).toHaveBeenCalledWith('/uploads/images/event-photo', expect.any(FormData));
  expect(mockDiscard).toHaveBeenCalledWith('blob:http://localhost/2');
});

it.each<[UploadImagePurpose, string]>([
  ['challenge-cover', 'photo'],
  ['hangout-photo', 'hangout'],
  ['club-photo', 'club'],
])('%s 는 파일 이름 %s 로 올려요', async (purpose, baseName) => {
  mockToUploadPhoto.mockResolvedValue({ uri: 'file:///cache/ImageManipulator/1.jpg', name: `${baseName}.jpg`, type: 'image/jpeg' });
  await uploadImage(purpose, 'file:///picker/a.jpg');
  expect(mockToUploadPhoto).toHaveBeenCalledWith('file:///picker/a.jpg', baseName);
  expect(mockPost).toHaveBeenCalledWith(`/uploads/images/${purpose}`, expect.any(FormData));
});
