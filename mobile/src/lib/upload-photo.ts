/**
 * 사진을 올리기 전에 서버가 받는 파일로 바꿔요 (api/upload-image 가 불러요).
 *
 * 서버(ImageValidation)는 JPEG · PNG 만 5MB 까지 받고 JDK ImageIO 로 읽어요. 아이폰 HEIC · 갤럭시 고효율(HEIF) 사진을
 * 이름만 jpg 로 붙여 보내면 서버가 읽지 못해 실패해요. 그래서 고른 사진을 expo-image-manipulator 로 다시 그려 진짜 JPEG 로
 * 저장해요. PNG 는 PNG 그대로 둬요 (동아리 로고 같은 투명 배경을 지켜요).
 * 가로는 UPLOAD_MAX_WIDTH 까지 줄여요 — 서버도 목적마다 가로 1200 · 1600 으로 줄여 남겨서 더 크게 보낼 까닭이 없어요.
 * 그래도 5MB 를 넘으면 nextEncodeStep 대로 다시 저장해요.
 * 바꾸지 못하면(모듈이 없는 옛 네이티브 빌드 · 브라우저가 못 읽는 HEIC 등) 원본을 예전처럼 그대로 보내요.
 */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/** 서버 한도 (ImageValidation.MAX_BYTES) */
export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
/** 서버가 앱 사진을 남기는 가장 큰 가로 (MaxWidthImageResizer 1600 — 커뮤니티 글 · 챌린지 인증 사진) */
export const UPLOAD_MAX_WIDTH = 1600;
/** 다시 줄여도 이보다 좁게는 줄이지 않아요 */
export const UPLOAD_MIN_WIDTH = 320;
/** JPEG 저장 품질 (사진 고르기 화면들이 쓰는 0.8 ~ 0.86 과 같은 정도) */
const JPEG_QUALITY = 0.85;
/** 한도를 넘어 다시 저장하는 것까지 합친 최대 저장 횟수 */
const MAX_TRIES = 4;

export type UploadPhotoFormat = 'jpeg' | 'png';
/** FormData 에 넣을 파일 — name · type 은 실제로 저장한 형식 그대로 */
export type UploadPhoto = { uri: string; name: string; type: 'image/jpeg' | 'image/png' };
/** 한 번 저장할 모양 — 가로 maxWidth 안으로 줄여 읽고 format 으로 저장해요 */
export type EncodeStep = { maxWidth: number; format: UploadPhotoFormat };

/** expo-image-manipulator 에서 쓰는 부분 (테스트가 가짜를 넣어요) */
export type ManipulatorModule = Pick<typeof import('expo-image-manipulator'), 'ImageManipulator' | 'SaveFormat'>;

/** 처음 저장: 가로 UPLOAD_MAX_WIDTH 까지. PNG 는 PNG, 나머지(HEIC · HEIF · WebP · GIF · JPEG …)는 JPEG */
export function firstEncodeStep(png: boolean): EncodeStep {
  return { maxWidth: UPLOAD_MAX_WIDTH, format: png ? 'png' : 'jpeg' };
}

/**
 * 저장해 보니 가로 width · 크기 bytes 였을 때 다음 저장. 한도 안이면 null 이라 그대로 올려요.
 * PNG 가 넘치면 같은 가로의 JPEG 로, JPEG 가 넘치면 넘친 만큼 가로를 줄여요 (크기는 픽셀 수, 곧 가로² 에 비례해요).
 * 더 줄일 수 없으면 null — 그대로 보내고 한도는 서버가 알려 줘요.
 */
export function nextEncodeStep(step: EncodeStep, width: number, bytes: number): EncodeStep | null {
  if (bytes <= UPLOAD_MAX_BYTES) return null;
  if (step.format === 'png') return { maxWidth: step.maxWidth, format: 'jpeg' };
  const maxWidth = Math.max(UPLOAD_MIN_WIDTH, Math.floor(width * Math.sqrt(UPLOAD_MAX_BYTES / bytes) * 0.9));
  return maxWidth < width ? { maxWidth, format: 'jpeg' } : null;
}

/** 올릴 파일 이름 · 형식 — baseName 에 저장한 형식의 확장자를 붙여요 */
export function uploadPhotoFile(uri: string, baseName: string, format: UploadPhotoFormat): UploadPhoto {
  return format === 'png' ? { uri, name: `${baseName}.png`, type: 'image/png' } : { uri, name: `${baseName}.jpg`, type: 'image/jpeg' };
}

/** 고른 사진이 PNG 인지 — 폰은 파일 이름(.png)으로, 웹(blob: · data:)은 들어 있는 형식으로 알아요 */
export async function isPngSource(uri: string): Promise<boolean> {
  if (uri.startsWith('data:')) return uri.toLowerCase().startsWith('data:image/png');
  if (uri.startsWith('blob:')) {
    try {
      return (await (await fetch(uri)).blob()).type === 'image/png';
    } catch {
      return false;
    }
  }
  return /\.png(?:$|[?#])/i.test(uri);
}

/** step 대로 한 번 그려 저장해요 (다 쓰면 원본 · 그림을 바로 놓아 메모리를 돌려줘요) */
async function encode(M: ManipulatorModule, uri: string, step: EncodeStep) {
  const context = M.ImageManipulator.manipulate(uri, { maxWidth: step.maxWidth });
  try {
    const image = await context.renderAsync();
    try {
      return await image.saveAsync({ format: step.format === 'png' ? M.SaveFormat.PNG : M.SaveFormat.JPEG, compress: JPEG_QUALITY });
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/**
 * uri 사진을 올릴 파일로 저장해요. byteSize: 저장한 파일 크기 (모르면 0 — 한도 안으로 봐요).
 * 그리기 · 저장에 실패하면 던져요 (toUploadPhoto 가 원본으로 돌아가요).
 */
export async function toUploadPhotoWith(M: ManipulatorModule, uri: string, baseName: string, byteSize: (uri: string) => Promise<number>): Promise<UploadPhoto> {
  let step = firstEncodeStep(await isPngSource(uri));
  for (let tries = 1; ; tries++) {
    const saved = await encode(M, uri, step);
    const next = tries < MAX_TRIES ? nextEncodeStep(step, saved.width, await byteSize(saved.uri)) : null;
    if (!next) return uploadPhotoFile(saved.uri, baseName, step.format);
    step = next;
  }
}

/** 저장한 파일 크기 — 폰은 파일에서, 웹은 blob 으로 재요. 못 재면 0 */
async function savedByteSize(uri: string): Promise<number> {
  try {
    if (Platform.OS === 'web') return (await (await fetch(uri)).blob()).size;
    return new File(uri).size;
  } catch {
    return 0;
  }
}

/**
 * 올릴 사진 파일 (api/upload-image). 바꾸지 못하면 원본에 예전처럼 이름 · 형식만 붙여 돌려줘요
 * (expo-image-manipulator 가 없는 옛 네이티브 빌드면 불러오기에서, 못 읽는 사진이면 그리기에서 실패해요).
 */
export async function toUploadPhoto(uri: string, baseName: string): Promise<UploadPhoto> {
  try {
    const M = await import('expo-image-manipulator');
    return await toUploadPhotoWith(M, uri, baseName, savedByteSize);
  } catch {
    return uploadPhotoFile(uri, baseName, (await isPngSource(uri)) ? 'png' : 'jpeg');
  }
}
