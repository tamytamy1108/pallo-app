import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { SessionCard } from '@/components/home/session-card';
import { receiveLinkResult } from '@/state/link-events';
import { updateMe } from '@/state/me';

import { padded } from '../_support/padded';
import { firstStudy, homeDevice, meQueryWith, TODAY_NONE, todayCourse, todayQuery } from './_home';

/**
 * 홈 오늘 스터디 카드(클래퍼보드) — 회원 · 연동 대기 · 연동 안 됨일 때.
 * 회원 카드는 서버 오늘 스터디(GET /me/courses/today — parameters.queries)의 회차 상태 · 사전 출석 · 출석으로 배지 · 버튼이 바뀐다.
 * 오늘 수업: 18:00(리더로 담당) · 20:00(멤버로 참여). 회차는 시작 시각에 열린다.
 */
const meta = {
  title: 'Home/SessionCard',
  component: SessionCard,
  args: { onOpen: fn(), onMove: fn() },
  decorators: [padded],
  globals: { userKind: 'member' },
} satisfies Meta<typeof SessionCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** READY — 12:00, 아직 아무것도 안 함 → [사전 출석체크] */
export const Ready: Story = { parameters: { queries: [todayQuery()] }, beforeEach: homeDevice({ time: '12:00' }) };
/** READY · 참석 예정 — 사전 출석함 → '사전 출석 완료' 알약 (누르면 사전 출석 시트 · 변경 · 취소) */
export const Rsvp: Story = { parameters: { queries: [todayQuery({ preChecked: true })] }, beforeEach: homeDevice({ time: '12:00' }) };
/** 리더로만 담당하는 날 — 사전 출석 없이 '20:00부터 출석' */
export const LeaderOnly: Story = { parameters: { queries: [todayQuery({}, [todayCourse({ role: 'LEADER', title: '저녁 리딩' })])] }, beforeEach: homeDevice({ time: '12:00' }) };
/** ACTION! — 20:05, 회차 열림 → [출석체크 하기] (빛 · 빨간 점) */
export const Action: Story = { parameters: { queries: [todayQuery({ status: 'OPEN' })] }, beforeEach: homeDevice({ time: '20:05' }) };
/** ACTION! + 사전 출석한 상태 — 같은 버튼 */
export const ActionAfterRsvp: Story = { parameters: { queries: [todayQuery({ status: 'OPEN', preChecked: true })] }, beforeEach: homeDevice({ time: '20:05' }) };
/** READY · 출석 완료 — 19:55 시작 전에 출석 → '출석 완료!' 3초 뒤 [자리 이동 →] (누르면 다른 테이블 QR) */
export const Entered: Story = { parameters: { queries: [todayQuery({ status: 'OPEN', checkedIn: true })] }, beforeEach: homeDevice({ time: '19:55' }) };
/** ON AIR — 20:05 출석 후 스터디 진행 중 → 'You're on stage.' · '진행 중 +05:00' · '출석 완료 · 무대 위' 3초 뒤 [자리 이동 →] */
export const OnAir: Story = { parameters: { queries: [todayQuery({ status: 'OPEN', checkedIn: true })] }, beforeEach: homeDevice({ time: '20:05' }) };
/** 전산에서 수업을 끝낸 뒤 (20:40 · 출석 안 함) — 시간이 멈추고 '수업 종료' · CUT · That's a wrap. · '오늘 출석 마감' */
export const AfterAll: Story = { parameters: { queries: [todayQuery({ status: 'ENDED' })] }, beforeEach: homeDevice({ time: '20:40' }) };
/** 전산에서 수업을 끝낸 뒤 · 출석했던 수업 — '수업 종료' · CUT · '출석 완료' (자리 이동 없음) */
export const AfterAllAttended: Story = { parameters: { queries: [todayQuery({ status: 'ENDED', checkedIn: true })] }, beforeEach: homeDevice({ time: '20:40' }) };
/** 첫 스터디 전 (서버 /me firstStudy · 5일 뒤) — 원래 카드 대신 첫 스터디 카드 · D-5 · 'M.DD 요일 첫 출석' (누를 수 없어요) */
export const FirstStudyBefore: Story = { parameters: { queries: [meQueryWith(firstStudy(5)), TODAY_NONE] }, beforeEach: homeDevice({ time: '12:00' }) };
/** 첫날 · 아직 안 열림 (12:00) — D-DAY · '20:00부터 첫 출석' */
export const FirstStudyDayWaiting: Story = { parameters: { queries: [meQueryWith(firstStudy(0)), todayQuery()] }, beforeEach: homeDevice({ time: '12:00' }) };
/** 첫날 · 회차 열림 (20:05) — ACTION! · [출석체크 하기] (QR). 출석하면 /me 를 다시 받아 원래 카드로 바뀌어요 */
export const FirstStudyDayOpen: Story = { parameters: { queries: [meQueryWith(firstStudy(0)), todayQuery({ status: 'OPEN' })] }, beforeEach: homeDevice({ time: '20:05' }) };
/** 첫날 · 오지 않고 끝남 (20:40 · 서버가 /me 를 다시 주기 전) — CUT · '오늘 출석 마감' */
export const FirstStudyDayEnded: Story = { parameters: { queries: [meQueryWith(firstStudy(0)), todayQuery({ status: 'ENDED' })] }, beforeEach: homeDevice({ time: '20:40' }) };
/** 프로의 첫 리딩 (2일 뒤 · role=LEADER) — 프로도 같은 첫 스터디 카드 */
export const FirstStudyPro: Story = { parameters: { queries: [meQueryWith(firstStudy(2, { role: 'LEADER', title: '저녁 리딩' })), TODAY_NONE] }, beforeEach: homeDevice({ time: '12:00' }) };

/** 오늘 수업 없음 — 쉬는 날 */
export const NoCourse: Story = { parameters: { queries: [TODAY_NONE] }, beforeEach: homeDevice({ time: '12:00' }) };

/** 연동 대기 — 라벤더 잠긴 카드 · STANDBY · 점선 버튼 */
export const Pending: Story = { globals: { userKind: 'pending' }, beforeEach: homeDevice() };
/** 연동 대기 · 긴 지점 이름 */
export const PendingLongBranch: Story = { globals: { userKind: 'pending' }, beforeEach: homeDevice({}, () => updateMe({ branch: '경기광주오포신현점' })) };
/** 연동 안 됨 — RETAKE · [다시 요청하기] */
export const Rejected: Story = { globals: { userKind: 'rejected' }, beforeEach: homeDevice() };
/** 방금 연동됨 — 잠긴 카드에 자물쇠 → 뒤집혀 원래 카드 + 말풍선 (UnlockStage, 한 번만) */
export const Unlocking: Story = { globals: { userKind: 'pending' }, beforeEach: homeDevice({}, () => receiveLinkResult('linked')) };

/** 이용권 응답(GET /me/pass) — 연기 중 멤버십 (출석 카드는 status · deferral 만 봐요) */
const deferredPass = (deferral: { startDate: string; endDate: string; returnDate: string } | null) =>
  [['me', 'pass'], { membership: { id: 1, name: 'PREMIUM', branchName: '하남점', status: 'DEFERRED', deferral } }] as const;
/** 연기로 쉬는 중 — 라벤더 잠긴 카드 · 스터디 쉬어요 · 복귀 12.22 · ON BREAK · Intermission. · 점선 버튼 (누르면 '연기 중엔 출석할 수 없어요') */
export const Deferred: Story = {
  parameters: { queries: [todayQuery({ status: 'OPEN' }), deferredPass({ startDate: '2026-12-08', endDate: '2026-12-21', returnDate: '2026-12-22' })] },
  beforeEach: homeDevice({ time: '20:05' }),
};
/** 연기 중 · 기간을 모름 (서버 deferral 없음) — 복귀 칸 '-' */
export const DeferredNoDate: Story = { parameters: { queries: [TODAY_NONE, deferredPass(null)] }, beforeEach: homeDevice({ time: '12:00' }) };
