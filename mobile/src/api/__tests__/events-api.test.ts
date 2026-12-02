/**
 * 이벤트 참여 (api/events.ts · api/use-events.ts memberOf) — 가짜 서버는 신청 · 취소로 인원 · 내 신청 여부를 바꾸고
 * 서버와 같은 경우(마감 · 주최 · 두 번 신청 · 끝난 이벤트 · 신청 안 한 취소)를 막아요. 멤버 줄은 멤버 칸 모양으로 옮겨요.
 */
import { getMe } from '@/state/me';

import { applyEvent, cancelEventApplication, fetchEvent, fetchEventMembers, greetEvent, setMockEvents, type ServerEvent } from '../events';
import { memberOf } from '../use-events';
import { toggleIn } from '@/components/meet/meet-store';

import { fetchMyMeets } from '../my-activity';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));

const event = (over: Partial<ServerEvent> = {}): ServerEvent => ({
  id: 'ev1',
  branchCode: 'B01',
  branchName: '연신내',
  categoryCode: 'PARTY',
  categoryLabel: '파티',
  title: '영어 파티',
  description: '',
  date: '2099-12-06',
  startTime: '19:00',
  endTime: '21:00',
  placeName: null,
  placeAddress: null,
  addressDetail: null,
  capacity: 3,
  fee: 0,
  photos: [],
  card: null,
  host: { code: 'H1', nickname: '하나' },
  mine: false,
  status: 'OPEN',
  participantCount: 1,
  applied: false,
  ...over,
});

const status = (p: Promise<unknown>) => p.then(() => 200, (e: { status: number }) => e.status);

describe('이벤트 참여 — 가짜 서버', () => {
  it('신청하면 인원 +1 · applied, 취소하면 돌아와요 (상세에도 같은 값)', async () => {
    setMockEvents([event()]);
    expect(await applyEvent('ev1')).toMatchObject({ participantCount: 2, applied: true });
    expect(await fetchEvent('ev1')).toMatchObject({ participantCount: 2, applied: true });
    expect(await cancelEventApplication('ev1')).toMatchObject({ participantCount: 1, applied: false });
  });

  it('막는 경우 — 두 번 신청 · 내가 주최 · 마감 · 끝난 이벤트는 409, 신청 안 한 취소 · 없는 이벤트는 404', async () => {
    setMockEvents([
      event(),
      event({ id: 'mine', mine: true }),
      event({ id: 'full', capacity: 2, participantCount: 2 }),
      event({ id: 'past', date: '2000-01-01' }),
    ]);
    await applyEvent('ev1');
    expect(await status(applyEvent('ev1'))).toBe(409);
    expect(await status(applyEvent('mine'))).toBe(409);
    expect(await status(applyEvent('full'))).toBe(409);
    expect(await status(applyEvent('past'))).toBe(409);
    expect(await status(cancelEventApplication('full'))).toBe(404);
    expect(await status(applyEvent('nope'))).toBe(404);
  });

  it('정원 무관(null)이면 인원이 많아도 신청돼요', async () => {
    setMockEvents([event({ capacity: null, participantCount: 50 })]);
    expect(await applyEvent('ev1')).toMatchObject({ participantCount: 51, applied: true });
  });

  it('함께하는 멤버 — 주최가 맨 앞, 인원만큼, 신청했으면 내가 맨 뒤 + 남긴 인사 (빈 글이면 지워져요)', async () => {
    setMockEvents([event({ participantCount: 2 })]);
    let rows = await fetchEventMembers('ev1');
    expect(rows.map((r) => r.host)).toEqual([true, false]);
    expect(rows[0]).toMatchObject({ code: 'H1', displayName: '하나', me: false });

    await applyEvent('ev1');
    await greetEvent('ev1', '  반가워요  ');
    rows = await fetchEventMembers('ev1');
    expect(rows).toHaveLength(3);
    expect(rows[2]).toMatchObject({ me: true, displayName: getMe().name, greeting: '반가워요' });

    await greetEvent('ev1', ' ');
    expect((await fetchEventMembers('ev1'))[2].greeting).toBeNull();
  });

  it('마이 내 모임(JOINED) 이벤트 — 내가 주최한 것 먼저, 그다음 신청한 것 (인원 · 주최 여부는 서버 값), 취소하면 빠져요', async () => {
    setMockEvents([event(), event({ id: 'mine', mine: true, participantCount: 1 }), event({ id: 'other' })]);
    await applyEvent('ev1');
    let rows = (await fetchMyMeets('JOINED')).events;
    expect(rows.map((r) => [r.id, r.hostedByMe, r.participantCount])).toEqual([
      ['mine', true, 1],
      ['ev1', false, 2],
    ]);
    await cancelEventApplication('ev1');
    rows = (await fetchMyMeets('JOINED')).events;
    expect(rows.map((r) => r.id)).toEqual(['mine']);
  });

  it('찜한 모임 이벤트 — 인원 · 내 신청 여부(applied)가 가짜 서버 값이라 신청 · 취소를 따라가요', async () => {
    setMockEvents([event({ id: 'sv1' })]);
    toggleIn('saved', 'sv1');
    const savedRow = async () => (await fetchMyMeets('SAVED')).events.find((r) => r.id === 'sv1');
    expect(await savedRow()).toMatchObject({ applied: false, participantCount: 1 });
    await applyEvent('sv1');
    expect(await savedRow()).toMatchObject({ applied: true, participantCount: 2 });
    await cancelEventApplication('sv1');
    expect(await savedRow()).toMatchObject({ applied: false, participantCount: 1 });
    toggleIn('saved', 'sv1');
  });

  it('신청하지 않았으면 인사를 남길 수 없어요 (404)', async () => {
    setMockEvents([event()]);
    expect(await status(greetEvent('ev1', '안녕'))).toBe(404);
  });
});

describe('서버 멤버 줄 → 멤버 칸', () => {
  it('주최 = 호스트, 내가 주최면 호스트 · 나, 신청한 나 = 나, 인사 · 지점이 없으면 빈 글자', () => {
    const base = { code: 'A1', displayName: '지우', avatarPath: null, branchName: null, greeting: null, host: false, me: false };
    expect(memberOf({ ...base, host: true })).toMatchObject({ n: '지우', t: '호스트', b: '', hi: '', me: false });
    expect(memberOf({ ...base, host: true, me: true })).toMatchObject({ t: '호스트 · 나', me: true });
    expect(memberOf({ ...base, me: true, greeting: '안녕', branchName: '연신내' })).toMatchObject({ t: '나', hi: '안녕', b: '연신내' });
    expect(memberOf(base).t).toBe('');
  });
});
