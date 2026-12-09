/**
 * app.config.js 의 production 빌드 멈춤 (2026-12-03) — 스토어에 올릴 빌드(EAS production 프로필)에서 설정이 하나라도 빠지면
 * 빌드를 멈추고 빠진 것을 모두 알려요. 개발 · 미리보기 · 웹은 그대로. 실행: npm test
 */
import path from 'path';

import appConfigModule from '../../app.config.js';

type StyleItem = { $: { name: string; 'tools:targetApi'?: string }; _: string };
type Styles = { resources: { style?: { $: { name: string; parent?: string }; item: StyleItem[] }[] } };
type AppConfig = {
  (ctx: { config: Record<string, unknown> }): { plugins?: unknown[] };
  productionProblems: (env: Record<string, string | undefined>, files: { android: string | null; ios: string | null }) => string[];
  setNavigationBarLikeApp: (styles: Styles) => Styles;
};
const appConfig = appConfigModule as unknown as AppConfig;

const EXISTING = path.resolve(__dirname, '../../package.json');
const MISSING = path.resolve(__dirname, '../../no-such-file.json');

const READY = {
  EAS_BUILD_PROFILE: 'production',
  EXPO_PUBLIC_API_MOCK: '0',
  EXPO_PUBLIC_API_BASE_URL: 'https://api.example.com',
  EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY: 'kakao-key',
  GOOGLE_SERVICES_JSON: EXISTING,
  GOOGLE_SERVICE_INFO_PLIST: EXISTING,
  EXPO_PUBLIC_SENTRY_DSN: 'https://key@o1.ingest.sentry.io/2',
  SENTRY_AUTH_TOKEN: 'sntrys_token',
  SENTRY_ORG: 'pallo',
  SENTRY_PROJECT: 'pallo-app',
};
const KEYS = Object.keys(READY);

let saved: Record<string, string | undefined>;
beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

/** 환경을 통째로 바꿔요 — undefined 는 지워요 */
function setEnv(env: Record<string, string | undefined>) {
  for (const k of KEYS) {
    const v = env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

const load = () => appConfig({ config: { plugins: [] } });
const pluginNames = (c: { plugins?: unknown[] }) => (c.plugins ?? []).map((p) => (Array.isArray(p) ? p[0] : p));

describe('production 프로필이 아니면', () => {
  it('아무것도 없어도 그대로 읽혀요', () => {
    setEnv({ EAS_BUILD_PROFILE: 'preview', GOOGLE_SERVICES_JSON: MISSING, GOOGLE_SERVICE_INFO_PLIST: MISSING });
    expect(() => load()).not.toThrow();
    setEnv({ GOOGLE_SERVICES_JSON: MISSING, GOOGLE_SERVICE_INFO_PLIST: MISSING });
    expect(() => load()).not.toThrow();
  });
});

describe('production 프로필', () => {
  it('다 있으면 읽히고 카카오 · Firebase · Sentry 플러그인이 붙어요', () => {
    setEnv(READY);
    const names = pluginNames(load());
    expect(names).toContain('@react-native-kakao/core');
    expect(names).toContain('@react-native-firebase/app');
    expect(names).toContain('@sentry/react-native/expo');
  });

  it.each([
    ['EXPO_PUBLIC_API_MOCK', 'EXPO_PUBLIC_API_MOCK=0'],
    ['EXPO_PUBLIC_API_BASE_URL', 'EXPO_PUBLIC_API_BASE_URL'],
    ['EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY', 'EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY'],
    ['EXPO_PUBLIC_SENTRY_DSN', 'EXPO_PUBLIC_SENTRY_DSN'],
    ['SENTRY_AUTH_TOKEN', 'SENTRY_AUTH_TOKEN'],
    ['SENTRY_ORG', 'SENTRY_ORG'],
    ['SENTRY_PROJECT', 'SENTRY_PROJECT'],
  ])('%s 가 없으면 멈추고 그 이름을 알려요', (key, said) => {
    setEnv({ ...READY, [key]: undefined });
    expect(() => load()).toThrow(said);
  });

  it.each([
    ['GOOGLE_SERVICES_JSON', 'google-services.json'],
    ['GOOGLE_SERVICE_INFO_PLIST', 'GoogleService-Info.plist'],
  ])('%s 파일이 없으면 멈추고 그 파일을 알려요', (key, said) => {
    setEnv({ ...READY, [key]: MISSING });
    expect(() => load()).toThrow(said);
  });

  it('여럿 빠지면 한 번에 모두 알려요', () => {
    setEnv({ EAS_BUILD_PROFILE: 'production', GOOGLE_SERVICES_JSON: MISSING, GOOGLE_SERVICE_INFO_PLIST: MISSING });
    expect(() => load()).toThrow('[production 빌드 멈춤]');
    expect(appConfig.productionProblems({}, { android: null, ios: null })).toHaveLength(7);
  });
});

/** 소스맵 올리기(Sentry 플러그인)는 토큰 · 조직 · 프로젝트가 다 있을 때만 — 하나라도 없으면 플러그인 없이 빌드돼요(올리다 멈추지 않게) */
describe('Sentry 플러그인', () => {
  it('토큰 · 조직 · 프로젝트가 다 있으면 붙고, 토큰은 플러그인 설정에 적지 않아요', () => {
    setEnv({ ...READY, EAS_BUILD_PROFILE: 'preview' });
    const entry = (load().plugins ?? []).find((p) => Array.isArray(p) && p[0] === '@sentry/react-native/expo') as [string, Record<string, unknown>];
    expect(entry[1]).toEqual({ organization: 'pallo', project: 'pallo-app', url: 'https://sentry.io/' });
  });

  it.each(['SENTRY_AUTH_TOKEN', 'SENTRY_ORG', 'SENTRY_PROJECT'])('%s 가 없으면 안 붙어요 (production 이 아니면 그대로 빌드)', (key) => {
    setEnv({ ...READY, EAS_BUILD_PROFILE: 'preview', [key]: undefined });
    expect(pluginNames(load())).not.toContain('@sentry/react-native/expo');
  });
});

describe('productionProblems', () => {
  const files = { android: EXISTING, ios: EXISTING };

  it.each(['http://api.example.com', '', 'https://', 'api.example.com'])('서버 주소 %p 는 안 돼요', (url) => {
    expect(appConfig.productionProblems({ ...READY, EXPO_PUBLIC_API_BASE_URL: url }, files)).toEqual([
      'EXPO_PUBLIC_API_BASE_URL 이 https:// 서버 주소가 아니에요',
    ]);
  });

  it.each(['1', undefined, 'false'])('EXPO_PUBLIC_API_MOCK=%p 면 안 돼요 (0 만 실서버)', (mock) => {
    expect(appConfig.productionProblems({ ...READY, EXPO_PUBLIC_API_MOCK: mock }, files)).toEqual([
      'EXPO_PUBLIC_API_MOCK=0 이 아니에요 (가짜 데이터로 떠요)',
    ]);
  });

  it('다 맞으면 문제가 없어요', () => {
    expect(appConfig.productionProblems(READY, files)).toEqual([]);
  });
});

/**
 * 안드로이드 세 버튼 내비게이션 바 뒤 반투명 흰 막(대비 막)을 끄고 버튼을 어둡게 — 앱 바탕(크림)이 바 뒤까지 한 몸으로 이어지게 (2026-12-08 APK).
 * 막이 켜져 있으면 아래에 다른 색 띠가 생긴 것처럼 보였어요. 시트(Modal) 창도 이 테마를 물려받아요.
 */
describe('안드로이드 내비게이션 바 테마', () => {
  it('앱 테마에 대비 막 끄기 · 어두운 버튼을 넣어요', () => {
    const styles = appConfig.setNavigationBarLikeApp({ resources: { style: [{ $: { name: 'AppTheme', parent: 'Theme.AppCompat.Light.NoActionBar' }, item: [] }] } });
    const items = styles.resources.style?.find((x) => x.$.name === 'AppTheme')?.item ?? [];
    const value = (name: string) => items.find((i) => i.$.name === name);
    expect(value('android:enforceNavigationBarContrast')).toMatchObject({ _: 'false', $: { 'tools:targetApi': '29' } });
    expect(value('android:windowLightNavigationBar')).toMatchObject({ _: 'true', $: { 'tools:targetApi': '27' } });
  });
});
