/**
 * 사진 올리기 전 바꾸기 — 어떤 형식 · 가로로 저장하는지, 5MB 를 넘으면 어떻게 다시 저장하는지,
 * 바꾸지 못하면 원본을 예전처럼 보내는지 (expo-image-manipulator 는 가짜로 넣어요).
 */
import {
  firstEncodeStep,
  isPngSource,
  nextEncodeStep,
  toUploadPhoto,
  toUploadPhotoWith,
  UPLOAD_MAX_BYTES,
  UPLOAD_MAX_WIDTH,
  UPLOAD_MIN_WIDTH,
  uploadPhotoFile,
  type ManipulatorModule,
} from '../upload-photo';

// 모듈이 없는 옛 네이티브 빌드처럼 — 불러오기에서 실패해요 (toUploadPhoto 만 불러요)
jest.mock(
  'expo-image-manipulator',
  () => {
    throw new Error("Cannot find native module 'ExpoImageManipulator'");
  },
  { virtual: true },
);

const MB = 1024 * 1024;
/** 고른 사진 원본 가로 (아이폰 12MP 세로 사진) */
const SOURCE_WIDTH = 3024;

type Saved = { maxWidth?: number; format?: string; compress?: number };

/** 가짜 expo-image-manipulator — 저장한 형식 · 가로로 크기(bytesOf)를 정해요 */
function fakeManipulator(bytesOf: (format: string, width: number) => number, { failRender = false } = {}) {
  const saves: Saved[] = [];
  const released: string[] = [];
  const sizes = new Map<string, number>();
  const M = {
    SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
    ImageManipulator: {
      manipulate: (_uri: string, options?: { maxWidth?: number }) => {
        const width = Math.min(SOURCE_WIDTH, options?.maxWidth ?? SOURCE_WIDTH);
        const height = Math.round((width * 4) / 3);
        const save: Saved = { maxWidth: options?.maxWidth };
        saves.push(save);
        return {
          renderAsync: async () => {
            if (failRender) throw new Error('Failed to load the image');
            return {
              width,
              height,
              saveAsync: async ({ format, compress }: { format: string; compress: number }) => {
                Object.assign(save, { format, compress });
                const uri = `file:///cache/ImageManipulator/${saves.length}.${format === 'png' ? 'png' : 'jpg'}`;
                sizes.set(uri, bytesOf(format, width));
                return { uri, width, height };
              },
              release: () => released.push('image'),
            };
          },
          release: () => released.push('context'),
        };
      },
    },
  } as unknown as ManipulatorModule;
  const byteSize = async (uri: string) => sizes.get(uri) ?? 0;
  return { M, saves, released, byteSize };
}

describe('저장 모양 고르기', () => {
  it('처음엔 가로 1600 까지 — PNG 는 PNG, 나머지(HEIC · WebP · JPEG …)는 JPEG', () => {
    expect(firstEncodeStep(true)).toEqual({ maxWidth: UPLOAD_MAX_WIDTH, format: 'png' });
    expect(firstEncodeStep(false)).toEqual({ maxWidth: UPLOAD_MAX_WIDTH, format: 'jpeg' });
  });

  it('5MB 안이면(딱 5MB 포함) 더 저장하지 않아요', () => {
    expect(nextEncodeStep({ maxWidth: 1600, format: 'jpeg' }, 1600, UPLOAD_MAX_BYTES)).toBeNull();
    expect(nextEncodeStep({ maxWidth: 1600, format: 'png' }, 1600, 3 * MB)).toBeNull();
  });

  it('PNG 가 넘치면 같은 가로의 JPEG 로', () => {
    expect(nextEncodeStep({ maxWidth: 1600, format: 'png' }, 1200, 7 * MB)).toEqual({ maxWidth: 1600, format: 'jpeg' });
  });

  it('JPEG 가 넘치면 넘친 만큼 가로를 줄여요 (크기는 가로² 에 비례 · 10% 여유)', () => {
    const next = nextEncodeStep({ maxWidth: 1600, format: 'jpeg' }, 1600, 10 * MB);
    expect(next).toEqual({ maxWidth: Math.floor(1600 * Math.sqrt(0.5) * 0.9), format: 'jpeg' });
    // 그 가로면 크기도 한도 안으로 들어와요
    const w = next?.maxWidth ?? 0;
    expect(10 * MB * (w / 1600) ** 2).toBeLessThanOrEqual(UPLOAD_MAX_BYTES);
  });

  it(`가로는 ${UPLOAD_MIN_WIDTH} 보다 좁게 줄이지 않고, 더 못 줄이면 그대로 보내요`, () => {
    expect(nextEncodeStep({ maxWidth: 1600, format: 'jpeg' }, 1000, 500 * MB)).toEqual({ maxWidth: UPLOAD_MIN_WIDTH, format: 'jpeg' });
    expect(nextEncodeStep({ maxWidth: UPLOAD_MIN_WIDTH, format: 'jpeg' }, UPLOAD_MIN_WIDTH, 6 * MB)).toBeNull();
  });

  it('파일 이름 · 형식은 저장한 형식 그대로', () => {
    expect(uploadPhotoFile('file:///a.jpg', 'post', 'jpeg')).toEqual({ uri: 'file:///a.jpg', name: 'post.jpg', type: 'image/jpeg' });
    expect(uploadPhotoFile('file:///a.png', 'club', 'png')).toEqual({ uri: 'file:///a.png', name: 'club.png', type: 'image/png' });
  });
});

describe('PNG 알아보기', () => {
  afterEach(() => jest.restoreAllMocks());

  it('폰은 파일 이름으로', async () => {
    await expect(isPngSource('file:///picker/IMG_0001.PNG')).resolves.toBe(true);
    await expect(isPngSource('file:///picker/shot.png?v=2')).resolves.toBe(true);
    await expect(isPngSource('file:///picker/IMG_0001.heic')).resolves.toBe(false);
    await expect(isPngSource('file:///picker/IMG_0001.jpeg')).resolves.toBe(false);
  });

  it('웹은 들어 있는 형식으로 (data: · blob:)', async () => {
    await expect(isPngSource('data:image/png;base64,AAAA')).resolves.toBe(true);
    await expect(isPngSource('data:image/jpeg;base64,AAAA')).resolves.toBe(false);
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ blob: async () => ({ type: 'image/png' }) } as unknown as Response);
    await expect(isPngSource('blob:http://localhost/1')).resolves.toBe(true);
  });
});

describe('올릴 파일로 저장하기', () => {
  it('HEIC 는 가로 1600 의 진짜 JPEG 로 저장하고 이름 · 형식도 JPEG — 다 쓴 원본 · 그림은 놓아요', async () => {
    const { M, saves, released, byteSize } = fakeManipulator(() => 900 * 1024);
    await expect(toUploadPhotoWith(M, 'file:///picker/IMG_0001.heic', 'post', byteSize)).resolves.toEqual({
      uri: 'file:///cache/ImageManipulator/1.jpg',
      name: 'post.jpg',
      type: 'image/jpeg',
    });
    expect(saves).toEqual([{ maxWidth: UPLOAD_MAX_WIDTH, format: 'jpeg', compress: 0.85 }]);
    expect(released.sort()).toEqual(['context', 'image']);
  });

  it('PNG 는 PNG 그대로 (동아리 로고 투명 배경)', async () => {
    const { M, saves, byteSize } = fakeManipulator(() => 2 * MB);
    await expect(toUploadPhotoWith(M, 'file:///picker/logo.png', 'club', byteSize)).resolves.toEqual({
      uri: 'file:///cache/ImageManipulator/1.png',
      name: 'club.png',
      type: 'image/png',
    });
    expect(saves.map((s) => s.format)).toEqual(['png']);
  });

  it('PNG 가 5MB 를 넘으면 같은 가로의 JPEG 로 다시 저장해요', async () => {
    const { M, saves, byteSize } = fakeManipulator((format) => (format === 'png' ? 9 * MB : MB));
    await expect(toUploadPhotoWith(M, 'file:///picker/capture.png', 'post', byteSize)).resolves.toMatchObject({ name: 'post.jpg', type: 'image/jpeg' });
    expect(saves.map((s) => [s.format, s.maxWidth])).toEqual([
      ['png', UPLOAD_MAX_WIDTH],
      ['jpeg', UPLOAD_MAX_WIDTH],
    ]);
  });

  it('JPEG 도 넘치면 가로를 줄여 한도 안으로 다시 저장해요', async () => {
    // 가로 1600 에서 8MB — 크기는 가로² 에 비례
    const { M, saves, byteSize } = fakeManipulator((_f, width) => 8 * MB * (width / 1600) ** 2);
    const out = await toUploadPhotoWith(M, 'file:///picker/huge.jpeg', 'event', byteSize);
    expect(saves).toHaveLength(2);
    expect(saves[1].maxWidth).toBe(nextEncodeStep({ maxWidth: 1600, format: 'jpeg' }, 1600, 8 * MB)?.maxWidth);
    expect(out).toEqual({ uri: 'file:///cache/ImageManipulator/2.jpg', name: 'event.jpg', type: 'image/jpeg' });
    await expect(byteSize(out.uri)).resolves.toBeLessThanOrEqual(UPLOAD_MAX_BYTES);
  });

  it(`가로 ${UPLOAD_MIN_WIDTH} 까지 줄여도 크면 더 줄이지 않고 그것을 보내요 (한도는 서버가 알려 줘요)`, async () => {
    const { M, saves, byteSize } = fakeManipulator(() => 50 * MB);
    const out = await toUploadPhotoWith(M, 'file:///picker/noise.jpg', 'photo', byteSize);
    expect(saves.map((s) => s.maxWidth)).toEqual([UPLOAD_MAX_WIDTH, nextEncodeStep({ maxWidth: 1600, format: 'jpeg' }, 1600, 50 * MB)?.maxWidth, UPLOAD_MIN_WIDTH]);
    expect(out.uri).toBe('file:///cache/ImageManipulator/3.jpg');
  });

  it('줄여도 크기가 잘 안 줄면 네 번까지만 저장하고 마지막 것을 보내요', async () => {
    const { M, saves, byteSize } = fakeManipulator(() => 5.5 * MB);
    const out = await toUploadPhotoWith(M, 'file:///picker/noise.jpg', 'photo', byteSize);
    expect(saves).toHaveLength(4);
    expect(out.uri).toBe('file:///cache/ImageManipulator/4.jpg');
  });

  it('크기를 못 재면(0) 한도 안으로 보고 그대로 올려요', async () => {
    const { M, saves } = fakeManipulator(() => 0);
    await toUploadPhotoWith(M, 'file:///picker/a.jpg', 'post', async () => 0);
    expect(saves).toHaveLength(1);
  });

  it('그리기에 실패하면 던지고, 원본은 놓아요', async () => {
    const { M, released, byteSize } = fakeManipulator(() => MB, { failRender: true });
    await expect(toUploadPhotoWith(M, 'file:///picker/broken.heic', 'post', byteSize)).rejects.toThrow('Failed to load the image');
    expect(released).toEqual(['context']);
  });
});

describe('바꾸지 못하면 (모듈이 없는 옛 네이티브 빌드)', () => {
  it('원본에 예전처럼 이름 · 형식만 붙여 보내요', async () => {
    await expect(toUploadPhoto('file:///picker/IMG_0001.jpg', 'post')).resolves.toEqual({ uri: 'file:///picker/IMG_0001.jpg', name: 'post.jpg', type: 'image/jpeg' });
    await expect(toUploadPhoto('file:///picker/logo.png', 'club')).resolves.toEqual({ uri: 'file:///picker/logo.png', name: 'club.png', type: 'image/png' });
  });
});
