/**
 * 이용권 · 남은 세션 (api/pass.ts · api/use-pass.ts toPassView · toPassUsageRow) — 서버 숫자를 그대로 글자로, 없는 칸은 안 그리기 · 가짜 서버 쪽 나누기.
 */
import { fetchMyPass, fetchPassUsage, type PassMembership } from '../pass';
import { toDeferral, toPassUsageRow, toPassView } from '../use-pass';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

/** 백엔드 MyPassV2Response.membership 모양 — 유료 20 + 무료 4 · 3회 씀 · 합산 풀 3번 */
const SERVER: PassMembership = {
  id: 7,
  name: '4개월권',
  branchName: '이용권 지점',
  status: 'ACTIVE',
  startDate: '2026-07-01',
  endDate: '2026-10-29',
  daysLeft: 111,
  sessions: { total: 24, used: 3, remaining: 21 },
  composition: { paidSessions: 20, freeSessions: 4, paidRemaining: 17, freeRemaining: 4, paidDays: 90, freeDays: 30 },
  weeklyMaxSessions: 2,
  premium: false,
  deferral: null,
  changes: { holding: 3, courseChange: 3, combined: 3, combinedLimit: 3 },
};

describe('서버 이용권 → 화면', () => {
  it('남은 횟수 · 유료/무료 · 막대 · 기간 · D-day · 표 줄', () => {
    const v = toPassView(SERVER);
    expect(v).toMatchObject({ id: 7, name: '4개월권', left: 21, total: 24, used: 3, paidLeft: 17, freeLeft: 4, usedPercent: 13, period: '2026.07.01 ~ 2026.10.29', dDay: 'D-111' });
    expect(v.info).toEqual([
      ['총 기간', '4개월', '유료 3개월 + 무료 1개월'],
      ['총 횟수', '24회', '유료 20회 + 무료 4회'],
      ['남은 횟수', '21회', '유료 17회 · 무료 4회'],
      ['주 참여', '주 2회'],
      ['연기 · 변경', '3번 남음', '3번 중'],
      ['만료일', '2026.10.29', '연기하면 밀려요'],
    ]);
  });

  it('나눌 수 없는 구성 · 무제한 횟수 · 따로 세는 연기/변경 · 만료일 없음', () => {
    const v = toPassView({
      ...SERVER,
      endDate: null,
      daysLeft: null,
      sessions: { total: null, used: 5, remaining: null },
      composition: { paidSessions: null, freeSessions: null, paidRemaining: null, freeRemaining: null, paidDays: 45, freeDays: 0 },
      weeklyMaxSessions: null,
      changes: { holding: 2, courseChange: null, combined: null, combinedLimit: null },
    });
    expect(v).toMatchObject({ left: null, paidLeft: null, freeLeft: null, usedPercent: null, period: null, dDay: null });
    expect(v.info).toEqual([
      ['총 기간', '45일', undefined],
      ['총 횟수', '무제한', undefined],
      ['주 참여', '제한 없음'],
      ['연기 · 변경', '연기 2번 · 변경 무제한 남음'],
    ]);
  });

  it('상품을 못 찾으면(composition null) 총 기간 줄이 없고, 연기 · 변경 모두 제한 없으면 무제한', () => {
    const v = toPassView({ ...SERVER, composition: null, changes: { holding: null, courseChange: null, combined: null, combinedLimit: null } });
    expect(v.info.map(([k]) => k)).toEqual(['총 횟수', '남은 횟수', '주 참여', '연기 · 변경', '만료일']);
    expect(v.info[3]).toEqual(['연기 · 변경', '무제한']);
  });

  it('연기 중 — 돌아오는 날을 붙이고, 기간을 모르면 연기 중만 (이용 중이면 없음)', () => {
    expect(toPassView(SERVER).deferredText).toBeNull();
    expect(toPassView({ ...SERVER, status: 'DEFERRED', deferral: { startDate: '2026-07-08', endDate: '2026-07-21', returnDate: '2026-07-22' } }).deferredText)
      .toBe('연기 중 · 7월 22일에 돌아와요');
    expect(toPassView({ ...SERVER, status: 'DEFERRED', deferral: null }).deferredText).toBe('연기 중');
  });

  it('홈 출석 카드의 연기 판정 — 연기 중이면 복귀일(M.DD), 기간을 모르면 null, 이용 중 · 이용권 없음이면 판정 없음', () => {
    expect(toDeferral({ membership: SERVER })).toBeNull();
    expect(toDeferral({ membership: null })).toBeNull();
    expect(toDeferral({ membership: { ...SERVER, status: 'DEFERRED', deferral: { startDate: '2026-07-08', endDate: '2026-07-21', returnDate: '2026-07-22' } } })).toEqual({ returnShort: '7.22' });
    expect(toDeferral({ membership: { ...SERVER, status: 'DEFERRED', deferral: null } })).toEqual({ returnShort: null });
  });

  it('사용 내역 한 줄 — 날짜 · 요일 · 출석/결석', () => {
    expect(toPassUsageRow({ id: 1, date: '2026-07-08', time: '19:00', courseTitle: '회화 영어', languageLabel: '영어', branchName: '이용권 지점', status: 'ABSENT' }))
      .toEqual({ id: 1, day: '7.08 수', course: '회화 영어', branch: '이용권 지점', attended: false });
  });
});

describe('가짜 서버', () => {
  it('이용권 하나와 사용 내역을 cursor 로 나눠 줘요', async () => {
    const pass = await fetchMyPass();
    expect(pass.membership).not.toBeNull();
    const first = await fetchPassUsage({ membershipId: pass.membership!.id, limit: 6 });
    expect(first.items).toHaveLength(6);
    expect(first.nextCursor).toBe('1');
    const second = await fetchPassUsage({ membershipId: pass.membership!.id, cursor: first.nextCursor, limit: 6 });
    expect(second.items).toHaveLength(6);
    expect(second.nextCursor).toBeNull();
    expect(first.items.some((x) => x.status === 'ABSENT')).toBe(true);
  });
});
