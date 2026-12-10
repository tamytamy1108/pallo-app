import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { UpcomingCard } from '@/components/home/session-card';
import { isoDayAfter } from '@/lib/dates';

import { padded } from '../_support/padded';
import { homeDevice } from './_home';

/** 시안 — 등록했지만 첫 스터디 전인 멤버의 홈 출석 카드 (D-N) */
const meta = {
  title: 'Home/UpcomingCard',
  component: UpcomingCard,
  decorators: [padded],
  globals: { userKind: 'member' },
} satisfies Meta<typeof UpcomingCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const MW = { name: '영어 월수 8시' };
const TT = { name: '영어 화목 8시' };
const SAT = { name: '영어 토요일 2시' };

/** 7일 전 — 기본 포즈 (제목은 날마다 Your debut is coming.) */
export const D7: Story = { args: { ...MW, first: isoDayAfter(7) }, beforeEach: homeDevice() };
/** 3일 전 — 기울이기 */
export const D3: Story = { args: { ...SAT, first: isoDayAfter(3) }, beforeEach: homeDevice() };
/** 하루 전 — 점프 */
export const D1: Story = { args: { ...TT, first: isoDayAfter(1) }, beforeEach: homeDevice() };
