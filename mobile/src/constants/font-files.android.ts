/**
 * 안드로이드: 구글 글꼴은 앱 빌드 안에 넣어요 (app.json 의 expo-font · android/app/src/main/assets/fonts).
 * 그러면 앱을 켤 때 글꼴 파일(약 45MB)을 꺼내 읽지 않고 바로 써요 — 글꼴 이름이 파일 이름과 같아서 React Native 가 바로 찾아요.
 * 출시 빌드에는 여기서 파일을 다시 넣지 않아요 (넣으면 같은 글꼴이 앱에 두 번 들어가요 · 약 45MB).
 * 개발 빌드(__DEV__)만 예전처럼 불러와요 — 글꼴을 넣기 전에 만든 개발 앱에서도 글꼴이 보이게 (이미 들어 있으면 useFonts 가 건너뛰어요).
 * 굵기를 더 쓰려면 font-files.ts · 여기 · app.json(expo-font) 세 곳에 더해요.
 */
export const GOOGLE_FONT_FILES: Record<string, number> = __DEV__
  ? {
      NotoSansKR_500Medium: require('@expo-google-fonts/noto-sans-kr/500Medium/NotoSansKR_500Medium.ttf'),
      NotoSansKR_600SemiBold: require('@expo-google-fonts/noto-sans-kr/600SemiBold/NotoSansKR_600SemiBold.ttf'),
      NotoSansKR_700Bold: require('@expo-google-fonts/noto-sans-kr/700Bold/NotoSansKR_700Bold.ttf'),
      NotoSansKR_800ExtraBold: require('@expo-google-fonts/noto-sans-kr/800ExtraBold/NotoSansKR_800ExtraBold.ttf'),
      NotoSansKR_900Black: require('@expo-google-fonts/noto-sans-kr/900Black/NotoSansKR_900Black.ttf'),
      Unbounded_600SemiBold: require('@expo-google-fonts/unbounded/600SemiBold/Unbounded_600SemiBold.ttf'),
      Unbounded_800ExtraBold: require('@expo-google-fonts/unbounded/800ExtraBold/Unbounded_800ExtraBold.ttf'),
      BlackHanSans_400Regular: require('@expo-google-fonts/black-han-sans/400Regular/BlackHanSans_400Regular.ttf'),
      DelaGothicOne_400Regular: require('@expo-google-fonts/dela-gothic-one/400Regular/DelaGothicOne_400Regular.ttf'),
      NotoSansJP_700Bold: require('@expo-google-fonts/noto-sans-jp/700Bold/NotoSansJP_700Bold.ttf'),
      NotoSansJP_800ExtraBold: require('@expo-google-fonts/noto-sans-jp/800ExtraBold/NotoSansJP_800ExtraBold.ttf'),
      Anton_400Regular: require('@expo-google-fonts/anton/400Regular/Anton_400Regular.ttf'),
    }
  : {};
