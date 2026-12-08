/**
 * 프로스 노트 쓰기 (프로) — 질문 등록 → AI 답 → 고치기 · 지우기 → 테이블 출석자에게 보내기 · 다시 보내기.
 * 시안: prototype/pro-note-write.html (2026-11-30).
 *
 * 서버: MobileProsNoteWriteV2Controller `/app/api/v2/pros-notes/...` (client.ts 가 `/app/api/v2` 를 붙여요 · 2026-11-30).
 *   - 질문 등록 · 고치기는 AI 답이 올 때까지 기다렸다 돌려줘요(실패해도 200 + FAILED).
 *   - 보낸 뒤에도 더하기 · 고치기 · 지우기 · 되돌리기가 돼요. 바뀐 건 changedSinceSent 로 쌓이고, 다시 보내면 받은 멤버 노트가
 *     바뀌고(알림 없음) 늦게 온 멤버는 새로 받아요(알림).
 *   - 보내기: 200 보냄 · 202 예약(답을 쓰는 중, sendRequestedAt). 버리기는 출석자 0명일 때만.
 * 가짜 서버(apiConfig.useMock)는 위 규칙을 다 흉내 내요 — 등록하면 2초 뒤 답이 달리고, 질문에 '실패' 가 들어가면 답을 못 받아요.
 */
import { nowDate } from '@/components/home/attendance';
import { createStore } from '@/lib/store';
import { getMe } from '@/state/me';
import { dayKey } from '@/state/today-goal';

import { http, httpV1 } from './client';
import { apiConfig } from './config';
import { ApiError } from './errors';
import { mock, mockNotFound } from './mock';

type Opts = { signal?: AbortSignal };

export type WriteAnswerStatus = 'ANSWERING' | 'ANSWERED' | 'FAILED';

/** 노트의 수업 (백엔드 ProsNoteCourseResponse) */
export type WriteCourse = {
  courseId: string;
  title: string;
  languageLabel: string;
  branchName: string;
  /** KST 'YYYY-MM-DD' */
  date: string;
  /** 'HH:mm' */
  time: string;
  endTime: string;
};

/** 이 테이블에 출석한 사람 = 받는 사람 (리더 본인 빼고) */
export type WriteAttendee = {
  code: string | null;
  name: string;
  checkedInAt: string;
  /** 노트를 받은 시각 — 보낸 뒤 늦게 출석했으면 null (다음 보내기 때 받아요 · 서버 작업 중) */
  receivedAt?: string | null;
};

export type WriteQuestion = {
  id: string;
  question: string;
  /** 답 — 쓰는 중 · 못 받았으면 null */
  answer: string | null;
  /** AI 가 답과 함께 준 예문(수업 언어, 0~3개) — 리더 작업 칸. 보낼 때 받는 사람 노트로 옮겨져요. 옛 답은 없음 */
  examples?: string[];
  status: WriteAnswerStatus;
  askedAt: string;
  /** 프로(또는 관리자)가 답을 직접 고쳤으면 true */
  answerEdited?: boolean;
  answerEditedAt?: string | null;
  answerEditedBy?: 'PRO' | 'ADMIN' | null;
  /** 멤버에게 지금 보이는 질문인지 — 보낸 뒤 더한 질문 · 보낼 때 뺀 질문은 false */
  sharedWithRecipients?: boolean;
};

/** 프로가 쓰는 노트 한 장 (백엔드 ProsNoteDraftResponse + 서버 작업 중인 칸) */
export type WriteNote = {
  id: string;
  course: WriteCourse;
  tableName?: string | null;
  attendees: WriteAttendee[];
  questions: WriteQuestion[];
  /** 없으면 DRAFT */
  status?: 'DRAFT' | 'SENT';
  /** 답 쓰는 중에 보내기를 눌렀으면 그 시각 — 답이 다 달리면 서버가 보내요 */
  sendRequestedAt?: string | null;
  /** 처음 보낸 시각 */
  sentAt?: string | null;
  /** 고친 노트 · 새로 온 사람에게 마지막으로 다시 보낸 시각 */
  resentAt?: string | null;
  /** 받은 학생 노트가 고친 내용으로 바뀐 시각 (학생 화면 '22:10에 고쳤어요') */
  editedAt?: string | null;
  /**
   * 보낸 뒤 질문을 더하거나 고쳤는데 아직 안 보냈어요 — 학생은 보낼 때까지 전에 받은 노트를 봐요 (서버 작업 중).
   * '고친 노트 보내기' 를 누르면 받은 학생 노트가 바뀌고, 늦게 온 학생에게는 새로 가요.
   */
  changedSinceSent?: boolean;
  recipientCount?: number;
  readCount?: number;
  /** 반에 남긴 인사 — 처음 보낼 때 남긴 한마디 (없으면 null · 보낸 뒤엔 못 고쳐요) */
  farewell?: string | null;
};

/** 질문 길이 상한 — 백엔드 ProsNoteQuestion.MAX_LENGTH 와 같아요 (넘기면 400) */
export const QUESTION_MAX = 300;
/** 반에 남길 인사 길이 상한 — 백엔드 ProsNote.FAREWELL_MAX 와 같아요 */
export const FAREWELL_MAX = 200;

/** 안 보낸 노트 (백엔드 ProsNoteUnsentResponse + attendeeCount) */
export type UnsentNote = {
  id: string;
  course: WriteCourse;
  tableName: string | null;
  questionCount: number;
  answeredCount: number;
  /** 지금 보내면 받을 사람 수 — 0 이면 버릴 수 있어요 */
  attendeeCount?: number;
  discardable?: boolean;
  tableId?: number | null;
  /** 보내기를 눌러 답을 기다리는 중이면 그 시각 */
  sendRequestedAt?: string | null;
};

export type SendResult = { note: WriteNote; queued: boolean };

/** 자리 이동 결과 — 새 자리 테이블 이름 · 새 자리에서 열린 노트 (프로가 아니거나 이미 보냈으면 null) */
export type SeatMoveResult = { tableName: string; prosNoteId: string | null };

/* ───────── 실서버 ───────── */

const q = (id: string) => encodeURIComponent(id);

/** 쓰던 초안 (없으면 null) — GET /pros-notes/draft */
export function fetchCurrentDraft({ signal }: Opts = {}): Promise<WriteNote | null> {
  if (apiConfig.useMock) return mock('proNoteDraft', () => mockCurrent());
  return http.get<WriteNote | null>('/pros-notes/draft', { signal }).then((n) => n ?? null);
}

/** 노트 한 장 (초안 · 보낸 노트) — GET /pros-notes/{id}/draft */
export function fetchWriteNote(id: string, { signal }: Opts = {}): Promise<WriteNote> {
  if (apiConfig.useMock) return mock('proNoteWrite', () => clone(findNote(id)));
  return http.get(`/pros-notes/${q(id)}/draft`, { signal });
}

/** 노트 시작 (쓰던 초안이 있으면 그것) — POST /pros-notes/draft */
export function startDraft(): Promise<WriteNote> {
  if (apiConfig.useMock) return mock('proNoteStart', () => clone(mockStart()));
  return http.post('/pros-notes/draft');
}

/** 수업이 끝났는데 안 보낸 노트 — GET /pros-notes/unsent */
export function fetchUnsentNotes({ signal }: Opts = {}): Promise<UnsentNote[]> {
  if (apiConfig.useMock) return mock('proNoteUnsent', mockUnsent);
  return http.get('/pros-notes/unsent', { signal });
}

export function addQuestion(noteId: string, question: string, clientRequestId: string): Promise<WriteQuestion> {
  if (apiConfig.useMock) return mock('proNoteAsk', () => mockAdd(noteId, question));
  return http.post(`/pros-notes/${q(noteId)}/questions`, { question, clientRequestId });
}

/** 질문 고치기 — AI가 답을 새로 써요 */
export function editQuestion(noteId: string, questionId: string, question: string): Promise<WriteQuestion> {
  if (apiConfig.useMock) return mock('proNoteEditQ', () => mockEditQuestion(noteId, questionId, question));
  return http.put(`/pros-notes/${q(noteId)}/questions/${q(questionId)}`, { question });
}

/** 답 고치기 — AI를 부르지 않아요 (서버 작업 중) */
export function editAnswer(noteId: string, questionId: string, answer: string): Promise<WriteQuestion> {
  if (apiConfig.useMock) return mock('proNoteEditA', () => mockEditAnswer(noteId, questionId, answer));
  return http.put(`/pros-notes/${q(noteId)}/questions/${q(questionId)}/answer`, { answer });
}

/** AI 답 다시 받기 */
export function retryQuestion(noteId: string, questionId: string): Promise<WriteQuestion> {
  if (apiConfig.useMock) return mock('proNoteRetry', () => mockRetry(noteId, questionId));
  return http.post(`/pros-notes/${q(noteId)}/questions/${q(questionId)}/retry`);
}

export function removeQuestion(noteId: string, questionId: string): Promise<void> {
  if (apiConfig.useMock) return mock('proNoteRemove', () => mockRemove(noteId, questionId));
  return http.delete(`/pros-notes/${q(noteId)}/questions/${q(questionId)}`);
}

/** 지운 질문 되돌리기 — 답째 돌아와요 (서버 작업 중) */
export function restoreQuestion(noteId: string, questionId: string): Promise<WriteQuestion> {
  if (apiConfig.useMock) return mock('proNoteRestore', () => mockRestore(noteId, questionId));
  return http.post(`/pros-notes/${q(noteId)}/questions/${q(questionId)}/restore`);
}

/**
 * 보내기 — 답을 쓰는 중이면 예약(queued)하고 답이 다 달리면 서버가 보내요. excludeFailed: 답을 못 받은 질문은 빼고 보내요.
 * 보낸 노트를 다시 보내면: 이미 받은 학생은 노트가 고친 내용으로 바뀌고(새 알림 없음), 늦게 출석한 학생에게는 노트가 새로 가요(알림).
 * farewell: 반에 남길 인사 — 처음 보낼 때만 보내요(보낸 노트에 주면 서버가 409). 비었으면 안 보내요.
 */
export function sendNote(noteId: string, opts: { excludeFailed?: boolean; farewell?: string } = {}): Promise<SendResult> {
  const farewell = opts.farewell?.trim() || undefined;
  if (apiConfig.useMock) return mock('proNoteSend', () => mockSend(noteId, !!opts.excludeFailed, farewell));
  return http
    .post<WriteNote>(`/pros-notes/${q(noteId)}/send`, { excludeFailed: !!opts.excludeFailed, ...(farewell ? { farewell } : {}) })
    .then((note) => ({ note, queued: !!note.sendRequestedAt }));
}

/**
 * 카메라가 읽은 테이블 QR → 테이블 코드. 인쇄된 QR 은 코드가 아니라 링크(`{앱 주소}/study/table/{코드}`)예요.
 * v1 GET /tables/{코드} 는 코드만 받아서(링크를 넣으면 `/` 가 섞여 400 · 404) 링크면 코드만 뽑아요.
 * 서버 TableQrCodes.fromScanned 와 같은 규칙 — 링크가 아니면 읽은 값 전체가 코드(사람이 옮겨 적은 경우).
 */
export const tableCodeOf = (scanned: string) => {
  const value = scanned.trim();
  return /\/study\/table\/([A-Za-z0-9]+)\/?$/.exec(value)?.[1] ?? value;
};

/**
 * 자리 이동 — 이미 출석한 회차에서 다른 테이블 QR 을 찍어요. 이어 쓰기는 없어요(사용자 결정 2026-12-01).
 * 서버(옛 앱 v1 규칙 그대로): 쓰던 노트는 옛 테이블 출석자에게 보내고(AI 답을 못 받은 질문은 빼요), 질문이 없으면 지워요.
 * 새 자리에서 프로면 새 노트를 열어 id 를 줘요.
 * 백엔드를 고치지 않으려고 v1 길을 불러요: GET /tables/{코드} → 테이블 id, PUT /study/sessions/{sessionId}/check-in/seat {tableId, role}.
 */
export async function moveSeat(sessionId: string, qr: string, role: 'LEADER' | 'MEMBER'): Promise<SeatMoveResult> {
  if (apiConfig.useMock) return mock('proNoteMoveSeat', () => mockMoveSeat(role));
  const table = await httpV1.get<{ tableId: number; tableName: string }>(`/tables/${q(tableCodeOf(qr))}`);
  const res = await httpV1.put<{ prosNoteId: string | null }>(`/study/sessions/${q(sessionId)}/check-in/seat`, { tableId: table.tableId, role });
  return { tableName: table.tableName, prosNoteId: res.prosNoteId ?? null };
}

/** 노트 버리기 — 출석한 사람이 없을 때만 */
export function discardNote(noteId: string): Promise<void> {
  if (apiConfig.useMock) return mock('proNoteDiscard', () => mockDiscard(noteId));
  return http.delete(`/pros-notes/${q(noteId)}`);
}

/* ───────── 가짜 서버 ───────── */

type MockNote = WriteNote & { hidden: Record<string, { q: WriteQuestion; index: number }> };
type MockState = { notes: MockNote[] };

const ANSWER_MS = 2200;
const store = createStore<MockState>({ notes: [] });
/** 가짜 서버에서 답이 바뀌면 화면이 다시 받게 (use-pro-note-write 가 구독) */
export const subscribeMockNotes = store.subscribe;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const nowIso = () => nowDate().toISOString();
const uid = () => `m-${Math.random().toString(36).slice(2, 10)}`;
const conflict = (message: string) => new ApiError({ kind: 'client', status: 409, code: 'conflict', message });

const ATTENDEES: WriteAttendee[] = [
  ['Mina', '19:48'],
  ['Jay', '19:50'],
  ['Dana', '19:51'],
  ['Hoon', '19:53'],
  ['Sora', '19:55'],
  ['Ken', '19:57'],
  ['Yuri', '19:58'],
].map(([name, checkedInAt], i) => ({ code: `mock-member-${i}`, name, checkedInAt }));

const sampleAnswer = (question: string) =>
  `"${question.slice(0, 24)}${question.length > 24 ? '…' : ''}" — 상황에 따라 달라요. 친한 사이에선 편하게 써도 되고, 격식 있는 자리에선 더 정중한 말을 골라요.\n예) Could you say that again, please?`;

function courseOn(date: Date): WriteCourse {
  const branch = getMe().branch?.split(' · ')[0] || '하남점';
  return { courseId: 'mock-course-en-2000', title: '영어 월수 8시', languageLabel: '영어', branchName: branch, date: dayKey(date.getTime()), time: '20:00', endTime: '21:50' };
}

/** 처음 부를 때: 어제 수업에서 안 보낸 노트 하나 (지난 수업 노트 보내기 띠를 보여 주려고) */
function seed() {
  if (store.get().notes.length) return;
  const y = new Date(nowDate().getTime() - 86_400_000);
  const at = y.toISOString();
  store.set({
    notes: [
      {
        id: 'mock-note-yesterday',
        course: courseOn(y),
        tableName: '7번',
        attendees: ATTENDEES.slice(0, 5),
        questions: [
          { id: uid(), question: 'Long time no see, 써도 돼요?', answer: "네, 친한 사이에서 편하게 써요. 격식 있는 자리에선 It's been a while.\n예) Long time no see! How have you been?", status: 'ANSWERED', askedAt: at },
          { id: uid(), question: "I'm exciting이랑 I'm excited 차이?", answer: "내가 느끼는 감정은 -ed, 감정을 주는 쪽은 -ing예요.\n예) I'm excited about the trip.", status: 'ANSWERED', askedAt: at },
        ],
        status: 'DRAFT',
        hidden: {},
      },
    ],
  });
}

const isToday = (n: WriteNote) => n.course.date === dayKey(nowDate().getTime());
/** 수업이 끝났어요 (끝 시각 지남) — 서버처럼 '이어 쓰기' 는 수업 중에만, 끝나면 '지난 노트 보내기'(안 보낸 노트) */
const isOver = (n: WriteNote) => {
  const [h, m] = n.course.endTime.split(':').map(Number);
  const now = nowDate();
  return !isToday(n) || now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
};
const isSent = (n: WriteNote) => n.status === 'SENT';

function findNote(id: string): MockNote {
  seed();
  const n = store.get().notes.find((x) => x.id === id);
  if (!n) throw mockNotFound();
  return n;
}

function update(id: string, fn: (n: MockNote) => MockNote) {
  store.set((s) => ({ notes: s.notes.map((n) => (n.id === id ? fn(n) : n)) }));
}

function mockCurrent(): WriteNote | null {
  seed();
  const n = store.get().notes.find((x) => isToday(x) && !isSent(x) && !isOver(x));
  return n ? clone(n) : null;
}

function mockStart(): WriteNote {
  seed();
  const cur = store.get().notes.find((x) => isToday(x) && !isSent(x));
  if (cur) return cur;
  const n: MockNote = { id: `mock-note-${dayKey(nowDate().getTime())}`, course: courseOn(nowDate()), tableName: '7번', attendees: ATTENDEES, questions: [], status: 'DRAFT', hidden: {} };
  store.set((s) => ({ notes: [...s.notes.filter((x) => x.id !== n.id), n] }));
  return n;
}

function mockUnsent(): UnsentNote[] {
  seed();
  return store
    .get()
    .notes.filter((n) => !isSent(n) && isOver(n))
    .map((n) => ({ id: n.id, course: n.course, tableName: n.tableName ?? null, questionCount: n.questions.length, answeredCount: n.questions.filter((x) => x.status === 'ANSWERED').length, attendeeCount: n.attendees.length, discardable: n.attendees.length === 0, sendRequestedAt: n.sendRequestedAt ?? null }));
}

/** 2초쯤 뒤 답이 달려요 ('실패' 가 들어간 질문은 못 받아요) — 보내기 예약이 있으면 답이 다 달린 순간 보내요 */
function answerLater(noteId: string, questionId: string) {
  setTimeout(() => {
    const n = store.get().notes.find((x) => x.id === noteId);
    const target = n?.questions.find((x) => x.id === questionId);
    if (!n || !target || target.status !== 'ANSWERING') return;
    const failed = target.question.includes('실패');
    update(noteId, (m) => ({
      ...m,
      questions: m.questions.map((x) => (x.id === questionId ? { ...x, status: failed ? 'FAILED' : 'ANSWERED', answer: failed ? null : sampleAnswer(x.question), answerEdited: false } : x)),
    }));
    flushQueuedSend(noteId);
  }, ANSWER_MS);
}

function flushQueuedSend(noteId: string) {
  const n = store.get().notes.find((x) => x.id === noteId);
  if (!n?.sendRequestedAt || n.questions.some((x) => x.status === 'ANSWERING')) return;
  deliver(noteId, true);
}

/** 받은 학생 노트는 고친 내용으로 바뀌고 · 아직 못 받은 학생(늦게 출석)에게는 새로 가요 */
function deliver(noteId: string, excludeFailed: boolean) {
  const at = nowIso();
  const first = !findNote(noteId).sentAt;
  update(noteId, (n) => ({
    ...n,
    // 뺀(답 못 받은) 질문은 프로 화면에 남고 멤버에게만 안 보여요
    questions: n.questions.map((x) => ({ ...x, sharedWithRecipients: !(excludeFailed && x.status === 'FAILED') })),
    attendees: n.attendees.map((a) => ({ ...a, receivedAt: a.receivedAt ?? at })),
    status: 'SENT',
    sendRequestedAt: null,
    sentAt: n.sentAt ?? at,
    resentAt: n.sentAt ? at : (n.resentAt ?? null),
    editedAt: n.changedSinceSent ? at : (n.editedAt ?? null),
    changedSinceSent: false,
    recipientCount: n.attendees.length,
    readCount: n.readCount ?? 0,
  }));
  if (first) lateCheckIn(noteId);
}

/** 가짜 서버: 처음 보내고 6초 뒤 한 명이 늦게 출석해요 (새로 온 학생에게 보내기를 보여 주려고) */
function lateCheckIn(noteId: string) {
  setTimeout(() => {
    const n = store.get().notes.find((x) => x.id === noteId);
    if (!n || n.attendees.some((a) => a.name === 'Nari')) return;
    const at = new Date(nowDate().getTime());
    const hm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    update(noteId, (m) => ({ ...m, attendees: [...m.attendees, { code: 'mock-member-late', name: 'Nari', checkedInAt: hm, receivedAt: null }] }));
  }, 6000);
}

/** 보낸 노트를 고치면 '아직 안 보낸 고침' 으로 표시해요 — 보낼 때까지 학생은 전에 받은 노트를 봐요 */
const touched = (n: MockNote): MockNote => (isSent(n) ? { ...n, changedSinceSent: true } : n);

function mockAdd(noteId: string, question: string): WriteQuestion {
  findNote(noteId);
  const item: WriteQuestion = { id: uid(), question: question.trim(), answer: null, status: 'ANSWERING', askedAt: nowIso(), sharedWithRecipients: false };
  update(noteId, (m) => touched({ ...m, questions: [...m.questions, item] }));
  answerLater(noteId, item.id);
  return item;
}

function mockEditQuestion(noteId: string, questionId: string, question: string): WriteQuestion {
  findNote(noteId);
  update(noteId, (m) => touched({ ...m, questions: m.questions.map((x) => (x.id === questionId ? { ...x, question: question.trim(), status: 'ANSWERING', answer: null, answerEdited: false } : x)) }));
  answerLater(noteId, questionId);
  return clone(findNote(noteId).questions.find((x) => x.id === questionId)!);
}

function mockEditAnswer(noteId: string, questionId: string, answer: string): WriteQuestion {
  findNote(noteId);
  update(noteId, (m) => touched({ ...m, questions: m.questions.map((x) => (x.id === questionId ? { ...x, answer: answer.trim(), status: 'ANSWERED', answerEdited: true } : x)) }));
  return clone(findNote(noteId).questions.find((x) => x.id === questionId)!);
}

function mockRetry(noteId: string, questionId: string): WriteQuestion {
  findNote(noteId);
  // 다시 받을 땐 '실패' 를 무시해요 (가짜 서버가 늘 실패하지 않게)
  update(noteId, (m) => touched({ ...m, questions: m.questions.map((x) => (x.id === questionId ? { ...x, status: 'ANSWERING', question: x.question.replace('실패', '').trim() } : x)) }));
  answerLater(noteId, questionId);
  return clone(findNote(noteId).questions.find((x) => x.id === questionId)!);
}

function mockRemove(noteId: string, questionId: string) {
  const n = findNote(noteId);
  const index = n.questions.findIndex((x) => x.id === questionId);
  if (index < 0) throw mockNotFound();
  const removed = n.questions[index];
  update(noteId, (m) => touched({ ...m, questions: m.questions.filter((x) => x.id !== questionId), hidden: { ...m.hidden, [questionId]: { q: removed, index } } }));
  flushQueuedSend(noteId);
}

function mockRestore(noteId: string, questionId: string): WriteQuestion {
  const h = findNote(noteId).hidden[questionId];
  if (!h) throw mockNotFound();
  update(noteId, (m) => {
    const questions = [...m.questions];
    questions.splice(Math.min(h.index, questions.length), 0, h.q);
    const { [questionId]: _gone, ...hidden } = m.hidden;
    return touched({ ...m, questions, hidden });
  });
  return clone(h.q);
}

function mockSend(noteId: string, excludeFailed: boolean, farewell?: string): SendResult {
  const n = findNote(noteId);
  if (!n.questions.length) throw conflict('질문을 하나 이상 등록해야 보낼 수 있어요.');
  if (!n.attendees.length) throw conflict('아직 이 테이블에 출석한 멤버가 없어요.');
  if (farewell && isSent(n)) throw conflict('보낸 노트의 인사는 고칠 수 없어요.');
  if (farewell) update(noteId, (m) => ({ ...m, farewell }));
  if (isSent(n) && !n.changedSinceSent && n.attendees.every((a) => a.receivedAt)) throw conflict('수정한 내용도, 새로 온 멤버도 없어요.');
  if (n.questions.some((x) => x.status === 'ANSWERING')) {
    update(noteId, (m) => ({ ...m, sendRequestedAt: nowIso() }));
    return { note: clone(findNote(noteId)), queued: true };
  }
  if (!excludeFailed && n.questions.some((x) => x.status === 'FAILED')) throw conflict('답을 받지 못한 질문이 있어요.');
  deliver(noteId, excludeFailed);
  return { note: clone(findNote(noteId)), queued: false };
}

/** 가짜 서버: 자리를 옮기면 8번 · 9번 … 테이블로 (출석자는 다른 다섯 명) */
const LATE_TABLE: WriteAttendee[] = [
  ['Rin', '20:05'],
  ['Tom', '20:06'],
  ['Ara', '20:08'],
  ['Joon', '20:10'],
  ['Mia', '20:11'],
].map(([name, checkedInAt], i) => ({ code: `mock-member-t2-${i}`, name, checkedInAt }));

function mockMoveSeat(role: 'LEADER' | 'MEMBER'): SeatMoveResult {
  seed();
  if (role === 'MEMBER') return { tableName: '8번', prosNoteId: null };
  const cur = store.get().notes.find((x) => isToday(x) && !isSent(x));
  if (cur) {
    if (cur.questions.some((x) => x.status === 'ANSWERED') && cur.attendees.length) deliver(cur.id, true);
    else store.set((s) => ({ notes: s.notes.filter((x) => x.id !== cur.id) }));
  }
  const prev = store.get().notes.filter((x) => isToday(x)).map((x) => Number((x.tableName ?? '').replace(/\D/g, '')) || 7);
  const tableName = `${Math.max(7, ...prev) + 1}번`;
  const n: MockNote = { id: uid(), course: courseOn(nowDate()), tableName, attendees: LATE_TABLE, questions: [], status: 'DRAFT', hidden: {} };
  store.set((s) => ({ notes: [...s.notes, n] }));
  return { tableName, prosNoteId: n.id };
}

function mockDiscard(noteId: string) {
  const n = findNote(noteId);
  if (isSent(n)) throw conflict('보낸 노트는 버릴 수 없어요.');
  if (n.attendees.length) throw conflict('출석한 멤버가 있어서 버릴 수 없어요. 노트를 보내 주세요.');
  store.set((s) => ({ notes: s.notes.filter((x) => x.id !== noteId) }));
}
