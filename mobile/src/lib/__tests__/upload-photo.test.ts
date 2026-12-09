/**
 * 사진 올리기 전 바꾸기 — 어떤 형식 · 가로로 저장하는지, 5MB 를 넘으면 어떻게 다시 저장하는지, 버린 파일을 지우는지,
 * 바꾸지 못하면 원본을 예전처럼 보내는지 (expo-image-manipulator · 파일은 가짜로 넣어요).
 */
import { File as DeviceFile } from 'expo-file-system';

import {
  discardSavedPhoto,
  firstEncodeStep,
  isPngSource,
  nextEncodeStep,
  savedByteSize,
  toUploadPhoto,
  UPLOAD_JPEG_QUALITY,
  UPLOAD_MAX_BYTES,
  UPLOAD_MAX_WIDTH,
  UPLOAD_MIN_WIDTH,
  uploadPhotoFile,
  type ManipulatorModule,
  type PhotoConverter,
} from '../upload-photo';

jest.mock('expo-file-system', () => ({ File: jest.fn() }));
const MockDeviceFile = DeviceFile as unknown as jest.Mock;

const MB = 1024 * 1024;
/** 고른 사진 원본 가로 (아이폰 12MP 세로 사진) */
const SOURCE_WIDTH = 3024;

type Drawn = { from: 'uri' | 'image'; maxWidth?: number };
type Saved = { uri: string; format: string; compress: number; width: number };

/**
 * 가짜 expo-image-manipulator + 파일 — 저장한 형식 · 가로로 크기(bytesOf)를 정하고, 그리기 · 저장 · 놓기 · 지우기를 적어 둬요.
 * fail: 'render' 면 그리기에서, 'save' 면 저장에서 실패해요.
 */
function fakeConverter(bytesOf: (format: string, width: number) => number, { fail }: { fail?: 'render' | 'save' } = {}) {
  const drawn: Drawn[] = [];
  const saved: Saved[] = [];
  const released: string[] = [];
  const discarded: string[] = [];
  const sizes = new Map<string, number>();
  const image = (width: number, name: string) => ({
    width,
    height: Math.round((width * 4) / 3),
    saveAsync: async ({ format, compress }: { format: string; compress: number }) => {
      if (fail === 'save') throw new Error('No space left on device');
      const uri = `file:///cache/ImageManipulator/${saved.length + 1}.${format === 'png' ? 'png' : 'jpg'}`;
      saved.push({ uri, format, compress, width });
      sizes.set(uri, bytesOf(format, width));
      return { uri, width, height: Math.round((width * 4) / 3) };
    },
    release: () => released.push(name),
  });
  const M = {
    SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
    ImageManipulator: {
      manipulate: (source: string | { width: number }, options?: { maxWidth?: number }) => {
        const n = drawn.length + 1;
        const fromWidth = typeof source === 'string' ? SOURCE_WIDTH : source.width;
        drawn.push({ from: typeof source === 'string' ? 'uri' : 'image', maxWidth: options?.maxWidth });
        const width = Math.min(fromWidth, options?.maxWidth ?? fromWidth);
        return {
          renderAsync: async () => {
            if (fail === 'render') throw new Error('Failed to load the image');
            return image(width, `image${n}`);
          },
          release: () => released.push(`context${n}`),
        };
      },
    },
  } as unknown as ManipulatorModule;
  const converter: PhotoConverter = {
    load: async () => M,
    byteSize: async (uri) => sizes.get(uri) ?? 0,
    discard: (uri) => discarded.push(uri),
  };
  return { converter, drawn, saved, released, discarded };
}

afterEach(() => jest.restoreAllMocks());

describe('저장 모양 고르기', () => {
  it('처음엔 가로 1600 까지 — PNG 는 PNG, 나머지(HEIC · WebP · JPEG …)는 JPEG', () => {
    expect(firstEncodeStep(true)).toEqual({ maxWidth: UPLOAD_MAX_WIDTH, format: 'png' });
    expect(firstEncodeStep(false)).toEqual({ maxWidth: UPLOAD_MAX_WIDTH, format: 'jpeg' });
  });

  it('5MB 안이면(딱 5MB 포함) 더 저장하지 않아요', () => {
    expect(nextEncodeStep({ maxWidth: 1600, format: 'jpeg' }, 1600, UPLOAD_MAX_BYTES)).toBeNull();
    expect(nextEncodeStep({ maxWidth: 1600, format: 'png' }, 1600, 3 * MB)).toBeNull();
  });

  it('넘치면 형식은 그대로 두고 넘친 만큼 가로를 줄여요 (크기는 가로² 에 비례 · 10% 여유)', () => {
    const width = Math.floor(1600 * Math.sqrt(0.5) * 0.9);
    expect(nextEncodeStep({ maxWidth: 1600, format: 'jpeg' }, 1600, 10 * MB)).toEqual({ maxWidth: width, format: 'jpeg' });
    // PNG 도 JPEG 로 바꾸지 않아요 — 기기는 투명 배경을 JPEG 로 바꾸며 검게 칠해요
    expect(nextEncodeStep({ maxWidth: 1600, format: 'png' }, 1600, 10 * MB)).toEqual({ maxWidth: width, format: 'png' });
    expect(10 * MB * (width / 1600) ** 2).toBeLessThanOrEqual(UPLOAD_MAX_BYTES);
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

  it('blob 을 못 읽으면 PNG 가 아니라고 봐요', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(isPngSource('blob:http://localhost/gone')).resolves.toBe(false);
  });
});

describe('저장한 파일 재기 · 지우기', () => {
  beforeEach(() => MockDeviceFile.mockReset());

  it('크기: 폰은 파일에서, 웹은 blob 으로 — 못 재면 0', async () => {
    MockDeviceFile.mockImplementation(() => ({ size: 1234 }));
    await expect(savedByteSize('file:///cache/ImageManipulator/1.jpg')).resolves.toBe(1234);
    expect(MockDeviceFile).toHaveBeenCalledWith('file:///cache/ImageManipulator/1.jpg');

    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ blob: async () => ({ size: 777 }) } as unknown as Response);
    await expect(savedByteSize('blob:http://localhost/2')).resolves.toBe(777);

    MockDeviceFile.mockImplementation(() => {
      throw new Error('no file');
    });
    await expect(savedByteSize('file:///cache/ImageManipulator/gone.jpg')).resolves.toBe(0);
  });

  it('지우기: 폰은 캐시 파일을 지우고, 웹은 blob 주소를 놓아요 — 이미 없으면 그만', () => {
    const del = jest.fn();
    MockDeviceFile.mockImplementation(() => ({ delete: del }));
    discardSavedPhoto('file:///cache/ImageManipulator/1.jpg');
    expect(del).toHaveBeenCalledTimes(1);

    const revoke = jest.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    discardSavedPhoto('blob:http://localhost/2');
    expect(revoke).toHaveBeenCalledWith('blob:http://localhost/2');

    del.mockImplementation(() => {
      throw new Error('already gone');
    });
    expect(() => discardSavedPhoto('file:///cache/ImageManipulator/1.jpg')).not.toThrow();
  });
});

describe('올릴 파일로 저장하기', () => {
  it('HEIC 는 가로 1600 의 진짜 JPEG 로 저장하고 이름 · 형식도 JPEG — 다 쓴 그림은 놓아요', async () => {
    const { converter, drawn, saved, released, discarded } = fakeConverter(() => 900 * 1024);
    await expect(toUploadPhoto('file:///picker/IMG_0001.heic', 'post', converter)).resolves.toEqual({
      uri: 'file:///cache/ImageManipulator/1.jpg',
      name: 'post.jpg',
      type: 'image/jpeg',
    });
    expect(drawn).toEqual([{ from: 'uri', maxWidth: UPLOAD_MAX_WIDTH }]);
    expect(saved).toEqual([{ uri: 'file:///cache/ImageManipulator/1.jpg', format: 'jpeg', compress: UPLOAD_JPEG_QUALITY, width: UPLOAD_MAX_WIDTH }]);
    expect(released.sort()).toEqual(['context1', 'image1']);
    expect(discarded).toEqual([]);
  });

  it('PNG 는 PNG 그대로 (동아리 로고 투명 배경)', async () => {
    const { converter, saved } = fakeConverter(() => 2 * MB);
    await expect(toUploadPhoto('file:///picker/logo.png', 'club', converter)).resolves.toEqual({
      uri: 'file:///cache/ImageManipulator/1.png',
      name: 'club.png',
      type: 'image/png',
    });
    expect(saved.map((s) => s.format)).toEqual(['png']);
  });

  it('PNG 가 5MB 를 넘으면 PNG 그대로 가로를 줄여 다시 저장해요 — 한 번 읽은 그림을 줄이고, 버린 파일은 지워요', async () => {
    // 가로 1600 PNG 가 9MB — 크기는 가로² 에 비례
    const { converter, drawn, saved, released, discarded } = fakeConverter((_f, width) => 9 * MB * (width / 1600) ** 2);
    await expect(toUploadPhoto('file:///picker/cutout.png', 'post', converter)).resolves.toMatchObject({ name: 'post.png', type: 'image/png' });
    expect(saved.map((s) => s.format)).toEqual(['png', 'png']);
    expect(saved[1].width).toBe(nextEncodeStep({ maxWidth: 1600, format: 'png' }, 1600, 9 * MB)?.maxWidth);
    expect(drawn.map((d) => d.from)).toEqual(['uri', 'image']);
    expect(discarded).toEqual([saved[0].uri]);
    expect(released.sort()).toEqual(['context1', 'context2', 'image1', 'image2']);
  });

  it('JPEG 도 넘치면 가로를 줄여 한도 안으로 다시 저장해요', async () => {
    const { converter, saved, discarded } = fakeConverter((_f, width) => 8 * MB * (width / 1600) ** 2);
    const out = await toUploadPhoto('file:///picker/huge.jpeg', 'event', converter);
    expect(saved).toHaveLength(2);
    expect(out).toEqual({ uri: saved[1].uri, name: 'event.jpg', type: 'image/jpeg' });
    expect(8 * MB * (saved[1].width / 1600) ** 2).toBeLessThanOrEqual(UPLOAD_MAX_BYTES);
    expect(discarded).toEqual([saved[0].uri]);
  });

  it(`가로 ${UPLOAD_MIN_WIDTH} 까지 줄여도 크면 더 줄이지 않고 그것을 보내요 (한도는 서버가 알려 줘요)`, async () => {
    const { converter, saved, discarded } = fakeConverter(() => 50 * MB);
    const out = await toUploadPhoto('file:///picker/noise.jpg', 'photo', converter);
    expect(saved.map((s) => s.width)).toEqual([UPLOAD_MAX_WIDTH, nextEncodeStep({ maxWidth: 1600, format: 'jpeg' }, 1600, 50 * MB)?.maxWidth, UPLOAD_MIN_WIDTH]);
    expect(out.uri).toBe(saved[2].uri);
    expect(discarded).toEqual([saved[0].uri, saved[1].uri]);
  });

  it('줄여도 크기가 잘 안 줄면 네 번까지만 저장하고 마지막 것을 보내요', async () => {
    const { converter, saved } = fakeConverter(() => 5.5 * MB);
    const out = await toUploadPhoto('file:///picker/noise.jpg', 'photo', converter);
    expect(saved).toHaveLength(4);
    expect(out.uri).toBe(saved[3].uri);
  });

  it('크기를 못 재면(0) 한도 안으로 보고 그대로 올려요', async () => {
    const { converter, saved } = fakeConverter(() => 0);
    await toUploadPhoto('file:///picker/a.jpg', 'post', converter);
    expect(saved).toHaveLength(1);
  });

  it('그리기에 실패하면 경고를 남기고 원본을 보내요 — 원본 맥락은 놓아요', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { converter, released } = fakeConverter(() => MB, { fail: 'render' });
    await expect(toUploadPhoto('file:///picker/broken.heic', 'post', converter)).resolves.toEqual({
      uri: 'file:///picker/broken.heic',
      name: 'post.jpg',
      type: 'image/jpeg',
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(released).toEqual(['context1']);
  });

  it('저장에 실패해도(저장 공간 부족 등) 경고 · 원본 — 그림과 맥락은 놓아요', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { converter, released } = fakeConverter(() => MB, { fail: 'save' });
    await expect(toUploadPhoto('file:///picker/a.png', 'club', converter)).resolves.toEqual({ uri: 'file:///picker/a.png', name: 'club.png', type: 'image/png' });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(released.sort()).toEqual(['context1', 'image1']);
  });

  it('모듈이 없는 옛 네이티브 빌드면 경고 없이 원본에 예전처럼 이름 · 형식만 붙여요', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { converter } = fakeConverter(() => MB);
    const oldBuild: PhotoConverter = { ...converter, load: () => Promise.reject(new Error("Cannot find native module 'ExpoImageManipulator'")) };
    await expect(toUploadPhoto('file:///picker/IMG_0001.jpg', 'post', oldBuild)).resolves.toEqual({ uri: 'file:///picker/IMG_0001.jpg', name: 'post.jpg', type: 'image/jpeg' });
    await expect(toUploadPhoto('file:///picker/logo.png', 'club', oldBuild)).resolves.toEqual({ uri: 'file:///picker/logo.png', name: 'club.png', type: 'image/png' });
    expect(warn).not.toHaveBeenCalled();
  });
});
