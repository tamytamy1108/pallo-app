/**
 * pallo-app http — 공용 createHttpClient 에 이 앱의 주소 · 토큰 저장 · 갱신 · 시간 초과를 꽂은 결과를 확인해요.
 * 클라이언트는 갱신 상태(한 번 시도했는지 등)를 들고 있어서 테스트마다 모듈을 새로 불러요.
 */
import type { HttpClient } from '@academy/api-client';

import type * as Errors from '../errors';
import type * as Token from '../token';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.test', useMock: false, mockDelayMs: 0, timeoutMs: 50 },
}));

const realFetch = globalThis.fetch;
const fetchMock = jest.fn();

function reply(status: number, body?: unknown) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, text: async () => text } as unknown as Response;
}

let http: HttpClient;
let tokenStorage: typeof Token.tokenStorage;
let errors: typeof Errors;

const urlOf = (i: number) => fetchMock.mock.calls[i][0] as string;
const authOf = (i: number) => (fetchMock.mock.calls[i][1].headers as Headers).get('Authorization');
const refreshCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/refresh'));

beforeEach(() => {
  jest.resetModules();
  fetchMock.mockReset();
  // 새 레지스트리에서 불러와요 (../config mock 은 그대로 적용돼요)
  ({ http } = jest.requireActual<typeof import('../client')>('../client'));
  ({ tokenStorage } = jest.requireActual<typeof Token>('../token'));
  errors = jest.requireActual<typeof Errors>('../errors');
  // 모듈을 불러오면 Expo 가 전역 fetch 를 다시 깔아요 → 불러온 뒤에 바꿔 끼워요
  globalThis.fetch = fetchMock;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('주소 · 토큰', () => {
  it('오리진 + /app/api/v2 + 경로, 빈 쿼리 값은 빼요 · 토큰을 붙여요', async () => {
    tokenStorage.set({ accessToken: 'tok', refreshToken: 'r1' });
    fetchMock.mockResolvedValue(reply(200, { name: 'Tammy' }));
    await expect(http.get('/notices', { query: { limit: 3, cursor: null } })).resolves.toEqual({ name: 'Tammy' });
    expect(urlOf(0)).toBe('https://api.test/app/api/v2/notices?limit=3');
    expect(authOf(0)).toBe('Bearer tok');
  });
});

describe('오류 모양 (백엔드 { error, message })', () => {
  beforeEach(() => tokenStorage.set({ accessToken: 'tok', refreshToken: 'r1' }));

  it('error 가 code, message 는 그대로', async () => {
    fetchMock.mockResolvedValue(reply(409, { error: 'already_checked_in', message: '이미 출석했어요' }));
    await expect(http.post('/sessions/s1/attendance')).rejects.toMatchObject({ code: 'already_checked_in', message: '이미 출석했어요', status: 409 });
  });

  it('404 는 코드가 달라도(entity_not_found · not_found) isNotFound', async () => {
    for (const error of ['entity_not_found', 'not_found']) {
      fetchMock.mockResolvedValue(reply(404, { error, message: '찾을 수 없습니다' }));
      const e = await http.get('/x').catch((x: unknown) => x);
      expect(e).toMatchObject({ code: error, status: 404 });
      expect(errors.isNotFound(e)).toBe(true);
    }
  });

  it('403 은 갱신하지 않고 그대로', async () => {
    fetchMock.mockResolvedValue(reply(403, { error: 'forbidden', message: '권한이 없습니다' }));
    await expect(http.get('/me')).rejects.toMatchObject({ code: 'forbidden', status: 403 });
    expect(refreshCalls()).toHaveLength(0);
    expect(tokenStorage.get()?.accessToken).toBe('tok');
  });

  it('인터넷이 끊기면 공용 기본 문구의 ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    const e = await http.get('/me').catch((x: unknown) => x);
    expect(errors.isApiError(e)).toBe(true);
    expect(e).toMatchObject({ status: 500, message: errors.UNKNOWN_ERROR_MESSAGE });
  });

  it('timeoutMs 가 지나면 끊어요', async () => {
    fetchMock.mockImplementation((_url: string, init: RequestInit) => new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))));
    await expect(http.get('/slow')).rejects.toMatchObject({ status: 500 });
  });

  it('사진 올리기(FormData)는 timeoutMs 로 끊지 않고 더 기다려요 — 폰 업로드가 15초를 넘겨 글쓰기 올리기가 실패했어요', async () => {
    let aborted = false;
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((resolve) => {
          init.signal?.addEventListener('abort', () => (aborted = true));
          setTimeout(() => resolve(reply(200, { path: 'p/1.jpg' })), 120);
        }),
    );
    const form = new FormData();
    form.append('file', 'x');
    await expect(http.post('/uploads/images/community-post-image', form)).resolves.toEqual({ path: 'p/1.jpg' });
    expect(aborted).toBe(false);
  });

  it('꾸미기 저장(POST /me/avatar)은 서버가 그림을 만드는 동안 timeoutMs 로 끊지 않아요 — 저장하기가 안 되던 것', async () => {
    let aborted = false;
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((resolve) => {
          init.signal?.addEventListener('abort', () => (aborted = true));
          setTimeout(() => resolve(reply(200, { ok: true })), 120);
        }),
    );
    await expect(http.post('/me/avatar', { look: {} })).resolves.toEqual({ ok: true });
    expect(aborted).toBe(false);
  });
});

describe('401 → 토큰 갱신', () => {
  it('갱신하고 원 요청을 새 토큰으로 한 번 다시 보내요', async () => {
    tokenStorage.set({ accessToken: 'old', refreshToken: 'r1' });
    fetchMock
      .mockResolvedValueOnce(reply(401, { error: 'invalid_token', message: '만료' }))
      .mockResolvedValueOnce(reply(200, { accessToken: 'new', refreshToken: 'r2' }))
      .mockResolvedValueOnce(reply(200, { ok: true }));
    await expect(http.get('/me')).resolves.toEqual({ ok: true });
    expect(urlOf(1)).toBe('https://api.test/app/api/v2/auth/refresh');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ refreshToken: 'r1' });
    expect(authOf(2)).toBe('Bearer new');
    expect(tokenStorage.get()).toEqual({ accessToken: 'new', refreshToken: 'r2' });
  });

  it('동시에 여러 요청이 401 이어도 갱신은 한 번', async () => {
    tokenStorage.set({ accessToken: 'old', refreshToken: 'r1' });
    let refreshed = false;
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        await new Promise((r) => setTimeout(r, 5));
        refreshed = true;
        return reply(200, { accessToken: 'new', refreshToken: 'r2' });
      }
      const auth = (init.headers as Headers).get('Authorization');
      return refreshed && auth === 'Bearer new' ? reply(200, { url }) : reply(401, { error: 'invalid_token', message: '만료' });
    });
    await Promise.all(['/a', '/b', '/c'].map((p) => http.get(p)));
    expect(refreshCalls()).toHaveLength(1);
  });

  it('갱신도 실패하면 토큰을 지우고 401 을 그대로 던져요', async () => {
    tokenStorage.set({ accessToken: 'old', refreshToken: 'r1' });
    fetchMock
      .mockResolvedValueOnce(reply(401, { error: 'invalid_token', message: '만료' }))
      .mockResolvedValueOnce(reply(401, { error: 'invalid_token', message: '만료' }));
    await expect(http.get('/me')).rejects.toMatchObject({ code: 'invalid_token', status: 401 });
    expect(tokenStorage.get()).toBeNull();
  });

  it('refresh 토큰이 없으면 갱신 요청을 보내지 않아요', async () => {
    fetchMock.mockResolvedValue(reply(401, { error: 'unauthorized', message: '로그인이 필요합니다' }));
    await expect(http.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(refreshCalls()).toHaveLength(0);
  });

  it('기기에서 나가기: 서버 로그아웃은 부르지 않고 기기 토큰만 지워요', async () => {
    const { logout } = jest.requireActual<typeof import('../auth')>('../auth');
    tokenStorage.set({ accessToken: 'a', refreshToken: 'r' });
    await expect(logout()).resolves.toBeUndefined();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/auth/logout'))).toBe(false);
    expect(tokenStorage.get()).toBeNull();
  });

  it('/auth/* 의 401 은 갱신하지 않아요 (자격 증명이 틀림)', async () => {
    tokenStorage.set({ accessToken: 'old', refreshToken: 'r1' });
    fetchMock.mockResolvedValue(reply(401, { error: 'invalid_credentials', message: '틀렸어요' }));
    await expect(http.post('/auth/email-login', { email: 'a@b.c', password: 'x' })).rejects.toMatchObject({ status: 401 });
    expect(refreshCalls()).toHaveLength(0);
  });
});

// JWT 모양 토큰 (서명은 보지 않아요) — exp 는 초
const jwt = (exp: number) => `h.${Buffer.from(JSON.stringify({ sub: 'u1', exp })).toString('base64url')}.s`;
const nowSec = () => Math.floor(Date.now() / 1000);

describe('끝난 access 토큰은 보내기 전에 갱신 (앱 켜기 — /me 가 401 로 한 번 거절되는 왕복을 줄여요)', () => {
  it('끝난 토큰이면 /auth/refresh 를 먼저 보내고, 원 요청은 새 토큰으로 한 번만', async () => {
    tokenStorage.set({ accessToken: jwt(nowSec() - 60), refreshToken: 'r1' });
    fetchMock.mockResolvedValueOnce(reply(200, { accessToken: 'new', refreshToken: 'r2' })).mockResolvedValueOnce(reply(200, { ok: true }));
    await expect(http.get('/me')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(urlOf(0)).toBe('https://api.test/app/api/v2/auth/refresh');
    expect(authOf(1)).toBe('Bearer new');
  });

  it('30초 안에 끝날 토큰도 먼저 갱신해요 (보내는 사이에 끝나지 않게)', async () => {
    tokenStorage.set({ accessToken: jwt(nowSec() + 10), refreshToken: 'r1' });
    fetchMock.mockResolvedValueOnce(reply(200, { accessToken: 'new', refreshToken: 'r2' })).mockResolvedValueOnce(reply(200, { ok: true }));
    await http.get('/me');
    expect(urlOf(0)).toBe('https://api.test/app/api/v2/auth/refresh');
  });

  it('같이 나가는 요청(/me · /me/progress)도 갱신은 한 번 · 둘 다 새 토큰으로', async () => {
    tokenStorage.set({ accessToken: jwt(nowSec() - 60), refreshToken: 'r1' });
    fetchMock.mockImplementation(async (url: string) => (url.endsWith('/auth/refresh') ? reply(200, { accessToken: 'new', refreshToken: 'r2' }) : reply(200, { url })));
    await Promise.all([http.get('/me'), http.get('/me/progress')]);
    expect(refreshCalls()).toHaveLength(1);
    const sent = fetchMock.mock.calls.map((_, i) => i).filter((i) => !urlOf(i).endsWith('/auth/refresh'));
    expect(sent.map(authOf)).toEqual(['Bearer new', 'Bearer new']);
  });

  it('아직 쓸 수 있는 토큰 · 읽을 수 없는 토큰(JWT 아님)은 갱신 없이 그대로 보내요', async () => {
    const fresh = jwt(nowSec() + 600);
    fetchMock.mockResolvedValue(reply(200, { ok: true }));
    for (const accessToken of [fresh, 'opaque-token', 'a.%%%.b']) {
      tokenStorage.set({ accessToken, refreshToken: 'r1' });
      await http.get('/me');
    }
    expect(refreshCalls()).toHaveLength(0);
    expect([0, 1, 2].map(authOf)).toEqual([`Bearer ${fresh}`, 'Bearer opaque-token', 'Bearer a.%%%.b']);
  });

  it('보내기 전 갱신은 첫 요청 때만 · 그 뒤에 끝난 토큰은 전처럼 401 → 갱신 → 다시 보내기', async () => {
    tokenStorage.set({ accessToken: jwt(nowSec() - 60), refreshToken: 'r1' });
    fetchMock.mockResolvedValueOnce(reply(200, { accessToken: jwt(nowSec() - 30), refreshToken: 'r2' })).mockResolvedValueOnce(reply(200, { ok: 1 }));
    await http.get('/me');
    // 받은 토큰도 끝나 있어요 (기기 시계가 빨라요) — 다음 요청은 미리 갱신하지 않고 보내요
    fetchMock
      .mockResolvedValueOnce(reply(401, { error: 'invalid_token', message: '만료' }))
      .mockResolvedValueOnce(reply(200, { accessToken: 'new', refreshToken: 'r3' }))
      .mockResolvedValueOnce(reply(200, { ok: 2 }));
    await expect(http.get('/notices')).resolves.toEqual({ ok: 2 });
    expect(urlOf(2)).toBe('https://api.test/app/api/v2/notices');
    expect(urlOf(3)).toBe('https://api.test/app/api/v2/auth/refresh');
    expect(authOf(4)).toBe('Bearer new');
  });

  it('보내기 전 갱신이 실패하면 원 요청은 그대로 보내고, 갱신을 또 하지 않아요 (전과 같은 결과: 401 이면 로그인이 풀려요)', async () => {
    tokenStorage.set({ accessToken: jwt(nowSec() - 60), refreshToken: 'r1' });
    fetchMock.mockResolvedValueOnce(reply(401, { error: 'invalid_token', message: '만료' })).mockResolvedValueOnce(reply(401, { error: 'invalid_token', message: '만료' }));
    await expect(http.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(refreshCalls()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(tokenStorage.get()).toBeNull();
  });
});

describe('accessTokenFresh', () => {
  it('exp 가 30초 넘게 남았을 때만 true · exp 가 없거나 숫자가 아니면 읽을 수 없는 토큰으로 보고 true', () => {
    const { accessTokenFresh } = jest.requireActual<typeof Token>('../token');
    const now = 1_800_000_000_000;
    const at = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
    expect(accessTokenFresh(at({ exp: now / 1000 + 31 }), now)).toBe(true);
    expect(accessTokenFresh(at({ exp: now / 1000 + 29 }), now)).toBe(false);
    expect(accessTokenFresh(at({ exp: now / 1000 - 1 }), now)).toBe(false);
    expect(accessTokenFresh(at({ sub: 'u1' }), now)).toBe(true);
    expect(accessTokenFresh(at({ exp: 'soon' }), now)).toBe(true);
    expect(accessTokenFresh('mock-linked', now)).toBe(true);
  });
});
