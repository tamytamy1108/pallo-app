/**
 * 멤버 가이드 예시 화면은 캡처 그림(assets/tutorial/member-guide/<장>.webp)이에요 (2026-12-09).
 * 장 목록이 다섯 곳에 있어서 — 앱 SLIDES · 원본 SAMPLE_MOCKS · 그림 파일 · 다시 찍기 스크립트 · QA 시나리오 — 하나만 바뀌면
 * 그림이 없는 장이나 다시 찍히지 않는 장이 생겨요. 다섯 곳이 같은 장을 같은 순서로 갖는지 봐요.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../../..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
/** 파일 글에서 `name = [ 'a', 'b' ]` 목록을 읽어요 */
const listIn = (src: string, name: string) => {
  const m = new RegExp(`${name} = \\[([^\\]]*)\\]`).exec(src);
  return m ? [...m[1].matchAll(/'([a-z]+)'/g)].map((x) => x[1]) : [];
};

const app = [...read('src/components/tutorial/member-guide.tsx').matchAll(/key: '([a-z]+)'.*require\('@\/assets\/tutorial\/member-guide\/([a-z]+)\.webp'\)/g)];
const mocks = [...read('src/components/tutorial/member-guide-mocks.tsx').matchAll(/^ {2}([a-z]+): [A-Z]\w+Mock,$/gm)].map((m) => m[1]);

describe('멤버 가이드 예시 화면 그림', () => {
  it('앱의 장마다 같은 이름의 그림을 써요', () => {
    expect(app.length).toBe(6);
    for (const [, key, file] of app) expect(file).toBe(key);
  });

  it('원본 · 그림 파일 · 다시 찍기 스크립트 · QA 시나리오가 앱과 같은 장 · 같은 순서', () => {
    const keys = app.map((m) => m[1]);
    expect(mocks).toEqual(keys);
    expect(listIn(read('scripts/capture-member-guide.mjs'), 'SLIDES')).toEqual(keys);
    expect(listIn(read('scripts/qa/scenarios.mjs'), 'MEMBER_GUIDE_SLIDES')).toEqual(keys);
    const files = fs.readdirSync(path.join(ROOT, 'assets/tutorial/member-guide')).filter((f) => f.endsWith('.webp'));
    expect(files.map((f) => f.replace('.webp', '')).sort()).toEqual([...keys].sort());
  });

  it('그림은 4배 크기 (274×300pt → 1096×1200px) — 폰에서 흐려지지 않게', () => {
    for (const [, key] of app) {
      const buf = fs.readFileSync(path.join(ROOT, `assets/tutorial/member-guide/${key}.webp`));
      // 무손실 webp(VP8L): 21바이트부터 14비트 폭-1 · 14비트 높이-1
      expect(buf.toString('ascii', 12, 16)).toBe('VP8L');
      const bits = buf.readUInt32LE(21);
      expect([(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]).toEqual([1096, 1200]);
    }
  });
});
