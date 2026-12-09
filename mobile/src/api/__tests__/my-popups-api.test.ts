/**
 * 알림 팝업 (api/my-popups.ts · api/use-my-popups.ts) — 서버 팝업 → 엔진 요청 바꾸기, 가짜 서버 모으기 · 다시 안 띄우기.
 */
import { LAUNCH_POPUPS } from '@/data/home';
import { getRewards, grantReward, resetRewards } from '@/state/rewards';

import { getMockLinkRequests, mockRejectLinkRequest, setMockLinkRequests } from '../branch-link';
import { setMockOptions } from '../mock';
import { dismissMyPopup, fetchMyPopups, type MyPopup } from '../my-popups';
import { toPopupRequest } from '../use-my-popups';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/lib/device-storage', () => ({ readRaw: () => null, removeAllSaved: jest.fn(), writeLater: jest.fn() }));
jest.mock('@/components/home/noti-state', () => ({ addNoti: jest.fn() }));

const base = { rejectedLink: null, reward: null, badge: null, notices: null };

afterEach(() => {
  setMockOptions({ delayMs: 0, fail: [] });
  setMockLinkRequests([]);
  resetRewards();
});

describe('서버 팝업 → 엔진 요청', () => {
  it('종류마다 엔진 종류 · 내용으로, 숨김은 FOREVER → forever · SESSION → session', () => {
    const link = { id: 'r1', branchCode: 'HN', branchName: '하남점', rejectionReason: null, decidedAt: '2026-12-01T00:00:00Z' };
    expect(toPopupRequest({ ...base, id: 'linkRejected:r1', type: 'LINK_REJECTED', hide: 'FOREVER', rejectedLink: link })).toEqual({
      id: 'linkRejected:r1',
      kind: 'linkRejected',
      payload: link,
      hide: 'forever',
    });
    expect(toPopupRequest({ ...base, id: 'reward:santa', type: 'REWARD', hide: 'FOREVER', reward: { code: 'santa' } })).toMatchObject({
      kind: 'reward',
      payload: 'santa',
    });
    expect(toPopupRequest({ ...base, id: 'notice:a', type: 'NOTICE', hide: 'SESSION', notices: LAUNCH_POPUPS })).toMatchObject({
      kind: 'notice',
      hide: 'session',
    });
  });

  it('앱이 모르는 종류(새 서버) · 칸이 빈 것은 건너뛰어요', () => {
    expect(toPopupRequest({ ...base, id: 'quest:1', type: 'QUEST' as MyPopup['type'], hide: 'FOREVER' })).toBeNull();
    expect(toPopupRequest({ ...base, id: 'badge:x', type: 'BADGE', hide: 'FOREVER' })).toBeNull();
    expect(toPopupRequest({ ...base, id: 'notice:', type: 'NOTICE', hide: 'SESSION', notices: [] })).toBeNull();
  });
});

describe('알림 팝업 API (가짜 서버)', () => {
  it('반려 → 보상 → 배지 → 공지(한 창) 차례로 모아 줘요', async () => {
    mockRejectLinkRequest('하남점', '번호가 달라요');
    grantReward('santa', { noti: false });
    const rows = await fetchMyPopups();
    expect(rows.map((r) => r.type)).toEqual(['LINK_REJECTED', 'REWARD', 'NOTICE']);
    expect(rows[1].id).toBe('reward:santa');
    expect(rows[2]).toMatchObject({ hide: 'SESSION', notices: LAUNCH_POPUPS });
  });

  it('다시 안 띄우기 — 반려는 확인 · 보상은 본 것으로 남아 다음엔 안 와요', async () => {
    mockRejectLinkRequest('하남점', null);
    grantReward('santa', { noti: false });
    const [rejected, reward] = await fetchMyPopups();
    await dismissMyPopup(rejected.type, rejected.id);
    await dismissMyPopup(reward.type, reward.id);
    expect(getMockLinkRequests()[0].acknowledgedAt).not.toBeNull();
    expect(getRewards().seen.santa).toBe(true);
    expect((await fetchMyPopups()).map((r) => r.type)).toEqual(['NOTICE']);
  });

  it('원천 하나라도 실패하면 오류로 받아요 (엔진은 아무것도 안 띄워요)', async () => {
    setMockOptions({ fail: ['branchSummary'] });
    await expect(fetchMyPopups()).rejects.toMatchObject({ code: 'mock_fail' });
  });
});
