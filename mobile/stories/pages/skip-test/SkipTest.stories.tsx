import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import SkipTestScreen from '@/app/(app)/skip-test';

import { freshLesson } from '../../lesson/_support';

const route = (stage: string, lv = '1') => ({ route: { params: { lv, unit: '1', stage }, pathname: '/skip-test' } });

/**
 * 구간 건너뛰기 레벨 테스트 (/skip-test?lv=1&unit=1&stage=0) — 그 과 콘텐츠로 10문제 · 처음 고른 답으로 8개 맞히면 통과.
 * 모든 레벨 (Lv.0 ~ 4 · 일본어). 본학습까지면 본학습 문제가 가장 많아요. 문제는 열 때마다 섞여요.
 */
const meta = {
  title: 'Pages/SkipTest',
  component: SkipTestScreen,
  parameters: route('0'),
  beforeEach: freshLesson(),
} satisfies Meta<typeof SkipTestScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 예습까지 건너뛰기 */
export const Pre: Story = {};
/** 본학습까지 */
export const Main: Story = { parameters: route('1') };
/** 복습까지 (말하기 문제도) */
export const Post: Story = { parameters: route('2') };
/** Lv.2 교재 */
export const Lv2: Story = { parameters: route('1', '2') };
/** Lv.0 1과 · 본학습까지 */
export const Lv0: Story = { parameters: { route: { params: { lv: '0', unit: '1', stage: '1' }, pathname: '/skip-test' } } };
/** Lv.3 #101 · 복습까지 */
export const Lv3: Story = { parameters: { route: { params: { lv: '3', unit: '101', stage: '2' }, pathname: '/skip-test' } } };
/** Lv.4 #102 · 본학습까지 */
export const Lv4: Story = { parameters: { route: { params: { lv: '4', unit: '102', stage: '1' }, pathname: '/skip-test' } } };
/** 일본어 Lv.1 1과 · 본학습까지 */
export const Japanese: Story = { parameters: { route: { params: { lv: '11', unit: '1', stage: '1' }, pathname: '/skip-test' } } };
/** 일본어 Lv.0 히라가나 · 예습까지 */
export const JapaneseKana: Story = { parameters: { route: { params: { lv: '10', unit: '1', stage: '0' }, pathname: '/skip-test' } } };
/** 교재가 아직 없는 과 */
export const NotReady: Story = { parameters: { route: { params: { lv: '1', unit: '9', stage: '0' }, pathname: '/skip-test' } } };
