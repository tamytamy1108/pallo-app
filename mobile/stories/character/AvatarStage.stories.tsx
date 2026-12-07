import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { StyleSheet, View } from 'react-native';

import { AvatarStage } from '@/components/character/avatar';
import { PText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { avFresh } from '@/data/my';
import { avBgs, avItems } from '@/state/av-catalog';

import { padded } from '../_support/padded';

const fxList = () => avItems().filter((i) => i.cat === 'fx');

/**
 * 캐릭터 룸 — 배경 + 효과 + 캐릭터 + 말풍선 (300:220 · 둥글기 20).
 * 배경 · 효과 그림은 서버 카탈로그에 있는 것만 (스토리는 예시 카탈로그) — 없으면 크림 바탕만.
 */
const meta = {
  title: 'Character/AvatarStage',
  component: AvatarStage,
  args: { av: avFresh(), width: 320 },
  decorators: [padded],
} satisfies Meta<typeof AvatarStage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Bordered: Story = { args: { border: true } };
/** 말풍선 */
export const Say: Story = { args: { av: { ...avFresh(), say: '같이 말해요' } } };
/** 큰 말풍선 글씨 (마이 큰 무대) */
export const SayBig: Story = { args: { big: true, av: { ...avFresh(), say: "Let's go!" } } };
/** 말풍선 14자 꽉 채움 */
export const SayLong: Story = { args: { av: { ...avFresh(), say: '오늘도 출석했어요 다들 화이팅' } } };
/** 효과 아이템 (카탈로그 첫 번째 효과) */
export const WithEffect: Story = { render: (args) => <AvatarStage {...args} av={{ ...avFresh(), eq: { ...avFresh().eq, fx: fxList()[0]?.id ?? null } }} /> };
/** 카탈로그에 없는 배경 코드 → 크림 바탕만 */
export const UnknownBackground: Story = { args: { av: { ...avFresh(), bg: 'nope' } } };
/** 서버에 아무것도 등록 안 됨 — 크림 바탕만 · 캐릭터 그림 없음 (가짜 서버도 이래요) */
export const EmptyCatalog: Story = { parameters: { avatarCatalog: 'empty' } };

/** 배경 전부 */
export const AllBackgrounds: Story = {
  render: () => (
    <View style={styles.grid}>
      {avBgs().map((b) => (
        <View key={b.id} style={styles.cell}>
          <AvatarStage av={{ ...avFresh(), bg: b.id }} width={150} border />
          <PText variant="small">{b.name}</PText>
        </View>
      ))}
    </View>
  ),
};

/** 효과 전부 */
export const AllEffects: Story = {
  render: () => (
    <View style={styles.grid}>
      {fxList().map((f) => (
        <View key={f.id} style={styles.cell}>
          <AvatarStage av={{ ...avFresh(), eq: { ...avFresh().eq, fx: f.id } }} width={150} border />
          <PText variant="small">{f.name}</PText>
        </View>
      ))}
    </View>
  ),
};

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.stack },
  cell: { gap: Spacing.tight / 2 },
});
