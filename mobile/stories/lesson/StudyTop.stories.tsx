import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { View } from 'react-native';
import { fn } from 'storybook/test';

import { StudyTop } from '@/components/lesson/study-top';

/** 단계 화면 위 줄 — X · 진행 막대 · n/N · 소리 버튼 (한 장짜리는 숫자 없이 · 2026-12-02). */
const meta = {
  title: 'Lesson/StudyTop',
  component: StudyTop,
  args: { title: 'My Story', done: 0, total: 6, soundOff: false, onToggleSound: fn(), onClose: fn() },
  decorators: [(Story) => <View style={{ paddingVertical: 12 }}><Story /></View>],
} satisfies Meta<typeof StudyTop>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Start: Story = {};
export const Halfway: Story = { args: { done: 3 } };
export const SoundOff: Story = { args: { soundOff: true } };
/** 한 장짜리 (상황 챌린지 등) — '1/1' 숫자 없이 막대만 */
export const OneScreen: Story = { args: { total: 1 } };
