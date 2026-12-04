import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { GrowthPaper } from '@/components/lesson34/blocks/news';

import { padded } from '../_support/padded';

/** Lv.3 복습 Before / After · 주간 성장 신문 — 크게 늘었어요(GROWTH) · 조금 늘었어요(STEADY) · 그대로예요(KEEP GOING) */
const Q = 'What do you do to relax?';
const meta = {
  title: 'Lesson34/GrowthPaper',
  component: GrowthPaper,
  decorators: [padded],
  args: { g: { unit: 101, oldW: 9, newW: 27, kw: 2, sAvg: 3, q: Q, before: 'I watch drama.', after: 'I usually watch dramas at night because they help me unwind after work.' } },
} satisfies Meta<typeof GrowthPaper>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 크게 늘었어요 — 단어 1.5배 이상 또는 키워드 2개 이상 */
export const Big: Story = {};
/** 조금 늘었어요 */
export const Small: Story = { args: { g: { unit: 101, oldW: 9, newW: 12, kw: 0, sAvg: 2, q: Q, before: 'I watch drama.', after: 'I watch dramas at night. It is relaxing.' } } };
/** 비슷하거나 줄었어요 */
export const Keep: Story = { args: { g: { unit: 101, oldW: 9, newW: 9, kw: 0, sAvg: 1, q: Q, before: 'I watch drama.', after: 'I watch drama at home.' } } };
