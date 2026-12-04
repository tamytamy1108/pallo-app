/**
 * PRO'S NOTE 쓰기 (리더) — 수업 회차(sessionId)마다 내 노트 하나. 리더로 출석하면 서버가 초안을 만들어 두고, 화면은 회차로 열어요.
 * 질문을 하나씩 등록하면 서버가 AI 답을 달아 돌려줘요(등록 요청 안에서 답을 받아요 · 앱은 기다리지 않고 여러 개를 함께 보내요).
 * 다 모이면 [반에 보내기] — 내가 앉은 테이블에 출석한 사람들이 받아요. 보낸 뒤엔 고칠 수 없어요.
 *
 *   PUT    /me/sessions/{sessionId}/pros-note            이 회차 내 노트 열기 (없으면 만들고, 있으면 그대로) → 초안
 *   GET    /me/pros-notes/drafts                          아직 안 보낸 내 노트 (오늘 쓰는 중 + 수업이 끝났는데 못 보낸 것)
 *   POST   /me/pros-notes/{id}/questions                  질문 등록 → AI 답이 달린 질문
 *   PUT    /me/pros-notes/{id}/questions/{questionId}     질문 고치기 → 답을 새로 받아요
 *   POST   /me/pros-notes/{id}/questions/{questionId}/retry   답 다시 받기
 *   DELETE /me/pros-notes/{id}/questions/{questionId}     질문 지우기
 *   POST   /me/pros-notes/{id}/send                       반에 보내기 → 보낸 노트 (GET /me/pros-notes/{id} 와 같은 모양)
 *   DELETE /me/pros-notes/{id}                            안 보낸 노트 버리기
 *
 * 못 하는 이유(출석 전 · 리더 아님 · 이미 보냄 · 답 못 받은 질문 · 지난 수업)는 409 illegal_operation 의 message 로 와요 — 화면은 그 글을 그대로 보여 줘요.
 * 백엔드: MobileProsNoteWriteV2Controller (판정은 v1 Pro's Note 서비스 그대로).
 */
import { getMe } from '@/state/me';

import { ApiError } from './errors';
import { http } from './client';
import { apiConfig } from './config';
import { fetchTodayCourses } from './home';
import { mock, mockNotFound } from './mock';
import { mockSentProsNote, type ProsNoteAnswerStatus, type ProsNoteDetailBase, type ProsNoteSummary } from './pros-notes';

/** 질문 길이 상한 — 백엔드 ProsNoteQuestion.MAX_LENGTH 와 같아요 */
export const PROS_NOTE_QUESTION_MAX = 300;

export type ProsNoteQuestion = {
  id: string;
  question: string;
  /** AI 답 — 받는 중이거나 실패면 null */
  answer: string | null;
  status: ProsNoteAnswerStatus;
  askedAt: string;
};

/** 노트를 받을 사람 — 내가 앉은 테이블 출석자 (나는 빼고) */
export type ProsNoteAttendee = {
  /** 앱 계정 코드 — 앱을 안 쓰는 회원이면 null */
  code: string | null;
  /** 앱 표시명 (앱을 안 쓰는 회원이면 회원 이름) */
  name: string;
  /** 출석 시각 'HH:mm' */
  checkedInAt: string;
  /** 서버가 합성한 얼굴 이미지 주소 (받은 그대로) — 없으면 null 이고 이름으로 그려요 */
  avatarPath?: string | null;
};

export type ProsNoteDraft = {
  id: string;
  sessionId: string;
  course: ProsNoteSummary['course'];
  /** 내가 앉은 테이블 이름 */
  tableName: string | null;
  attendees: ProsNoteAttendee[];
  questions: ProsNoteQuestion[];
  /**
   * 수업 날짜가 지났어요 — AI 를 부르는 일(등록 · 고치기 · 다시 받기)은 수업 날만 돼요.
   * 지난 노트는 보내기 · 질문 지우기 · 버리기만.
   */
  closed: boolean;
};

/** 아직 안 보낸 내 노트 한 줄 (노트 목록 위 '쓰는 중' 칸) */
export type ProsNoteDraftRow = {
  id: string;
  sessionId: string;
  course: ProsNoteSummary['course'];
  questionCount: number;
  answeredCount: number;
  closed: boolean;
};

const enc = encodeURIComponent;

/** PUT /me/sessions/{sessionId}/pros-note — 이 회차 내 노트 열기 (없으면 만들어요 · 몇 번 불러도 같은 노트) */
export function openProsNote(sessionId: string): Promise<ProsNoteDraft> {
  if (apiConfig.useMock) return mockOpen(sessionId);
  return http.put(`/me/sessions/${enc(sessionId)}/pros-note`);
}

/** GET /me/pros-notes/drafts — 아직 안 보낸 내 노트 (수업 최근 순) */
export function fetchProsNoteDrafts({ signal }: { signal?: AbortSignal } = {}): Promise<ProsNoteDraftRow[]> {
  if (apiConfig.useMock) return mock('prosNoteDrafts', () => [...mockDrafts.values()].filter((d) => !mockSent.has(d.id)).map(toRow));
  return http.get('/me/pros-notes/drafts', { signal });
}

/** POST /me/pros-notes/{id}/questions — 등록하면 AI 답이 달려서 와요 (답을 못 만들면 status FAILED) */
export function addProsNoteQuestion(noteId: string, question: string): Promise<ProsNoteQuestion> {
  if (apiConfig.useMock) return mockAnswer(noteId, null, question);
  return http.post(`/me/pros-notes/${enc(noteId)}/questions`, { question });
}

/** PUT /me/pros-notes/{id}/questions/{questionId} — 고치면 답을 새로 받아요 */
export function editProsNoteQuestion(noteId: string, questionId: string, question: string): Promise<ProsNoteQuestion> {
  if (apiConfig.useMock) return mockAnswer(noteId, questionId, question);
  return http.put(`/me/pros-notes/${enc(noteId)}/questions/${enc(questionId)}`, { question });
}

/** POST /me/pros-notes/{id}/questions/{questionId}/retry — 답 다시 받기 */
export function retryProsNoteQuestion(noteId: string, questionId: string): Promise<ProsNoteQuestion> {
  if (apiConfig.useMock) return mockAnswer(noteId, questionId, null);
  return http.post(`/me/pros-notes/${enc(noteId)}/questions/${enc(questionId)}/retry`);
}

/** DELETE /me/pros-notes/{id}/questions/{questionId} */
export function removeProsNoteQuestion(noteId: string, questionId: string): Promise<void> {
  if (apiConfig.useMock)
    return mock('prosNoteQuestionRemove', () => {
      const d = mockDraft(noteId);
      d.questions = d.questions.filter((q) => q.id !== questionId);
    });
  return http.delete(`/me/pros-notes/${enc(noteId)}/questions/${enc(questionId)}`);
}

/** POST /me/pros-notes/{id}/send — 반에 보내기 (답을 못 받은 질문이 있으면 409) */
export function sendProsNote(noteId: string): Promise<ProsNoteDetailBase> {
  if (apiConfig.useMock) return mock('prosNoteSend', () => mockSend(noteId));
  return http.post(`/me/pros-notes/${enc(noteId)}/send`);
}

/** DELETE /me/pros-notes/{id} — 안 보낸 노트 버리기 */
export function discardProsNote(noteId: string): Promise<void> {
  if (apiConfig.useMock)
    return mock('prosNoteDiscard', () => {
      const d = mockDraft(noteId);
      mockDrafts.delete(d.sessionId);
    });
  return http.delete(`/me/pros-notes/${enc(noteId)}`);
}

/* ───────── 가짜 서버 ───────── */

/** 회차 → 초안 (실서버는 pros_notes · 리더로 출석할 때 만들어요) */
const mockDrafts = new Map<string, ProsNoteDraft>();
const mockSent = new Set<string>();
let mockSeq = 0;

/** 가짜 서버에서 늘 리더로 열리는 회차 — 오늘 수업이 없는 날에도 스토리 · 테스트 · 웹에서 쓰기 화면을 보려고 (/me/notes/write/mock-session-demo) */
export const MOCK_DEMO_SESSION = 'mock-session-demo';
const DEMO_COURSE = { courseId: 'mock-course-demo', title: '영어 화목 7시 반', languageLabel: '영어', branchName: '영등포', time: '19:00', endTime: '20:50' };

/** 서버와 같은 409 — 못 하는 이유는 message 로 */
const block = (message: string) => new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message });

const MOCK_ATTENDEES: ProsNoteAttendee[] = [
  { code: 'm1', name: '지우', checkedInAt: '19:02' },
  { code: 'm2', name: 'Mina', checkedInAt: '19:04' },
  { code: null, name: '서윤', checkedInAt: '19:05' },
  { code: 'm4', name: 'Daniel', checkedInAt: '19:09' },
];

function toRow(d: ProsNoteDraft): ProsNoteDraftRow {
  return { id: d.id, sessionId: d.sessionId, course: d.course, questionCount: d.questions.length, answeredCount: d.questions.filter((q) => q.status === 'ANSWERED').length, closed: d.closed };
}

function mockDraft(noteId: string): ProsNoteDraft {
  const d = [...mockDrafts.values()].find((x) => x.id === noteId);
  if (!d || mockSent.has(noteId)) throw mockNotFound();
  return d;
}

/** 가짜 서버: 오늘 수업 중 내가 리더인 열린 회차만 (출석 여부는 보지 않아요 — 웹에서 QR 없이 보려고) */
async function mockOpen(sessionId: string): Promise<ProsNoteDraft> {
  const today = await fetchTodayCourses();
  return mock('prosNoteOpen', () => {
    const had = mockDrafts.get(sessionId);
    if (had) {
      if (mockSent.has(had.id)) throw block('이 자리에서 쓴 노트는 이미 보냈어요. 자리를 옮기면 새 노트를 만들 수 있어요.');
      return structuredClone(had);
    }
    const demo = sessionId === MOCK_DEMO_SESSION ? { ...DEMO_COURSE, role: 'LEADER' } : null;
    const c = demo ?? today.courses.find((x) => x.sessionId === sessionId);
    if (!c) throw mockNotFound();
    if (c.role !== 'LEADER') throw block('노트는 수업의 리더만 만들 수 있어요.');
    const d: ProsNoteDraft = {
      id: `mock-note-${++mockSeq}`,
      sessionId,
      course: { courseId: c.courseId, title: c.title, languageLabel: c.languageLabel, branchName: c.branchName, date: today.date, time: c.time, endTime: c.endTime },
      tableName: '3번 테이블',
      attendees: MOCK_ATTENDEES,
      questions: [],
      closed: false,
    };
    mockDrafts.set(sessionId, d);
    return structuredClone(d);
  });
}

/** 가짜 AI: 잠깐 기다렸다가 답을 달아요. 질문에 '실패' 가 들어 있으면 답을 못 만든 걸로 (실패 화면 확인용) */
async function mockAnswer(noteId: string, questionId: string | null, text: string | null): Promise<ProsNoteQuestion> {
  // 가짜 지연을 끈 테스트에선 바로
  if (apiConfig.mockDelayMs > 0) await new Promise((r) => setTimeout(r, 1200));
  return mock('prosNoteAnswer', () => {
    const d = mockDraft(noteId);
    const prev = questionId ? d.questions.find((q) => q.id === questionId) : null;
    if (questionId && !prev) throw mockNotFound();
    const question = text ?? prev!.question;
    const failed = question.includes('실패');
    const q: ProsNoteQuestion = {
      id: prev?.id ?? `${noteId}-q${++mockSeq}`,
      question,
      answer: failed ? null : `"${question}" — 이럴 땐 이렇게 말해 보세요. 짧고 자연스럽게 말하는 게 핵심이에요.`,
      status: failed ? 'FAILED' : 'ANSWERED',
      askedAt: prev?.askedAt ?? new Date().toISOString(),
    };
    d.questions = prev ? d.questions.map((x) => (x.id === q.id ? q : x)) : [...d.questions, q];
    return { ...q };
  });
}

function mockSend(noteId: string): ProsNoteDetailBase {
  const d = mockDraft(noteId);
  if (!d.questions.length || d.questions.some((q) => q.status !== 'ANSWERED'))
    throw block('답변을 받지 못한 질문이 있어요.');
  mockSent.add(d.id);
  const detail: ProsNoteDetailBase = {
    note: {
      id: d.id,
      course: d.course,
      leaderName: getMe().name,
      questionCount: d.questions.length,
      participantCount: d.attendees.length,
      readCount: 0,
      sentAt: new Date().toISOString(),
      viewerRole: 'LEADER',
      previewQuestion: d.questions[0].question,
    },
    questions: d.questions.map((q) => ({ ...q })),
  };
  mockSentProsNote(detail);
  return detail;
}
