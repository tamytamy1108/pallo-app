/**
 * 글꼴 목록 세 곳이 어긋나지 않게 (2026-12-08):
 * - Font (앱이 쓰는 글꼴 이름) · font-files.ts (iOS · 웹이 불러올 파일) · app.json expo-font (안드로이드 앱 빌드에 넣을 파일)
 * 안드로이드 출시 빌드는 app.json 에 넣은 글꼴만 있어서, 거기 빠지면 그 글꼴 글자가 안드로이드에서만 기본 글꼴로 보여요.
 * 你好 글꼴(NotoSansSC_900_nihao · 2KB)은 파일 이름이 글꼴 이름과 달라서 늘 앱을 켤 때 불러와요 (fonts.ts).
 */
import { readFileSync } from 'fs';
import path from 'path';

import { GOOGLE_FONT_FILES } from '../font-files';
import { Font, FontAssets } from '../fonts';

const appJson = JSON.parse(readFileSync(path.join(__dirname, '../../../app.json'), 'utf8')) as {
  expo: { plugins: (string | [string, { android?: { fonts?: string[] } }])[] };
};
const embedded = (() => {
  const entry = appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-font');
  const fonts = Array.isArray(entry) ? (entry[1].android?.fonts ?? []) : [];
  return fonts.map((f) => path.basename(f, '.ttf')).sort();
})();
const NIHAO = 'NotoSansSC_900_nihao';

test('앱이 쓰는 글꼴(Font) = iOS · 웹이 불러올 파일(font-files.ts) + 你好', () => {
  const used = [...new Set(Object.values(Font))].sort();
  expect(used).toEqual([...Object.keys(GOOGLE_FONT_FILES), NIHAO].sort());
  expect(Object.keys(FontAssets).sort()).toEqual(used);
});

test('안드로이드 앱 빌드에 넣는 글꼴(app.json expo-font) = font-files.ts 의 글꼴 (파일 이름 = 글꼴 이름)', () => {
  expect(embedded).toEqual(Object.keys(GOOGLE_FONT_FILES).sort());
});
