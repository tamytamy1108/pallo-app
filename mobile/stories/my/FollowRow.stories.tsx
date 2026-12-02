import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { View } from 'react-native';

import type { FollowRowView } from '@/api/use-follows';
import { FollowRow } from '@/components/my/my-sheets';
import { MEMBERS, memberAvatar } from '@/data/my';
import { ME } from '@/data/mock';

import { padded } from '../_support/padded';
import { fresh } from './_state';

const row = (name: string, branch: string, over: Partial<FollowRowView> = {}): FollowRowView => ({
  code: name,
  name,
  av: memberAvatar(name),
  branch,
  on: false,
  me: false,
  ...over,
});

/**
 * 멤버 한 줄 (팔로워 · 팔로잉 목록 · 추천 모두 보기) — 서버 줄(api/use-follows FollowRowView). [팔로우] · [팔로잉] · 나(버튼 없음 · '나' 표시).
 * 버튼은 PUT · DELETE /members/{code}/follow 로 낙관적으로 바뀌어요 (가짜 서버는 기기 안 팔로우 상태).
 */
const meta = {
  title: 'My/FollowRow',
  component: FollowRow,
  args: { r: row(MEMBERS[0].name, MEMBERS[0].branch), onOpen: fn() },
  decorators: [padded],
  beforeEach: fresh(),
} satisfies Meta<typeof FollowRow>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 안 팔로우함 — 노랑 [팔로우] */
export const NotFollowing: Story = {};
/** 팔로우 중 — 흰 [팔로잉] */
export const Following: Story = { args: { r: row(MEMBERS[0].name, MEMBERS[0].branch, { on: true }) } };
/** 추천 모두 보기 줄 — 지점 자리에 추천 이유 */
export const Recommendation: Story = { args: { r: row('유키', '민준님이 팔로우 중') } };
/** 나 — 버튼 없음 */
export const Me: Story = { args: { r: row(ME.name, '하남점', { me: true }) } };
/** 긴 이름 · 긴 지점 */
export const LongText: Story = { args: { r: row('아주아주긴이름의멤버입니다', '대전 둔산점 · 영등포 · 연신내 · 잠실점 · 대구 달서점') } };

/** 비교 — 줄 여럿 (반은 팔로우 중) */
export const List: Story = {
  render: (args) => (
    <View>
      {MEMBERS.map((m, i) => (
        <FollowRow key={m.name} r={row(m.name, m.branch, { on: i % 2 === 0 })} onOpen={args.onOpen} />
      ))}
    </View>
  ),
};
