/**
 * 신고 API — 백엔드 `MobileReportController` (`/app/api/v2/reports`).
 * - GET  /reports/reasons   신고 사유 선택지 [{ code, label }] (본사가 app-hub '데이터 관리 › 신고 사유' 에서 고쳐요)
 * - POST /reports           신고하기 { reasonCode, targetKind, targetId?, targetName, targetUserCode?, detail? } → 201 + 접수된 신고.
 *                           고를 수 없는 사유 · 나 자신 신고면 400, 없는 사용자 코드면 404
 * - GET  /me/reports?page=&size=  내가 한 신고 { rows, totalCount } — 최신 접수 순 (page 는 1부터, `MobileMyReportV2Controller`).
 *                           처리됐으면 resolvedAt · resultMemo(반려 사유 · 처리 메모, 제재를 걸어 처리했으면 null)
 * - GET  /me/sanctions?page=&size= 나에게 적용된 경고(제재) { rows, totalCount } — 최신순 (`MobileMySanctionV2Controller`).
 *                           신고자 · 처리한 직원은 오지 않아요
 * 확인 · 처리는 본사가 app-hub '신고 접수 관리' 에서 해요 (처리되면 신고자에게 '신고가 처리됐어요', 경고 대상에게 '경고를 받았어요' 알림).
 * 가짜 서버는 이 파일의 MOCK_REPORT_REASONS 를 읽고, 내 신고는 예시 + 이 기기에서 접수한 것, 받은 경고는 예시 한 건을 보여 줘요.
 */
import { http } from './client';
import { apiConfig } from './config';
import { ApiError } from './errors';
import { mock } from './mock';

type Opts = { signal?: AbortSignal };

/** 백엔드 MobileReportReasonResponse */
export type ReportReason = { code: string; label: string };

/** 백엔드 ReportTargetKind — 앱 신고 시트의 target.kind 를 대문자로 */
export type ReportTargetKind = 'POST' | 'COMMENT' | 'STORY' | 'MEMBER' | 'MEET' | 'CLUB' | 'CHALLENGE' | 'EVENT';

export type ReportCreate = {
  reasonCode: string;
  targetKind: ReportTargetKind;
  /** 신고한 글 · 댓글 · 스토리 id (사람 신고면 없어도 돼요) */
  targetId?: string | null;
  /** 앱에 보이던 대상 이름 */
  targetName: string;
  /** 대상 사용자 코드를 알면 (서버 글 · 댓글 · 프로필은 알아요. 기기에만 있는 예시 글 — 스토리 · 해외 동행 — 은 몰라서 비워요) */
  targetUserCode?: string | null;
  detail?: string | null;
};

/** 백엔드 MobileReportResponse */
export type Report = {
  id: string;
  reasonCode: string;
  reasonLabel: string;
  targetKind: ReportTargetKind;
  targetId: string | null;
  targetName: string;
  status: 'PENDING' | 'RESOLVED' | 'REJECTED';
  createdAt: string;
  /** 처리(처리 완료 · 반려) 시각 — 처리 대기면 null */
  resolvedAt: string | null;
  /** 처리 결과 메모 — 반려 사유 · 처리 메모. 없으면 null */
  resultMemo: string | null;
};

/** GET /me/reports 한 쪽 */
export type MyReportPage = { rows: Report[]; totalCount: number };

/** 신고한 것 종류 → 화면 글 ('댓글 · 11.12') */
export const REPORT_KIND_LABEL: Record<ReportTargetKind, string> = {
  POST: '글',
  COMMENT: '댓글',
  STORY: '스토리',
  MEMBER: '멤버',
  MEET: '번개',
  CLUB: '동아리',
  CHALLENGE: '챌린지',
  EVENT: '이벤트',
};

/** 처리 상태 → 화면 글 */
export const REPORT_STATUS_LABEL: Record<Report['status'], string> = {
  PENDING: '접수',
  RESOLVED: '처리 완료',
  REJECTED: '반려',
};

/** 백엔드 SanctionType — 지금 앱에 오는 건 경고(WARNING)뿐이에요 (나머지는 서버에 집행이 없어 걸 수 없어요) */
export type SanctionType = 'WARNING' | 'APP_ACCESS_BAN' | 'POST_RESTRICTION' | 'COMMENT_RESTRICTION';

/** 백엔드 MobileSanctionResponse — 나에게 적용된 경고(제재) 한 건 */
export type Sanction = {
  id: string;
  type: SanctionType;
  policyName: string;
  /** 본사가 남긴 이유 */
  memo: string;
  /** 신고 처리로 받았으면 그 신고 사유 라벨, 아니면 null */
  reasonLabel: string | null;
  startAt: string;
  /** 끝나는 때 — null 이면 기간 없음 */
  endAt: string | null;
  createdAt: string;
};

/** GET /me/sanctions 한 쪽 */
export type MySanctionPage = { rows: Sanction[]; totalCount: number };

/** 제재 종류 → 화면 글 ('경고 · 11.12') */
export const SANCTION_TYPE_LABEL: Record<SanctionType, string> = {
  WARNING: '경고',
  APP_ACCESS_BAN: '앱 이용 제한',
  POST_RESTRICTION: '글쓰기 제한',
  COMMENT_RESTRICTION: '댓글 제한',
};

/* ───────── 가짜 서버 ───────── */

export const MOCK_REPORT_REASONS: ReportReason[] = [
  { code: 'SPAM', label: '스팸 · 광고' },
  { code: 'ABUSE', label: '불쾌하거나 무례한 말' },
  { code: 'PRIVACY', label: '개인정보 노출' },
  { code: 'MEETUP_TROUBLE', label: '모임에서 불편한 일이 있었어요' },
  { code: 'ETC', label: '기타' },
];

let mockSeq = 0;

/** 가짜 서버의 내 신고 — 예시 두 건 위에 이 기기에서 접수한 신고가 쌓여요 (최신 순) */
const mockMine: Report[] = [
  {
    id: 'mock-report-sample-2',
    reasonCode: 'ABUSE',
    reasonLabel: '불쾌하거나 무례한 말',
    targetKind: 'COMMENT',
    targetId: 'c-sample',
    targetName: 'Jay',
    status: 'PENDING',
    createdAt: '2026-11-12T10:20:00+09:00',
    resolvedAt: null,
    resultMemo: null,
  },
  {
    id: 'mock-report-sample-1',
    reasonCode: 'SPAM',
    reasonLabel: '스팸 · 광고',
    targetKind: 'POST',
    targetId: 'p-sample',
    targetName: '익명 회원',
    status: 'RESOLVED',
    createdAt: '2026-11-09T21:05:00+09:00',
    resolvedAt: '2026-11-10T11:00:00+09:00',
    resultMemo: '확인 후 글을 내리고 작성자에게 안내했어요',
  },
];

/** 가짜 서버의 받은 경고 — 예시 한 건 */
const mockSanctions: Sanction[] = [
  {
    id: 'mock-sanction-sample-1',
    type: 'WARNING',
    policyName: '1차 경고',
    memo: '동아리 게시판에 광고성 글을 올려 1차 경고해요.',
    reasonLabel: '스팸 · 광고',
    startAt: '2026-11-15T14:30:00+09:00',
    endAt: null,
    createdAt: '2026-11-15T14:30:00+09:00',
  },
];

/* ───────── API ───────── */

/** GET /reports/reasons */
export function fetchReportReasons({ signal }: Opts = {}): Promise<ReportReason[]> {
  if (apiConfig.useMock) return mock('reportReasons', () => MOCK_REPORT_REASONS.map((r) => ({ ...r })));
  return http.get('/reports/reasons', { signal });
}

/** POST /reports */
export function createReport(body: ReportCreate): Promise<Report> {
  if (apiConfig.useMock)
    return mock('createReport', () => {
      const reason = MOCK_REPORT_REASONS.find((r) => r.code === body.reasonCode);
      if (!reason) throw new ApiError({ kind: 'client', status: 400, code: 'invalid_request', message: '고를 수 없는 신고 사유예요' });
      const saved: Report = {
        id: `mock-report-${++mockSeq}`,
        reasonCode: reason.code,
        reasonLabel: reason.label,
        targetKind: body.targetKind,
        targetId: body.targetId ?? null,
        targetName: body.targetName,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        resolvedAt: null,
        resultMemo: null,
      };
      mockMine.unshift(saved);
      return { ...saved };
    });
  return http.post('/reports', body);
}

/** GET /me/reports?page=&size= — 내가 한 신고, 최신 접수 순 (page 는 1부터) */
export function fetchMyReports({ page = 1, size = 30, signal }: Opts & { page?: number; size?: number } = {}): Promise<MyReportPage> {
  if (apiConfig.useMock)
    return mock('myReports', () => ({ rows: mockMine.slice((page - 1) * size, page * size).map((r) => ({ ...r })), totalCount: mockMine.length }));
  return http.get('/me/reports', { query: { page, size }, signal });
}

/** GET /me/sanctions?page=&size= — 나에게 적용된 경고, 최신순 (page 는 1부터) */
export function fetchMySanctions({ page = 1, size = 30, signal }: Opts & { page?: number; size?: number } = {}): Promise<MySanctionPage> {
  if (apiConfig.useMock)
    return mock('mySanctions', () => ({
      rows: mockSanctions.slice((page - 1) * size, page * size).map((r) => ({ ...r })),
      totalCount: mockSanctions.length,
    }));
  return http.get('/me/sanctions', { query: { page, size }, signal });
}
