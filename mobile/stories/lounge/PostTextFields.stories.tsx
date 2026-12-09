import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { useState } from 'react';

import { PostTextFields } from '@/components/lounge/post-text-fields';

import { padded } from '../_support/padded';
import { LONG_TEXT, photoUri } from './_fixtures';

/**
 * 커뮤니티 글 칸 묶음 — 글쓰기 2단계 · 내 글 고치기(/post/edit/[id])가 같이 써요.
 * 첫 사진 작은 틀(여러 장이면 장 수) + 안내 줄 · 글 칸 · '어떤 글인가요?'. 고치기는 사진 · 지점을 바꿀 수 없다는 안내를 보여 줘요.
 */
function Fields({ text: start = '오늘 세션에서 배운 표현, 카페에서 바로 써 봤어요!', ...rest }: Omit<Parameters<typeof PostTextFields>[0], 'text' | 'onText' | 'cat' | 'onCat'> & { text?: string }) {
  const [text, setText] = useState(start);
  const [cat, setCat] = useState('스터디');
  return <PostTextFields {...rest} text={text} onText={setText} cat={cat} onCat={setCat} />;
}

const meta = {
  title: 'Lounge/PostTextFields',
  component: Fields,
  args: {
    thumb: { uri: photoUri('#F4B6C2', '1', 1080, 1440), r: 0.75, count: 3 },
    note: '사진 · 지점은 바꿀 수 없어요 · 바꾸려면 지우고 다시 올려 주세요',
  },
  decorators: [padded],
} satisfies Meta<typeof Fields>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 내 글 고치기 — 사진 3장 글 (첫 장 · 장 수 3) */
export const Edit: Story = {};
/** 사진 한 장 · 가로 사진 (장 수 표시 없음) */
export const SinglePhoto: Story = { args: { thumb: { uri: photoUri('#B9E4D0', '가로', 1910, 1000), r: 1.91, count: 1 } } };
/** 글쓰기 2단계 — 지점 이름으로 보인다는 안내 */
export const Compose: Story = { args: { note: '연신내 이름으로 커뮤니티 탭에 보여요' } };
/** 아주 긴 글 */
export const LongText: Story = { args: { text: LONG_TEXT } };
/** 사진 없는 예전 글 — 작은 틀 없이 안내만 */
export const NoPhoto: Story = { args: { thumb: null } };
