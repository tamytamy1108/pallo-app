import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import type { LoungeHighlightItem } from '@/api/home';
import { loungeHighlightsQuery } from '@/api/queries';
import { LoungePreview } from '@/components/home/lounge-preview';

import { LOADING_FOREVER } from '../_support/api';
import { withNote } from './_home';

const KEY = loungeHighlightsQuery().queryKey;

const NONE = { whoCode: null, whoName: null, branchName: null, createdAt: null, likeCount: null, imagePath: null, photoCount: 0, tag: null, participantCount: null, meetDate: null, meetTime: null };
const POST: LoungeHighlightItem = { ...NONE, channel: 'COMMUNITY', id: 'p1', text: '이번 주 세션 주제는 주말 이야기!', whoCode: '하나', whoName: '하나', branchName: '영등포', createdAt: new Date(Date.now() - 10 * 60_000).toISOString(), likeCount: 128 };
const CHALLENGE: LoungeHighlightItem = { ...NONE, channel: 'CHALLENGE', id: 'c5', text: '아침 7시 기상', tag: '생활', participantCount: 128 };
const HANGOUT: LoungeHighlightItem = { ...NONE, channel: 'HANGOUT', id: 'm1', text: '퇴근 후 영어 맥주 번개', whoCode: '하나', whoName: '하나', branchName: '영등포', participantCount: 4, meetDate: '2026-12-14', meetTime: '20:00:00' };

/** 홈 라운지 미리보기 — 서버가 고른 글 · 챌린지 · 번개가 2.5초마다 넘어가는 순환 슬라이드 (가운데 78% · 양옆 작고 흐리게). 받기 전 · 실패 · 0개면 칸을 그리지 않는다. */
const meta = {
  title: 'Home/LoungePreview',
  component: LoungePreview,
  decorators: [withNote('홈 라운지 미리보기')],
} satisfies Meta<typeof LoungePreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 가짜 API 5개 (글 → 챌린지 → 번개 → 글 → 번개) */
export const Default: Story = {};
/** 1개 — 옆 카드 · 넘김 없음 */
export const Single: Story = { parameters: { queries: [[KEY, [POST]]] } };
/** 채널마다 사진 없는 포스터 (글: 지점 · 챌린지: 제목 · 번개: 날짜) */
export const Channels: Story = { parameters: { queries: [[KEY, [POST, CHALLENGE, HANGOUT]]] } };
/** 긴 본문 · 좋아요 없음 · 지점 없음 */
export const LongText: Story = {
  parameters: {
    queries: [[KEY, [{ ...POST, text: '이번 주 세션 주제는 주말 이야기! 다들 20분 동안 주말 얘기만 했어요. 다음 주에는 여행 이야기를 해 보기로 했는데 누가 사진 가져올래요? 저는 제주도 사진 잔뜩 있어요', likeCount: null, branchName: null }, CHALLENGE]]],
  },
};
export const Empty: Story = { decorators: [withNote('0개 — 칸을 그리지 않아요')], parameters: { queries: [[KEY, []]] } };
export const Loading: Story = { decorators: [withNote('받기 전 — 칸을 그리지 않아요')], parameters: { api: { delayMs: LOADING_FOREVER } } };
export const Error: Story = { decorators: [withNote('실패 — 칸을 그리지 않아요')], parameters: { api: { fail: ['loungeHighlights'] } } };
