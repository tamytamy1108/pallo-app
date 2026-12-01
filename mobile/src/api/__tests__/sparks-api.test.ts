/**
 * 내 스파크 (api/sparks.ts) — 가짜 서버는 기기 잔액과 '모으는 방법'(data/my SPARK_EARN)을 그대로 줘요.
 */
import { SPARK_EARN } from '@/data/my';
import { updateMe } from '@/state/me';

import { setMockOptions } from '../mock';
import { fetchMySparks } from '../sparks';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

describe('내 스파크 API (가짜 서버)', () => {
  it('잔액은 기기 잔액 그대로 · 모으는 방법은 같은 순서의 MEMBER 줄', async () => {
    updateMe({ sparks: 1250 });
    const r = await fetchMySparks();
    expect(r.balance).toBe(1250);
    expect(r.earnRules).toEqual(SPARK_EARN.map(([label, amount]) => ({ label, amount, audience: 'MEMBER' })));
  });

  it('서버가 실패하면 오류로 받아요', async () => {
    setMockOptions({ fail: ['mySparks'] });
    await expect(fetchMySparks()).rejects.toMatchObject({ code: 'mock_fail' });
  });
});
