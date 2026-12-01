import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import type { ProsNoteDraft } from '@/api/pros-note-write';
import { prosNoteWriteKeys } from '@/api/use-pros-note-write';
import NoteWriteScreen from '@/app/(app)/me/notes/write/[sessionId]';

import { fresh } from '../../../my/_state';

const SESSION = 's-1';
const at = { route: { pathname: `/me/notes/write/${SESSION}`, params: { sessionId: SESSION } } };

const BASE: ProsNoteDraft = {
  id: 'n-1',
  sessionId: SESSION,
  course: { courseId: 'c1', title: '영어 화목 7시 반', languageLabel: '영어', branchName: '영등포', date: '2026-11-25', time: '19:00', endTime: '20:50' },
  tableName: '3번 테이블',
  attendees: [
    { code: 'm1', name: '지우', checkedInAt: '19:02' },
    { code: 'm2', name: 'Mina', checkedInAt: '19:04' },
    { code: null, name: '서윤', checkedInAt: '19:05' },
    { code: 'm4', name: 'Daniel', checkedInAt: '19:09' },
  ],
  questions: [],
  closed: false,
};

const Q = {
  ok1: { id: 'q1', question: "'I very like it' 은 왜 틀려요?", answer: 'very 는 like 같은 동사 앞에 못 와요. I really like it 이나 I like it a lot 으로 말해요.', status: 'ANSWERED', askedAt: '' },
  ok2: { id: 'q2', question: 'commute 는 명사예요, 동사예요?', answer: '둘 다 돼요. My commute takes an hour (명사) · I commute by bus (동사).', status: 'ANSWERED', askedAt: '' },
  wait: { id: 'q3', question: "'I'm running late' 는 언제 써요?", answer: null, status: 'ANSWERING', askedAt: '' },
  fail: { id: 'q4', question: '오늘 배운 표현 정리해 주세요', answer: null, status: 'FAILED', askedAt: '' },
} satisfies Record<string, ProsNoteDraft['questions'][number]>;

const withDraft = (d: Partial<ProsNoteDraft>) => ({ ...at, queries: [[prosNoteWriteKeys.draft(SESSION), { ...BASE, ...d }]] });

/**
 * PRO'S NOTE 쓰기 (/me/notes/write/[sessionId]) — 리더가 수업 회차로 열어요. 받은 노트 상세와 같은 모양 + 아래 [질문 더하기] · [반에 보내기].
 * 답 받는 중 · 답 실패가 있으면 보내기가 잠겨요. 수업 날이 지난 노트는 질문 더하기 · 고치기 없이 보내기 · 지우기 · 버리기만.
 */
const meta = {
  title: 'Pages/Me/Notes/Write',
  component: NoteWriteScreen,
  parameters: withDraft({}),
  beforeEach: fresh(),
} satisfies Meta<typeof NoteWriteScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 막 열린 노트 — 질문 없음 */
export const Empty: Story = {};
/** 질문 두 개에 답을 다 받음 — 보낼 수 있어요 */
export const Ready: Story = { parameters: withDraft({ questions: [Q.ok1, Q.ok2] }) };
/** 하나는 답 받는 중 · 하나는 실패 — 보내기 잠김 */
export const AnsweringAndFailed: Story = { parameters: withDraft({ questions: [Q.ok1, Q.wait, Q.fail] }) };
/** 수업 날이 지난 노트 — 위 '버리기', 질문 더하기 잠김 */
export const Closed: Story = { parameters: withDraft({ closed: true, questions: [Q.ok1, Q.fail] }) };
/** 아직 테이블에 출석한 사람이 없어요 */
export const NoAttendees: Story = { parameters: withDraft({ attendees: [], questions: [Q.ok1] }) };
/** 질문 더하기 시트 */
export const AskSheet: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByText('질문 더하기'));
  },
};
/** 보내기 확인 */
export const SendConfirm: Story = {
  parameters: withDraft({ questions: [Q.ok1, Q.ok2] }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByText('반에 보내기'));
  },
};

export const Guest: Story = { globals: { userKind: 'guest' } };
