import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { DeletePostConfirm, MyPostMenu } from '@/components/lounge/my-post-menu';

import { setup } from './_fixtures';

/**
 * 내 글 ⋯ 메뉴 — 글 고치기 · 지우기 (남의 글은 신고 · 차단). '지우기'는 '글을 지울까요?' 확인을 거쳐요.
 * 메뉴 시트가 내려간 뒤에 고치기 화면(/post/edit/[id]) · 확인 창이 열려요.
 */
const meta = {
  title: 'Lounge/MyPostMenu',
  component: MyPostMenu,
  args: { open: true, id: 'sb-mine', onClose: fn(), onDeleted: fn() },
  beforeEach: setup(),
} satisfies Meta<typeof MyPostMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 내 글 ⋯ 를 누른 모습 — [글 고치기] · [지우기] (빨강) · [닫기] */
export const Menu: Story = {};
/** '지우기'를 누른 뒤 — 되돌릴 수 없다는 확인 창 ([지우기] · [그냥 둘게요]) */
export const DeleteConfirm: Story = {
  render: (args) => <DeletePostConfirm open id={args.id} onClose={args.onClose} onDeleted={args.onDeleted} />,
};
