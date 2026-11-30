import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { clubOfRow } from '@/api/meet-lounge';
import { ClubList } from '@/components/meet/club-list';

import { padded } from '../_support/padded';
import { meetState } from './_fixtures';
import { CATS, CLUB_ROWS, meetLounge } from './_lounge-fixtures';

const base = meetLounge([], CLUB_ROWS).clubs;
const clubs = CLUB_ROWS.map(clubOfRow);
const noop = () => {};

/**
 * 동아리 목록 — 서버 카테고리 아이콘 줄(0개는 흐리게 · 모르는 code 는 기본 아이콘) · 정렬 · 5개 넘으면 더보기 · 비었을 때 안내.
 * 거르기 · 정렬 · 쪽 나누기는 서버(GET /clubs/lounge)가 하고 이 부품은 받은 대로 그려요 — 고른 값은 args 로.
 */
const meta = {
  title: 'Meet/ClubList',
  component: ClubList,
  args: { clubs: clubs.slice(0, 5), categories: base.categories, total: base.total, cat: null, sort: 'REC', more: false, onCat: noop, onSort: noop, onMore: noop },
  decorators: [padded],
  beforeEach: meetState(),
} satisfies Meta<typeof ClubList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 첫 쪽 5개 + 더보기 (7개) */
export const Default: Story = {};
/** 더보기를 펼침 — 다음 쪽이 더 있어요 */
export const MoreWithNext: Story = { args: { clubs, more: true, total: 30, hasNext: true } };
/** 더보기를 펼침 — 끝까지 받음 (접기) */
export const MoreAll: Story = { args: { clubs, more: true } };
/** 카테고리 고름 (운동 · 스포츠) · 멤버 많은 순 */
export const CategorySorted: Story = { args: { clubs: clubs.filter((c) => c.cc === 'SPORTS'), total: 2, cat: 'SPORTS', sort: 'BIG' } };
/** 카테고리를 바꿔 받는 중 */
export const Loading: Story = { args: { clubs: [], loading: true, cat: 'CULTURE' } };
/** 받지 못함 — 다시 시도 */
export const LoadError: Story = { args: { clubs: [], error: true, cat: 'CULTURE' } };
/** 고른 카테고리에 동아리가 없음 */
export const Empty: Story = { args: { clubs: [], total: 0, cat: 'ETC', categories: CATS.map((k) => ({ ...k, count: 0 })) } };
