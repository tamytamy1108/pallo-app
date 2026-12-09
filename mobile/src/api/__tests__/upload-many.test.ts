/**
 * 사진 여러 장 올리기 (api/upload-many) — 두 장씩 함께 · 고른 순서 그대로 · 하나라도 실패하면 남은 장은 올리지 않아요.
 * 고치기 화면은 이미 서버에 있는 사진(주소)은 다시 올리지 않아요. 실행: npm test
 */
import { isServerPhoto, uploadInOrder, uploadNewPhotos } from '../upload-many';

/** 끝을 테스트가 정하는 올리기 — 지금 올리는 중인 수 · 가장 많았던 수를 세요 */
function slowUploads() {
  const waits: { uri: string; done: (v: string) => void; fail: (e: unknown) => void }[] = [];
  let now = 0;
  let most = 0;
  const upload = jest.fn(
    (uri: string) =>
      new Promise<string>((resolve, reject) => {
        now += 1;
        most = Math.max(most, now);
        const end = () => (now -= 1);
        waits.push({ uri, done: (v) => (end(), resolve(v)), fail: (e) => (end(), reject(e)) });
      }),
  );
  return { upload, waits, most: () => most };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

it('두 장씩 함께 올리고, 늦게 끝나도 고른 순서 그대로 돌려줘요', async () => {
  const u = slowUploads();
  const p = uploadInOrder(['a', 'b', 'c', 'd'], u.upload);
  await tick();
  expect(u.upload).toHaveBeenCalledTimes(2);
  // 두 번째가 먼저 끝나면 그 자리에 세 번째가 들어와요
  u.waits[1].done('B');
  await tick();
  expect(u.upload).toHaveBeenCalledTimes(3);
  u.waits[0].done('A');
  await tick();
  u.waits[3].done('D');
  u.waits[2].done('C');
  await expect(p).resolves.toEqual(['A', 'B', 'C', 'D']);
  expect(u.most()).toBe(2);
});

it('하나가 실패하면 그 오류로 끝나고, 남은 장은 더 올리지 않아요', async () => {
  const u = slowUploads();
  const p = uploadInOrder(['a', 'b', 'c', 'd'], u.upload);
  await tick();
  u.waits[0].fail(new Error('upload'));
  await expect(p).rejects.toThrow('upload');
  u.waits[1].done('B');
  await tick();
  expect(u.upload).toHaveBeenCalledTimes(2);
});

it('사진이 없으면 아무것도 올리지 않아요', async () => {
  const upload = jest.fn();
  await expect(uploadInOrder([], upload)).resolves.toEqual([]);
  expect(upload).not.toHaveBeenCalled();
});

it('고치기: 이미 서버에 있는 사진은 주소 그대로 · 새 사진만 올려요 (순서 그대로)', async () => {
  const upload = jest.fn(async (uri: string) => `up:${uri}`);
  await expect(uploadNewPhotos(['https://cdn/x.jpg', 'file:///y.jpg'], upload)).resolves.toEqual(['https://cdn/x.jpg', 'up:file:///y.jpg']);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(isServerPhoto('HTTP://a')).toBe(true);
  expect(isServerPhoto('file:///a')).toBe(false);
  // 남겨 둘 사진을 직접 고를 수도 있어요 (이벤트 제안: 서버 경로)
  await expect(uploadNewPhotos(['keep/1', 'file:///z'], upload, (u) => u === 'keep/1')).resolves.toEqual(['keep/1', 'up:file:///z']);
});
