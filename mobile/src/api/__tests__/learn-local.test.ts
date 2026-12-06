import { fetchSceneContent, fetchSituationMaps } from '../learn';

// 실서버 모드(가짜 서버 끔)에서도 상황 맵 · 장면 콘텐츠는 앱에 든 값을 써요 — 서버에 묻지 않아요
jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: 'https://api.example.com', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const mockGet = jest.fn();
jest.mock('../client', () => ({ http: { get: (...a: unknown[]) => mockGet(...a) } }));

describe('상황 맵 · 장면은 늘 앱 데이터 (서버 연결 상태와 무관)', () => {
  it('맵 줄 · 장면 콘텐츠를 서버 없이 돌려줘요', async () => {
    const rows = await fetchSituationMaps();
    expect(rows.length).toBeGreaterThan(0);
    await expect(fetchSceneContent('travel-1')).resolves.toHaveProperty('flow');
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('없는 장면은 서버에 묻지 않고 not_found', async () => {
    await expect(fetchSceneContent('nope-1')).rejects.toMatchObject({ code: 'not_found' });
    expect(mockGet).not.toHaveBeenCalled();
  });
});
