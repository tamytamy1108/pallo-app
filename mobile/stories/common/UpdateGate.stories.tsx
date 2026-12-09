import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { UpdateAvailableDialog, UpdateRequiredScreen } from '@/components/common/update-gate';

const STORE = 'https://play.google.com/store';

/**
 * 앱 버전 안내 — 앱을 켤 때 GET /client-version 의 서버 판정대로 (app/_layout).
 * REQUIRED 는 앱 대신 이 화면만(닫을 수 없음), OPTIONAL 은 '새 버전이 나왔어요'를 켤 때 한 번.
 */
const meta = {
  title: 'Common/UpdateGate',
  component: UpdateRequiredScreen,
  args: { check: { status: 'REQUIRED', latestVersion: '1.2.0', storeUrl: STORE } },
} satisfies Meta<typeof UpdateRequiredScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 업데이트해야 쓸 수 있어요 — [업데이트하러 가기] 는 서버가 준 스토어 주소 */
export const Required: Story = {};
/** 스토어 주소를 서버에 아직 안 넣었을 때 — 버튼 없이 스토어에서 찾으라고만 */
export const RequiredNoStoreUrl: Story = { args: { check: { status: 'REQUIRED', latestVersion: '1.2.0', storeUrl: '' } } };
/** 새 버전이 있어요(나중에 해도 돼요) — [업데이트] · [나중에] */
export const Optional: Story = {
  render: () => <UpdateAvailableDialog open latestVersion="1.2.0" onUpdate={fn()} onLater={fn()} />,
};
