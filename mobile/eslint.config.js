// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // 화면 이동은 @/lib/router 로 — expo-router 의 전역 router 는 안드로이드가 뿌리를 다시 만들면 빈 채로 남아
    // 다음 버튼 누르기에서 앱이 꺼졌어요 (Sentry 2026-12-10). 훅(useRouter · useLocalSearchParams …)은 그대로 써도 돼요.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/router.ts', 'src/**/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo-router',
              importNames: ['router'],
              message: "router 는 '@/lib/router' 에서 불러와요 (전역 router 가 비어 앱이 꺼지는 오류 — use-lib-router).",
            },
          ],
        },
      ],
    },
  },
]);
