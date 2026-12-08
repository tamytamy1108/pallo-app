/**
 * 구글 글꼴 파일 (iOS · 웹) — 앱을 켤 때 useFonts 로 불러와요. 안드로이드는 font-files.android.ts.
 * 굵기마다 따로 불러와요 — 묶음('@expo-google-fonts/noto-sans-kr')에서 꺼내면 그 묶음의 모든 굵기 파일이 앱에 들어가요
 * (한국어 · 일본어 9굵기씩 · 안 쓰는 글꼴만 약 67MB · 2026-12-08). 굵기를 더 쓰려면 여기 · font-files.android.ts · app.json(expo-font) 세 곳에 더해요.
 */
import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import { BlackHanSans_400Regular } from '@expo-google-fonts/black-han-sans/400Regular';
import { DelaGothicOne_400Regular } from '@expo-google-fonts/dela-gothic-one/400Regular';
import { NotoSansJP_700Bold } from '@expo-google-fonts/noto-sans-jp/700Bold';
import { NotoSansJP_800ExtraBold } from '@expo-google-fonts/noto-sans-jp/800ExtraBold';
import { NotoSansKR_500Medium } from '@expo-google-fonts/noto-sans-kr/500Medium';
import { NotoSansKR_600SemiBold } from '@expo-google-fonts/noto-sans-kr/600SemiBold';
import { NotoSansKR_700Bold } from '@expo-google-fonts/noto-sans-kr/700Bold';
import { NotoSansKR_800ExtraBold } from '@expo-google-fonts/noto-sans-kr/800ExtraBold';
import { NotoSansKR_900Black } from '@expo-google-fonts/noto-sans-kr/900Black';
import { Unbounded_600SemiBold } from '@expo-google-fonts/unbounded/600SemiBold';
import { Unbounded_800ExtraBold } from '@expo-google-fonts/unbounded/800ExtraBold';

export const GOOGLE_FONT_FILES: Record<string, number> = {
  NotoSansKR_500Medium,
  NotoSansKR_600SemiBold,
  NotoSansKR_700Bold,
  NotoSansKR_800ExtraBold,
  NotoSansKR_900Black,
  Unbounded_600SemiBold,
  Unbounded_800ExtraBold,
  BlackHanSans_400Regular,
  DelaGothicOne_400Regular,
  NotoSansJP_700Bold,
  NotoSansJP_800ExtraBold,
  Anton_400Regular,
};
