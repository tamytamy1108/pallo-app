import type { Meta, StoryObj } from '@storybook/react-native-web-vite';

import { submitChangeRequest } from '@/components/account/store';
import MyScreen from '@/app/(app)/(tabs)/my';

import { followingOf, fresh } from '../../my/_state';

/**
 * 마이 탭 (/my) — 회원은 PRO'S NOTE · 내 스터디 · 지점 안내까지 보이고, 비회원은 랭킹 윗부분 아래가 '지점 회원이 되면 열려요' 칸.
 * 맨 아래 목록(잠김 칸 밖): 설정 · 버그 보고 — 비회원(체험 전)에게만 '상담 신청 내역' 줄이 더 있어요.
 * 앱은 역할을 판정하지 않는다 — 마이 BFF(GET /me/mypage)가 그 유저 정보로 프로인지 정해 proStats 를 줄 때만
 * 숫자 4칸의 랭킹 · 배지 자리가 출석 체크 · 받은 고마워요로 바뀐다 (ProStats* 스토리).
 */
const meta = {
  title: 'Pages/Tabs/My',
  component: MyScreen,
  parameters: { route: { pathname: '/my' } },
  beforeEach: fresh(),
} satisfies Meta<typeof MyScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Member: Story = { globals: { userKind: 'member' } };
/** 연동 대기 — '연동 승인 대기중' · 회원 칸 없음 · 잠김 */
export const Pending: Story = { globals: { userKind: 'pending' } };
/** 연동 안 됨 — '연동 신청하기' 칩 · 잠김 */
export const Rejected: Story = { globals: { userKind: 'rejected' } };
export const Trial: Story = { globals: { userKind: 'trial' } };
export const Guest: Story = { globals: { userKind: 'guest' } };


/** 활동 많은 회원 — 연속 학습 · 랭킹 1위 · 모임 · 팔로잉 · 소개 */
export const ActiveMember: Story = {
  globals: { userKind: 'member' },
  beforeEach: fresh({ streak: 42, weekPoints: 800, joinedMeets: 5, savedMeets: 3, postCount: 12, sparks: 9870, bio: '매일 한 문장씩!', following: followingOf('지우', '소라', 'Leo') }),
};
/**
 * 프로 유저 — 가짜 BFF 가 유저 정보(GET /me pro)를 보고 proStats 를 줘요.
 * 숫자 4칸: 연속 학습 · 출석 체크 · 참여중 · 받은 고마워요
 */
export const ProStats: Story = {
  globals: { userKind: 'member' },
  beforeEach: fresh({ pro: true }),
};
/** 프로 아닌 유저 — 가짜 BFF 가 proStats 를 안 줘요(null). 숫자 4칸: 연속 학습 · 이번 주 랭킹 · 참여중 · 받은 배지 */
export const ProStatsNone: Story = {
  globals: { userKind: 'member' },
  beforeEach: fresh({ pro: false }),
};

/** 변경 신청 중 —내 스터디 카드에 '연기 신청 · 운영진 확인 중' */
export const ChangeRequested: Story = {
  globals: { userKind: 'member' },
  beforeEach: fresh({}, () => {
    submitChangeRequest({ label: '연기', txt: '영어 월수 9시\n14일 연기 · 11/25(수)~12/8(화) · 12/9(수) 복귀', msg: '' });
  }),
};
