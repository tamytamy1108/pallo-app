import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import type { ProsNoteDetail } from '@/api/pros-notes';
import { queryKeys } from '@/api/queries';
import { sendNoteMessage, setNoteThanks } from '@/components/account/store';
import ProNoteScreen from '@/app/(app)/me/notes/[id]';

import { fresh } from '../../../my/_state';

const at = (id: string, from?: string) => ({ route: { pathname: `/me/notes/${id}`, params: from ? { id, from } : { id } } });

/**
 * PRO'S NOTE 상세 (/me/notes/[id]) — 회원만. 노트 항목 · 일기 · 고마워요 · 보낸 인사.
 * 목록 · 일기에서 왔으면(from) 위 줄 '전체 보기' 없음. 없는 id 면 '노트를 찾을 수 없어요'.
 */
const meta = {
  title: 'Pages/Me/Notes/Detail',
  component: ProNoteScreen,
  parameters: at('pn4'),
  beforeEach: fresh(),
} satisfies Meta<typeof ProNoteScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 오늘 노트 · 알림 등에서 바로 (위 줄 '전체 보기') · 일기 아직 안 씀 */
export const Latest: Story = {};
/** 목록에서 옴 — '전체 보기' 없음 */
export const FromList: Story = { parameters: at('pn4', 'list') };
/** 일기 예시가 있는 노트 */
export const WithDiary: Story = { parameters: at('pn3', 'diary') };
/** 고마워요 보냄 · 질문 · 감사 인사 남김 */
export const ThankedWithMessages: Story = {
  beforeEach: fresh({}, () => {
    setNoteThanks('pn4', true);
    sendNoteMessage('pn4', { kind: '감사 인사', text: '오늘 수업 정말 재밌었어요!' });
    sendNoteMessage('pn4', { kind: '질문', text: 'exhausted 랑 tired 는 어떻게 달라요? 언제 어떤 걸 쓰면 좋을지 알려 주세요.' });
  }),
};
/** 없는 노트 */
export const NotFound: Story = { parameters: at('nope') };

export const Guest: Story = { globals: { userKind: 'guest' } };
export const Pending: Story = { globals: { userKind: 'pending' } };

/** 실서버 모양 받은 노트 — 질문 + AI 답변 (예문 · 반에 남긴 인사 칸 없음) · 답변 실패 항목 하나 · 아직 아무 반응 없음 */
const SERVER_NOTE: ProsNoteDetail = {
  note: {
    id: 'srv-1',
    course: { courseId: 'c1', title: '비즈니스 영어', languageLabel: '영어', branchName: '하남점', date: '2026-11-24', time: '19:30', endTime: '20:50' },
    leaderName: 'Julie',
    questionCount: 2,
    participantCount: 6,
    readCount: 0,
    sentAt: '2026-11-24T12:00:00Z',
    viewerRole: 'PARTICIPANT',
    previewQuestion: 'How do I say hello politely?',
  },
  questions: [
    { id: 'q1', question: 'How do I say hello politely?', answer: 'Good evening, nice to meet you. 처음 만난 자리에서 정중하게 써요.', status: 'ANSWERED', askedAt: '2026-11-24T11:00:00Z' },
    { id: 'q2', question: 'commute 는 명사예요 동사예요?', answer: null, status: 'FAILED', askedAt: '2026-11-24T11:05:00Z' },
  ],
  thanked: false,
  thanksCount: 0,
  thankedBy: [],
  messages: [],
};
export const ServerNote: Story = {
  parameters: { ...at('srv-1'), queries: [[queryKeys.prosNote('srv-1'), SERVER_NOTE]] },
};
/** 실서버 모양 받은 노트 — 나 · 친구가 고마워요, 친구 감사 인사 (친구 얼굴 = 서버 이미지가 없으면 이름으로 그린 얼굴) */
const REACTED: ProsNoteDetail = {
  ...SERVER_NOTE,
  thanked: true,
  thanksCount: 2,
  thankedBy: [
    { code: 'ME', name: '나', avatarPath: null, me: true },
    { code: 'M2', name: '소라', avatarPath: null, me: false },
  ],
  messages: [{ id: 1, kind: 'THANKS', text: '설명이 쉬워서 이해가 잘 됐어요.', sentAt: '2026-11-24T13:10:00Z', from: { code: 'M2', name: '소라', avatarPath: null, me: false } }],
};
export const ServerNoteReacted: Story = {
  parameters: { ...at('srv-1'), queries: [[queryKeys.prosNote('srv-1'), REACTED]] },
};
/** 실서버 모양 보낸 노트 (프로) — 6명 중 4명 읽음, 고마워요 2 · 감사 인사 1 */
export const ServerSentNote: Story = {
  parameters: {
    ...at('srv-2'),
    queries: [[queryKeys.prosNote('srv-2'), { ...REACTED, thanked: false, thankedBy: REACTED.thankedBy.map((m) => ({ ...m, me: false })), note: { ...SERVER_NOTE.note, id: 'srv-2', viewerRole: 'LEADER', readCount: 4 } }]],
  },
};
