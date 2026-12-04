import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import ReportsScreen from '@/app/(app)/me/settings/reports';

import { fresh } from '../../../my/_state';

/** 신고 내역 (/me/settings/reports) — 내가 한 신고 · 받은 경고. 가짜 서버(api/reports)의 예시 신고 두 건(접수 · 처리 완료+결과 메모) · 경고 한 건. */
const meta = {
  title: 'Pages/Me/Settings/Reports',
  component: ReportsScreen,
  parameters: { route: { pathname: '/me/settings/reports' } },
  beforeEach: fresh(),
} satisfies Meta<typeof ReportsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Mine: Story = {};
/** 받은 경고 탭 */
export const Warnings: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: /받은 경고/ }));
  },
};
