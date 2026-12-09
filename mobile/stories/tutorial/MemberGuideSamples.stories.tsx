import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { StyleSheet, View } from 'react-native';

import { SAMPLE_MOCKS, SHOT_H, SHOT_W, type SampleKey } from '@/components/tutorial/member-guide-mocks';
import { Colors } from '@/constants/theme';

/** 예시 칸 안쪽 한 장 (274×300) — scripts/capture-member-guide.mjs 가 이 상자(mg-shot)를 4배로 찍어요 */
const Shot = ({ slide }: { slide: SampleKey }) => {
  const Mock = SAMPLE_MOCKS[slide];
  return (
    <View testID="mg-shot" style={styles.box}>
      <Mock w={SHOT_W} />
    </View>
  );
};

/**
 * 멤버 가이드 예시 화면 6장의 원본 (components/tutorial/member-guide-mocks).
 * 앱은 이걸 찍은 그림(assets/tutorial/member-guide/*.webp)을 보여 줘요 — 실제 화면이 바뀌면 여기서 확인하고 다시 찍어요.
 * 폭 390 폰으로 봐야 앱과 같은 크기예요.
 */
const meta = {
  title: 'Tutorial/MemberGuideSamples',
  component: Shot,
  args: { slide: 'attend' },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Shot>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Attend: Story = { args: { slide: 'attend' } };
export const Invite: Story = { args: { slide: 'invite' } };
export const Race: Story = { args: { slide: 'race' } };
export const Dress: Story = { args: { slide: 'dress' } };
export const Note: Story = { args: { slide: 'note' } };
export const Team: Story = { args: { slide: 'team' } };

const styles = StyleSheet.create({
  box: { width: SHOT_W, height: SHOT_H, backgroundColor: Colors.cream, overflow: 'hidden' },
});
