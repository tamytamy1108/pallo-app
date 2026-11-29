import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { ProfilePage } from '@/components/my/profile-sheet';

import { followingOf, fresh } from './_state';

/**
 * 멤버 프로필 화면 (전체 화면) — 팔로우 안 함 [팔로우] · 팔로우 중 [팔로잉] · 누적 포인트 달리기 · 참여 중인 동아리 · 챌린지 · 번개.
 * 이름마다 지점 · 학습 언어 · 레벨 · 배지 · 한 줄 소개가 정해진다 (가짜 서버 GET /members/{code}/profile — 가짜 서버는 code 자리에 이름). 소개를 안 남긴 멤버는 그 줄이 없다.
 */
const meta = {
  title: 'My/ProfilePage',
  component: ProfilePage,
  args: { id: '지우', onGo: fn(), onOpen: fn(), onLeave: fn() },
  beforeEach: fresh(),
} satisfies Meta<typeof ProfilePage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 팔로우 안 함 */
export const NotFollowing: Story = {};
/** 팔로우 중 — 누적 포인트 달리기 · 학습 현황이 보여요 */
export const Following: Story = { beforeEach: fresh({ following: followingOf('지우') }) };
/** 다른 멤버 (영문 이름) */
export const OtherMember: Story = { args: { id: 'Leo' } };
/** 멤버 목록에 없는 이름 — 지점은 내 지점으로 */
export const UnknownMember: Story = { args: { id: '처음보는멤버' } };
/** 한 줄 소개를 안 남긴 멤버 — 소개 줄 없이 */
export const NoBio: Story = { args: { id: '소라' } };
