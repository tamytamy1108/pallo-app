import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { AppCrash, CrashScreen } from '@/components/ui/crash-view';

/**
 * 화면을 그리다 예외가 났을 때 그 자리에 뜨는 화면 (components/ui/crash-view).
 * 갈 곳 · 버그 보고 가능 여부는 앱(ScreenCrash)이 정해서 넘겨요 — 여기서는 그 경우마다 그려 봐요.
 */
const meta = {
  title: 'UI/CrashView',
  component: CrashScreen,
  args: { exit: 'back', onRetry: fn(), onExit: fn(), onReport: fn() },
} satisfies Meta<typeof CrashScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 가장 흔한 경우 — 다른 화면에서 들어와 죽음: 다시 시도 · 뒤로 가기 · 버그 보고 */
export const WithBack: Story = {};

/** 뒤 화면이 없음(탭 첫 화면 · 알림으로 바로 열림) — 뒤로 대신 홈으로 */
export const WithHome: Story = { args: { exit: 'home' } };

/** 버그 보고 화면 자체가 죽음 — 버그 보고 링크를 숨겨요 */
export const NoReport: Story = { args: { onReport: undefined } };

/** 로그인 전 · 가입 중 — 홈 · 버그 보고가 막힌 화면이라 다시 시도만 */
export const RetryOnly: Story = { args: { exit: 'none', onExit: undefined, onReport: undefined } };

/** 앱 바깥 틀(app/_layout)이 죽음 — 글꼴 · 세션 없이 기본 글꼴로 다시 시도만 */
export const AppFrame: Story = {
  render: () => <AppCrash error={new Error('스토리: 앱 틀 크래시')} retry={fn(() => Promise.resolve())} />,
};
