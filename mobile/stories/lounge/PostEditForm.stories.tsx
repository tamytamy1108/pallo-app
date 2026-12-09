import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import type { CommunityPost } from '@/api/community';
import { PostEditForm } from '@/components/lounge/post-edit-form';

import { LONG_TEXT, photoUri, setup } from './_fixtures';

const base: CommunityPost = {
  id: 'sb-edit',
  topic: 'STUDY',
  body: '오늘 세션에서 배운 표현, 카페에서 바로 써 봤어요!\n"Could I get this to go?" 생각보다 잘 통했어요 :)',
  images: [photoUri('#F4B6C2', '1', 1080, 1440), photoUri('#B9E4D0', '2', 1080, 1440), photoUri('#C9C2F2', '3', 1080, 1440)],
  ratio: 0.75,
  likeCount: 12,
  commentCount: 3,
  likedByMe: false,
  scrappedByMe: false,
  author: { code: 'SBME', nickname: '태미', branchName: '연신내', avatarPath: null },
  createdAt: '2026-12-08T10:00:00Z',
};

/**
 * 내 글 고치기 시트 (/post/edit/[id]) — 글과 '어떤 글인가요?'만 바꿔요. 사진 · 지점은 그대로라 첫 사진 옆에 안내가 보여요.
 * 처음엔 바꾼 게 없어서 [저장]이 꺼져 있어요 — 글을 고치거나 주제를 바꾸면 켜져요. 바꾸다 닫으면 '작성을 그만할까요?'.
 */
const meta = {
  title: 'Lounge/PostEditForm',
  component: PostEditForm,
  args: { d: base, sheetProps: { open: true, onClose: fn() }, close: fn() },
  beforeEach: setup(),
} satisfies Meta<typeof PostEditForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 사진 3장 글 — 처음 열었을 때 (스터디 · 글 그대로 · [저장] 꺼짐) */
export const Default: Story = {};
/** 사진 한 장 · 가로 사진 · 일상 */
export const SinglePhoto: Story = {
  args: { d: { ...base, topic: 'DAILY', images: [photoUri('#B9E4D0', '가로', 1910, 1000)], ratio: 1.91 } },
};
/** 아주 긴 글 */
export const LongText: Story = { args: { d: { ...base, body: LONG_TEXT } } };
/** 사진 없는 예전 글 — 작은 틀 없이 안내만 */
export const NoPhoto: Story = { args: { d: { ...base, images: [], ratio: null } } };
