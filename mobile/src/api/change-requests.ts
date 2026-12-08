/**
 * 연기 · 팀 · 지점 변경 신청 — `POST /app/api/v2/me/change-requests` · `GET /me/change-requests/history` · `PUT /me/change-requests/{id}/cancel?kind=`
 * (백엔드 MobileChangeRequestV2Controller · ChangeRequestV2CreateRequest · ChangeRequestV2Response).
 * 신청은 바로 바뀌지 않고 운영진 전산으로 넘어가 '대기'로 남아요 — 운영진이 승인 · 반려하면 알림으로 알려 줘요.
 * 서버는 종류마다 기존 신청 흐름으로 넘겨요: 연기 = 앱 v2 연기 신청 · 팀 변경 / 팀 추가 = 수업 변경 신청 · 지점 이동 = 지점 이동 신청.
 * 판정(남은 횟수 · 날짜 · 대기 중복)은 서버가 해요 — 막히면 서버 메시지(apiErrorMessage)로 안내해요.
 *
 * 가짜 서버는 components/account/store 의 신청 칸에 대기로 넣어요 (내 스터디 카드가 같이 봐요) — 그래서 신청할 때 표시용 글(summary)도 같이 넘겨요.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { cancelChangeRequest, submitChangeRequest, useChangeRequest } from '@/components/account/store';
import { addDays, fmtDay } from '@/data/account';

import type { ChangeCourseOption } from './change-form';
import { http } from './client';
import { apiConfig } from './config';
import { mock } from './mock';
import { queryKeys } from './queries';
import { changeFormKeys } from './use-change-form';

export type ChangeRequestKind = 'DEFERRAL' | 'COURSE_CHANGE' | 'BRANCH_TRANSFER';
export type ChangeRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELED';
export type CourseChangeType = 'SWAP' | 'ADD' | 'REMOVE';
/** 옮기기 전까지 — 지금 팀에서 듣다가(KEEP) · 쉬다가(HOLD, 홀딩). 지점 이동은 승인되면 그날부터 이동일 전날까지 홀딩돼요 (팀 바꾸기는 운영진이 보고 처리) */
export type PreMovePlan = 'KEEP' | 'HOLD';

/** 신청 본문 — kind 에 맞는 칸 하나만 (백엔드 ChangeRequestV2CreateRequest) */
export type ChangeRequestBody =
  | {
      kind: 'DEFERRAL';
      /** 앱 v2 연기 신청 본문 — 날짜는 'YYYY-MM-DD', 복귀일(종료일 + 1)을 보내요 */
      deferral: {
        membershipId: number;
        deferStartDate: string;
        returnDate: string;
        /** 신청서 reasons 의 code (DEFERRAL_REASON) */
        reasonCode: string;
        reason: string;
        returnChanges: { fromCourseId: string; toCourseId: string }[];
      };
    }
  | {
      kind: 'COURSE_CHANGE';
      /** 수업 변경 신청 본문 — 팀 변경 = SWAP(뺄 1 · 더할 1) · 팀 추가 = ADD(더할 것만) */
      courseChange: {
        type: CourseChangeType;
        effectiveDate: string;
        removeCourseIds: string[];
        addCourseIds: string[];
        reason?: string | null;
        /** 팀 변경(SWAP)만 — 적용일 전까지 지금 팀에서 들을지 쉴지 */
        preMovePlan?: PreMovePlan;
      };
    }
  | {
      kind: 'BRANCH_TRANSFER';
      /**
       * 옮겨 갈 지점(신청서 branches 의 code) · 이동일 — 보내는 지점은 서버가 정해요.
       * moves: 두 지점을 다니는 회원이 옮길 지점마다 (지금 지점 이름 → 새 지점 code · 하나 또는 둘). 서버는 아직 받지 않아요 (출시 땐 두 지점 신청이 꺼져 있어요)
       * preMovePlan: 이동일 전까지 지금 팀에서 들을지 쉴지 (지금 듣는 팀이 없으면 안 보내요)
       * targetCourseIds: 옮겨 갈 지점(targetBranchCode)에서 듣고 싶은 팀 — 지점 이동이 실행되면 그 팀에 배정돼요 (그 지점 수업이 아니면 404)
       */
      branchTransfer: {
        targetBranchCode: string;
        effectiveDate: string;
        moves?: { fromBranchName: string; targetBranchCode: string }[];
        preMovePlan?: PreMovePlan;
        targetCourseIds?: string[];
      };
    };

/** 서버 신청 한 건 (백엔드 ChangeRequestV2Response) — 그 종류에 없는 칸은 null · 빈 목록 */
export type ChangeRequestItem = {
  id: string;
  kind: ChangeRequestKind;
  status: ChangeRequestStatus;
  requestedAt: string;
  decidedAt: string | null;
  membershipName: string;
  /** 연기 시작일 · 수업 변경 적용일 · 지점 이동일 'YYYY-MM-DD' */
  startDate: string;
  /** 연기 복귀일 */
  returnDate: string | null;
  reasonLabel: string | null;
  reason: string | null;
  courseChangeType: CourseChangeType | null;
  /** 수업 변경 = 빼는 수업 · 연기 = 돌아올 때 옮기는 지금 수업 (to 와 같은 순서) */
  from: ChangeCourseOption[];
  /** 수업 변경 = 더하는 수업 · 연기 = 돌아올 때 옮겨 갈 수업 · 지점 이동 = 새 지점에서 듣고 싶은 팀 */
  to: ChangeCourseOption[];
  sourceBranchName: string | null;
  targetBranchName: string | null;
  rejectionReason: string | null;
  /** 팀 변경 · 지점 이동 — 옮기기 전까지 계획. 안 골랐으면 null */
  preMovePlan: PreMovePlan | null;
};

/** 표시용 글 — 가짜 서버가 내 스터디 카드에 그대로 남겨요 (진짜 서버는 안 보내요) */
export type ChangeRequestSummary = { label: string; txt: string; reason?: string };

export const changeRequestKeys = {
  history: ['me', 'change-requests', 'history'] as const,
};

/** POST /me/change-requests → 받은 신청 (PENDING) */
export function requestChange(body: ChangeRequestBody, summary: ChangeRequestSummary): Promise<unknown> {
  if (apiConfig.useMock) return mock('changeRequest', () => submitChangeRequest({ ...summary, msg: '' }));
  return http.post<ChangeRequestItem>('/me/change-requests', body);
}

/** PUT /me/change-requests/{id}/cancel?kind= — 대기 중인 내 신청 취소 */
export function cancelChange(id: string, kind: ChangeRequestKind): Promise<unknown> {
  if (apiConfig.useMock) return mock('changeRequestCancel', () => cancelChangeRequest());
  return http.put<ChangeRequestItem>(`/me/change-requests/${encodeURIComponent(id)}/cancel?kind=${kind}`);
}

/** 신청 · 취소 뒤에 다시 받을 것: 신청서(남은 횟수) · 마이(내 스터디) · 신청 목록 */
function useInvalidateChange() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: changeFormKeys.form }),
      queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
      queryClient.invalidateQueries({ queryKey: changeRequestKeys.history }),
    ]);
}

/** 신청 보내기 훅 (신청 확인 화면) — 실패는 호출한 화면이 서버 메시지로 안내해요 */
export function useRequestChange() {
  const invalidate = useInvalidateChange();
  return useMutation({
    mutationFn: ({ body, summary }: { body: ChangeRequestBody; summary: ChangeRequestSummary }) => requestChange(body, summary),
    onSuccess: invalidate,
  });
}

/** 대기 중인 신청 취소 훅 (내 스터디 카드) */
export function useCancelChange() {
  const invalidate = useInvalidateChange();
  return useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: ChangeRequestKind }) => cancelChange(id, kind),
    onSuccess: invalidate,
  });
}

// ---------- 신청 목록 (내 스터디 카드 '확인 중' · 내 스터디 › 지난 신청) ----------

/** 신청 하나 (화면 모양) — txt 는 RequestSummary 가 읽는 신청 글 */
export type ChangeHistoryItem = {
  id: string;
  kind: ChangeRequestKind;
  /** '연기' · '연기 · 팀 변경' · '팀 변경' · '팀 추가' · '팀 빼기' · '지점 이동' */
  label: string;
  txt: string;
  /** 신청한 날 'YYYY-MM-DD' */
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected' | 'canceled';
  /** 반려 사유 (운영진이 남긴 말) */
  reason?: string;
};

/** 기기 날짜 → 서버 날짜 'YYYY-MM-DD' (신청 본문) */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 'YYYY-MM-DD' → 그날 0시 (기기 시간대) */
const toDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
/** ISO 시각 → 기기 날짜 'YYYY-MM-DD' */
const dayOf = (iso: string) => isoDay(new Date(iso));
const titles = (cs: ChangeCourseOption[]) => cs.map((c) => c.title).join(' · ');
const COURSE_LABEL: Record<CourseChangeType, string> = { SWAP: '팀 변경', ADD: '팀 추가', REMOVE: '팀 빼기' };
/** 옮기기 전까지 한 줄 (신청 화면의 '옮기기 전까지는요?'에서 고른 값) */
const PLAN_LINE: Record<PreMovePlan, string> = { KEEP: '그 전까지 지금 팀에서 들어요', HOLD: '그 전까지 쉬어요 (홀딩)' };
const planLine = (p: PreMovePlan | null) => (p ? `\n${PLAN_LINE[p]}` : '');

/** 서버 신청 → 화면 신청 글 (신청 화면이 만드는 글과 같은 모양 · RequestSummary 가 줄을 나눠 보여요) */
export function toHistoryItem(r: ChangeRequestItem): ChangeHistoryItem {
  const st = toDate(r.startDate);
  let label: string;
  let txt: string;
  if (r.kind === 'DEFERRAL') {
    const rt = r.returnDate ? toDate(r.returnDate) : st;
    const days = Math.round((rt.getTime() - st.getTime()) / 864e5);
    const moves = r.from.map((c, i) => `${c.title} → ${r.to[i]?.title ?? ''}`).join(' · ');
    label = r.from.length ? '연기 · 팀 변경' : '연기';
    txt = `${days}일 연기 · ${fmtDay(st)}~${fmtDay(addDays(rt, -1))} · ${fmtDay(rt)} 복귀${moves ? ` · 복귀 후 ${moves}` : ''}`;
  } else if (r.kind === 'COURSE_CHANGE') {
    const type = r.courseChangeType ?? 'SWAP';
    label = COURSE_LABEL[type];
    txt =
      type === 'SWAP'
        ? `${titles(r.from)} → ${titles(r.to)}\n${fmtDay(st)}부터 뉴 팀${planLine(r.preMovePlan)}`
        : type === 'ADD'
          ? `${fmtDay(st)}부터 ${titles(r.to)} 수업을 더해요`
          : `${fmtDay(st)}부터 ${titles(r.from)} 수업을 빼요`;
  } else {
    label = '지점 이동';
    txt = `${fmtDay(st)}부터 ${r.targetBranchName ?? ''}${r.sourceBranchName ? ` · ${r.sourceBranchName}에서 옮겨요` : ''}${r.to.length ? `\n듣고 싶은 팀 ${titles(r.to)}` : ''}${planLine(r.preMovePlan)}`;
  }
  return {
    id: r.id,
    kind: r.kind,
    label,
    txt,
    requestedAt: dayOf(r.requestedAt),
    status: r.status.toLowerCase() as ChangeHistoryItem['status'],
    reason: r.rejectionReason ?? undefined,
  };
}

/** GET /me/change-requests/history — 연기 · 팀 변경 · 지점 이동 신청 전부(대기 포함) 최근 순. 가짜 서버: 아래 예시 3건 */
export function fetchChangeRequests(): Promise<ChangeRequestItem[]> {
  if (apiConfig.useMock) return mock('changeHistory', () => SAMPLE_HISTORY);
  return http.get<ChangeRequestItem[]>('/me/change-requests/history');
}

/** 지난 신청 (승인 · 반려 · 취소) — 확인 중인 신청은 내 스터디 카드가 따로 보여요 */
export function useChangeHistory() {
  return useQuery({
    queryKey: changeRequestKeys.history,
    queryFn: fetchChangeRequests,
    select: (rows) => rows.map(toHistoryItem).filter((h) => h.status !== 'pending'),
  });
}

/**
 * 확인 중인 신청 (가장 최근 대기 1건) — 내 스터디 카드 '○○ 신청 · 운영진 확인 중' + [신청 취소].
 * 가짜 서버는 기기 신청 칸(store), 진짜 서버는 신청 목록의 대기 건이에요.
 */
export function usePendingChange(): ChangeHistoryItem | null {
  const saved = useChangeRequest();
  const q = useQuery({
    queryKey: changeRequestKeys.history,
    queryFn: fetchChangeRequests,
    enabled: !apiConfig.useMock,
    select: (rows) => rows.map(toHistoryItem).find((h) => h.status === 'pending') ?? null,
  });
  if (apiConfig.useMock) {
    return saved?.status === 'pending' ? { id: 'local', kind: 'DEFERRAL', label: saved.label, txt: saved.txt, requestedAt: '', status: 'pending' } : null;
  }
  return q.data ?? null;
}

/** 예시 (목업) — 신청 글 모양은 me/change 가 만드는 것과 같아요 */
const course = (title: string, branchName = '하남점'): ChangeCourseOption => ({ courseId: title, title, languageLabel: '영어', days: [], time: '', branchCode: branchName, branchName });
const SAMPLE_HISTORY: ChangeRequestItem[] = [
  {
    id: 'h3',
    kind: 'DEFERRAL',
    status: 'APPROVED',
    requestedAt: '2026-09-18T01:00:00Z',
    decidedAt: null,
    membershipName: '6개월권',
    startDate: '2026-10-05',
    returnDate: '2026-10-19',
    reasonLabel: '출장',
    reason: '해외 출장이 잡혔어요',
    courseChangeType: null,
    from: [],
    to: [],
    sourceBranchName: '하남점',
    targetBranchName: null,
    rejectionReason: null,
    preMovePlan: null,
  },
  {
    id: 'h2',
    kind: 'BRANCH_TRANSFER',
    status: 'REJECTED',
    requestedAt: '2026-08-12T01:00:00Z',
    decidedAt: null,
    membershipName: '6개월권',
    startDate: '2026-09-05',
    returnDate: null,
    reasonLabel: null,
    reason: null,
    courseChangeType: null,
    from: [],
    to: [],
    sourceBranchName: '하남점',
    targetBranchName: '강남점',
    rejectionReason: '강남점 일본어 토요일 팀 자리가 다 찼어요. 다른 시간으로 다시 신청해 주세요.',
    preMovePlan: null,
  },
  {
    id: 'h1',
    kind: 'COURSE_CHANGE',
    status: 'APPROVED',
    requestedAt: '2026-07-10T01:00:00Z',
    decidedAt: null,
    membershipName: '6개월권',
    startDate: '2026-07-27',
    returnDate: null,
    reasonLabel: null,
    reason: null,
    courseChangeType: 'SWAP',
    from: [course('영어 월수 7시 30분')],
    to: [course('영어 월수 9시')],
    sourceBranchName: '하남점',
    targetBranchName: null,
    rejectionReason: null,
    preMovePlan: null,
  },
  // 지난 신청 [더 보기]를 볼 수 있게 예전 신청 몇 건 더 (5건이 넘어요)
  { id: 'h0', kind: 'DEFERRAL', status: 'APPROVED', requestedAt: '2026-05-20T01:00:00Z', decidedAt: null, membershipName: '6개월권', startDate: '2026-06-01', returnDate: '2026-06-15', reasonLabel: '여행', reason: '가족 여행', courseChangeType: null, from: [], to: [], sourceBranchName: '하남점', targetBranchName: null, rejectionReason: null, preMovePlan: null },
  { id: 'h-1', kind: 'COURSE_CHANGE', status: 'CANCELED', requestedAt: '2026-04-08T01:00:00Z', decidedAt: null, membershipName: '6개월권', startDate: '2026-04-27', returnDate: null, reasonLabel: null, reason: null, courseChangeType: 'SWAP', from: [course('영어 화목 7시 30분')], to: [course('영어 화목 9시')], sourceBranchName: '하남점', targetBranchName: null, rejectionReason: null, preMovePlan: null },
  { id: 'h-2', kind: 'DEFERRAL', status: 'REJECTED', requestedAt: '2026-03-02T01:00:00Z', decidedAt: null, membershipName: '6개월권', startDate: '2026-03-09', returnDate: '2026-03-23', reasonLabel: '개인 사정', reason: '이사 준비', courseChangeType: null, from: [], to: [], sourceBranchName: '하남점', targetBranchName: null, rejectionReason: '연기는 시작일 2주 전에 신청해 주세요.', preMovePlan: null },
];
