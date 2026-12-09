import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { LAUNCH_POPUPS, type LaunchPopup } from '@/data/home';

import { engine, serverPopup, withPopups } from '../_support/popup-engine';
import { behindSheet, homeDevice, withNote } from './_home';

// 노출 종료(publishUntil)는 '오늘은 그만 보기' 기록 정리용 — 스토리는 먼 날짜로 고정
const FAR = LAUNCH_POPUPS.map((p) => ({ ...p, publishUntil: '2099-12-31T00:00:00Z' }));
/** 서버가 이 공지들을 한 창으로 준 것처럼 */
const notices = (list: LaunchPopup[]) => ({ queries: [withPopups([serverPopup.notices(list)])] });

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
export const Many: Story = { parameters: notices(FAR) };
/** 하나 — 넘김 버튼 없음 */
export const Single: Story = { parameters: notices(FAR.slice(0, 1)) };
/** 긴 제목 · 부제 */
export const LongCopy: Story = {
  parameters: notices([{ ...FAR[0], title: 'PALLO 연말\n랭귀지 파티 · 전 지점 동시 개최', sub: '11.29 토 19:00 · 전 지점 · 친구 1명 무료 · 드레스 코드 RED' }]),
};
/** 지금 띄울 공지가 없음 (기간 지남 · 숨김 — 서버가 걸러요) */
export const Empty: Story = {
  decorators: [withNote('띄울 공지가 없어요 — 뜨지 않아요')],
  parameters: { queries: [withPopups([])] },
};
export const Error: Story = { decorators: [withNote('실패 — 뜨지 않아요')], parameters: { api: { fail: ['popups'] } } };
