/**
 * 사진 여러 장 올리기 — 한 장씩 차례로 올리면 10장이 10번 기다려서, 두 장씩 함께 올려요 (2026-12-09 속도 점검).
 * 결과는 고른 순서 그대로 (0번이 첫 장). 하나라도 실패하면 그 오류로 끝나요 (남은 장은 더 올리지 않아요).
 * 세 장 이상 함께 올리면 폰이 사진을 다시 줄이는 동안 메모리가 많이 들고, 안드로이드는 한 서버에 한 번에 몇 개씩만 보내서
 * 다른 화면 받기가 뒤로 밀려요 — 그래서 2.
 */
const AT_ONCE = 2;

export async function uploadInOrder<T>(items: readonly T[], upload: (item: T) => Promise<string>, atOnce = AT_ONCE): Promise<string[]> {
  const out = new Array<string>(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const i = next++;
      try {
        out[i] = await upload(items[i]);
      } catch (e) {
        failed = true;
        throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
  return out;
}

/** 이미 서버에 있는 사진(고치기 화면이 받아 온 주소) — 다시 올리지 않아요 */
export const isServerPhoto = (uri: string) => /^https?:\/\//i.test(uri);

/** 고치기 화면: 새로 고른 사진만 올리고, 이미 올라간 사진(keep)은 주소 그대로 — 순서는 고른 그대로 */
export function uploadNewPhotos(uris: readonly string[], upload: (uri: string) => Promise<string>, keep: (uri: string) => boolean = isServerPhoto) {
  return uploadInOrder(uris, (uri) => (keep(uri) ? Promise.resolve(uri) : upload(uri)));
}
