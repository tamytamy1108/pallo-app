/**
 * 회차 자료 PDF — 내려받을 파일 + 앱 안에서 바로 보는 쪽 그림 (자료 보기).
 * 쪽 그림은 PDF 를 쪽마다 JPG 로 그려 둔 것 (가로 1400px) — 따로 PDF 뷰어 없이 아이폰 · 안드로이드 · 웹에서 똑같이 보여요.
 * 새 자료: assets/images/library 에 PDF 를, pages/ 에 '<이름>-<쪽>.jpg' 를 넣고 여기 한 줄 (사용자 요청 2026-12-03).
 */
import { Asset } from 'expo-asset';
import { Linking } from 'react-native';

import { showToast } from '@/components/ui/toast';
import type { Pdf } from '@/data/library';
import { sfx } from '@/lib/feedback';

type PdfFile = { file: number; pages: number[] };

export const PDF_FILES: Record<string, PdfFile> = {
  'assets/lv3-101-the-present.pdf': {
    file: require('@/assets/images/library/lv3-101-the-present.pdf'),
    pages: [require('@/assets/images/library/pages/lv3-101-the-present-1.jpg'), require('@/assets/images/library/pages/lv3-101-the-present-2.jpg')],
  },
  'assets/lv4-101-the-present.pdf': {
    file: require('@/assets/images/library/lv4-101-the-present.pdf'),
    pages: [require('@/assets/images/library/pages/lv4-101-the-present-1.jpg'), require('@/assets/images/library/pages/lv4-101-the-present-2.jpg')],
  },
  'assets/ja-lv3-19.pdf': {
    file: require('@/assets/images/library/ja-lv3-19.pdf'),
    pages: [require('@/assets/images/library/pages/ja-lv3-19-1.jpg'), require('@/assets/images/library/pages/ja-lv3-19-2.jpg')],
  },
  'assets/ja-lv4-19.pdf': {
    file: require('@/assets/images/library/ja-lv4-19.pdf'),
    pages: [
      // 1쪽(프리토크)은 Lv.3 과 같은 쪽이라 그림 한 장을 같이 써요
      require('@/assets/images/library/pages/ja-lv3-19-1.jpg'),
      require('@/assets/images/library/pages/ja-lv4-19-2.jpg'),
      require('@/assets/images/library/pages/ja-lv4-19-3.jpg'),
      require('@/assets/images/library/pages/ja-lv4-19-4.jpg'),
    ],
  },
};

/** 이 자료가 앱에 들어 있는지 (없으면 자료 카드를 안 보여요) */
export const hasPdf = (path: string) => path in PDF_FILES;

/** 쪽 그림 (없으면 빈 목록) */
export const pdfPages = (path: string) => PDF_FILES[path]?.pages ?? [];

/** 쪽 그림 한 장의 가로 : 세로 (A4 · 1400 × 1979) */
export const PAGE_RATIO = 1400 / 1979;

/** 회차 자료 PDF 내려받기 (프로토타입 .st-pdf) */
export async function downloadPdf(pdf: Pdf) {
  sfx('tap');
  const f = PDF_FILES[pdf.path];
  if (!f) return;
  try {
    const a = Asset.fromModule(f.file);
    await a.downloadAsync();
    await Linking.openURL(a.localUri ?? a.uri);
    showToast('자료를 내려받았어요');
  } catch {
    showToast('잠시 뒤 다시 눌러 주세요');
  }
}
