/**
 * 연기 · 팀 · 지점 변경 신청 (api/change-requests.ts) — 서버 신청(ChangeRequestV2Response) → 화면 신청 글 · 상태, 날짜 본문 모양, 가짜 서버 목록.
 */
import { fetchChangeRequests, isoDay, toHistoryItem, type ChangeRequestItem } from '../change-requests';
import type { ChangeCourseOption } from '../change-form';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

const course = (courseId: string, title: string): ChangeCourseOption => ({
  courseId,
  title,
  languageLabel: '영어',
  days: ['MONDAY'],
  time: '19:00',
  branchCode: 'CR-A',
  branchName: '변경 지점',
});

const BASE: ChangeRequestItem = {
  id: 'r-1',
  kind: 'DEFERRAL',
  status: 'PENDING',
  requestedAt: '2026-07-10T03:00:00Z',
  decidedAt: null,
  membershipName: '변경권',
  startDate: '2026-07-13',
  returnDate: '2026-07-27',
  reasonLabel: '여행',
  reason: '가족 여행을 가요',
  courseChangeType: null,
  from: [],
  to: [],
  sourceBranchName: '변경 지점',
  targetBranchName: null,
  rejectionReason: null,
  preMovePlan: null,
};

describe('서버 신청 → 화면 신청 글', () => {
  it('연기 — 며칠 · 기간 · 복귀 · 대기는 pending', () => {
    expect(toHistoryItem(BASE)).toEqual({
      id: 'r-1',
      kind: 'DEFERRAL',
      label: '연기',
      txt: '14일 연기 · 7/13(월)~7/26(일) · 7/27(월) 복귀',
      requestedAt: '2026-07-10',
      status: 'pending',
      reason: undefined,
    });
  });

  it('연기 + 돌아올 때 옮기는 팀 — 라벨 · 복귀 후 글', () => {
    const h = toHistoryItem({ ...BASE, from: [course('c-1', '회화 영어')], to: [course('c-2', '저녁 영어')] });
    expect(h.label).toBe('연기 · 팀 변경');
    expect(h.txt).toContain('복귀 후 회화 영어 → 저녁 영어');
  });

  it('팀 변경(SWAP) — 지금 → 바뀌면 두 줄 · 반려 사유', () => {
    const h = toHistoryItem({
      ...BASE,
      kind: 'COURSE_CHANGE',
      status: 'REJECTED',
      startDate: '2026-07-27',
      returnDate: null,
      courseChangeType: 'SWAP',
      from: [course('c-1', '회화 영어')],
      to: [course('c-2', '저녁 영어')],
      rejectionReason: '자리가 다 찼어요',
    });
    expect(h).toMatchObject({ label: '팀 변경', txt: '회화 영어 → 저녁 영어\n7/27(월)부터 뉴 팀', status: 'rejected', reason: '자리가 다 찼어요' });
  });

  it('팀 추가(ADD) · 지점 이동', () => {
    expect(toHistoryItem({ ...BASE, kind: 'COURSE_CHANGE', courseChangeType: 'ADD', startDate: '2026-07-27', to: [course('c-2', '저녁 영어')] })).toMatchObject({
      label: '팀 추가',
      txt: '7/27(월)부터 저녁 영어 수업을 더해요',
    });
    expect(toHistoryItem({ ...BASE, kind: 'BRANCH_TRANSFER', status: 'CANCELED', startDate: '2026-07-27', targetBranchName: '옮길 지점' })).toMatchObject({
      label: '지점 이동',
      txt: '7/27(월)부터 옮길 지점 · 변경 지점에서 옮겨요',
      status: 'canceled',
    });
  });

  it('옮기기 전 계획 · 새 지점 희망 팀은 줄을 더해 보여요', () => {
    expect(
      toHistoryItem({
        ...BASE,
        kind: 'COURSE_CHANGE',
        courseChangeType: 'SWAP',
        startDate: '2026-07-27',
        returnDate: null,
        from: [course('c-1', '회화 영어')],
        to: [course('c-2', '저녁 영어')],
        preMovePlan: 'HOLD',
      }).txt,
    ).toBe('회화 영어 → 저녁 영어\n7/27(월)부터 뉴 팀\n그 전까지 쉬어요 (홀딩)');
    expect(
      toHistoryItem({ ...BASE, kind: 'BRANCH_TRANSFER', startDate: '2026-07-27', targetBranchName: '옮길 지점', to: [course('c-3', '아침 영어')], preMovePlan: 'KEEP' }).txt,
    ).toBe('7/27(월)부터 옮길 지점 · 변경 지점에서 옮겨요\n듣고 싶은 팀 아침 영어\n그 전까지 지금 팀에서 들어요');
  });

  it('본문 날짜는 기기 날짜 그대로 YYYY-MM-DD', () => {
    expect(isoDay(new Date(2026, 6, 5))).toBe('2026-07-05');
  });
});

describe('가짜 서버', () => {
  it('신청 목록 — 세 종류 예시 · 화면 글로 바뀐다', async () => {
    const rows = await fetchChangeRequests();
    expect([...new Set(rows.map((r) => r.kind))].sort()).toEqual(['BRANCH_TRANSFER', 'COURSE_CHANGE', 'DEFERRAL']);
    // 내 스터디 지난 신청 [더 보기](5건씩)를 볼 수 있게 5건보다 많아요
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.map(toHistoryItem).every((h) => h.txt.length > 0)).toBe(true);
  });
});
