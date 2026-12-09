/**
 * 프로스 노트 쓰기 훅 — 화면(app/(app)/me/notes/write.tsx · 홈 띠 · 마이 카드)은 여기서 받은 값만 그려요.
 * 답을 쓰는 중이거나 보내기를 예약해 두면 2초마다 다시 받아 답이 달리는 걸 보여 줘요.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { apiConfig } from './config';
import {
  addQuestion,
  discardNote,
  moveSeat,
  editAnswer,
  editQuestion,
  fetchCurrentDraft,
  fetchUnsentNotes,
  fetchWriteNote,
  removeQuestion,
  restoreQuestion,
  retryQuestion,
  sendNote,
  startDraft,
  subscribeMockNotes,
  type WriteNote,
  type WriteQuestion,
} from './pro-note-write';
import { queryKeys } from './queries';
import { prosNoteWriteKeys } from './use-pros-note-write';
import { MOVE_SEAT_KEY, useTodayCourses } from './use-today-courses';
import { loadedOnly } from './query-client';

const POLL_MS = 2000;

/** 아직 답을 기다리는 게 있으면 다시 받아요 (답 쓰는 중 · 보내기 예약) */
const waiting = (n: WriteNote | null | undefined) => !!n && (n.questions.some((x) => x.status === 'ANSWERING') || !!n.sendRequestedAt);

/** 가짜 서버는 답이 달리면 바로 다시 받아요 (기다리지 않게) */
function useMockRefresh() {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!apiConfig.useMock) return;
    return subscribeMockNotes(() => void queryClient.invalidateQueries({ queryKey: queryKeys.proNoteAll }));
  }, [queryClient]);
}

/** 노트 한 장 */
export function useWriteNote(id: string | null) {
  useMockRefresh();
  return useQuery({
    queryKey: queryKeys.proNoteWrite(id ?? ''),
    queryFn: ({ signal }) => fetchWriteNote(id ?? '', { signal }),
    enabled: !!id,
    refetchInterval: (q) => (waiting(q.state.data) ? POLL_MS : false),
  });
}

/** 오늘 쓰던 노트 (없으면 null) — 홈 '노트 이어 쓰기' */
export function useCurrentDraft(enabled = true) {
  useMockRefresh();
  return useQuery({ queryKey: queryKeys.proNoteDraft, queryFn: ({ signal }) => fetchCurrentDraft({ signal }), enabled });
}

/** 수업이 끝났는데 안 보낸 노트 — 홈 · 노트 쓰기 위 '지난 수업 노트 보내기' 띠 */
export function useUnsentNotes(enabled = true) {
  useMockRefresh();
  return useQuery({ queryKey: queryKeys.proNoteUnsent, queryFn: ({ signal }) => fetchUnsentNotes({ signal }), enabled });
}

/** 노트 열기 (오늘 쓰던 게 있으면 그것) — 프로 출석 체크 뒤 · 홈 버튼 */
export function useStartDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startDraft,
    onSuccess: (note) => {
      queryClient.setQueryData(queryKeys.proNoteWrite(note.id), note);
      void queryClient.invalidateQueries({ queryKey: queryKeys.proNoteDraft });
      void queryClient.invalidateQueries({ queryKey: prosNoteWriteKeys.drafts });
    },
  });
}

/** 노트 바꾸기 뒤 다시 받는 것 — 그 노트 · 띠 · 마이 노트 목록 · '쓰는 중' 칸 */
const refreshNotes = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.proNoteAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.prosNotesAll }),
    queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
    queryClient.invalidateQueries({ queryKey: prosNoteWriteKeys.drafts }),
  ]);

/**
 * 노트 안의 바꾸기 (질문 등록 · 고치기 · 지우기 · 보내기 …) — 끝나면 그 노트 · 띠 · 마이 노트 목록을 다시 받아요.
 * 노트 목록 위 '쓰는 중' 칸(GET /me/pros-notes/drafts — 질문 수 · 보냈으면 빠져요)도 같이.
 */
function useNoteMutation<A, R>(noteId: string, fn: (noteId: string, a: A) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (a: A) => fn(noteId, a),
    onSettled: () => refreshNotes(queryClient),
  });
}

/**
 * 질문 카드를 바로 바꾸는 노트 바꾸기 — edit(노트)로 캐시를 먼저 바꾸고, 실패하면 누르기 전 노트로 되돌려요.
 * 받는 중인 노트(2초마다 다시 받기)가 옛 값으로 덮지 않게 먼저 멈춰요.
 */
function useOptimisticNoteMutation<A, R>(noteId: string, fn: (noteId: string, a: A) => Promise<R>, edit: (n: WriteNote, a: A) => WriteNote) {
  const queryClient = useQueryClient();
  const key = queryKeys.proNoteWrite(noteId);
  return useMutation({
    mutationFn: (a: A) => fn(noteId, a),
    onMutate: async (a: A) => {
      await queryClient.cancelQueries({ queryKey: key, ...loadedOnly });
      const prev = queryClient.getQueryData<WriteNote>(key);
      if (prev) queryClient.setQueryData<WriteNote>(key, edit(prev, a));
      return { prev };
    },
    onError: (_e, _a, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(key, ctx.prev);
    },
    onSettled: () => refreshNotes(queryClient),
  });
}

const newRequestId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** 임시 카드(서버 답 전) — 고치기 · 지우기를 막아요 */
export const isPendingQuestion = (q: WriteQuestion) => q.id.startsWith('tmp-');

/** 같은 질문을 두 번 등록하지 않게 서버에 함께 보내는 번호 */
export const newQuestionRequestId = newRequestId;

/**
 * 질문 등록 — 서버는 AI 답이 올 때까지 기다렸다 돌려줘요. 그동안 '답을 쓰고 있어요' 임시 카드를 바로 붙여 두고,
 * 프로는 다음 질문을 이어서 등록할 수 있어요 (여러 개가 동시에 기다려도 돼요).
 */
export function useAddQuestion(noteId: string) {
  const queryClient = useQueryClient();
  const key = queryKeys.proNoteWrite(noteId);
  return useMutation({
    mutationFn: ({ question, requestId }: { question: string; requestId: string }) => addQuestion(noteId, question, requestId),
    onMutate: async ({ question, requestId }) => {
      await queryClient.cancelQueries({ queryKey: key, ...loadedOnly });
      const temp: WriteQuestion = { id: `tmp-${requestId}`, question, answer: null, status: 'ANSWERING', askedAt: new Date().toISOString() };
      queryClient.setQueryData<WriteNote>(key, (n) => (n ? { ...n, questions: [...n.questions, temp] } : n));
      return { tempId: temp.id };
    },
    onSuccess: (item, _v, ctx) => queryClient.setQueryData<WriteNote>(key, (n) => (n ? { ...n, questions: n.questions.map((x) => (x.id === ctx?.tempId ? item : x)) } : n)),
    onError: (_e, _v, ctx) => queryClient.setQueryData<WriteNote>(key, (n) => (n ? { ...n, questions: n.questions.filter((x) => x.id !== ctx?.tempId) } : n)),
    onSettled: () => refreshNotes(queryClient),
  });
}

export const useEditQuestion = (noteId: string) => useNoteMutation(noteId, (id, v: { questionId: string; question: string }) => editQuestion(id, v.questionId, v.question));
export const useEditAnswer = (noteId: string) => useNoteMutation(noteId, (id, v: { questionId: string; answer: string }) => editAnswer(id, v.questionId, v.answer));
/** 다시 답 받기 — 누르자마자 그 카드를 '답을 쓰고 있어요'로 (답이 오면 2초 다시 받기가 채워요) */
export const useRetryQuestion = (noteId: string) =>
  useOptimisticNoteMutation(
    noteId,
    (id, questionId: string) => retryQuestion(id, questionId),
    (n, questionId) => ({ ...n, questions: n.questions.map((x) => (x.id === questionId ? { ...x, status: 'ANSWERING', answer: null } : x)) }),
  );
/** 질문 지우기 — 카드를 바로 빼요 */
export const useRemoveQuestion = (noteId: string) =>
  useOptimisticNoteMutation(
    noteId,
    (id, questionId: string) => removeQuestion(id, questionId),
    (n, questionId) => ({ ...n, questions: n.questions.filter((x) => x.id !== questionId) }),
  );
/** 지운 질문 되돌리기 — 지운 카드(item)를 원래 자리(index)에 바로 다시 끼워요 */
export const useRestoreQuestion = (noteId: string) =>
  useOptimisticNoteMutation(
    noteId,
    (id, { item }: { item: WriteQuestion; index: number }) => restoreQuestion(id, item.id),
    (n, { item, index }) =>
      n.questions.some((x) => x.id === item.id)
        ? n
        : { ...n, questions: [...n.questions.slice(0, index), item, ...n.questions.slice(index)] },
  );
export const useSendNote = (noteId: string) => useNoteMutation(noteId, (id, opts: { excludeFailed?: boolean; farewell?: string }) => sendNote(id, opts));
export const useDiscardNote = (noteId: string) => useNoteMutation(noteId, (id, _: void) => discardNote(id));

/**
 * 이 노트 수업의 오늘 회차 id — 자리 이동에 써요 (오늘 스터디 GET /me/courses/today 에서 찾아요).
 * 못 찾으면 null(자리 이동 버튼을 숨겨요). 가짜 서버는 늘 있어요.
 */
export function useNoteSessionId(note: WriteNote) {
  const today = useTodayCourses();
  const found = today.courses.find((c) => c.courseId === note.course.courseId && c.checkedIn)?.sessionId ?? null;
  return found ?? (apiConfig.useMock ? 'mock-session' : null);
}

/** 자리 이동 — 끝나면 노트 · 띠 · 받은 노트 목록 · 오늘 스터디를 다시 받아요 */
export function useMoveSeat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: MOVE_SEAT_KEY,
    mutationFn: ({ sessionId, qr, role = 'LEADER' }: { sessionId: string; qr: string; role?: 'LEADER' | 'MEMBER' }) => moveSeat(sessionId, qr, role),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.proNoteAll }),
        queryClient.invalidateQueries({ queryKey: queryKeys.prosNotesAll }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myPage }),
        queryClient.invalidateQueries({ queryKey: queryKeys.todayCourses }),
        queryClient.invalidateQueries({ queryKey: prosNoteWriteKeys.drafts }),
      ]),
  });
}

/* ───────── 화면에 쓰는 판정 (계산은 여기서) ───────── */

export type NoteSummary = {
  sent: boolean;
  answering: number;
  failed: number;
  /** 보내기를 눌러 두고 답을 기다리는 중 */
  queued: boolean;
  /** 보낸 뒤 더하거나 고친 게 아직 안 나갔어요 */
  changed: boolean;
  /** 보낸 뒤 늦게 출석해서 아직 노트를 못 받은 사람 */
  newcomers: number;
  /** 이미 노트를 받은 사람 */
  received: number;
  /** 보내기를 누를 수 있어요 (질문 1개 이상 · 받는 사람 1명 이상 · 예약 중 아님 · 보낸 노트면 고친 게 있거나 새로 온 사람이 있을 때) */
  canSend: boolean;
  /** 출석한 사람이 없을 때만 버릴 수 있어요 (보낸 노트는 못 버려요) */
  canDiscard: boolean;
  /** 지난 수업 노트 */
  past: boolean;
};

export function summarize(n: WriteNote, today: string): NoteSummary {
  const sent = n.status === 'SENT';
  const answering = n.questions.filter((x) => x.status === 'ANSWERING').length;
  const failed = n.questions.filter((x) => x.status === 'FAILED').length;
  const queued = !!n.sendRequestedAt;
  const changed = sent && !!n.changedSinceSent;
  const newcomers = sent ? n.attendees.filter((a) => !a.receivedAt).length : 0;
  const received = sent ? n.attendees.length - newcomers : 0;
  return {
    sent,
    answering,
    failed,
    queued,
    changed,
    newcomers,
    received,
    canSend: n.questions.length > 0 && n.attendees.length > 0 && !queued && (!sent || changed || newcomers > 0),
    canDiscard: !sent && n.attendees.length === 0,
    past: n.course.date < today,
  };
}

/**
 * 답 글과 예문 — 서버 예문(examples)이 있으면 그것을 따로 그려요.
 * 없으면 옛 답(예문이 답 글 끝 '예) …' 줄에 섞여 있던 때 · 가짜 서버)의 그 줄을 예문 하나로 떼어 그려요.
 */
export function splitAnswer(q: WriteQuestion): { body: string; examples: string[] } {
  const a = q.answer ?? '';
  if (q.examples?.length) return { body: a, examples: q.examples };
  const m = a.match(/^([\s\S]*?)\n예\)\s*(.+)$/);
  return m ? { body: m[1].trim(), examples: [m[2].trim()] } : { body: a, examples: [] };
}
