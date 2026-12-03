/**
 * 남의 프로필 '참여 중' (api/member-meets.ts · api/use-member-meets.ts toMemberMeetsView) — 서버 목록 → 탭 줄 · 숫자 · HOST 수.
 */
import { fetchMemberMeets, type MemberMeets } from '../member-meets';
import { toMemberMeetsView } from '../use-member-meets';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

/** 백엔드 MemberMeetsV2Response */
const SERVER: MemberMeets = {
  clubs: [
    { id: 'c-1', name: '영어 회화 동아리', branchName: '강남점', memberCount: 8, host: true },
    { id: 'c-2', name: '옛 동아리', branchName: null, memberCount: 3, host: false },
  ],
  hangouts: [{ id: 'h-1', title: '토요 번개', branchName: '홍대점', date: '2026-12-05', time: '19:30:00', host: false }],
  challenges: [{ id: 'p-1', title: '매일 한 문장', participantCount: 12, endDate: '2026-12-31', host: true }],
};

describe('서버 참여 중 → 프로필 탭 줄', () => {
  it('동아리 · 번개 · 챌린지 줄 — 부제 · 상세 주소 · HOST 그대로', () => {
    const v = toMemberMeetsView(SERVER);
    expect(v.rows.club).toEqual([
      { key: 'c-1', title: '영어 회화 동아리', sub: '강남점 · 멤버 8명', href: { pathname: '/club/[id]', params: { id: 'c-1' } }, host: true },
      // 지점 없는 옛 동아리는 지점 칸 없이
      { key: 'c-2', title: '옛 동아리', sub: '멤버 3명', href: { pathname: '/club/[id]', params: { id: 'c-2' } }, host: false },
    ]);
    // 2026-12-05 은 토요일
    expect(v.rows.meet).toEqual([{ key: 'h-1', title: '토요 번개', sub: '12.5 토 19:30 · 홍대점', href: { pathname: '/meet/[id]', params: { id: 'h-1' } }, host: false }]);
    expect(v.rows.challenge).toEqual([{ key: 'p-1', title: '매일 한 문장', sub: '12명 참여 중 · 12.31까지', href: { pathname: '/challenge/[id]', params: { id: 'p-1' } }, host: true }]);
  });

  it('참여 중 숫자 = 세 칸 합 · HOST 표시는 방장인 동아리 수만 (챌린지 · 번개 호스트는 안 세요)', () => {
    expect(toMemberMeetsView(SERVER)).toMatchObject({ total: 4, hostClubN: 1 });
    expect(toMemberMeetsView({ clubs: [], hangouts: [], challenges: [] })).toMatchObject({ total: 0, hostClubN: 0 });
  });

  it('가짜 서버는 이름으로 예시 모임을 골라 같은 모양으로 줘요', async () => {
    const d = await fetchMemberMeets('지우');
    const v = toMemberMeetsView(d);
    expect(v.total).toBe(d.clubs.length + d.hangouts.length + d.challenges.length);
    for (const h of d.hangouts) expect(h.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
