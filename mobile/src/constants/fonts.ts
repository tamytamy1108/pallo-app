import { GOOGLE_FONT_FILES } from './font-files';

/**
 * 앱을 켤 때 useFonts 로 불러오는 글꼴 파일 (프로토타입에서 쓰는 굵기만).
 * 구글 글꼴은 font-files.ts (iOS · 웹) · font-files.android.ts (안드로이드는 앱 빌드 안에 넣어서 출시 빌드엔 비어 있어요).
 */
export const FontAssets: Record<string, number> = {
  ...GOOGLE_FONT_FILES,
  // 중국어 인사말 '你好' 두 글자만 잘라 낸 Noto Sans SC 900 (2KB). 다른 한자는 없어요 — 중국어 글이 더 필요하면 전체 글꼴로 바꿔요
  NotoSansSC_900_nihao: require('@/assets/fonts/NotoSansSC-Black-nihao.ttf'),
};

/**
 * 앱에서는 굵기마다 글꼴 이름이 달라요 (fontWeight 대신 이 이름을 써요).
 * ⚠ 이 글꼴에 fontWeight · fontStyle 을 같이 주지 마세요 — 안드로이드 앱은 글꼴을 빌드에 넣어 두고 이름으로 찾는데,
 *   굵기(700 이상)를 주면 '이름_bold.ttf' 를 찾다가 없어서 기본 글꼴로 바뀌어요 (iOS · 웹 · 개발 앱에선 멀쩡해 보여서 늦게 알아요).
 *   새 글꼴 · 굵기는 font-files.ts · font-files.android.ts · app.json(expo-font) 세 곳에 더해요 (__tests__/font-lists 가 봐요).
 * display: 영문 · 숫자 제목 (Unbounded). Unbounded 에는 한글이 없어서 한글은 body 900 으로 그려요.
 */
export const Font = {
  display: 'Unbounded_800ExtraBold',
  displaySemi: 'Unbounded_600SemiBold',
  body500: 'NotoSansKR_500Medium',
  body600: 'NotoSansKR_600SemiBold',
  body700: 'NotoSansKR_700Bold',
  body800: 'NotoSansKR_800ExtraBold',
  body900: 'NotoSansKR_900Black',
  /** 홈 인사말 닉네임의 한글 (Unbounded 와 굵기를 맞춘 포스터 글꼴) */
  nameKo: 'BlackHanSans_400Regular',
  /** 일본어 레슨 글자 (가나 · 한자) — Noto Sans KR 에 가나가 없어서 같은 계열로. 보통 글자는 700, 굵은 자리(제목 · 카드)는 800 */
  ja700: 'NotoSansJP_700Bold',
  ja800: 'NotoSansJP_800ExtraBold',
  /** 홈 인사말 닉네임의 일본어 (가나 · 한자) */
  nameJa: 'DelaGothicOne_400Regular',
  /** 첫 화면 포스터 문구 (YOUR FIRST WORD, …) */
  poster: 'Anton_400Regular',
  /** 중국어 인사말 你好 (그 두 글자만 있어요) */
  zhHello: 'NotoSansSC_900_nihao',
} as const;
