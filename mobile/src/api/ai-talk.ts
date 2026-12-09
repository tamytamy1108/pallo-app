/**
 * 레슨 AI 프리토킹 API — 백엔드 `MobileAiTalkController` (`/app/api/v2/ai-talks`).
 * - GET  /ai-talks/quota?lessonId=1-1&textbookId=&setNumber=
 *                                       오늘 이 과의 횟수 { limit, used, remaining, ready } — 한 과(교재 세트)에서 KST 하루 3번.
 *                                       서버는 교재 세트로 세고 lessonId 는 쓰지 않아요(2026-12-09). 옛 서버와 맞추려고 계속 보내요.
 *                                       ready = 그 교재 세트에 'AI 프리토킹' 첫 질문이 등록돼 있어 시작할 수 있는지
 * - POST /ai-talks                      대화 시작 { textbookId, setNumber, lessonId }
 *                                       → 201 { id, turns, partner(교재에 등록된 첫 질문 + AI 번역 · 예시 답), quota }.
 *                                       다 했거나 세트에 첫 질문이 없으면 409(횟수 안 써요)
 * - POST /ai-talks/:id/replies          대답 하나 { text } → 반응 · 피드백 · 다음 말(다시 묻기 · 다음 질문 · 끝나면 마무리 인사)
 *                                       · 끝나면 교정. 끝났거나 앞 답을 처리 중이면 409, AI 실패면 503(같은 대답을 다시 보내면 돼요)
 * 첫 질문 · AI 지시(프롬프트)는 콘솔 교재 퀴즈 세트의 'AI 프리토킹'에 등록한 것을 서버가 써요 — 과마다 어느 세트인지는
 * 과 데이터의 book(교재 id · 세트 번호)이에요. 상대 이름 · 언어 · 오늘의 패턴도 서버가 그 세트와 교재에서 읽어요(2026-12-09 —
 * 전엔 앱이 보냈어요). 앱은 어느 세트 · 어느 과인지만 보내요.
 * 가짜 서버는 교재 대본(data/lessons talk)이 있는 과(또는 교재 id 를 보낸 과)를 등록된 것으로 보고 대본 첫 줄을 첫 질문으로,
 * 앱에 든 과의 패턴으로 등급을 매겨요(lib/words gradeTalk). 대본이 없는 과는 MOCK_OPENING 으로 시작해요.
 */
import { dayKey } from '@/state/today-goal';
import { isJaText } from '@/lib/study-lang';

import { http } from './client';
import { apiConfig } from './config';
import { ApiError } from './errors';
import { mock, mockNotFound } from './mock';

type Opts = { signal?: AbortSignal };

/** 가짜 서버만 쓰는 과 데이터 · 채점 · 교정 (lib/words 40K 등) — api/queries 를 거쳐 앱을 켤 때 실행되지 않게 쓸 때 불러와요 */
const lessons = () => require('@/data/lessons') as typeof import('@/data/lessons');
const words = () => require('@/lib/words') as typeof import('@/lib/words');
const jaFix = () => require('@/lib/ja-fix') as typeof import('@/lib/ja-fix');

/** 백엔드 AiTalkQuotaResponse */
export type AiTalkQuota = { limit: number; used: number; remaining: number; ready: boolean };

/** 첫 질문 · 프롬프트를 가져올 교재 퀴즈 세트 (콘솔 교재 id · 세트 번호) */
export type AiTalkBook = { textbookId: string; setNumber: number };

/** 백엔드 AiTalkLineResponse — AI 상대의 말 (질문이면 예시 답 최대 2개, 마무리 인사면 빈 배열) */
export type AiTalkLine = { text: string; translation: string | null; examples: string[] };

export type AiTalkStartBody = {
  /** 과에 연결된 교재 세트 — 없으면 시작할 수 없어요 (quota.ready=false) */
  book: AiTalkBook | null;
  /** 과 콘텐츠 id '레벨-과' (api/learn lessonContentId) */
  lessonId: string;
};

/** 백엔드 AiTalkStartResponse */
export type AiTalkStart = { id: string; turns: number; partner: AiTalkLine; quota: AiTalkQuota };

export type AiTalkGrade = 'WEAK' | 'OK' | 'GOOD';

/** 백엔드 AiTalkCorrectionResponse — 그때의 질문 · 내 대답 · 고친 문장(고칠 게 없으면 대답 그대로) */
export type AiTalkCorrection = { question: string; answer: string; corrected: string };

/** 백엔드 AiTalkReplyResponse */
export type AiTalkReply = {
  grade: AiTalkGrade;
  reaction: string | null;
  feedback: string | null;
  /** 약한 답이라 같은 질문을 다시 물었어요 (넘어가지 않아요, 질문마다 한 번) */
  retry: boolean;
  answeredTurns: number;
  finished: boolean;
  partner: AiTalkLine;
  /** 끝났을 때만, 넘어간 대답마다 순서대로 */
  corrections: AiTalkCorrection[];
};

export const AI_TALK_DAILY_LIMIT = 3;

export function fetchAiTalkQuota(lessonId: string, book: AiTalkBook | null, { signal }: Opts = {}): Promise<AiTalkQuota> {
  if (apiConfig.useMock) return mock('aiTalkQuota', () => quotaOf(mockUsed(lessonId), mockReady(lessonId, book)));
  return http.get('/ai-talks/quota', { query: { lessonId, textbookId: book?.textbookId, setNumber: book?.setNumber }, signal });
}

export function startAiTalk({ book, lessonId }: AiTalkStartBody): Promise<AiTalkStart> {
  if (apiConfig.useMock) return mock('aiTalkStart', () => mockStart({ book, lessonId }));
  return http.post('/ai-talks', { textbookId: book?.textbookId ?? null, setNumber: book?.setNumber ?? null, lessonId });
}

export function replyAiTalk({ id, text }: { id: string; text: string }): Promise<AiTalkReply> {
  if (apiConfig.useMock) return mock('aiTalkReply', () => mockReply(id, text));
  return http.post(`/ai-talks/${encodeURIComponent(id)}/replies`, { text });
}

/* ───────── 가짜 서버 (이 기기 메모리에만) ───────── */

const quotaOf = (used: number, ready: boolean): AiTalkQuota => ({ limit: AI_TALK_DAILY_LIMIT, used, remaining: Math.max(0, AI_TALK_DAILY_LIMIT - used), ready });

const lessonOf = (lessonId: string) => {
  const [lv, unit] = lessonId.split('-').map(Number);
  return lessons().getLesson(lv, unit) ?? null;
};
const scriptOf = (lessonId: string) => lessonOf(lessonId)?.talk ?? null;
/** 대본이 없는 과의 가짜 첫 질문 */
export const MOCK_OPENING: [string, string] = ['What did you do today?', '오늘 뭐 했어요?'];
/** 가짜 서버의 '세트에 첫 질문이 등록돼 있음' — 대본이 있는 과이거나 교재 id 를 보냈으면 */
const mockReady = (lessonId: string, book: AiTalkBook | null) => scriptOf(lessonId) != null || book != null;

/** 날짜 · 과마다 시작한 수 */
const mockStarts = new Map<string, number>();
const mockUsed = (lessonId: string) => mockStarts.get(`${dayKey()}:${lessonId}`) ?? 0;

type MockTalk = {
  lines: [string, string][];
  replies: string[][];
  patterns: string[];
  turns: number;
  /** 넘어간 횟수 · 지금 질문에서 다시 물었는지 · 넘어간 대답(질문과 함께) */
  answered: number;
  retried: boolean;
  answers: { q: string; a: string }[];
};
const mockTalks = new Map<string, MockTalk>();

function mockStart(body: AiTalkStartBody): AiTalkStart {
  if (!mockReady(body.lessonId, body.book)) throw new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message: '아직 준비 중인 AI 대화예요.' });
  const used = mockUsed(body.lessonId);
  if (used >= AI_TALK_DAILY_LIMIT)
    throw new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message: `오늘은 이 과의 AI 대화를 ${AI_TALK_DAILY_LIMIT}번 다 했어요. 내일 다시 이야기해요!` });
  const talk = scriptOf(body.lessonId);
  const lines: [string, string][] = talk?.lines.length ? talk.lines : [MOCK_OPENING];
  const patterns = (lessonOf(body.lessonId)?.patterns ?? []).map((p) => p.short);
  const t: MockTalk = { lines, replies: talk?.replies ?? [], patterns, turns: 3, answered: 0, retried: false, answers: [] };
  const id = `mock-talk-${Date.now()}-${mockTalks.size}`;
  mockTalks.set(id, t);
  mockStarts.set(`${dayKey()}:${body.lessonId}`, used + 1);
  return { id, turns: t.turns, partner: line(t, 0), quota: quotaOf(used + 1, true) };
}

const line = (t: MockTalk, k: number): AiTalkLine => ({ text: t.lines[k]?.[0] ?? '', translation: t.lines[k]?.[1] || null, examples: (t.replies[k] ?? []).slice(0, 2) });

const MORE: [string, string] = ['Hmm, can you say it in a full sentence?', '음, 한 문장으로 말해 줄래요?'];
const END: [string, string] = ['Thanks for sharing! That was a great talk.', '이야기해 줘서 고마워요! 즐거운 대화였어요.'];

/** 가짜 서버 교정: 일본어는 fixJa, 영어는 대본 대화(TalkView)와 같은 fixSentence — 알아볼 수 없는 답은 고치지 않아요 */
function mockCorrect(t: MockTalk, a: string) {
  if (/[\u3040-\u30ff\u3400-\u9fff]/.test(a) || t.lines.some(([q]) => isJaText(q))) {
    const { fixJa, notJapanese } = jaFix();
    return notJapanese(a) ? a : fixJa(a);
  }
  const { fixedText, fixSentence, notEnglish } = words();
  if (notEnglish(a)) return a;
  return fixedText(fixSentence(a, [...t.lines.map((l) => l[0]), ...t.replies.flat(), ...t.patterns]));
}

function mockReply(id: string, text: string): AiTalkReply {
  const t = mockTalks.get(id);
  if (!t) throw mockNotFound();
  if (t.answered >= t.turns) throw new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message: '이미 끝난 대화예요.' });
  // 가짜 서버는 칩 이름으로 패턴을 찾아요 (실제 서버는 AI 가 봐요)
  const g = words().gradeTalk(text, t.patterns.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), t.lines.some(([q]) => isJaText(q)));
  const grade: AiTalkGrade = g.k === 'weak' ? 'WEAK' : g.k === 'good' ? 'GOOD' : 'OK';
  const q = t.lines[t.answered]?.[0] ?? '';
  if (grade === 'WEAK' && !t.retried) {
    t.retried = true;
    return { grade, reaction: null, feedback: g.why || null, retry: true, answeredTurns: t.answered, finished: false, partner: { text: MORE[0], translation: MORE[1], examples: (t.replies[t.answered] ?? []).slice(0, 2) }, corrections: [] };
  }
  t.answers.push({ q, a: text });
  t.answered += 1;
  t.retried = false;
  const finished = t.answered >= t.turns;
  const reaction = grade === 'GOOD' ? (g.pattern ? 'Great answer!' : 'Nice!') : grade === 'OK' ? 'I see.' : 'Okay.';
  const feedback = grade === 'WEAK' ? '다음엔 한 문장으로 말해 봐요' : g.why || null;
  return {
    grade,
    reaction,
    feedback,
    retry: false,
    answeredTurns: t.answered,
    finished,
    partner: finished ? { text: END[0], translation: END[1], examples: [] } : line(t, t.answered),
    // 가짜 서버도 대본 대화와 같은 규칙 교정으로 고친 문장을 줘요 (예전엔 대답 그대로라 끝 화면에 바른 문장이 하나도 없었어요 · 2026-12-04)
    corrections: finished ? t.answers.map(({ q: question, a }) => ({ question, answer: a, corrected: mockCorrect(t, a) })) : [],
  };
}
