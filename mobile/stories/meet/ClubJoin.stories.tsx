import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { ClubJoin } from '@/components/meet/club/club-join';

import { CLUB_COND, CLUB_FREE, meetState } from './_fixtures';

/**
 * 동아리 가입 신청 시트 — 조건과 상관없이 [가입 신청하기] (호스트가 승인해야 멤버). 체크해야 버튼이 켜진다.
 * 신청 뒤 '가입 신청을 보냈어요 · 가입 인사 미리 남길래요?' 창은 버튼을 눌러야 열린다.
 */
const meta = {
  title: 'Meet/ClubJoin',
  component: ClubJoin,
  args: { c: CLUB_FREE, isServer: false, open: true, onClose: fn() },
  beforeEach: meetState(),
} satisfies Meta<typeof ClubJoin>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 누구나 — 가입 신청 */
export const Free: Story = {};
/** 가입 조건 있음 (Lv.2 이상) — 가입 신청 */
export const Conditional: Story = { args: { c: CLUB_COND } };
export const Closed: Story = { args: { open: false } };
