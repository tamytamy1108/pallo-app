import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { DailyDetail } from '@/components/challenge/daily-detail';

import { LOADING_FOREVER } from '../_support/api';
import { setup, tap } from '../lounge/_fixtures';
import { DETAIL_ID, detail, posts, progress, ranking, seed, upcoming } from './_detail-fixtures';

/**
 * 일상 챌린지 상세 — 서버 응답(GET /challenges/{id} BFF · /verifications · /ranking)을 미리 채워 역할마다 그려요.
 * 진행 카드 · 제목 · 홈 | 인증 | 순위 탭 · 아래 고정 [찜] [행동 버튼].
 * 아래 버튼: 참여하기 · 참여 신청하기(승인제) · 승인 대기 중 · 신청 완료 · 오늘 인증하기 · 오늘 인증 완료 · 멤버 초대 · 끝난 챌린지 · 참여할 수 없음.
 */
const meta = {
  title: 'Challenge/DailyDetail',
  component: DailyDetail,
  args: { id: DETAIL_ID },
  beforeEach: setup(),
  parameters: { queries: seed(detail()) },
} satisfies Meta<typeof DailyDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

// ---- 역할별 ----

/** 미참여 — 참여하기 · 순위 위에 '참여하면 순위에 들어가요' */
export const AsNonMember: Story = {};
/** 미참여 · 승인제 — 참여 신청하기 */
export const AsNonMemberApproval: Story = { parameters: { queries: seed(detail({ joinMode: 'APPROVAL' })) } };
/** 참여 희망(승인 대기) — 버튼이 승인 대기 중, 내 진행 없음 */
export const AsPending: Story = { parameters: { queries: seed(detail({ joinMode: 'APPROVAL', viewerRole: 'PENDING' })) } };
/** 참여 중 · 오늘 아직 — 오늘 인증하기 · 내 인증 */
export const AsMember: Story = { parameters: { queries: seed(detail({ viewerRole: 'MEMBER', myProgress: progress() }), { rank: ranking(12, 5) }) } };
/** 참여 중 · 오늘 인증 완료 — 최근 인증 맨 앞이 내 글 */
export const AsMemberVerified: Story = {
  parameters: { queries: seed(detail({ viewerRole: 'MEMBER', myProgress: progress(true), todayVerifiedCount: 10 }), { recent: posts(2, true), feed: posts(4, true), rank: ranking(12, 4) }) },
};
/** 호스트 · 진행 중 — 호스트 (나) · 오늘 인증하기 */
export const AsHost: Story = {
  parameters: { queries: seed(detail({ viewerRole: 'HOST', hostCode: 'ME001', hostName: '나', myProgress: progress() }), { rank: ranking(12, 2) }) },
};
/** 호스트 · 시작 전 — 멤버 초대 */
export const AsHostUpcoming: Story = { parameters: { queries: seed(upcoming({ viewerRole: 'HOST', hostCode: 'ME001', hostName: '나', myProgress: { verifiedDays: 0, totalDays: 14, streak: 0, dayNumber: 0, verifiedToday: false } })) } };
/** 호스트 · 개설 승인 대기 — 호스트에게만 보이는 안내 */
export const AsHostPendingApproval: Story = {
  parameters: { queries: seed(upcoming({ viewerRole: 'HOST', status: 'PENDING', hostCode: 'ME001', hostName: '나', participantCount: 1 })) },
};
/** 호스트 · 개설 반려 */
export const AsHostRejected: Story = {
  parameters: { queries: seed(upcoming({ viewerRole: 'HOST', status: 'REJECTED', rejectionReason: '제목에 연락처가 있어요', hostCode: 'ME001', hostName: '나', participantCount: 1 })) },
};
/** 내보내진 사람 */
export const AsKicked: Story = { parameters: { queries: seed(detail({ viewerRole: 'KICKED' })) } };

// ---- 그 밖의 상태 ----

/** 시작 전 · 미참여 — 참여하기 · 최근 인증 없음 */
export const Upcoming: Story = { parameters: { queries: seed(upcoming()) } };
/** 시작 전 · 참여 확정 — 신청 완료 */
export const UpcomingJoined: Story = { parameters: { queries: seed(upcoming({ viewerRole: 'MEMBER', myProgress: { verifiedDays: 0, totalDays: 14, streak: 0, dayNumber: 0, verifiedToday: false } })) } };
/** 끝난 챌린지 */
export const Ended: Story = { parameters: { queries: seed(detail({ progress: 'ENDED', dDay: null, startDate: '2026-10-01', endDate: '2026-10-30' })) } };
/** 찜함 */
export const Saved: Story = { parameters: { queries: seed(detail({ saved: true })) } };
/** 사진 인증 · 소개 더 보기(대상 · 참여 조건 · 인증 안내) */
export const PhotoWithGuide: Story = {
  parameters: {
    queries: seed(
      detail({
        verifyMethod: 'PHOTO_REQUIRED',
        targetAudience: '영어로 하루를 돌아보고 싶은 분',
        participationCondition: '하루 한 번, 세 줄 이상',
        guideText: '일기 사진이나 메모 앱 화면을 올려 주세요',
      }),
    ),
  },
};
/** 인증 탭 */
export const FeedTab: Story = { parameters: AsMember.parameters, play: () => tap('인증', 'tab') };
/** 인증 탭 · 아직 없음 */
export const FeedTabEmpty: Story = { parameters: { queries: seed(detail(), { recent: [], feed: [] }) }, play: () => tap('인증', 'tab') };
/** 순위 탭 · 참여 중 (5위) */
export const RankTab: Story = { parameters: AsMember.parameters, play: () => tap('순위', 'tab') };
/** 순위 탭 · 내가 10위 밖 (··· 아래 내 줄) */
export const RankTabMeOutside: Story = {
  parameters: { queries: seed(detail({ viewerRole: 'MEMBER', myProgress: progress() }), { rank: ranking(12, 12) }) },
  play: () => tap('순위', 'tab'),
};
/** 순위 탭 · 미참여 */
export const RankTabNonMember: Story = { play: () => tap('순위', 'tab') };
/** 불러오는 중 */
export const Loading: Story = { parameters: { queries: [], api: { delayMs: LOADING_FOREVER } } };
/** 없는 챌린지 (가짜 서버 404) */
export const NotFound: Story = { args: { id: 'nope' }, parameters: { queries: [] } };
/** 불러오지 못함 */
export const LoadError: Story = { parameters: { queries: [], api: { fail: ['challengeDetail'] } } };
/** 비회원 — 버튼 · 하트를 누르면 체험 안내 */
export const AsGuest: Story = { globals: { userKind: 'guest' } };
