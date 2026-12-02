/**
 * 팔로우 (api/follows.ts · api/use-follows.ts toFollowRow) — 가짜 서버는 기기 안 팔로우 상태로 목록 · 팔로우를 흉내 내고,
 * 서버 줄은 시트 줄 모양으로 옮겨요 (얼굴은 서버 이미지 주소 그대로 · 지점이 없으면 빈 글자).
 */
import { getMe, updateMe } from '@/state/me';

import { fetchFollowList, setFollowing, type FollowMember } from '../follows';
import { toFollowRow } from '../use-follows';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));
// use-follows 는 실패 토스트(애니메이션 UI)를 끌고 와요 — 줄 모양만 보니 토스트는 빈 함수로
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));

describe('팔로우 — 가짜 서버', () => {
  beforeEach(() => updateMe({ following: {} }));

  it('팔로우하면 내 팔로잉 목록에 들어가고 버튼은 팔로잉, 끊으면 빠져요 (두 번 해도 그대로)', async () => {
    await setFollowing('지우', true);
    await setFollowing('지우', true);
    expect(getMe().following['지우']).toBe(true);
    const page = await fetchFollowList({ owner: null, side: 'following' });
    expect(page.items.map((m) => m.code)).toEqual(['지우']);
    expect(page.items[0]).toMatchObject({ displayName: '지우', viewerFollowing: true, me: false });
    expect(page.nextCursor).toBeNull();

    await setFollowing('지우', false);
    await setFollowing('지우', false);
    expect((await fetchFollowList({ owner: null, side: 'following' })).items).toEqual([]);
  });

  it('남의 팔로워 목록 — 내가 팔로우하면 맨 앞에 내 줄(me)', async () => {
    await setFollowing('소라', true);
    const page = await fetchFollowList({ owner: '소라', side: 'followers' });
    expect(page.items[0]).toMatchObject({ code: getMe().name, me: true });
  });
});

describe('서버 줄 → 시트 줄', () => {
  it('얼굴은 서버 이미지 주소 그대로 · 지점이 없으면 빈 글자, 버튼 상태는 viewerFollowing', () => {
    const m: FollowMember = { code: 'AB12CD3', displayName: '지우', avatarPath: 'https://img.example/f.png', branchName: null, viewerFollowing: true, me: false };
    expect(toFollowRow(m)).toEqual({ code: 'AB12CD3', name: '지우', branch: '', on: true, me: false, uri: 'https://img.example/f.png' });
  });
});
