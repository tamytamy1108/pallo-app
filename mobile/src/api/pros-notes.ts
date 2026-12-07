/**
 * PRO'S NOTE 목록 · 한 장 — `GET /app/api/v2/me/pros-notes` · `GET /me/pros-notes/{id}` · `POST /me/pros-notes/{id}/read` (백엔드 MobileProsNoteV2Controller).
 * 목록은 칸(RECEIVED 받은 노트 · SENT 내가 쓴 노트)과 수업(courseId · 받은 노트만)으로 나눠 최근 보낸 순으로 받아요.
 * 마이 PRO'S NOTE 카드(GET /me/mypage proNote)에서 열어요. 쓴 리더나 받은 사람만 볼 수 있고(아니면 404), 열람은 받은 사람만 남아요.
 * 서버 노트는 리더가 수업 중 정리한 질문 + AI 답변이에요.
 *
 * 받은 사람의 반응도 같은 컨트롤러 — 고마워요(PUT · DELETE /{id}/thanks) · 감사 인사(노트당 하나 — POST /{id}/messages, 고치기 · 지우기
 * PUT · DELETE /{id}/messages/{messageId}) · 스터디 일기(GET · PUT /{id}/diary, 모아 보기 GET /me/pros-notes/diaries).
 * 한 장 응답에 고마워요 누른 사람 · 감사 인사가 같이 와요 — 감사 인사는 보낸 사람이 고른 공개 범위대로(같은 반도 · 프로님만).
 * 이름은 모두 앱 표시명(닉네임)이에요.
 * 다른 멤버 얼굴은 서버가 합성한 이미지 주소(avatarPath)를 받은 그대로 써요 — 없으면 이름으로 그린 얼굴.
 *
 * 항목 종류는 서버 질문의 `type`(분류 배치가 매긴 주 유형 · 분류 전이면 null)으로 정해요 — 뜻 · 표현 · 바로잡기 · 질문 (api/use-pros-note tagOf).
 * `extras` 는 서버에 아직 없는 칸 — 가짜 서버만 채워요(항목 종류 · 예문 · 반에 남긴 인사). 실서버엔 예문 · 반에 남긴 인사를 담을 곳이 없어
 * 화면이 그 칸을 그리지 않아요(예문 없음 · 인사 없음). 오늘 준비 중인 노트는 GET /me/pros-notes/preparing.
 */
import { getNoteState, markNoteRead, saveDiary, setNoteMessage, setNoteThanks, type NoteMessage } from '@/components/account/store';
import { DIARY_EXAMPLES, MY_TEAMS, noteReactions, PN_WAIT, PRO_NOTES, PRO_SENT_NOTES, sentNoteReactions, teamNameByNo, TODAY, type ProNoteTag } from '@/data/account';
import { getMe } from '@/state/me';

import { http, type Page } from './client';
import { apiConfig } from './config';
import { ApiError } from './errors';
import { mock, mockNotFound } from './mock';

type Opts = { signal?: AbortSignal };

export type ProsNoteAnswerStatus = 'ANSWERING' | 'ANSWERED' | 'FAILED';

/** 질문 주 유형 — 백엔드 ProsNoteQuestionType (분류 배치 · LLM). 모르는 값이 와도 '질문'으로 그려요 */
export type ProsNoteQuestionType = 'MEANING' | 'COMPARE' | 'TRANSLATE' | 'GRAMMAR' | 'EXAMPLE' | 'USAGE' | 'PRONUNCIATION' | 'NOT_A_QUESTION' | 'OTHER';

/** 노트 머리 — 목록 한 줄이자 상세 위쪽 (백엔드 ProsNoteSummaryResponse) */
export type ProsNoteSummary = {
  id: string;
  course: {
    courseId: string;
    /** 수업 이름 (제목이 없으면 서버가 '언어 시각 수업'으로) */
    title: string;
    languageLabel: string;
    branchName: string;
    /** KST 'YYYY-MM-DD' */
    date: string;
    /** 'HH:mm' */
    time: string;
    endTime: string;
  };
  /** 리더의 앱 표시명 (앱 미연동 리더면 회원 이름) */
  leaderName: string;
  questionCount: number;
  /** 받은 사람 수 */
  participantCount: number;
  /** 연 사람 수 — 쓴 리더에게만 (받은 사람에겐 0) */
  readCount: number;
  sentAt: string;
  /** 내가 쓴 노트면 LEADER, 받은 노트면 PARTICIPANT */
  viewerRole: 'LEADER' | 'PARTICIPANT';
  previewQuestion: string;
};

/** 노트 화면의 회원 한 명 (고마워요 누른 사람 · 감사 인사 쓴 사람) */
export type ProsNoteMember = {
  /** 앱 계정 코드 — 프로필 열기 (연동이 끊겼거나 가짜 서버 예시면 null) */
  code: string | null;
  /** 앱 표시명 */
  name: string;
  /** 서버가 합성한 얼굴 이미지 주소 (받은 그대로) — 없으면 null 이고 이름으로 그려요 */
  avatarPath: string | null;
  /** 보는 사람 본인 — 내 캐릭터로 그려요 */
  me: boolean;
};

/** 감사 인사 공개 범위 — CLASS 같은 반도 보기(같은 노트를 받은 사람 + 리더, 기본) · LEADER_ONLY 프로님만 보기(리더 + 나) */
export type ProsNoteMessageVisibility = 'CLASS' | 'LEADER_ONLY';

/** 감사 인사 한 건 — 받은 사람 한 명이 노트 하나에 하나. 프로님만 보기 글은 리더와 보낸 본인 응답에만 와요 */
export type ProsNoteMessage = {
  id: number;
  kind: 'THANKS' | 'QUESTION';
  visibility: ProsNoteMessageVisibility;
  text: string;
  sentAt: string;
  /** 마지막으로 고친 시각 — 안 고쳤으면 null */
  editedAt: string | null;
  from: ProsNoteMember;
};

/** 감사 인사 보내기 · 고치기 본문 */
export type ProsNoteMessageInput = { text: string; visibility: ProsNoteMessageVisibility };

/** 감사 인사 길이 상한 — 백엔드 ProsNoteMessage.MAX_LENGTH 와 같아요 */
export const PROS_NOTE_MESSAGE_MAX = 200;

/** 노트 한 장 (머리 + 질의응답) — 보내기 응답(POST /send)도 이 모양이에요 */
export type ProsNoteDetailBase = {
  note: ProsNoteSummary;
  questions: {
    id: string;
    question: string;
    /** 답변 — 아직 없거나 실패면 null */
    answer: string | null;
    status: ProsNoteAnswerStatus;
    askedAt: string;
    /** 주 유형 — 아직 분류 전이거나 고친 뒤 다시 분류되기 전이면 null (가짜 서버는 없고 extras.tags 를 써요) */
    type?: ProsNoteQuestionType | null;
  }[];
  /** 서버에 아직 없는 칸 (가짜 서버만) — 없으면 항목 종류는 type 으로, 예문 · 인사는 안 그려요 */
  extras?: {
    /** 질문마다 항목 종류 · 예문 (questions 와 같은 순서) */
    tags: ProNoteTag[];
    examples: string[][];
    /** 반에 남긴 인사 */
    bye: string;
  };
};

/** GET /me/pros-notes/{id} — 질의응답 + 받은 사람들의 반응 */
export type ProsNoteDetail = ProsNoteDetailBase & {
  /** 내가 고마워요를 눌렀는지 (리더는 늘 false) */
  thanked: boolean;
  thanksCount: number;
  /** 고마워요 누른 사람 — 최근 누른 순 */
  thankedBy: ProsNoteMember[];
  /** 감사 인사 — 보낸 순 */
  messages: ProsNoteMessage[];
};

export type ProsNoteThanksState = {
  thanked: boolean;
  thanksCount: number;
};

/** 그 노트에 쓴 내 스터디 일기 (나만 봐요) — 스티커 키 · 질문 번호의 뜻은 data/account DIARY_STICKERS · DIARY_QUESTIONS */
export type StudyDiary = { noteId: string; stickers: string[]; questionIndex: number; text: string; savedAt: string };
export type StudyDiaryInput = { stickers: string[]; questionIndex: number; text: string };

/** 일기 모아 보기 한 줄 — 그 노트의 수업 · 리더 이름과 일기 */
export type StudyDiaryRow = { course: ProsNoteSummary['course']; leaderName: string; diary: StudyDiary };
export type StudyDiaryPage = Page<StudyDiaryRow> & { totalCount: number };

export type ProsNoteBox = 'RECEIVED' | 'SENT';

/** 오늘 내가 받게 될, 리더가 아직 쓰는 중인 노트 (백엔드 ProsNotePreparingV2Response) — 끝 시각(course.endTime)에 보내 줘요 */
export type ProsNotePreparing = { noteId: string; course: ProsNoteSummary['course']; leaderName: string };

/** 목록 한 줄 — 받은 노트를 아직 안 열었으면 unread (보낸 노트는 늘 false) */
export type ProsNoteListItem = { note: ProsNoteSummary; unread: boolean };

export type ProsNoteListParams = {
  box: ProsNoteBox;
  /** 받은 노트를 수업 하나로 (마이 study.teams 의 courseId) */
  courseId?: string | null;
  cursor?: string | null;
  limit?: number;
};

const pad = (n: number) => String(n).padStart(2, '0');

/** 가짜 서버의 수업 id — 마이 내 스터디(mockStudy)와 같은 규칙(지점 + 팀 번호) */
const mockCourseId = (no: string) => {
  const t = MY_TEAMS.find((x) => x.no === no);
  return t ? t.branch + t.no : no;
};

/** 가짜 서버: 앱에서 쓰고 보낸 노트 (api/pros-note-write.ts) — 상세 · 보낸 노트 목록이 같이 봐요 */
const mockWritten = new Map<string, ProsNoteDetailBase>();
export function mockSentProsNote(d: ProsNoteDetailBase) {
  mockWritten.set(d.note.id, d);
}

/** 가짜 서버의 감사 인사 번호 (예시) — 기기에 남긴 내 글은 노트당 하나라 번호가 늘 MOCK_MINE */
let mockMessageSeq = 0;
const MOCK_MINE = 900_000;

/** 기기에 남긴 내 감사 인사 → 서버 모양 */
const mockMine = (m: NoteMessage): ProsNoteMessage => ({
  id: MOCK_MINE,
  kind: m.kind === '질문' ? 'QUESTION' : 'THANKS',
  visibility: m.visibility ?? 'CLASS',
  text: m.text,
  sentAt: new Date(m.at ?? Date.now()).toISOString(),
  editedAt: m.editedAt ? new Date(m.editedAt).toISOString() : null,
  from: mockMember(getMe().name, true),
});
const mockMember = (name: string, me = false): ProsNoteMember => ({ code: null, name, avatarPath: null, me });

/**
 * 가짜 서버: 반응 — 예시 멤버(받은 노트 noteReactions · 보낸 노트 sentNoteReactions)에 기기에 남긴 내 고마워요 · 감사 인사(store)를 얹어요.
 * 내 것은 받은 노트에서만 (리더는 내 노트에 못 해요).
 */
function mockReactions(id: string, sent: boolean): Omit<ProsNoteDetail, keyof ProsNoteDetailBase> {
  const { thanks, msgs } = getNoteState();
  const R = sent ? sentNoteReactions(id) : noteReactions(id);
  const me = getMe().name;
  const thanked = !sent && !!thanks[id];
  const thankedBy = [...(thanked ? [mockMember(me, true)] : []), ...R.hearts.map(([who]) => mockMember(who))];
  const base = Date.now() - 3 * 3600_000;
  const messages: ProsNoteMessage[] = [
    ...R.msgs.map((m, i) => ({ id: ++mockMessageSeq, kind: 'THANKS' as const, visibility: 'CLASS' as const, text: m.text, sentAt: new Date(base + i * 600_000).toISOString(), editedAt: null, from: mockMember(m.who) })),
    ...(sent ? [] : (msgs[id] ?? []).slice(-1)).map(mockMine),
  ];
  return { thanked, thanksCount: thankedBy.length, thankedBy, messages };
}

/** 가짜 서버: 예시 노트(받은 PRO_NOTES · 보낸 PRO_SENT_NOTES)를 서버 모양으로 */
function mockProsNoteBase(id: string): ProsNoteDetailBase {
  const written = mockWritten.get(id);
  if (written) return written;
  const sent = PRO_SENT_NOTES.find((x) => x.id === id);
  const n = sent ?? PRO_NOTES.find((x) => x.id === id);
  if (!n) throw mockNotFound();
  const date = `${TODAY.getFullYear()}-${pad(n.m)}-${pad(n.d)}`;
  const [, time = '19:00'] = n.when.split(' ');
  return {
    note: {
      id: n.id,
      course: { courseId: mockCourseId(n.team), title: teamNameByNo(n.team), languageLabel: '영어', branchName: getMe().branch, date, time, endTime: time },
      leaderName: sent ? getMe().name : n.pro,
      questionCount: n.items.length,
      participantCount: sent ? sent.total : 0,
      readCount: sent ? sent.readN : 0,
      sentAt: `${date}T13:00:00Z`,
      viewerRole: sent ? 'LEADER' : 'PARTICIPANT',
      previewQuestion: n.items[0]?.[1] ?? '',
    },
    questions: n.items.map(([, title, body], i) => ({ id: `${n.id}-${i}`, question: title, answer: body, status: 'ANSWERED', askedAt: `${date}T12:00:00Z` })),
    extras: { tags: n.items.map(([tag]) => tag), examples: n.items.map(([, , , ex]) => ex), bye: n.bye },
  };
}

function mockProsNote(id: string): ProsNoteDetail {
  const base = mockProsNoteBase(id);
  // 앱에서 써서 보낸 노트는 아직 아무도 반응하지 않았어요
  if (mockWritten.has(id)) return { ...base, thanked: false, thanksCount: 0, thankedBy: [], messages: [] };
  return { ...base, ...mockReactions(id, base.note.viewerRole === 'LEADER') };
}

/** 가짜 서버: 받은 노트만 반응할 수 있어요 (리더는 409 · 없는 노트는 404) */
function mockRecipientOnly(id: string) {
  if (mockProsNoteBase(id).note.viewerRole === 'LEADER') throw new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message: '내가 보낸 노트에는 할 수 없어요.' });
}

/** 가짜 서버의 일기 — 기기에 쓴 것 → 없으면 예시. 저장 시각은 기기 글('11.6 22:40')을 올해 날짜로 읽어요 */
function mockDiary(id: string): StudyDiary | null {
  const d = getNoteState().diary[id] ?? DIARY_EXAMPLES[id];
  if (!d?.at) return null;
  const [md = '', hm = '00:00'] = d.at.split(' ');
  const [m, day] = md.split('.').map(Number);
  const [h, min] = hm.split(':').map(Number);
  const savedAt = new Date(TODAY.getFullYear(), (m || 1) - 1, day || 1, h || 0, min || 0).toISOString();
  return { noteId: id, stickers: d.st, questionIndex: d.q, text: d.t, savedAt };
}

/** 기기 일기 저장 시각 글 'M.D HH:mm' */
const diaryStamp = (t: Date) => `${t.getMonth() + 1}.${t.getDate()} ${pad(t.getHours())}:${pad(t.getMinutes())}`;

/** 가짜 서버 목록: 예시 노트를 칸 · 수업으로 거르고 cursor(쪽 번호)로 나눠요 */
function mockProsNotes({ box, courseId, cursor, limit = 20 }: ProsNoteListParams): Page<ProsNoteListItem> {
  const { read } = getNoteState();
  const all = (box === 'SENT' ? PRO_SENT_NOTES : PRO_NOTES)
    .map((n) => ({ n, note: mockProsNoteBase(n.id).note }))
    .filter((x) => box === 'SENT' || !courseId || x.note.course.courseId === courseId)
    .map(({ n, note }) => ({ note, unread: box === 'RECEIVED' && !!n.isNew && !read[n.id] }));
  if (box === 'SENT') all.unshift(...[...mockWritten.values()].reverse().map((d) => ({ note: d.note, unread: false })));
  const page = cursor ? Number(cursor) || 0 : 0;
  const items = all.slice(page * limit, (page + 1) * limit);
  return { items, nextCursor: (page + 1) * limit < all.length ? String(page + 1) : null };
}

/** GET /me/pros-notes?box&courseId&cursor&limit — 목록 한 쪽 (nextCursor 가 null 이면 끝) */
export function fetchProsNotes(params: ProsNoteListParams, { signal }: Opts = {}): Promise<Page<ProsNoteListItem>> {
  if (apiConfig.useMock) return mock('prosNotes', () => mockProsNotes(params));
  const { box, courseId, cursor, limit } = params;
  return http.get('/me/pros-notes', { query: { box, courseId: courseId ?? undefined, cursor: cursor ?? undefined, limit }, signal });
}

/** 가짜 서버: 예시 하나 (프로토타입 PN_WAIT) */
function mockPreparing(): ProsNotePreparing[] {
  const date = `${TODAY.getFullYear()}-${pad(TODAY.getMonth() + 1)}-${pad(TODAY.getDate())}`;
  const [, time = '21:00'] = PN_WAIT.when.split(' ');
  return [
    {
      noteId: 'pn-wait',
      course: { courseId: mockCourseId(PN_WAIT.team), title: teamNameByNo(PN_WAIT.team), languageLabel: '영어', branchName: getMe().branch, date, time, endTime: PN_WAIT.end },
      leaderName: PN_WAIT.pro,
    },
  ];
}

/** GET /me/pros-notes/preparing — 오늘 내가 받게 될, 리더가 쓰는 중인 노트 (회차 시각순 · 없으면 빈 목록) */
export function fetchProsNotesPreparing({ signal }: Opts = {}): Promise<ProsNotePreparing[]> {
  if (apiConfig.useMock) return mock('prosNotesPreparing', () => mockPreparing());
  return http.get('/me/pros-notes/preparing', { signal });
}

/** GET /me/pros-notes/{id} */
export function fetchProsNote(id: string, { signal }: Opts = {}): Promise<ProsNoteDetail> {
  if (apiConfig.useMock) return mock('prosNote', () => mockProsNote(id));
  return http.get(`/me/pros-notes/${encodeURIComponent(id)}`, { signal });
}

/** POST /me/pros-notes/{id}/read — 받은 노트 열람 기록 (멱등 · 쓴 리더는 아무것도 안 바뀜) */
export function markProsNoteRead(id: string): Promise<void> {
  if (apiConfig.useMock) return mock('prosNoteRead', () => markNoteRead(id));
  return http.post<void>(`/me/pros-notes/${encodeURIComponent(id)}/read`);
}

const enc = encodeURIComponent;

/** PUT /me/pros-notes/{id}/thanks — 고마워요 (멱등 · 받은 사람마다 처음 한 번 리더에게 알림) */
export function thankProsNote(id: string): Promise<ProsNoteThanksState> {
  if (apiConfig.useMock) return mock('prosNoteThank', () => mockToggleThanks(id, true));
  return http.put(`/me/pros-notes/${enc(id)}/thanks`);
}

/** DELETE /me/pros-notes/{id}/thanks — 고마워요 취소 (멱등) */
export function unthankProsNote(id: string): Promise<ProsNoteThanksState> {
  if (apiConfig.useMock) return mock('prosNoteUnthank', () => mockToggleThanks(id, false));
  return http.delete(`/me/pros-notes/${enc(id)}/thanks`);
}

function mockToggleThanks(id: string, on: boolean): ProsNoteThanksState {
  mockRecipientOnly(id);
  setNoteThanks(id, on);
  const { thanked, thanksCount } = mockProsNote(id);
  return { thanked, thanksCount };
}

/** POST /me/pros-notes/{id}/messages — 프로님께 감사 인사 (1~200자 · 노트 하나에 한 번, 두 번째는 409 · 리더에게 알림). 공개 범위 기본 = 같은 반도 */
export function sendProsNoteMessage(id: string, { text, visibility }: ProsNoteMessageInput): Promise<ProsNoteMessage> {
  if (apiConfig.useMock)
    return mock('prosNoteMessage', () => {
      mockRecipientOnly(id);
      if (getNoteState().msgs[id]?.length) throw new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message: '이 노트에는 이미 감사 인사를 보냈어요.' });
      const m: NoteMessage = { kind: '감사 인사', text: text.trim(), at: Date.now(), visibility };
      setNoteMessage(id, m);
      return mockMine(m);
    });
  return http.post(`/me/pros-notes/${enc(id)}/messages`, { text, visibility });
}

/** 가짜 서버: 내 감사 인사 — 없거나 남의 글이면 404 */
function mockOwnMessage(id: string, messageId: number): NoteMessage {
  mockRecipientOnly(id);
  const m = getNoteState().msgs[id]?.slice(-1)[0];
  if (!m || messageId !== MOCK_MINE) throw mockNotFound();
  return m;
}

/** PUT /me/pros-notes/{id}/messages/{messageId} — 내 감사 인사 고치기 (글 · 공개 범위, 리더에게 다시 알리지 않아요) */
export function editProsNoteMessage(id: string, messageId: number, { text, visibility }: ProsNoteMessageInput): Promise<ProsNoteMessage> {
  if (apiConfig.useMock)
    return mock('prosNoteMessageEdit', () => {
      const m: NoteMessage = { ...mockOwnMessage(id, messageId), text: text.trim(), visibility, editedAt: Date.now() };
      setNoteMessage(id, m);
      return mockMine(m);
    });
  return http.put(`/me/pros-notes/${enc(id)}/messages/${messageId}`, { text, visibility });
}

/** DELETE /me/pros-notes/{id}/messages/{messageId} — 내 감사 인사 지우기 (멱등 · 지우면 다시 보낼 수 있어요) */
export function deleteProsNoteMessage(id: string, messageId: number): Promise<void> {
  if (apiConfig.useMock)
    return mock('prosNoteMessageDelete', () => {
      mockRecipientOnly(id);
      if (getNoteState().msgs[id]?.length && messageId === MOCK_MINE) setNoteMessage(id, null);
    });
  return http.delete<void>(`/me/pros-notes/${enc(id)}/messages/${messageId}`);
}

/** GET /me/pros-notes/{id}/diary — 그 노트에 쓴 내 일기 (안 썼으면 204 → null) */
export function fetchProsNoteDiary(id: string, { signal }: Opts = {}): Promise<StudyDiary | null> {
  if (apiConfig.useMock) return mock('prosNoteDiary', () => mockDiary(id));
  return http.get<StudyDiary | null>(`/me/pros-notes/${enc(id)}/diary`, { signal }).then((d) => d ?? null);
}

/** PUT /me/pros-notes/{id}/diary — 일기 저장(덮어쓰기 · 스티커 하나 이상이나 한 줄 이상) */
export function saveProsNoteDiary(id: string, input: StudyDiaryInput): Promise<StudyDiary> {
  if (apiConfig.useMock)
    return mock('prosNoteDiarySave', () => {
      mockRecipientOnly(id);
      saveDiary(id, { st: input.stickers, q: input.questionIndex, t: input.text.trim(), at: diaryStamp(new Date()) });
      return mockDiary(id) as StudyDiary;
    });
  return http.put(`/me/pros-notes/${enc(id)}/diary`, input);
}

/** GET /me/pros-notes/diaries?cursor&limit — 내 스터디 일기 모아 보기 (수업 날짜 최근 순) */
export function fetchStudyDiaries({ cursor, limit }: { cursor?: string | null; limit?: number } = {}, { signal }: Opts = {}): Promise<StudyDiaryPage> {
  if (apiConfig.useMock)
    return mock('studyDiaries', () => {
      const rows = PRO_NOTES.map((n) => ({ n, diary: mockDiary(n.id) }))
        .filter((x): x is { n: (typeof PRO_NOTES)[number]; diary: StudyDiary } => x.diary != null)
        .map(({ n, diary }) => ({ course: mockProsNoteBase(n.id).note.course, leaderName: n.pro, diary }));
      const size = limit ?? 20;
      const page = cursor ? Number(cursor) || 0 : 0;
      return { items: rows.slice(page * size, (page + 1) * size), nextCursor: (page + 1) * size < rows.length ? String(page + 1) : null, totalCount: rows.length };
    });
  return http.get('/me/pros-notes/diaries', { query: { cursor: cursor ?? undefined, limit }, signal });
}
