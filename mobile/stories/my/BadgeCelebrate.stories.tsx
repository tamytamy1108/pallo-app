import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import type { MyBadge } from '@/api/badges';
import { queryKeys } from '@/api/queries';
import { useBadgePopups } from '@/components/my/badge-celebrate';
import { MY_BADGES } from '@/data/my';

import { engineStory } from '../_support/popup-engine';
import { fresh } from './_state';

const earned = (code: string, name: string, description: string, conditionType: MyBadge['conditionType'], threshold: number): MyBadge => ({
  code,
  name,
  description,
  imageUrl: null,
  earned: true,
  earnedAt: '2026-12-01T09:00:00Z',
  conditionType,
  threshold,
  progress: threshold,
});

/** 배지 모두 보기 목록 — 축하 시트의 배지 색이 이 순서로 정해져요 (칸과 같은 색) */
const ALL: MyBadge[] = MY_BADGES.map((b) => ({
  code: b.code,
  name: b.name,
  description: b.desc,
  imageUrl: b.imageUrl,
  earned: b.on,
  earnedAt: b.earnedAt ?? null,
  conditionType: b.cond?.type ?? null,
  threshold: b.cond?.threshold ?? null,
  progress: b.cond?.progress ?? null,
}));
const withAll = (unseen: MyBadge[]) => [[queryKeys.myBadges, ALL], [queryKeys.unseenBadges, unseen]] as const;

const STREAK = earned('streak-7', '7일 연속', '7일 연속 학습', 'STUDY_STREAK_DAYS', 7);
const HANGOUT = earned('first-hangout', '첫 번개', '번개 첫 참여', 'HANGOUT_JOIN_COUNT', 1);

/**
 * 새 배지 축하 시트 — 안 본 배지(GET /me/badges/unseen)를 팝업 엔진이 하나씩 탭 화면 위에 띄워요.
 */
const engine = engineStory(useBadgePopups);

const meta = {
  title: 'My/BadgeCelebrate',
  component: engine.component,
  parameters: { route: { pathname: '/(tabs)/my' } },
  beforeEach: [engine.beforeEach, fresh()],
} satisfies Meta<typeof engine.component>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 배지 하나 */
export const One: Story = { parameters: { queries: withAll([STREAK]) } };
/** 한 번에 둘 — 하나씩 따로 떠요 */
export const Two: Story = { parameters: { queries: withAll([STREAK, HANGOUT]) } };
/** 한 번에 셋 — [좋아요] 를 누를 때마다 다음 배지가 떠요 */
export const Three: Story = {
  parameters: { queries: withAll([STREAK, HANGOUT, earned('speak-100', '말하기 100', '따라 말하기 100문장', 'SHADOWING_SENTENCE_COUNT', 100)]) },
};
/** 높은 단계 배지 (말하기 1000) — 금테 트로피 · 빛줄기 세 번 */
export const Grand: Story = {
  parameters: { queries: withAll([earned('speak-1000', '말하기 1000', '따라 말하기 1000문장', 'SHADOWING_SENTENCE_COUNT', 1000)]) },
};
