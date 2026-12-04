import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { NewsPaper } from '@/components/lesson34/blocks/news';

import { padded } from '../_support/padded';

/** DEBATE 결과 · 오늘의 토론 신문 — 점수 비율로 이긴 날(WINNER) · 아깝게 진 날(REMATCH?) · 많이 진 날(ROOKIE) */
const Q = 'Should concerts go phone-free?';
const meta = {
  title: 'Lesson34/NewsPaper',
  component: NewsPaper,
  decorators: [padded],
  args: {
    r: {
      tot: 11,
      max: 20,
      sc: [
        ['논리', 2],
        ['근거', 3],
        ['표현', 4],
        ['유창성', 2],
      ],
      mvp: 'I see your point, but staff can call fans at the exit station.',
      first: 'I think concerts should go phone-free.',
      q: Q,
    },
  },
} satisfies Meta<typeof NewsPaper>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 이긴 날 (11/20) — 초록 WINNER 도장 · MVP 문장 */
export const Win: Story = {};
/** 아깝게 진 날 (9/20) — 분홍 REMATCH? 도장 · 땀 한 방울 */
export const Close: Story = {
  args: { r: { tot: 9, max: 20, sc: [['논리', 2], ['근거', 2], ['표현', 3], ['유창성', 2]], mvp: 'Be that as it may, a keepsake isn’t worth blocking other fans.', q: Q } },
};
/** 많이 진 날 (5/20) — 보라 ROOKIE 도장 · 처음 낸 주장 */
export const Rookie: Story = {
  args: { r: { tot: 5, max: 20, sc: [['논리', 1], ['근거', 1], ['표현', 2], ['유창성', 1]], first: 'I think concerts should go phone-free.', q: Q } },
};
/** 쓰기로만 답한 판 (유창성 없이 15점 만점) */
export const WriteOnly: Story = {
  args: { r: { tot: 9, max: 15, sc: [['논리', 3], ['근거', 3], ['표현', 3]], mvp: 'I see your point, but staff can call fans at the exit station.', q: Q } },
};
