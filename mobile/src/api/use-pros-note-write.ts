/**
 * PRO'S NOTE 쓰기 (리더) 훅 — 회차로 노트를 열고, 질문 등록 · 고치기 · 답 다시 받기 · 지우기를 서로 기다리지 않고 함께 보내요.
 * 화면엔 서버 질문 뒤에 아직 서버 id 가 없는 '등록 중' 질문을 이어 붙여 보여요 (옛 앱 data/prosNote.ts useProsNoteLiveSession 을 옮김).
 * 등록 중 질문 · 요청 실패 사유는 캐시에 둬서, 화면을 나갔다 와도 진행 중 요청 결과가 합쳐져요.
 */
import { queryOptions, useIsMutating, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { apiErrorMessage } from './errors';
import {
  addProsNoteQuestion,
  discardProsNote,
  editProsNoteQuestion,
  fetchProsNoteDrafts,
  openProsNote,
  removeProsNoteQuestion,
  retryProsNoteQuestion,
  sendProsNote,
  type ProsNoteDraft,
  type ProsNoteQuestion,
} from './pros-note-write';
import type { ProsNoteAnswerStatus } from './pros-notes';
import { queryKeys } from './queries';

export const prosNoteWriteKeys = {
  /** 회차 하나의 내 노트 (초안) */
  draft: (sessionId: string) => ['me', 'pros-note-session', sessionId] as const,
  /** 등록 중 질문 · 실패 사유 — 서버엔 없는 앱 상태 */
  pending: (sessionId: string) => ['me', 'pros-note-session', sessionId, 'pending'] as const,
  errors: (sessionId: string) => ['me', 'pros-note-session', sessionId, 'errors'] as const,
  /** 아직 안 보낸 내 노트 목록 */
  drafts: ['me', 'pros-note-drafts'] as const,
};

/** 질문 요청 공통 키 — 진행 중 개수로 '다 끝났으면 서버 순서로 맞추기'를 정해요 */
const QUESTION_OP = ['pros-note-question'] as const;
/** 다른 기기 · 늦은 답을 따라가는 간격 (내 요청이 없을 때만) */
const ANSWERING_POLL_MS = 3000;

export const prosNoteDraftQuery = (sessionId: string) =>
  queryOptions({ queryKey: prosNoteWriteKeys.draft(sessionId), queryFn: () => openProsNote(sessionId) });

export const prosNoteDraftsQuery = () =>
  queryOptions({ queryKey: prosNoteWriteKeys.drafts, queryFn: ({ signal }) => fetchProsNoteDrafts({ signal }) });

/** 노트 목록 위 '쓰는 중' 칸 — 아직 안 보낸 내 노트 (리더가 아니면 빈 목록) */
export function useProsNoteDrafts() {
  return useQuery(prosNoteDraftsQuery());
}

type Pending = { tempId: string; question: string; status: ProsNoteAnswerStatus; requestError: string | null };

/** 화면 질문 한 줄 — 서버 질문이거나 등록 중 질문 */
export type NoteWriteItem = {
  /** 목록 key — 서버 질문은 id, 등록 중은 임시 id */
  key: string;
  /** 서버 질문 id — 등록 중이면 null */
  questionId: string | null;
  question: string;
  answer: string | null;
  status: ProsNoteAnswerStatus;
  /** 요청 자체가 실패한 사유 (인터넷 등). AI 가 답을 못 만든 건 status FAILED 로만 와요 */
  requestError: string | null;
};

export const isAnswered = (i: { status: ProsNoteAnswerStatus }) => i.status === 'ANSWERED';
export const isAnswering = (i: { status: ProsNoteAnswerStatus }) => i.status === 'ANSWERING';

/** 작성 중인 노트 하나 (회차 기준) */
export function useProsNoteWrite(sessionId: string) {
  const qc = useQueryClient();
  const inFlight = useIsMutating({ mutationKey: QUESTION_OP });
  const draftQuery = useQuery({
    ...prosNoteDraftQuery(sessionId),
    // 내 요청이 진행 중이면 낙관적 상태를 덮지 않게 다시 받지 않아요
    refetchOnWindowFocus: false,
    refetchInterval: (q) => (inFlight === 0 && q.state.data?.questions.some(isAnswering) ? ANSWERING_POLL_MS : false),
  });
  const pending = useQuery({ queryKey: prosNoteWriteKeys.pending(sessionId), queryFn: (): Pending[] => [], initialData: [], enabled: false }).data;
  const errors = useQuery({ queryKey: prosNoteWriteKeys.errors(sessionId), queryFn: (): Record<string, string> => ({}), initialData: {}, enabled: false }).data;

  const draft = draftQuery.data ?? null;
  const noteId = draft?.id ?? null;
  const c = useMemo(() => cache(qc, sessionId), [qc, sessionId]);

  const add = useMutation({ mutationKey: QUESTION_OP, mutationFn: (v: { noteId: string; question: string }) => addProsNoteQuestion(v.noteId, v.question), onSettled: c.resyncWhenIdle });
  const edit = useMutation({ mutationKey: QUESTION_OP, mutationFn: (v: { noteId: string; questionId: string; question: string }) => editProsNoteQuestion(v.noteId, v.questionId, v.question), onSettled: c.resyncWhenIdle });
  const retry = useMutation({ mutationKey: QUESTION_OP, mutationFn: (v: { noteId: string; questionId: string }) => retryProsNoteQuestion(v.noteId, v.questionId), onSettled: c.resyncWhenIdle });
  const remove = useMutation({ mutationKey: QUESTION_OP, mutationFn: (v: { noteId: string; questionId: string }) => removeProsNoteQuestion(v.noteId, v.questionId), onSettled: c.resyncWhenIdle });
  const send = useMutation({
    mutationFn: (id: string) => sendProsNote(id),
    onSuccess: (detail) => {
      qc.setQueryData(queryKeys.prosNote(detail.note.id), detail);
      c.clear();
      void qc.invalidateQueries({ queryKey: prosNoteWriteKeys.drafts });
      void qc.invalidateQueries({ queryKey: queryKeys.prosNotesAll });
    },
  });
  const discard = useMutation({
    mutationFn: (id: string) => discardProsNote(id),
    onSuccess: () => {
      c.clear();
      void qc.invalidateQueries({ queryKey: prosNoteWriteKeys.drafts });
    },
  });

  /** 등록 중 질문을 서버로 — 기다리지 않아요 (여러 개면 함께) */
  const submitPending = useCallback(
    (tempId: string, question: string) => {
      if (!noteId) return;
      c.updatePending((l) => l.map((p) => (p.tempId === tempId ? { ...p, status: 'ANSWERING', requestError: null } : p)));
      add
        .mutateAsync({ noteId, question })
        .then((saved) => {
          c.upsert(saved);
          c.updatePending((l) => l.filter((p) => p.tempId !== tempId));
        })
        .catch((e: unknown) => c.updatePending((l) => l.map((p) => (p.tempId === tempId ? { ...p, status: 'FAILED', requestError: apiErrorMessage(e) } : p))));
    },
    [noteId, add, c],
  );

  const addQuestion = useCallback(
    (text: string) => {
      const question = text.trim();
      if (!question || !noteId) return;
      const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      c.updatePending((l) => [...l, { tempId, question, status: 'ANSWERING', requestError: null }]);
      submitPending(tempId, question);
    },
    [noteId, c, submitPending],
  );

  /** 서버 질문을 바꾸는 요청 공통 — 바로 '답 받는 중'으로 보이고, 요청이 실패하면 되돌려 사유를 붙여요 */
  const runOp = useCallback(
    (questionId: string, optimistic: Partial<ProsNoteQuestion>, request: () => Promise<ProsNoteQuestion>) => {
      const prev = c.find(questionId);
      if (!prev) return;
      c.setError(questionId, null);
      c.upsert({ ...prev, ...optimistic, status: 'ANSWERING', answer: null });
      request()
        .then(c.upsert)
        .catch((e: unknown) => {
          c.upsert(prev);
          c.setError(questionId, apiErrorMessage(e));
        });
    },
    [c],
  );

  const editQuestion = useCallback(
    (questionId: string, text: string) => {
      const question = text.trim();
      if (!question || !noteId) return;
      runOp(questionId, { question }, () => edit.mutateAsync({ noteId, questionId, question }));
    },
    [noteId, edit, runOp],
  );

  /** 다시 받기 — 서버 질문이면 retry, 등록 요청부터 실패한 질문이면 등록을 다시 보내요 */
  const retryItem = useCallback(
    (item: NoteWriteItem) => {
      if (!noteId) return;
      if (item.questionId === null) return submitPending(item.key, item.question);
      const questionId = item.questionId;
      runOp(questionId, {}, () => retry.mutateAsync({ noteId, questionId }));
    },
    [noteId, retry, runOp, submitPending],
  );

  /** 지우기 — 바로 빼고, 실패하면 그 자리에 되돌려요. 등록 중 질문은 목록에서만 빼요 */
  const removeItem = useCallback(
    (item: NoteWriteItem) => {
      if (item.questionId === null) return c.updatePending((l) => l.filter((p) => p.tempId !== item.key));
      if (!noteId) return;
      const questionId = item.questionId;
      const list = qc.getQueryData<ProsNoteDraft>(prosNoteWriteKeys.draft(sessionId))?.questions ?? [];
      const index = list.findIndex((q) => q.id === questionId);
      const removed = list[index];
      if (!removed) return;
      c.setQuestions((l) => l.filter((q) => q.id !== questionId));
      remove.mutateAsync({ noteId, questionId }).catch((e: unknown) => {
        // 지운 질문 하나만 제자리에 — 그사이 도착한 다른 답을 덮지 않게
        c.setQuestions((l) => (l.some((q) => q.id === questionId) ? l : [...l.slice(0, index), removed, ...l.slice(index)]));
        c.setError(questionId, apiErrorMessage(e));
      });
    },
    [noteId, remove, c, qc, sessionId],
  );

  const items = mergeItems(draft?.questions ?? [], pending, errors);
  const answering = items.filter(isAnswering).length;
  const failed = items.filter((i) => i.status === 'FAILED').length;
  const busy = send.isPending || discard.isPending;

  return {
    draftQuery,
    draft,
    items,
    answering,
    failed,
    addQuestion,
    editQuestion,
    retryItem,
    removeItem,
    /** 반에 보내기 — 보낸 노트 id. 실패는 던져요(화면이 알려요) */
    send: async () => {
      if (!noteId) throw new Error('작성 중인 노트가 없어요.');
      return (await send.mutateAsync(noteId)).note.id;
    },
    discard: async () => {
      if (noteId) await discard.mutateAsync(noteId);
    },
    busy,
    /** 서버에 없는 질문(등록 실패) 수 — 나가면 사라져요 */
    unregistered: pending.filter((p) => p.status === 'FAILED').length,
    /** 나갈 때 등록 못 한 질문 버리기 (진행 중 등록은 그대로 둬요) */
    dropUnregistered: () => c.updatePending((l) => l.filter((p) => p.status !== 'FAILED')),
    /** AI 를 부르는 일(등록 · 고치기 · 다시 받기)은 수업 날만 */
    canAsk: !!draft && !draft.closed && !busy,
    canEdit: (i: NoteWriteItem) => !!draft && !draft.closed && i.questionId !== null && !isAnswering(i) && !busy,
    /** 질문이 하나 이상이고 모두 답을 받았고, 진행 중 요청이 없을 때만 */
    canSend: items.length > 0 && items.every(isAnswered) && inFlight === 0 && !busy,
  };
}

/** 이 회차 캐시 조작 — 초안 · 등록 중 · 실패 사유 */
function cache(qc: QueryClient, sessionId: string) {
  const draftKey = prosNoteWriteKeys.draft(sessionId);
  const setQuestions = (update: (l: ProsNoteQuestion[]) => ProsNoteQuestion[]) => {
    // 늦게 온 초안 조회가 방금 바꾼 질문을 덮지 않게
    void qc.cancelQueries({ queryKey: draftKey, exact: true });
    qc.setQueryData<ProsNoteDraft>(draftKey, (d) => (d ? { ...d, questions: update(d.questions) } : d));
  };
  return {
    setQuestions,
    find: (id: string) => qc.getQueryData<ProsNoteDraft>(draftKey)?.questions.find((q) => q.id === id),
    /** 서버가 돌려준 질문 반영 — 있으면 바꾸고 없으면 맨 뒤에 */
    upsert: (q: ProsNoteQuestion) => setQuestions((l) => (l.some((x) => x.id === q.id) ? l.map((x) => (x.id === q.id ? q : x)) : [...l, q])),
    updatePending: (update: (l: Pending[]) => Pending[]) => qc.setQueryData<Pending[]>(prosNoteWriteKeys.pending(sessionId), (l) => update(l ?? [])),
    setError: (id: string, message: string | null) =>
      qc.setQueryData<Record<string, string>>(prosNoteWriteKeys.errors(sessionId), (e) => {
        const next = { ...(e ?? {}) };
        if (message === null) delete next[id];
        else next[id] = message;
        return next;
      }),
    /** 진행 중 질문 요청이 다 끝나면 서버 순서 · 상태로 맞춰요 (이 요청은 아직 진행 중으로 세요) */
    resyncWhenIdle: () => {
      if (qc.isMutating({ mutationKey: QUESTION_OP }) <= 1) void qc.invalidateQueries({ queryKey: draftKey, exact: true });
    },
    /** 보냈거나 버렸을 때 — 이 회차 쓰기 캐시를 비워요 */
    clear: () => {
      qc.removeQueries({ queryKey: draftKey, exact: true });
      qc.setQueryData(prosNoteWriteKeys.pending(sessionId), []);
      qc.setQueryData(prosNoteWriteKeys.errors(sessionId), {});
    },
  };
}

/**
 * 서버 질문 + 등록 중 질문 → 화면 목록. 등록 요청이 아직 진행 중인데 화면을 다시 열어 초안을 새로 받았으면
 * 서버엔 이미 '답 받는 중'으로 있을 수 있어, 같은 글의 '답 받는 중' 서버 질문은 등록 중 질문 하나와 짝지어 숨겨요.
 */
export function mergeItems(questions: ProsNoteQuestion[], pending: Pending[], errors: Record<string, string>): NoteWriteItem[] {
  const unmatched = pending.filter((p) => p.status === 'ANSWERING').map((p) => p.question);
  const server: NoteWriteItem[] = [];
  for (const q of questions) {
    const twin = isAnswering(q) ? unmatched.indexOf(q.question) : -1;
    if (twin >= 0) {
      unmatched.splice(twin, 1);
      continue;
    }
    server.push({ key: q.id, questionId: q.id, question: q.question, answer: q.answer, status: q.status, requestError: errors[q.id] ?? null });
  }
  return [...server, ...pending.map((p): NoteWriteItem => ({ key: p.tempId, questionId: null, question: p.question, answer: null, status: p.status, requestError: p.requestError }))];
}
