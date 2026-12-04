import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { useEffect } from 'react';

import { PushBannerHost, showPushBanner, type PushBannerMsg } from '@/components/ui/push-banner';

import { behindSheet } from './_overlay';

/**
 * 푸시 배너 — 앱을 보고 있을 때 온 푸시가 위에서 내려와요 (앱 아이콘 · PALLO · 지금 · 제목 · 한 줄).
 * 8초 뒤 저절로 올라가요(누르거나 위로 밀어도 닫힘). 다시 보려면 스토리를 다시 열어요.
 * 지점 연동 결과 문구는 Home/LinkPush.
 */
function ShowBanner(msg: PushBannerMsg) {
  useEffect(() => {
    showPushBanner(msg);
  }, [msg]);
  return <PushBannerHost />;
}

const meta = {
  title: 'UI/PushBanner',
  component: ShowBanner,
  args: { title: '오늘 20:00 수업이 곧 시작해요', body: '강남점 · 테이블 3 — 늦지 않게 와 주세요', href: '/' },
  decorators: [behindSheet],
} satisfies Meta<typeof ShowBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TitleAndBody: Story = {};
/** 한 줄 없이 제목만 */
export const TitleOnly: Story = { args: { title: '새 공지가 올라왔어요', body: undefined } };
/** 갈 화면이 없는 푸시 — 누르면 닫히기만 */
export const NoLink: Story = { args: { href: undefined } };
/** 긴 제목 · 한 줄 (두 줄에서 잘려요) */
export const LongText: Story = {
  args: {
    title: '경기광주오포신현역사거리점에서 다음 주 수업 시간 변경 안내를 보냈어요',
    body: '목요일 20:00 수업이 19:30 으로 30분 앞당겨져요. 바뀐 시간이 어려우면 지점에 미리 알려 주세요. 대타 신청도 할 수 있어요',
  },
};
/**
 * 얼굴은 늘 상대예요: 지우가 민준에게 '같이 갈래요?' → 민준에게 지우 얼굴 · 민준이 좋아요 → 지우에게 민준 얼굴.
 * 서버가 data.actorName · actorAvatarPath 를 실어 보내요 (api/push-to-banner).
 */
/** '같이 갈래요?' 받음 (SESSION_INVITE_RECEIVED) — 민준이 받아요, 보낸 지우 얼굴 */
export const InviteReceived: Story = {
  args: { title: '지우님이 오늘 21:00 영어 세션에 가요', body: '같이 갈래요?', href: undefined, actor: { name: '지우' } },
};
/**
 * '같이 갈래요?'에 좋아요 (A37 SESSION_INVITE_LIKED) — 초대를 보낸 지우가 받아요, 누른 민준 얼굴.
 * 갈 화면 없음: 배너는 누르면 닫히고, 앱이 꺼져 있을 때 OS 알림을 누르면 알림함으로 (hrefOfOpenedPush).
 */
export const InviteLiked: Story = {
  args: { title: '민준님이 좋아요를 눌렀어요', body: "오늘 21:00 영어 세션에 보낸 '같이 갈래요?'", href: undefined, actor: { name: '민준' } },
};
