import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { View } from 'react-native';

import type { WriteQuestion } from '@/api/pro-note-write';
import { QuestionCard } from '@/components/account/pro-note-write-parts';

import { padded } from '../_support/padded';

const q = (over: Partial<WriteQuestion>): WriteQuestion => ({
  id: 'q1',
  question: "I'm running late 는 언제 써요?",
  answer: "약속에 늦을 것 같을 때 미리 알리는 말이에요. 이미 늦었으면 I'm late 라고 해요.",
  status: 'ANSWERED',
  askedAt: '2026-11-25T10:05:00Z',
  ...over,
});

/**
 * PRO'S NOTE 쓰기 화면(/me/notes/write)의 질문 카드 — 리더가 보내기 전에 보는 AI 답 · 예문.
 * 예문 = 서버 questions[].examples(0~3개). 없으면 옛 답 글 끝 '예) …' 줄을 예문으로 떼어 그려요.
 */
const meta = {
  title: 'Account/ProNoteWriteCard',
  component: QuestionCard,
  args: { q: q({ examples: ["Sorry, I'm running late. I'll be there in 10 minutes.", "I'm running a little late today."] }), no: 1, onEdit: fn(), onRemove: fn(), onRetry: fn() },
  decorators: [padded],
} satisfies Meta<typeof QuestionCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** AI 답 + 예문 두 개 */
export const WithExamples: Story = {};
/** 예문 세 개 */
export const ThreeExamples: Story = {
  args: {
    q: q({ question: 'commute 뜻이 뭐예요?', answer: '출퇴근(하다)이라는 뜻이고 명사와 동사 둘 다 돼요.', examples: ['My commute takes about an hour.', 'I commute by subway.', 'How long is your commute?'] }),
  },
};
/** 예문 없음 — 언어 학습과 무관한 질문 */
export const NoExamples: Story = {
  args: { q: q({ question: '오늘 수업 녹음해도 돼요?', answer: '수업 녹음은 지점 안내를 따라 주세요.', examples: [] }) },
};
/** 리더가 답 글을 고침 — 예문은 그대로 */
export const EditedAnswer: Story = {
  args: { q: q({ answer: '늦을 것 같을 때 미리 알리는 말! 이미 늦었으면 I\u2019m late.', answerEdited: true, examples: ["Sorry, I'm running late."] }) },
};
/** 질문을 고쳐 새 답을 쓰는 중 — 전 답 · 예문이 보이는 동안 '새 답을 쓰고 있어요' */
export const Reanswering: Story = { args: { q: q({ status: 'ANSWERING', examples: ["I'm running a little late today."] }) } };
/** 옛 답 — 예문이 답 글 끝 '예) …' 줄에 섞여 있던 때 */
export const LegacyInlineExample: Story = {
  args: { q: q({ answer: "약속에 늦을 것 같을 때 미리 알리는 말이에요.\n예) Sorry, I'm running late." }) },
};
/** 쓰기 화면처럼 여러 장 — 답 받음(예문) · 답 받는 중 · 실패 */
export const List: Story = {
  render: (args) => (
    <View style={{ gap: 12 }}>
      <QuestionCard {...args} />
      <QuestionCard {...args} no={2} q={q({ id: 'q2', question: 'commute 뜻이 뭐예요?', answer: null, status: 'ANSWERING' })} />
      <QuestionCard {...args} no={3} q={q({ id: 'q3', question: '오늘 배운 표현 정리해 주세요', answer: null, status: 'FAILED' })} />
    </View>
  ),
};
