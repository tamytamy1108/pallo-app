/**
 * 라운지 번개 · 동아리 (api/meet-lounge.ts) — 서버 카드 → 화면 번개 · 동아리 바꾸기, 가짜 서버 모양.
 */
import { REGIONS } from '@/data/meet';

import { clubOfRow, fetchMeetLounge, meetOfCard, type ClubRow, type HangoutCard } from '../meet-lounge';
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
