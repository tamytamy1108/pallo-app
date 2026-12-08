import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { userEvent, within } from 'storybook/test';

import SceneScreen from '@/app/(app)/scene/[id]/index';
import { DEFAULT_TIER_LV, SCENE_STEPS, sceneStepKey } from '@/data/situation';
import { markDone, savePos } from '@/state/progress';

import { LOADING_FOREVER } from '../../_support/api';
import { freshDevice } from '../../_support/fresh-device';
import { pickedAll } from '../../scene/_scene';

/**
 * 상황 맵 장면 화면 (/scene/[id]) — 표지 · 오늘의 미션(난이도 하 · 중 · 상) · 리스닝 룸 · 단계 5개.
 * 단계를 누르면 단계 팝업, 위 가운데를 누르면 퀘스트 목록 시트. 비회원은 상황 맵마다 퀘스트 1만 열려요.
 */
const at = (id: string) => ({ route: { params: { id }, pathname: `/scene/${id}` } });
const key = (i: number) => sceneStepKey('travel-1', SCENE_STEPS[i].id, DEFAULT_TIER_LV);
const tap = (name: RegExp | string) => async () => {
  await userEvent.click(await within(document.body).findByRole('button', { name }));
};

const meta = {
  title: 'Pages/Scene/Intro',
  component: SceneScreen,
  beforeEach: freshDevice(() => pickedAll()),
  parameters: at('travel-1'),
} satisfies Meta<typeof SceneScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 장면 화면 — 난이도 하 */
export const Default: Story = {};
/** 처음 들어옴 — 고른 적 없으면 하 */
export const FirstVisit: Story = { beforeEach: freshDevice() };
/** 난이도 상 — 미션 문장이 길어져요 */
export const TierHigh: Story = { beforeEach: freshDevice(() => pickedAll(3)) };
/** 진행 중 — 끝낸 단계 · 다음 · 이어서 */
export const InProgress: Story = {
  beforeEach: () => {
    markDone(key(0));
    markDone(key(1));
    savePos(key(3), 6);
  },
};
/** 미션 칸에서 난이도 중으로 바꾸기 */
export const ChangeTier: Story = {
  play: async () => {
    await userEvent.click(await within(document.body).findByRole('radio', { name: /^난이도 중/ }));
  },
};
/** 장면 목록 시트 */
export const SceneList: Story = { play: tap('퀘스트 목록 열기') };
/** 단계 팝업 — 처음 [시작하기!] */
export const StepPopupStart: Story = { play: tap(/^1\. 미션 익히기/) };
/** 단계 팝업 — 멈춘 곳 [이어서 하기] + 처음부터 */
export const StepPopupResume: Story = { beforeEach: () => savePos(key(3), 6), play: tap(/^4\. 상황 퀴즈/) };
/** 단계 팝업 — 끝낸 단계 [다시 하기] */
export const StepPopupDone: Story = { beforeEach: () => void markDone(key(4)), play: tap(/^5\. AI 미션 대화/) };
/** 다른 맵의 장면 (비즈니스 1) */
/** 일본어 퀘스트 화면 (입국 심사) */
export const Japanese: Story = { parameters: at('ja-travel-1') };
export const OtherMap: Story = { parameters: at('biz-1') };
/** 새로 연 장면 (여행 4 택시 타기) */
export const NewScene: Story = { parameters: at('travel-4') };
/** 없는 장면 id — '곧 열려요' */
export const Unknown: Story = { parameters: at('nope-1') };
/** 비회원 · 퀘스트 1 — 열려요 */
export const GuestFree: Story = { globals: { userKind: 'guest' } };
/** 비회원 · 퀘스트 2 — 지점 회원이 되면 열려요 */
export const GuestLocked: Story = { globals: { userKind: 'guest' }, parameters: at('travel-2') };
export const Loading: Story = { parameters: { api: { delayMs: LOADING_FOREVER } } };
/** 맵 목록 오류 */
export const Error: Story = { parameters: { api: { fail: ['maps'] } } };
/** 장면 콘텐츠 오류 (맵은 받음) */
export const ContentError: Story = { parameters: { api: { fail: ['lesson'] } } };
