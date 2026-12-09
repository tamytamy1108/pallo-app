/**
 * 크래시 수집 켜기 (lib/sentry) — DSN 이 있을 때만, 개인정보 · 성능 추적은 끈 채로.
 * EXPO_PUBLIC_ 값은 모듈을 읽을 때 정해져서, 케이스마다 모듈을 새로 읽어요.
 */
const mockInit = jest.fn();
jest.mock('@sentry/react-native', () => ({ init: (...a: unknown[]) => mockInit(...a) }));
jest.mock('@/api/config', () => ({ apiConfig: { env: 'prod', useMock: false } }));

const ORIGINAL = process.env.EXPO_PUBLIC_SENTRY_DSN;
const load = (dsn: string | undefined) => {
  if (dsn === undefined) delete process.env.EXPO_PUBLIC_SENTRY_DSN;
  else process.env.EXPO_PUBLIC_SENTRY_DSN = dsn;
  let mod!: typeof import('../sentry');
  jest.isolateModules(() => {
    mod = jest.requireActual<typeof import('../sentry')>('../sentry');
  });
  return mod;
};

beforeEach(() => mockInit.mockReset());
afterAll(() => {
  if (ORIGINAL === undefined) delete process.env.EXPO_PUBLIC_SENTRY_DSN;
  else process.env.EXPO_PUBLIC_SENTRY_DSN = ORIGINAL;
});

describe('크래시 수집 켜기', () => {
  it.each([undefined, ''])('DSN 이 %p 면 꺼져 있고 init 하지 않아요', (dsn) => {
    const m = load(dsn);
    expect(m.sentryEnabled).toBe(false);
    m.initSentry();
    expect(mockInit).not.toHaveBeenCalled();
  });

  it('DSN 이 있으면 켜고, 개인정보 · 성능 추적은 끈 채로 init 해요', () => {
    const m = load('https://key@o1.ingest.sentry.io/2');
    expect(m.sentryEnabled).toBe(true);
    m.initSentry();
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://key@o1.ingest.sentry.io/2',
        sendDefaultPii: false,
        tracesSampleRate: 0,
        initialScope: { tags: { mock: '0' } },
      }),
    );
  });

  it('environment: 개발 빌드면 development, 아니면 붙은 서버', () => {
    const m = load(undefined);
    expect(m.sentryEnvironment(true, 'prod')).toBe('development');
    expect(m.sentryEnvironment(false, 'prod')).toBe('prod');
    expect(m.sentryEnvironment(false, 'dev')).toBe('dev');
  });
});
