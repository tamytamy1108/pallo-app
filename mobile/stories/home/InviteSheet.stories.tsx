import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { useState } from 'react';
import { userEvent, within } from 'storybook/test';

import { InviteSheet } from '@/components/home/invite-sheet';
import { PText } from '@/components/ui/text';
import { ToastHost } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { updateMe } from '@/state/me';

import { behindSheet, homeDevice, todayCourse } from './_home';

const AT = { course: todayCourse(), date: '2026-01-05' };

/** 보내면 시트가 닫히고 토스트가 떠요 — 실제 홈처럼 닫힘을 상태로 들고 있어요 */
function Harness() {
  const [at, setAt] = useState<typeof AT | null>(AT);
  return (
    <>
      {at ? null : (
        <PText variant="small" color={Colors.inkSub}>
          시트가 닫혔어요 (보내기 완료)
        </PText>
      )}
      <InviteSheet at={at} onClose={() => setAt(null)} />
      <ToastHost />
    </>
  );
}

/**
 * '함께 가자고 할까요?' — 사전 출석이 끝나면 뜨는 시트. 내가 팔로우한 멤버(GET /me/following)를 골라
 * [n명에게 보내기] → POST /me/courses/:id/invites → 받는 사람마다 알림함 '같이 갈래요?' + 푸시. 받는 쪽엔 답장 버튼이 없어요.
 */
const meta = {
  title: 'Home/InviteSheet',
  component: Harness,
  decorators: [behindSheet],
  beforeEach: homeDevice({ time: '12:00' }, () => updateMe({ following: { 민준: true, 소라: true, 태오: true } })),
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 신청 화면 — 아무도 안 고름 ('멤버를 골라요' 흐림) */
export const Default: Story = {};

/** 두 명 고름 — [2명에게 보내기] */
export const Picked: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole('checkbox', { name: '민준, 잠실점' }));
    await userEvent.click(await body.findByRole('checkbox', { name: '소라, 영등포 · 연신내' }));
  },
};

/** 완료 화면 — 모두 선택 → 보내기 → 시트가 닫히고 '3명에게 알렸어요' */
export const Sent: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByLabelText('모두 선택'));
    await userEvent.click(await body.findByText('3명에게 보내기'));
    await body.findByText('3명에게 알렸어요');
  },
};
