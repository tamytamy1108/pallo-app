const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidStyles, withAppBuildGradle } = require('expo/config-plugins');

/**
 * app.json 을 그대로 쓰고, 키 · 파일이 있을 때만 네이티브 설정 플러그인을 붙여요. 없으면 플러그인이 빌드를 멈추게 해서,
 * 키 없이도 웹 미리보기 · mock 개발은 그대로 되게 했어요. 바꾼 뒤엔 개발 빌드를 다시 만들어야 해요.
 *
 * - 카카오: .env.local 의 EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY 가 있을 때 @react-native-kakao/core
 *   (카카오톡 앱으로 갔다 돌아오는 URL scheme 등).
 * - Firebase(앱 푸시 · FCM): google-services.json(Android) · GoogleService-Info.plist(iOS) 가 있을 때
 *   @react-native-firebase/app. 파일은 Firebase 콘솔에서 kr.co.pallo 앱으로 받아 이 폴더에 두거나,
 *   EAS 빌드에선 파일 환경변수(GOOGLE_SERVICES_JSON · GOOGLE_SERVICE_INFO_PLIST)로 경로를 넘겨요. 저장소엔 올리지 않아요.
 * - Sentry(크래시 수집): SENTRY_AUTH_TOKEN · SENTRY_ORG · SENTRY_PROJECT 가 다 있을 때 @sentry/react-native/expo
 *   (릴리스 빌드가 소스맵 · 네이티브 디버그 파일을 Sentry 에 올려요 — 없으면 크래시는 모여도 스택이 압축된 코드 줄로 보여요).
 *   크래시를 보내는 건 이 플러그인과 상관없이 EXPO_PUBLIC_SENTRY_DSN 이 정해요 (src/lib/sentry).
 */
const resolveFile = (envName, fallback) => {
  const p = process.env[envName] ?? path.resolve(process.cwd(), fallback);
  return fs.existsSync(p) ? p : null;
};

/**
 * expo-build-properties 는 한 항목에 모아요 — 두 번 넣으면 뒤 항목이 앞 항목의 값(예: android.extraMavenRepos)을 지워요.
 * 플랫폼별(android · ios) 객체 안의 키를 합치고, extraMavenRepos 는 이어 붙여요.
 */
const addBuildProperties = (config, props) => {
  const plugins = config.plugins ?? [];
  const index = plugins.findIndex((p) => (Array.isArray(p) ? p[0] : p) === 'expo-build-properties');
  const prev = index >= 0 && Array.isArray(plugins[index]) ? plugins[index][1] ?? {} : {};
  const merged = { ...prev };
  for (const platform of Object.keys(props)) {
    const next = { ...prev[platform], ...props[platform] };
    if (prev[platform]?.extraMavenRepos && props[platform]?.extraMavenRepos) {
      next.extraMavenRepos = [...prev[platform].extraMavenRepos, ...props[platform].extraMavenRepos];
    }
    merged[platform] = next;
  }
  const entry = ['expo-build-properties', merged];
  return {
    ...config,
    plugins: index >= 0 ? plugins.map((p, i) => (i === index ? entry : p)) : [...plugins, entry],
  };
};

/**
 * 릴리스 빌드(R8 코드 압축)에서 Expo 네이티브 뷰의 (Context, AppContext) 생성자를 지켜요.
 * Expo 는 이 생성자를 리플렉션으로 찾아 뷰를 만드는데, expo-modules-core 의 보존 규칙은 ExpoView 를 상속한 뷰만 지켜 줘요.
 * expo-gl 의 GLView 처럼 TextureView 를 바로 상속한 뷰는 생성자가 지워져서, 그 뷰가 화면에 뜨는 순간 앱이 꺼져요
 * ("Didn't find a correct constructor", 2026-12-08 preview APK 홈 지도 · 탭바). 개발 빌드 · 웹은 압축을 안 해서 안 드러나요.
 *
 * expo-gl 은 보존 규칙 파일이 아예 없어요. 네이티브(C++)가 GLContext.flush() 를 이름으로 찾아 부르는데(JNI GetMethodID),
 * R8 이 이름을 바꾸면 "JNI DETECTED ERROR: mid == null" 로 앱이 꺼져요(생성자를 지킨 뒤 같은 날 두 번째 크래시).
 * 하나씩 막으면 다음 곳에서 또 터지니 expo-gl 패키지는 통째로 지켜요.
 */
const EXPO_VIEW_KEEP_RULES = [
  '-keepclassmembers class * extends android.view.View {',
  '  public <init>(android.content.Context, expo.modules.kotlin.AppContext);',
  '}',
  '-keep class expo.modules.gl.** { *; }',
].join('\n');

const withExpoViewKeepRules = (config) => addBuildProperties(config, { android: { extraProguardRules: EXPO_VIEW_KEEP_RULES } });

const withKakao = (config) => {
  // 카카오 안드로이드 SDK(com.kakao.sdk:v2-*)는 Maven Central 에 없고 카카오 저장소에만 있어요. 플러그인이 안 붙여 줘서 여기서 붙여요.
  // 키가 없어도 붙여요 — @react-native-kakao/* 는 키와 상관없이 autolinking 으로 늘 빌드에 들어가서,
  // 저장소가 없으면 Gradle 이 SDK 를 못 찾고 멈춰요 (2026-12-08 EAS preview 빌드 실패).
  const withRepo = addBuildProperties(config, {
    android: { extraMavenRepos: ['https://devrepo.kakao.com/nexus/content/groups/public/'] },
  });
  const nativeAppKey = process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY;
  if (!nativeAppKey) return withRepo;
  return {
    ...withRepo,
    plugins: [
      ...(withRepo.plugins ?? []),
      ['@react-native-kakao/core', { nativeAppKey, android: { authCodeHandlerActivity: true }, ios: { handleKakaoOpenUrl: true } }],
    ],
  };
};

const withSentry = (config) => {
  const organization = process.env.SENTRY_ORG;
  const project = process.env.SENTRY_PROJECT;
  if (!process.env.SENTRY_AUTH_TOKEN || !organization || !project) return config;
  // 토큰은 플러그인 설정에 적지 않아요 — 빌드가 환경변수 SENTRY_AUTH_TOKEN 을 직접 읽어요
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['@sentry/react-native/expo', { organization, project, url: process.env.SENTRY_URL || 'https://sentry.io/' }]],
  };
};

const withFirebase = (config) => {
  const androidFile = resolveFile('GOOGLE_SERVICES_JSON', 'google-services.json');
  const iosFile = resolveFile('GOOGLE_SERVICE_INFO_PLIST', 'GoogleService-Info.plist');
  if (!androidFile && !iosFile) return config;
  if (!androidFile || !iosFile) {
    // 한쪽만 있으면 다른 플랫폼 prebuild 가 깨져요 — 조용히 넘어가지 않고 알려요.
    console.warn('[firebase] google-services.json · GoogleService-Info.plist 중 하나만 있어요. 둘 다 둬야 푸시가 켜져요.');
    return config;
  }
  const withFiles = {
    ...config,
    ios: {
      ...config.ios,
      googleServicesFile: iosFile,
      // SDK 51 부터 자동으로 안 붙어요 — 원격 알림 수신 권한 · 백그라운드 수신.
      entitlements: { ...config.ios?.entitlements, 'aps-environment': 'production' },
      infoPlist: {
        ...config.ios?.infoPlist,
        UIBackgroundModes: [...new Set([...(config.ios?.infoPlist?.UIBackgroundModes ?? []), 'remote-notification'])],
      },
    },
    android: { ...config.android, googleServicesFile: androidFile },
    // 앱 코드(src/lib/push.ts)가 이 값을 보고 Firebase 를 불러요 — 네이티브 모듈이 없는 빌드에서 부르면 앱이 죽어요.
    extra: { ...config.extra, push: { enabled: true } },
    plugins: [
      ...(config.plugins ?? []),
      '@react-native-firebase/app',
      '@react-native-firebase/messaging',
    ],
  };
  // RN Firebase 는 iOS 에서 dynamic framework 만 지원해요(static 이면 pod install 이 깨짐).
  return addBuildProperties(withFiles, { ios: { useFrameworks: 'dynamic' } });
};

/**
 * 스토어에 올릴 빌드(EAS production 프로필)는 설정이 하나라도 빠지면 멈춰요 (2026-12-03).
 * 빠져도 빌드는 되는데 앱이 조용히 망가지는 것들 — 가짜 데이터(mock)로 뜨는 앱 · 빈 서버 주소 · 카카오 로그인 없는 앱 · 푸시 없는 앱 · 크래시를 못 모으는 앱.
 * 값은 EAS 'production' 환경변수에 넣어요 (파일은 파일 변수). 개발 · 미리보기 · 웹은 그대로예요.
 */
const productionProblems = (env, files) => {
  const problems = [];
  if (env.EXPO_PUBLIC_API_MOCK !== '0') problems.push('EXPO_PUBLIC_API_MOCK=0 이 아니에요 (가짜 데이터로 떠요)');
  if (!/^https:\/\/[^/\s]+/.test(env.EXPO_PUBLIC_API_BASE_URL ?? '')) problems.push('EXPO_PUBLIC_API_BASE_URL 이 https:// 서버 주소가 아니에요');
  if (!env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY) problems.push('EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY 가 없어요 (카카오 로그인이 안 돼요)');
  if (!files.android) problems.push('google-services.json 이 없어요 (파일 변수 GOOGLE_SERVICES_JSON)');
  if (!files.ios) problems.push('GoogleService-Info.plist 가 없어요 (파일 변수 GOOGLE_SERVICE_INFO_PLIST)');
  if (!env.EXPO_PUBLIC_SENTRY_DSN) problems.push('EXPO_PUBLIC_SENTRY_DSN 이 없어요 (스토어 앱의 크래시를 못 모아요)');
  if (!env.SENTRY_AUTH_TOKEN || !env.SENTRY_ORG || !env.SENTRY_PROJECT) problems.push('SENTRY_AUTH_TOKEN · SENTRY_ORG · SENTRY_PROJECT 가 다 있어야 해요 (크래시 스택을 원래 코드로 못 봐요)');
  return problems;
};

const assertProductionReady = (env = process.env) => {
  if (env.EAS_BUILD_PROFILE !== 'production') return;
  const problems = productionProblems(env, {
    android: resolveFile('GOOGLE_SERVICES_JSON', 'google-services.json'),
    ios: resolveFile('GOOGLE_SERVICE_INFO_PLIST', 'GoogleService-Info.plist'),
  });
  if (problems.length) {
    throw new Error(`[production 빌드 멈춤] EAS production 환경 설정을 확인해 주세요:\n- ${problems.join('\n- ')}`);
  }
};

/**
 * 안드로이드 앱 빌드에 넣은 글꼴(app.json expo-font → assets/fonts)을 압축하지 않고 넣어요 (2026-12-08).
 * 압축해 넣으면 글꼴을 처음 쓸 때마다 파일 전체(한국어 · 일본어 굵기 하나에 약 6MB)를 메모리에 풀어서,
 * 화면에 쓰는 굵기만큼(약 30~45MB) 메모리를 더 써요. 압축하지 않으면 안드로이드가 파일을 그대로 붙여 읽어요.
 * 대신 폰에 설치된 앱이 약 23MB 커져요 (글꼴 12개 · 압축 24MB → 그대로 47MB). 그래도 안 쓰는 굵기를 빼기 전(31개 압축 약 56MB)보다는 작아요.
 * build.gradle 이 Groovy 일 때만 넣어요 (Kotlin 판이면 문법이 달라서 · 그땐 알려만 줘요).
 */
const withUncompressedFonts = (config) =>
  withAppBuildGradle(config, (c) => {
    const src = c.modResults.contents;
    if (src.includes("noCompress 'ttf'")) return c;
    const anchor = /androidResources\s*\{[ \t]*\r?\n/;
    if (c.modResults.language !== 'groovy' || !anchor.test(src)) {
      console.warn('[fonts] android/app/build.gradle 이 Groovy 가 아니거나 androidResources 칸이 없어서 글꼴 압축 끄기를 못 넣었어요 — 글꼴이 압축돼 들어가요');
      return c;
    }
    c.modResults.contents = src.replace(anchor, (m) => `${m}        noCompress 'ttf'\n`);
    return c;
  });

/**
 * 안드로이드 아래 내비게이션 바(◁ ○ ▢ 세 버튼)를 앱 화면과 한 몸으로 (2026-12-08 APK 폰 테스트).
 * 앱은 화면 끝까지 그려서(edge-to-edge) 내비게이션 바 뒤에도 앱 바탕(크림)이 깔리는데, 안드로이드가 세 버튼 바 뒤에
 * 반투명 흰 막(대비 막 · enforceNavigationBarContrast 기본 켜짐)을 덮어서 아래에 다른 색 띠가 생긴 것처럼 보였어요.
 * → 막을 끄고(투명) 버튼은 어둡게(windowLightNavigationBar · 앱 바탕이 늘 밝은 크림이라). 시트(Modal) 창도 앱 테마를 물려받아 같아요.
 * 테마 값이라 새 앱 빌드(APK)부터 반영돼요 (앱 업데이트(OTA)로는 안 바뀌어요).
 */
const setNavigationBarLikeApp = (styles) => {
  const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
  const withoutScrim = assignStylesValue(styles, { add: true, parent: getAppThemeGroup(), name: 'android:enforceNavigationBarContrast', value: 'false', targetApi: '29' });
  return assignStylesValue(withoutScrim, { add: true, parent: getAppThemeGroup(), name: 'android:windowLightNavigationBar', value: 'true', targetApi: '27' });
};
const withNavigationBarLikeApp = (config) =>
  withAndroidStyles(config, (c) => {
    c.modResults = setNavigationBarLikeApp(c.modResults);
    return c;
  });

module.exports = ({ config }) => {
  assertProductionReady();
  return withNavigationBarLikeApp(withUncompressedFonts(withSentry(withFirebase(withKakao(withExpoViewKeepRules(config))))));
};
module.exports.productionProblems = productionProblems;
module.exports.setNavigationBarLikeApp = setNavigationBarLikeApp;
