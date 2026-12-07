import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { StyleSheet, View } from 'react-native';

import { ItemArt, StageArt } from '@/components/character/avatar';
import { PText } from '@/components/ui/text';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { avBgs, avItems } from '@/state/av-catalog';

import { padded } from '../_support/padded';

const TILE = 86;

function Tile({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <View style={styles.cell}>
      <View style={styles.tile}>{children}</View>
      <PText variant="small" numberOfLines={1} style={styles.name}>
        {name}
      </PText>
    </View>
  );
}

/** 꾸미기 상점 타일 그림 — 아이템(ItemArt) · 효과 · 배경(StageArt). 목록 · 그림은 서버 카탈로그(스토리는 예시 카탈로그). */
const meta = {
  title: 'Character/ShopTiles',
  component: ItemArt,
  args: { it: { id: '', cat: 'hat', name: '', price: 0, rare: '기본' }, width: 160, height: 160 },
  argTypes: { it: { control: false } },
  decorators: [padded],
} satisfies Meta<typeof ItemArt>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 아이템 하나 크게 (카탈로그 첫 아이템) */
export const Item: Story = { render: (args) => <ItemArt {...args} it={avItems()[0] ?? args.it} /> };
/** 서버에 아무것도 등록 안 됨 — 타일이 없어요 (꾸미기 화면은 칸마다 '등록된 … 이 없어요') */
export const EmptyCatalog: Story = { parameters: { avatarCatalog: 'empty' }, render: () => <AllItemsGrid /> };
/** 모든 아이템 (효과 빼고) */
function AllItemsGrid() {
  const list = avItems().filter((i) => i.cat !== 'fx');
  return (
    <View style={styles.grid}>
      {list.length ? null : <PText variant="small">등록된 아이템이 없어요</PText>}
      {list.map((it) => (
        <Tile key={it.id} name={it.name}>
          <ItemArt it={it} width={TILE} height={TILE} />
        </Tile>
      ))}
    </View>
  );
}
export const AllItems: Story = { render: () => <AllItemsGrid /> };
/** 효과 타일 */
export const Effects: Story = {
  render: () => (
    <View style={styles.grid}>
      {avItems()
        .filter((i) => i.cat === 'fx')
        .map((it) => (
        <Tile key={it.id} name={it.name}>
          <StageArt it={it} width={TILE} height={TILE} />
        </Tile>
        ))}
    </View>
  ),
};
/** 배경 타일 */
export const Backgrounds: Story = {
  render: () => (
    <View style={styles.grid}>
      {avBgs().map((b) => (
        <Tile key={b.id} name={b.name}>
          <StageArt bgId={b.id} width={TILE} height={TILE} />
        </Tile>
      ))}
    </View>
  ),
};
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.tight },
  cell: { width: TILE, gap: Spacing.tight / 2 },
  tile: { width: TILE, height: TILE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: Radius.control, borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.white },
  name: { textAlign: 'center' },
});
