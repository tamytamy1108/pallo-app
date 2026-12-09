import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { popupsQuery } from '@/api/queries';
import { useNoticePopups } from '@/components/home/launch-popup';
import { LAUNCH_POPUPS } from '@/data/home';

import { engineStory } from '../_support/popup-engine';
import { behindSheet, homeDevice, withNote } from './_home';

const KEY = popupsQuery().queryKey;
// 가짜 팝업은 노출 종료(publishUntil)가 지나면 안 떠서, 스토리는 먼 날짜로 고정
const FAR = LAUNCH_POPUPS.map((p) => ({ ...p, publishUntil: '2099-12-31T00:00:00Z' }));

const engine = engineStory(useNoticePopups);

/**
 * 앱 시작 팝업 — 팝업 엔진 차례에 뜬다 (앱을 켠 뒤 한 번). 여러 개면 ‹ › · 점, '오늘은 그만 보기'.
 * 스토리마다 엔진의 '한 번 띄움' 기록을 비워서, 다른 스토리로 옮겨도 다시 뜬다.
 */
const meta = {
  title: 'Home/LaunchPopup',
  component: engine.component,
  parameters: engine.parameters,
  decorators: [behindSheet],
  beforeEach: [engine.beforeEach, homeDevice()],
} satisfies Meta<typeof engine.component>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 두 개 — ‹ › 로 넘김 */
export const Many: Story = { parameters: { queries: [[KEY, FAR]] } };
/** 하나 — 넘김 버튼 없음 */
export const Single: Story = { parameters: { queries: [[KEY, FAR.slice(0, 1)]] } };
/** 긴 제목 · 부제 */
export const LongCopy: Story = {
  parameters: { queries: [[KEY, [{ ...FAR[0], title: 'PALLO 연말\n랭귀지 파티 · 전 지점 동시 개최', sub: '11.29 토 19:00 · 전 지점 · 친구 1명 무료 · 드레스 코드 RED' }]]] },
};
/** 오늘 보여 줄 팝업이 없음 (기간 지남) */
export const Expired: Story = {
  decorators: [withNote('기간이 지난 팝업 — 뜨지 않아요')],
  parameters: { queries: [[KEY, FAR.map((p) => ({ ...p, publishUntil: '2000-01-01T00:00:00Z' }))]] },
};
export const Error: Story = { decorators: [withNote('실패 — 뜨지 않아요')], parameters: { api: { fail: ['popups'] } } };
