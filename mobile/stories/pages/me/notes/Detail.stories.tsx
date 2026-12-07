import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import type { ProsNoteDetail } from '@/api/pros-notes';
import { queryKeys } from '@/api/queries';
import { setNoteMessage, setNoteThanks } from '@/components/account/store';
import ProNoteScreen from '@/app/(app)/me/notes/[id]';

import { tap } from '../../../lounge/_fixtures';
import { fresh } from '../../../my/_state';

const at = (id: string, from?: string) => ({ route: { pathname: `/me/notes/${id}`, params: from ? { id, from } : { id } } });

/**
 * PRO'S NOTE 상세 (/me/notes/[id]) — 회원만. 노트 항목 · 일기 · 고마워요 · 감사 인사(노트당 하나 · 공개 범위 · 고치기 · 지우기).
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
/** 고마워요 보냄 · 감사 인사 남김(노트당 하나) — 아래 버튼은 '감사 인사를 보냈어요', 내 글에 [고치기] · [지우기] */
export const ThankedWithMessages: Story = {
  beforeEach: fresh({}, () => {
    setNoteThanks('pn4', true);
    setNoteMessage('pn4', { kind: '감사 인사', text: '오늘 수업 정말 재밌었어요!', at: Date.now() - 600_000 });
  }),
};
/** 감사 인사 시트 — 고르기 5개 + 직접 쓰기 + 공개 범위(같은 반도 보기 기본 · 프로님만 보기) */
export const ThanksSheetOpen: Story = {
  play: () => tap('감사 인사 보내기'),
};
/** 감사 인사 시트 · 프로님만 보기를 고른 모양 */
export const ThanksSheetLeaderOnly: Story = {
  play: async () => {
    await tap('감사 인사 보내기');
    await tap(/프로님만 보기/, 'radio');
  },
};
/** 내 감사 인사 고치기 — 프로님만 보기로 보낸 글을 그 값으로 다시 열어요 */
export const EditMyMessage: Story = {
  beforeEach: fresh({}, () => {
    setNoteMessage('pn4', { kind: '감사 인사', text: '제 발음까지 짚어 주셔서 감사해요.', at: Date.now() - 600_000, visibility: 'LEADER_ONLY' });
  }),
  play: () => tap('고치기'),
};
/** 내 감사 인사 지우기 확인 창 */
export const DeleteMyMessage: Story = {
  beforeEach: ThankedWithMessages.beforeEach,
  play: () => tap('지우기'),
};
/** 없는 노트 */
export const NotFound: Story = { parameters: at('nope') };

export const Guest: Story = { globals: { userKind: 'guest' } };
export const Pending: Story = { globals: { userKind: 'pending' } };

/** 실서버 모양 받은 노트 — 질문 + AI 답변 (예문 · 반에 남긴 인사 없음 — 예문 칸이 생기기 전 노트 · 인사 없이 보낸 노트) · 답변 실패 항목 하나 · 아직 아무 반응 없음 */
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

const FRIEND = { code: 'M2', name: '소라', avatarPath: null, me: false } as const;
const ME = { code: 'ME', name: '나', avatarPath: null, me: true } as const;
export const ServerNote: Story = {
  parameters: { ...at('srv-1'), queries: [[queryKeys.prosNote('srv-1'), SERVER_NOTE]] },
};
/** 실서버 모양 받은 노트 — 나 · 친구가 고마워요, 친구 감사 인사 (친구 얼굴 = 서버 이미지가 없으면 이름으로 그린 얼굴) */
const REACTED: ProsNoteDetail = {
  ...SERVER_NOTE,
  thanked: true,
  thanksCount: 2,
  thankedBy: [ME, FRIEND],
  messages: [{ id: 1, kind: 'THANKS', visibility: 'CLASS', text: '설명이 쉬워서 이해가 잘 됐어요.', sentAt: '2026-11-24T13:10:00Z', editedAt: null, from: FRIEND }],
};
/** 실서버 모양 — 내가 프로님만 보기로 보낸(고친) 감사 인사 · [고치기] · [지우기], 아래 버튼은 '감사 인사를 보냈어요' */
export const ServerMyLeaderOnlyMessage: Story = {
  parameters: {
    ...at('srv-1'),
    queries: [
      [
        queryKeys.prosNote('srv-1'),
        {
          ...REACTED,
          messages: [
            ...REACTED.messages,
            { id: 2, kind: 'THANKS', visibility: 'LEADER_ONLY', text: '제 발음까지 짚어 주셔서 감사해요.', sentAt: '2026-11-24T13:20:00Z', editedAt: '2026-11-24T13:25:00Z', from: ME },
          ],
        } satisfies ProsNoteDetail,
      ],
    ],
  },
};
export const ServerNoteReacted: Story = {
  parameters: { ...at('srv-1'), queries: [[queryKeys.prosNote('srv-1'), REACTED]] },
};
/** 실서버 모양 보낸 노트 (프로) — 6명 중 4명 읽음, 고마워요 2 · 감사 인사 2(하나는 프로님만 보기 표시) */
export const ServerSentNote: Story = {
  parameters: {
    ...at('srv-2'),
    queries: [
      [
        queryKeys.prosNote('srv-2'),
        {
          ...REACTED,
          thanked: false,
          thankedBy: REACTED.thankedBy.map((m) => ({ ...m, me: false })),
          messages: [
            ...REACTED.messages,
            { id: 2, kind: 'THANKS', visibility: 'LEADER_ONLY', text: '제 발음까지 짚어 주셔서 감사해요.', sentAt: '2026-11-24T13:20:00Z', editedAt: null, from: { ...ME, code: 'M3', name: '민지', me: false } },
          ],
          note: { ...SERVER_NOTE.note, id: 'srv-2', viewerRole: 'LEADER', readCount: 4 },
        } satisfies ProsNoteDetail,
      ],
    ],
  },
};

/** 실서버 모양 — 예문(AI 가 답과 함께 준 문장) · 반에 남긴 인사가 있는 노트. 예문 없는 항목도 하나 */
const WITH_EXTRAS: ProsNoteDetail = {
  ...SERVER_NOTE,
  note: { ...SERVER_NOTE.note, id: 'srv-3', questionCount: 3 },
  questions: [
    {
      id: 'q1',
      question: "I'm running late 는 언제 써요?",
      answer: "약속에 늦을 것 같을 때 미리 알리는 말이에요. 이미 늦었으면 I'm late 라고 해요.",
      status: 'ANSWERED',
      askedAt: '2026-11-24T11:00:00Z',
      type: 'USAGE',
      examples: ["Sorry, I'm running late. I'll be there in 10 minutes.", "I'm running a little late today."],
    },
    {
      id: 'q2',
      question: 'commute 뜻이 뭐예요?',
      answer: '출퇴근(하다)이라는 뜻이고 명사와 동사 둘 다 돼요.',
      status: 'ANSWERED',
      askedAt: '2026-11-24T11:05:00Z',
      type: 'MEANING',
      examples: ['My commute takes about an hour.', 'I commute by subway.', 'How long is your commute?'],
    },
    {
      id: 'q3',
      question: '오늘 수업 녹음해도 돼요?',
      answer: '수업 녹음은 지점 안내를 따라 주세요. 언어 학습 질문이 아니라 예문은 없어요.',
      status: 'ANSWERED',
      askedAt: '2026-11-24T11:10:00Z',
      type: 'OTHER',
      examples: [],
    },
  ],
  farewell: '오늘 출퇴근 이야기 정말 재밌었어요! 수요일엔 주말 계획 하나씩 준비해 와요.',
};
/** 실서버 모양 받은 노트 — 항목마다 예문 · 맨 아래 '프로님이 반에 남긴 인사' */
export const ServerNoteWithExtras: Story = {
  parameters: { ...at('srv-3'), queries: [[queryKeys.prosNote('srv-3'), WITH_EXTRAS]] },
};
/** 실서버 모양 보낸 노트 (프로) — 예문 · '반에 남긴 인사' · 읽음 수 */
export const ServerSentNoteWithExtras: Story = {
  parameters: {
    ...at('srv-4'),
    queries: [[queryKeys.prosNote('srv-4'), { ...WITH_EXTRAS, note: { ...WITH_EXTRAS.note, id: 'srv-4', viewerRole: 'LEADER', readCount: 4 } } satisfies ProsNoteDetail]],
  },
};
