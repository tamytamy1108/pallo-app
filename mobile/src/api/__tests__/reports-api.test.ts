/**
 * 신고 내역 (api/reports.ts · use-my-reports toMyReportRow · use-my-sanctions toMySanctionRow) — 가짜 서버 모양,
 * 서버 신고 · 경고 → 화면 줄, 신고 · 경고 알림을 눌렀을 때 갈 화면.
 */
import { hrefOf } from '../push-to-banner';
import { fetchMyReports, fetchMySanctions, type Report, type Sanction } from '../reports';
import { setMockOptions } from '../mock';
import { toMyReportRow } from '../use-my-reports';
import { toMySanctionRow } from '../use-my-sanctions';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));

afterEach(() => setMockOptions({ delayMs: 0, fail: [] }));

const report = (over: Partial<Report>): Report => ({
  id: 'r1',
  reasonCode: 'SPAM',
  reasonLabel: '스팸 · 광고',
  targetKind: 'COMMENT',
  targetId: 'c1',
  targetName: 'Jay',
  status: 'PENDING',
  createdAt: '2026-11-12T10:20:00+09:00',
  resolvedAt: null,
  resultMemo: null,
  ...over,
});

const sanction = (over: Partial<Sanction>): Sanction => ({
  id: 's1',
  type: 'WARNING',
  policyName: '1차 경고',
  memo: '광고성 글 1회 경고',
  reasonLabel: '스팸 · 광고',
  startAt: '2026-11-15T14:30:00+09:00',
  endAt: null,
  createdAt: '2026-11-15T14:30:00+09:00',
  ...over,
});

describe('신고 내역 API (가짜 서버)', () => {
  it('내 신고 예시는 처리 결과 칸을 함께 줘요', async () => {
    const page = await fetchMyReports();
    expect(page.totalCount).toBe(page.rows.length);
    expect(page.rows.every((r) => 'resultMemo' in r && 'resolvedAt' in r)).toBe(true);
  });

  it('받은 경고는 예시 한 건 · 쪽 단위로 잘라 줘요', async () => {
    const first = await fetchMySanctions({ page: 1, size: 1 });
    expect(first.totalCount).toBe(1);
    expect(first.rows[0]).toMatchObject({ type: 'WARNING', policyName: '1차 경고' });
    await expect(fetchMySanctions({ page: 2, size: 1 })).resolves.toEqual({ rows: [], totalCount: 1 });
  });

  it('서버가 실패하면 오류로 받아요', async () => {
    setMockOptions({ fail: ['mySanctions'] });
    await expect(fetchMySanctions()).rejects.toMatchObject({ code: 'mock_fail' });
  });
});

describe('서버 신고 → 내가 한 신고 줄', () => {
  it('처리 대기는 접수, 처리 완료는 결과 메모와 함께', () => {
    expect(toMyReportRow(report({}))).toMatchObject({ status: '접수', pending: true, rejected: false, result: null });
    expect(toMyReportRow(report({ status: 'RESOLVED', resultMemo: ' 안내했어요 ' }))).toMatchObject({
      status: '처리 완료',
      pending: false,
      result: '안내했어요',
    });
  });

  it('반려는 처리 완료와 따로 반려로 보여요', () => {
    expect(toMyReportRow(report({ status: 'REJECTED', resultMemo: '문제가 없었어요' }))).toMatchObject({
      status: '반려',
      rejected: true,
      result: '문제가 없었어요',
    });
  });
});

describe('서버 경고 → 받은 경고 줄', () => {
  it('종류 · 이름 · 신고 사유 · 이유를 옮기고 기간이 없으면 until 은 null', () => {
    expect(toMySanctionRow(sanction({}))).toMatchObject({ kind: '경고', title: '1차 경고', reason: '스팸 · 광고', memo: '광고성 글 1회 경고', until: null });
  });

  it('신고 없이 받은 경고는 사유가 없고, 기간이 있으면 끝나는 날을 붙여요', () => {
    const row = toMySanctionRow(sanction({ reasonLabel: null, endAt: '2026-12-15T14:30:00+09:00' }));
    expect(row.reason).toBeNull();
    expect(row.until).toMatch(/까지$/);
  });
});

describe('신고 · 경고 알림을 누르면', () => {
  it('신고 처리는 신고 내역, 경고는 받은 경고 탭으로', () => {
    expect(hrefOf('USER_REPORT', 'r1')).toBe('/me/settings/reports');
    expect(hrefOf('SANCTION', 's1')).toBe('/me/settings/reports?tab=warn');
  });
});
