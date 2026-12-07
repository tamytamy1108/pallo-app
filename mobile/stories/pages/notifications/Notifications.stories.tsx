import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { userEvent, within } from 'storybook/test';

import NotificationsScreen from '@/app/(app)/notifications';
import { ToastHost } from '@/components/ui/toast';
import { markAllNotiRead } from '@/components/home/noti-state';
import { setMockOptions } from '@/api/mock';
import type { NotificationItem } from '@/api/notifications';
import { queryKeys } from '@/api/queries';

import { freshDevice } from '../../_support/fresh-device';

const tab = (label: string) => async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await userEvent.click(await within(canvasElement).findByRole('tab', { name: label }));
};

/**
 * 알림함 (/notifications) — 탭(전체 · 공지, 서버 category) · 안 읽은 알림은 노랑 바탕 + 분홍 점 · [모두 읽음] · 알림 설정.
 * 가짜 서버(api/notifications.ts)는 예시 알림의 읽음을 기기에 남겨서 스토리마다 처음 값으로 돌려요. 비회원은 알림 설정이 흐려요.
 */
const meta = {
  title: 'Pages/Notifications',
  component: NotificationsScreen,
  parameters: { route: { pathname: '/notifications' } },
  beforeEach: freshDevice(),
  render: () => (
    <>
      <NotificationsScreen />
      <ToastHost />
    </>
  ),
} satisfies Meta<typeof NotificationsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 안 읽은 알림이 섞인 목록 */
export const Default: Story = {};
/** 다 읽음 — [모두 읽음] 흐림 */
export const AllRead: Story = { beforeEach: freshDevice(markAllNotiRead) };
/** 비회원 — 알림 설정 흐림 */
export const Guest: Story = { globals: { userKind: 'guest' } };
/** 공지 탭 — 공지 게시 알림 · 공지 성격 알림만 */
export const NoticeTab: Story = { play: tab('공지') };
/** 목록을 못 받음 — [다시 시도] */
export const LoadError: Story = {
  beforeEach: freshDevice(() => {
    setMockOptions({ fail: ['notifications'] });
    return () => setMockOptions({ fail: [] });
  }),
};
/** 서버 한 줄 (가짜 서버 대신 채워 두는 값) */
const row = (over: Partial<NotificationItem>): NotificationItem => ({
  id: 'r1',
  type: 'EVENT_PLAN_CHANGED',
  category: null,
  title: '‘연말 영어 파티’ 이벤트 안내가 바뀌었어요',
  body: '날짜: 12월 20일(토) → 12월 27일(토)\n장소: 하남 스터디룸 → 잠실 라운지',
  read: false,
  createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  meta: { kind: 'REFERENCE', referenceType: 'EVENT', referenceId: 'e4' },
  ...over,
});
const feed = (items: NotificationItem[]) => ({
  queries: [[queryKeys.notifications(null), { pages: [{ items, nextCursor: null, unreadCount: items.filter((i) => !i.read).length }], pageParams: [null] }]],
});

/** 상세형 줄 (서버 display DETAIL) — 본문은 두 줄까지, 누르면 알림 상세(/notifications/[id])에서 전체를 봐요 */
export const DetailRow: Story = {
  parameters: feed([
    row({ display: 'DETAIL' }),
    row({ id: 'r2', type: 'DEFERRAL_REJECTED', title: '연기 신청이 반려됐어요', body: '2026-12-15 ~ 2026-12-28 기간 연기 신청이 반려됐어요. 사유: 이번 달 연기 가능 횟수를 모두 썼어요.', meta: { kind: 'REFERENCE', referenceType: 'DEFERRAL_REQUEST', referenceId: null }, display: 'DETAIL', read: true }),
  ]),
};
/** 이동형 줄 (서버 display LINK · 칸이 없는 옛 서버도 같아요) — 누르면 그 화면(번개 상세 · 이벤트 상세)으로 바로 */
export const LinkRow: Story = {
  parameters: feed([
    row({ id: 'l1', type: 'HANGOUT_JOIN_APPROVED', title: '번개 참여가 확정됐어요', body: '‘퇴근 후 영어 맥주 번개’ 참여가 확정됐어요.', meta: { kind: 'REFERENCE', referenceType: 'HANGOUT', referenceId: 'm1' }, display: 'LINK' }),
    row({ id: 'l2', type: 'EVENT_VACANCY_OPENED', title: '‘제주 영어 캠프’에 빈자리가 났어요', body: null, meta: { kind: 'REFERENCE', referenceType: 'EVENT', referenceId: 'e4' }, read: true }),
  ]),
};
/** [모두 읽음] 누름 → 토스트 */
export const MarkAllRead: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByText('모두 읽음'));
  },
};
