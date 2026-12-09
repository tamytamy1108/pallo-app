/**
 * 회차 자료 PDF — 내려받을 파일 + 앱 안에서 바로 보는 쪽 그림 (자료 보기).
 * 쪽 그림은 PDF 를 쪽마다 JPG 로 그려 둔 것 (가로 1400px) — 따로 PDF 뷰어 없이 아이폰 · 안드로이드 · 웹에서 똑같이 보여요.
 * 새 자료: assets/images/library 에 PDF 를, pages/ 에 '<이름>-<쪽>.jpg' 를 넣고 여기 한 줄 (사용자 요청 2026-12-03).
 */
import { Asset } from 'expo-asset';
import { Directory, File } from 'expo-file-system';
import { Linking, Platform, Share } from 'react-native';

import { showToast } from '@/components/ui/toast';
import type { Pdf } from '@/data/library';
import { sfx } from '@/lib/feedback';
import { createStore } from '@/lib/store';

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

/** 지금 내려받는 중인지 — 두 번째 누름은 무시해요 (처음부터 다시 받지 않게) · 버튼은 usePdfDownloading 으로 '내려받는 중…' */
const downloading = createStore(false);
/** 자료 버튼이 '내려받는 중…'을 보일 때 */
export const usePdfDownloading = () => downloading.useStore();

/** 폴더 고르기 · 공유 창을 그냥 닫은 것 (알리지 않아요) */
const isCancel = (e: unknown) => /cancel/i.test(e instanceof Error ? `${e.message} ${(e as { code?: string }).code ?? ''}` : String(e));

/**
 * 회차 자료 PDF 내려받기 (프로토타입 .st-pdf).
 * 앱 안 파일(file://)은 Linking 으로 다른 앱에 못 넘겨요 — 안드로이드는 오류, 아이폰은 열지 못해 늘 '잠시 뒤 다시'가 떴어요 (2026-12-09 전체 점검).
 * - 안드로이드: 저장할 폴더를 고르면 그 폴더에 PDF 를 써요 (다운로드 폴더 등)
 * - 아이폰: 공유 창 → '파일에 저장' · 다른 앱으로 열기
 * - 웹: 새 탭으로 열어요 (예전 그대로)
 */
export async function downloadPdf(pdf: Pdf) {
  if (downloading.get()) return;
  sfx('tap');
  const f = PDF_FILES[pdf.path];
  if (!f) return;
  downloading.set(true);
  try {
    const a = Asset.fromModule(f.file);
    await a.downloadAsync();
    const local = a.localUri ?? a.uri;
    if (Platform.OS === 'ios') {
      await Share.share({ url: local });
      return;
    }
    if (Platform.OS === 'android') {
      const dir = await Directory.pickDirectoryAsync();
      const name = pdf.path.split('/').pop() || 'pallo.pdf';
      const out = dir.createFile(name, 'application/pdf');
      await out.write(await new File(local).bytes());
      showToast('자료를 내려받았어요');
      return;
    }
    await Linking.openURL(local);
    showToast('자료를 내려받았어요');
  } catch (e) {
    if (isCancel(e)) return;
    showToast('잠시 뒤 다시 눌러 주세요');
  } finally {
    downloading.set(false);
  }
}
