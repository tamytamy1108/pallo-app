/**
 * 앱 버전 확인 (api/client-version.ts) — GET /client-version?platform=&version=, 로그인 없이 · 토큰 갱신으로 번지지 않게 (2026-12-09).
 */
import { http } from '../client';
import { checkClientVersion } from '../client-version';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('../client', () => ({ http: { get: jest.fn() } }));
const get = http.get as jest.Mock;

afterEach(() => get.mockReset());

describe('앱 버전 확인', () => {
  it('플랫폼 · 앱 버전을 쿼리로 보내고 서버 판정을 그대로 돌려줘요', async () => {
    get.mockResolvedValue({ status: 'REQUIRED', latestVersion: '1.2.0', storeUrl: 'https://play.google.com/store' });
    const r = await checkClientVersion('android', '1.0.0');
    expect(get).toHaveBeenCalledWith('/client-version', expect.objectContaining({ query: { platform: 'android', version: '1.0.0' }, skipAuthRetry: true }));
    expect(r).toEqual({ status: 'REQUIRED', latestVersion: '1.2.0', storeUrl: 'https://play.google.com/store' });
  });

  it('실패는 그대로 던져요 — 훅이 받아서 앱을 막지 않아요', async () => {
    get.mockRejectedValue(new Error('net'));
    await expect(checkClientVersion('ios', '1.0.0')).rejects.toThrow('net');
  });
});
