/**
 * 라운지 번개 · 동아리 (api/meet-lounge.ts) — 서버 카드 → 화면 번개 · 동아리 바꾸기, 가짜 서버 모양.
 */
import { addMyMeet } from '@/components/meet/meet-store';
import { MONTHS, REGIONS, WEEK, type Meet } from '@/data/meet';
import { clearSavedData } from '@/lib/store';

import { approveHangoutJoin, clubOfRow, fetchMeetLounge, fetchMyHangoutJoinRequests, meetOfCard, rejectHangoutJoin, type ClubRow, type HangoutCard } from '../meet-lounge';
import { setMockOptions } from '../mock';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

const card: HangoutCard = {
  id: 'h1',
  branchCode: 'YDP',
  branchName: '영등포점',
  title: '저녁 산책',
  placeName: null,
  area: '서울 영등포구 · 영등포역 근처',
  region: 'GWANGJU',
  meetDate: '2026-12-04',
  meetTime: '19:30:00',
  hostCode: 'h',
  hostNickname: '지우',
  participantCount: 3,
  maxCapacity: 6,
  fee: null,
  recruitClosed: true,
  full: false,
  past: false,
  viewerRole: 'PENDING',
};

describe('서버 번개 카드 → 화면 번개', () => {
  it('날짜 · 요일 · 시간 · 지역 이름 · 관계를 옮기고, 가게 이름이 없으면 대략적인 위치를 보여요', () => {
    const m = meetOfCard(card);
    expect(m).toMatchObject({ id: 'h1', year: 2026, mon: 'DEC', day: '04', wd: '금 19:30', reg: '광주', place: card.area, area: card.area, cur: 3, max: 6, closed: true, viewer: 'PENDING', mine: false });
  });

  it('지역을 못 뽑은 번개(null)는 전체로', () => {
    expect(meetOfCard({ ...card, region: null }).reg).toBe('전체');
  });
});

describe('서버 동아리 줄 → 화면 동아리', () => {
  it('카테고리 code · 이름 · 지역 · 인원 무관(null) · 관계를 옮겨요', () => {
    const r: ClubRow = { id: 'c1', name: '러닝', emoji: null, categoryCode: 'SPORTS', categoryLabel: '운동', tagline: null, branchCode: null, branchName: null, region: null, memberCount: 9, maxMembers: null, imagePath: null, thumbnailPath: null, lastPostAt: null, fresh: true, viewerRole: 'HOST' };
    expect(clubOfRow(r)).toMatchObject({ id: 'c1', cc: 'SPORTS', catLabel: '운동', reg: '전체', br: '', n: 9, max: 0, mine: true, fresh: true, viewer: 'HOST' });
  });
});

describe('가짜 서버 GET /meet-lounge', () => {
  it('지도는 18개 지역 전부 · 동아리 첫 쪽은 5개 이하 · 지난 번개는 2주 안만', async () => {
    const r = await fetchMeetLounge({ branchCodes: [], branchNames: [], region: null });
    expect(r.map.map((x) => x.region)).toHaveLength(REGIONS.length);
    expect(r.clubs.items.length).toBeLessThanOrEqual(5);
    expect(r.clubs.categories.reduce((n, k) => n + k.count, 0)).toBe(r.clubs.total);
    expect(r.hangouts.past.every((c) => c.past)).toBe(true);
    expect(r.hangouts.upcoming.every((c) => !c.past)).toBe(true);
  });

  it('지역을 고르면 그 지역 번개만 · 지도 숫자는 그대로', async () => {
    const all = await fetchMeetLounge({ branchCodes: [], branchNames: [], region: null });
    const busan = await fetchMeetLounge({ branchCodes: [], branchNames: [], region: '부산' });
    expect([...busan.hangouts.upcoming, ...busan.hangouts.past].every((c) => c.region === 'BUSAN')).toBe(true);
    expect(busan.map).toEqual(all.map);
  });

  it('서버가 실패하면 오류로 받아요', async () => {
    setMockOptions({ fail: ['meetLounge'] });
    await expect(fetchMeetLounge({ branchCodes: [], branchNames: [], region: null })).rejects.toMatchObject({ code: 'mock_fail' });
  });
});

describe('가짜 서버 GET /me/hangout-join-requests (마이 › 번개 참여 신청 관리)', () => {
  /** 오늘부터 n 일 뒤 내가 연 번개 (가짜 서버는 열 때 예시 신청 민준 · 소라를 넣어요) */
  const myMeet = (id: string, title: string, n: number): Meet => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return { id, br: '영등포', reg: '서울', year: d.getFullYear(), mon: MONTHS[d.getMonth()], day: String(d.getDate()).padStart(2, '0'), wd: `${WEEK[d.getDay()]} 19:00`, title, place: '어딘가', host: '나', cur: 1, max: 6, mine: true };
  };

  beforeEach(() => clearSavedData());

  it('번개별로 묶고 모임 날짜 순 — 신청 id 는 번개마다 1부터', async () => {
    addMyMeet(myMeet('later', '나중 번개', 10));
    addMyMeet(myMeet('sooner', '곧 하는 번개', 3));
    const groups = await fetchMyHangoutJoinRequests();
    expect(groups.map((g) => g.hangoutId)).toEqual(['sooner', 'later']);
    expect(groups[0]).toMatchObject({ title: '곧 하는 번개', branchName: '영등포' });
    expect(groups[0].requests.map((r) => [r.id, r.memberName])).toEqual([[1, '민준'], [2, '소라']]);
  });

  it('지난 번개 · 신청이 없는 번개는 빠져요', async () => {
    addMyMeet(myMeet('past', '지난 번개', -2));
    expect(await fetchMyHangoutJoinRequests()).toEqual([]);
  });

  it('수락 · 거절하면 그 신청이 빠지고, 다 답하면 번개도 빠져요', async () => {
    addMyMeet(myMeet('m', '번개', 3));
    await approveHangoutJoin('m', 1);
    expect((await fetchMyHangoutJoinRequests())[0].requests.map((r) => r.memberName)).toEqual(['소라']);
    await rejectHangoutJoin('m', 1, { reasonCode: 'SCHEDULE' });
    expect(await fetchMyHangoutJoinRequests()).toEqual([]);
  });
});
