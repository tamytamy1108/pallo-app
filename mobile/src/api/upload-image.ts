/**
 * 사진 한 장 올리기 — POST /uploads/images/{purpose} (multipart file) → 서버 path (주소는 서버가 준 그대로 써요).
 * 먼저 lib/upload-photo 가 서버가 받는 진짜 JPEG · PNG(가로 1600 · 5MB 안)로 바꾸고, 이름 · 형식도 바꾼 그대로 붙여요.
 * 폰은 { uri, name, type } 를 그대로 FormData 에 넣고, 웹은 uri(blob:) 를 Blob 으로 읽어 넣어요.
 */
import { Platform } from 'react-native';

import { blobOf, discardSavedPhoto, toUploadPhoto } from '@/lib/upload-photo';

import { http } from './client';

/** 앱이 쓰는 사진 올리기 목적 (서버 AssetPurpose) */
export type UploadImagePurpose =
  | 'community-post-image'
  | 'challenge-verification-photo'
  | 'challenge-cover'
  | 'hangout-photo'
  | 'club-photo'
  | 'club-board-photo'
  | 'event-photo';

/** 목적마다 올릴 파일 이름 앞부분 (서버는 확장자만 봐요 — 확장자는 실제 형식으로 붙어요) */
const FILE_BASE_NAME: Record<UploadImagePurpose, string> = {
  'community-post-image': 'post',
  'challenge-verification-photo': 'photo',
  'challenge-cover': 'photo',
  'hangout-photo': 'hangout',
  'club-photo': 'club',
  'club-board-photo': 'club',
  'event-photo': 'event',
};

export async function uploadImage(purpose: UploadImagePurpose, uri: string): Promise<string> {
  const photo = await toUploadPhoto(uri, FILE_BASE_NAME[purpose]);
  try {
    const form = new FormData();
    if (Platform.OS === 'web') form.append('file', await blobOf(photo.uri), photo.name);
    // RN FormData 는 파일을 { uri, name, type } 로 받아요 (DOM 타입에는 없는 모양이라 넓혀 넣어요)
    else form.append('file', { uri: photo.uri, name: photo.name, type: photo.type } as unknown as Blob);
    const res = await http.post<{ path: string }>(`/uploads/images/${purpose}`, form);
    return res.path;
  } finally {
    // 바꾸며 만든 파일은 올린 뒤(실패해도) 지워요 — 고른 원본은 화면이 아직 보여 줘서 그대로 둬요
    if (photo.uri !== uri) discardSavedPhoto(photo.uri);
  }
}
