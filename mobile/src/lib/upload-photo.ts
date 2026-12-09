/**
 * 사진을 올리기 전에 서버가 받는 파일로 바꿔요 (api/upload-image 가 불러요).
 *
 * 서버(ImageValidation)는 JPEG · PNG 만 5MB 까지 받고 JDK ImageIO 로 읽어요. 아이폰 HEIC · 갤럭시 고효율(HEIF) 사진을
 * 이름만 jpg 로 붙여 보내면 서버가 읽지 못해 실패해요. 그래서 고른 사진을 expo-image-manipulator 로 다시 그려 진짜 JPEG 로
 * 저장해요. PNG 는 PNG 그대로 둬요 — 기기가 투명 배경을 JPEG 로 바꾸면 검게 칠해지는데, 서버는 흰색으로 채우거나(사진 목적)
 * 투명하게 지켜요(동아리 로고).
 * 가로는 UPLOAD_MAX_WIDTH 까지 줄여요 — 서버도 목적마다 가로 1200 · 1600 으로 줄여 남겨서 더 크게 보낼 까닭이 없어요.
 * 그래도 5MB 를 넘으면 같은 형식으로 가로를 더 줄여 다시 저장해요 (한 번 읽은 그림을 줄여요 — 원본을 다시 읽지 않아요).
 * 다시 저장하며 버린 파일은 바로 지우고, 올린 파일은 api/upload-image 가 올린 뒤 지워요.
 * expo-image-manipulator 가 없는 옛 네이티브 빌드면 원본을 예전처럼 보내요. 바꾸다 실패해도 원본을 보내고 경고를 남겨요.
 */
import { File as DeviceFile } from 'expo-file-system';
import type { ImageRef } from 'expo-image-manipulator';

/** 서버 한도 (ImageValidation.MAX_BYTES) */
export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
/** 서버가 앱 사진을 남기는 가장 큰 가로 (MaxWidthImageResizer 1600 — 커뮤니티 글 · 챌린지 인증 사진) */
export const UPLOAD_MAX_WIDTH = 1600;
/** 다시 줄여도 이보다 좁게는 줄이지 않아요 */
export const UPLOAD_MIN_WIDTH = 320;
/** JPEG 저장 품질 (사진 고르기 화면들이 쓰는 0.8 ~ 0.86 과 같은 정도) */
export const UPLOAD_JPEG_QUALITY = 0.85;
/** 한도를 넘어 다시 저장하는 것까지 합친 최대 저장 횟수 */
const MAX_TRIES = 4;

export type UploadPhotoFormat = 'jpeg' | 'png';
/** FormData 에 넣을 파일 — name · type 은 실제로 저장한 형식 그대로 */
export type UploadPhoto = { uri: string; name: string; type: 'image/jpeg' | 'image/png' };
/** 한 번 저장할 모양 — 가로 maxWidth 안으로 줄여 format 으로 저장해요 */
export type EncodeStep = { maxWidth: number; format: UploadPhotoFormat };

/** expo-image-manipulator 에서 쓰는 부분 */
export type ManipulatorModule = Pick<typeof import('expo-image-manipulator'), 'ImageManipulator' | 'SaveFormat'>;
/** 바꾸는 데 쓰는 것 (테스트가 가짜를 넣어요) — load: expo-image-manipulator 불러오기 · byteSize · discard: 저장한 파일 재기 · 지우기 */
export type PhotoConverter = {
  load: () => Promise<ManipulatorModule>;
  byteSize: (uri: string) => Promise<number>;
  discard: (uri: string) => void;
};

/** 처음 저장: 가로 UPLOAD_MAX_WIDTH 까지. PNG 는 PNG, 나머지(HEIC · HEIF · WebP · GIF · JPEG …)는 JPEG */
export function firstEncodeStep(png: boolean): EncodeStep {
  return { maxWidth: UPLOAD_MAX_WIDTH, format: png ? 'png' : 'jpeg' };
}

/**
 * 저장해 보니 가로 width · 크기 bytes 였을 때 다음 저장. 한도 안이면 null 이라 그대로 올려요.
 * 넘치면 형식은 그대로 두고 넘친 만큼 가로를 줄여요 (크기는 픽셀 수, 곧 가로² 에 비례해요 · 10% 여유).
 * 더 줄일 수 없으면 null — 그대로 보내고 한도는 서버가 알려 줘요.
 */
export function nextEncodeStep(step: EncodeStep, width: number, bytes: number): EncodeStep | null {
  if (bytes <= UPLOAD_MAX_BYTES) return null;
  const maxWidth = Math.max(UPLOAD_MIN_WIDTH, Math.floor(width * Math.sqrt(UPLOAD_MAX_BYTES / bytes) * 0.9));
  return maxWidth < width ? { maxWidth, format: step.format } : null;
}

/** 올릴 파일 이름 · 형식 — baseName 에 저장한 형식의 확장자를 붙여요 */
export function uploadPhotoFile(uri: string, baseName: string, format: UploadPhotoFormat): UploadPhoto {
  return format === 'png' ? { uri, name: `${baseName}.png`, type: 'image/png' } : { uri, name: `${baseName}.jpg`, type: 'image/jpeg' };
}

/** 웹 주소(blob: · data:)의 내용 */
export async function blobOf(uri: string): Promise<Blob> {
  return (await fetch(uri)).blob();
}

const isWebUri = (uri: string) => uri.startsWith('blob:') || uri.startsWith('data:');

/** 고른 사진이 PNG 인지 — 폰은 파일 이름(.png)으로, 웹(blob: · data:)은 들어 있는 형식으로 알아요. 못 읽으면 아니라고 봐요 */
export async function isPngSource(uri: string): Promise<boolean> {
  if (uri.startsWith('data:')) return uri.toLowerCase().startsWith('data:image/png');
  if (uri.startsWith('blob:')) {
    try {
      return (await blobOf(uri)).type === 'image/png';
    } catch {
      return false;
    }
  }
  return /\.png(?:$|[?#])/i.test(uri);
}

/** 저장한 파일 크기 — 웹은 blob 으로, 폰은 파일에서 재요. 못 재면 0 (한도 안으로 봐요) */
export async function savedByteSize(uri: string): Promise<number> {
  try {
    if (isWebUri(uri)) return (await blobOf(uri)).size;
    return new DeviceFile(uri).size;
  } catch {
    return 0;
  }
}

/** 바꾸며 만든 파일을 지워요 — 웹은 blob 주소를 놓고, 폰은 캐시 파일을 지워요 */
export function discardSavedPhoto(uri: string): void {
  try {
    if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
    else if (!uri.startsWith('data:')) new DeviceFile(uri).delete();
  } catch {
    // 이미 지워졌으면 그만 — 못 지운 파일은 캐시 폴더라 OS 가 비워요
  }
}

const deviceConverter: PhotoConverter = {
  load: () => import('expo-image-manipulator'),
  byteSize: savedByteSize,
  discard: discardSavedPhoto,
};

/** 한 번 그린 그림(base)을 step 대로 저장해요 — step 이 base 보다 좁으면 줄여 그려 저장하고, 줄인 그림은 바로 놓아요 */
async function saveStep(M: ManipulatorModule, base: ImageRef, step: EncodeStep) {
  const options = { format: step.format === 'png' ? M.SaveFormat.PNG : M.SaveFormat.JPEG, compress: UPLOAD_JPEG_QUALITY };
  if (base.width <= step.maxWidth) return base.saveAsync(options);
  const context = M.ImageManipulator.manipulate(base, { maxWidth: step.maxWidth });
  try {
    const image = await context.renderAsync();
    try {
      return await image.saveAsync(options);
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** uri 사진을 올릴 형식 · 가로로 저장해요. 5MB 를 넘으면 가로를 줄여 다시 저장하고 버린 파일은 지워요 */
async function encodeForUpload(M: ManipulatorModule, converter: PhotoConverter, uri: string, png: boolean) {
  let step = firstEncodeStep(png);
  const context = M.ImageManipulator.manipulate(uri, { maxWidth: step.maxWidth });
  try {
    const base = await context.renderAsync();
    try {
      for (let tries = 1; ; tries++) {
        const saved = await saveStep(M, base, step);
        const next = tries < MAX_TRIES ? nextEncodeStep(step, saved.width, await converter.byteSize(saved.uri)) : null;
        if (!next) return { uri: saved.uri, format: step.format };
        converter.discard(saved.uri);
        step = next;
      }
    } finally {
      base.release();
    }
  } finally {
    context.release();
  }
}

/**
 * 올릴 사진 파일 (api/upload-image). 바꾸지 못하면 원본에 예전처럼 이름 · 형식만 붙여 돌려줘요 —
 * 옛 네이티브 빌드(모듈 없음)는 조용히, 그리기 · 저장 실패는 경고를 남기고요.
 */
export async function toUploadPhoto(uri: string, baseName: string, converter: PhotoConverter = deviceConverter): Promise<UploadPhoto> {
  const png = await isPngSource(uri);
  const original = uploadPhotoFile(uri, baseName, png ? 'png' : 'jpeg');
  let M: ManipulatorModule;
  try {
    M = await converter.load();
  } catch {
    return original;
  }
  try {
    const saved = await encodeForUpload(M, converter, uri, png);
    return uploadPhotoFile(saved.uri, baseName, saved.format);
  } catch (e) {
    console.warn('사진을 JPEG · PNG 로 바꾸지 못해서 원본을 올려요', e);
    return original;
  }
}
