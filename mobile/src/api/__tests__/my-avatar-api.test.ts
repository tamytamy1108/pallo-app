import { avFresh, DEFAULT_HAIR_COLOR } from '@/data/my';
import { getMyAvatar, getOwned } from '@/state/avatar';
import { getMe, updateMe } from '@/state/me';

import { applyServer, fetchMyAvatar, toLook, type MyAvatarState } from '../avatar';
import { http } from '../client';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('../client', () => ({ http: { get: jest.fn(), put: jest.fn(), post: jest.fn() } }));

const server: MyAvatarState = {
  look: {
    palloloCode: 'pink',
    flip: true,
    bg: 'night',
    say: '안녕',
    equipped: { hair: null, eye: null, mitt: null, shoe: null, hat: 'h-witch', face: null, wear: null, hand: null, acc: null, fx: 's-purple' },
  },
  owned: ['bg:night', 'h-witch', 's-purple'],
  sparks: 0,
};

describe('내 캐릭터 GET /me/avatar (진짜 서버)', () => {
  it('GET /me/avatar 를 불러요', async () => {
    (http.get as jest.Mock).mockResolvedValueOnce(server);
    await expect(fetchMyAvatar()).resolves.toBe(server);
    expect(http.get).toHaveBeenCalledWith('/me/avatar', { signal: undefined });
  });

  it('받은 모습 · 가진 것을 기기에 넣고, 스파크는 그대로 둬요 (서버는 아직 0)', () => {
    updateMe({ sparks: 300 });
    applyServer(server);
    // 좌우 바꾸기는 뺐어요 — 서버가 flip: true 를 줘도 기본 방향으로
    expect(getMyAvatar()).toEqual({ ...avFresh(), body: 'pink', flip: false, bg: 'night', say: '안녕', eq: server.look.equipped });
    expect(getOwned()).toEqual(expect.arrayContaining(server.owned));
    expect(getMe().sparks).toBe(300);
  });

  it('머리 색: 서버 hairColor 를 hc 로 넣고, 저장할 때는 hairColor 로 보내요 — 옛 서버처럼 없으면 기본 머리 색', () => {
    applyServer({ ...server, look: { ...server.look, hairColor: '#8B5CF6' } });
    expect(getMyAvatar().hc).toBe('#8B5CF6');
    expect(toLook(getMyAvatar()).hairColor).toBe('#8B5CF6');

    applyServer(server);
    expect(getMyAvatar().hc).toBe(DEFAULT_HAIR_COLOR);
  });
});
