import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import type { NotificationItem } from '@/api/notifications';
import { notificationQuery } from '@/api/queries';
import NotificationDetailScreen from '@/app/(app)/notifications/[id]';

import { LOADING_FOREVER } from '../../_support/api';
import { freshDevice } from '../../_support/fresh-device';

const route = (id: string) => ({ route: { params: { id }, pathname: `/notifications/${id}` } });

/** 서버가 줄 법한 상세형 알림 한 건 — 읽음으로 채워 둬요 (안 읽음이면 열자마자 읽음 처리 뒤 가짜 서버로 다시 받아 덮어써요) */
const item = (over: Partial<NotificationItem>): NotificationItem => ({
  id: 'seed',
  type: 'EVENT_PLAN_CHANGED',
  category: null,
  title: '‘연말 영어 파티’ 이벤트 안내가 바뀌었어요',
  body: '날짜: 12월 20일(토) → 12월 27일(토)',
  read: true,
  createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  meta: { kind: 'REFERENCE', referenceType: 'EVENT', referenceId: 'e4' },
  display: 'DETAIL',
  ...over,
});

const seeded = (id: string, over: Partial<NotificationItem>) => ({
  ...route(id),
  queries: [[notificationQuery(id).queryKey, item({ id, ...over })]],
});

/**
 * 알림 상세 (/notifications/[id]) — 상세형 알림(서버 display DETAIL)을 누르거나 그 푸시를 열면 와요.
 * 서버 값으로 갈리는 것: 갈 곳(meta 참조)이 있으면 아래 '○○ 보러 가기' 버튼 · 없으면 버튼 없음. 본문은 줄바꿈 그대로 · 길면 스크롤.
 * 가짜 서버 예시: d-ev1(이벤트 안내 변경) · d-df1(연기 반려 · 내 스터디) · d-sys1(운영 안내 · 갈 곳 없음).
 */
const meta = {
  title: 'Pages/Notifications/Detail',
  component: NotificationDetailScreen,
  parameters: route('d-ev1'),
  beforeEach: freshDevice(),
} satisfies Meta<typeof NotificationDetailScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 이벤트 안내 변경 — 바뀐 항목 전 → 후 다섯 줄 + [이벤트 보러 가기] */
export const WithButton: Story = {};
/** 연기 반려 — 사유 + [내 스터디 보러 가기] (비회원이면 누를 때 체험 안내) */
export const DeferralRejected: Story = { parameters: route('d-df1') };
/** 운영 안내 — 갈 곳이 없어 버튼 없음 */
export const NoButton: Story = { parameters: route('d-sys1') };
/** 아주 긴 본문 — 스크롤, 버튼은 아래에 붙어 있어요 */
export const LongBody: Story = {
  parameters: seeded('long', {
    type: 'SANCTION_RECEIVED',
    title: '커뮤니티 이용 경고를 받았어요',
    body: Array.from({ length: 24 }, (_, i) => `${i + 1}. 신고된 글의 내용이 커뮤니티 이용 규칙에 맞지 않아 경고를 드려요. 같은 일이 되풀이되면 이용이 제한될 수 있어요.`).join('\n'),
    meta: { kind: 'REFERENCE', referenceType: 'SANCTION', referenceId: 's1' },
  }),
};
/** 받는 중 */
export const Loading: Story = { parameters: { api: { delayMs: LOADING_FOREVER } } };
/** 못 받음 — [다시 시도] */
export const LoadError: Story = { parameters: { api: { fail: ['notification'] } } };
/** 없는 알림 · 남의 알림 (404) */
export const NotFound: Story = { parameters: route('nope') };
