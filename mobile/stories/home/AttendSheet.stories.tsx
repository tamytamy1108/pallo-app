import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { AttendSheet } from '@/components/home/attend-sheet';

import { behindSheet, homeDevice, TODAY_NONE, todayQuery } from './_home';

/**
 * 출석 시트 — 사전 출석(rsvp) · 출석(checkin) · 출석 완료(done). 오늘 내 수업(서버 GET /me/courses/today)이 다 보이고,
 * 지금 모드로 못 고르는 수업은 빗금 (리더로 담당 · 아직 안 열림 · 끝남). 누를 수 있는 첫 수업이 미리 골라진다.
 */
const meta = {
  title: 'Home/AttendSheet',
  component: AttendSheet,
  args: { mode: 'rsvp', onClose: fn(), onConfirm: fn() },
  decorators: [behindSheet],
} satisfies Meta<typeof AttendSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 사전 출석 · 12:00 — 20:00 '참석을 알려요!' (18:00 은 프로로 담당이라 빗금) */
export const Rsvp: Story = { parameters: { queries: [todayQuery()] }, beforeEach: homeDevice({ time: '12:00' }) };
/** 사전 출석을 이미 알린 수업 ('사전 출석 완료') — 그대로 확인하면 '참석 취소' */
export const RsvpCancel: Story = { parameters: { queries: [todayQuery({ preChecked: true })] }, beforeEach: homeDevice({ time: '12:00' }) };
/** 수업이 끝난 뒤 — 두 수업 다 '출석 마감' 빗금 (줄 끝까지 · 둥근 모서리 안쪽까지 칠해요) */
export const RsvpClosed: Story = { parameters: { queries: [todayQuery({ status: 'ENDED' })] }, beforeEach: homeDevice({ time: '22:00' }) };
/** 오늘 수업 없음 */
export const RsvpNone: Story = { parameters: { queries: [TODAY_NONE] }, beforeEach: homeDevice({ time: '12:00' }) };
/** 출석 · 20:05 — 20:00 '출석 체크' 가 골라져 'QR 찍고 출석' 이 켜짐 */
export const Checkin: Story = { args: { mode: 'checkin' }, parameters: { queries: [todayQuery({ status: 'OPEN' })] }, beforeEach: homeDevice({ time: '20:05' }) };
/** 출석 · 12:00 — 아직 열린 회차가 없음 ('18:00부터 출석' · '20:00부터 출석') */
export const CheckinTooEarly: Story = { args: { mode: 'checkin' }, parameters: { queries: [todayQuery()] }, beforeEach: homeDevice({ time: '12:00' }) };
/** 출석 완료 — 도장 · 팔로 · +포인트 · 이번 주 n번째 */
export const Done: Story = { args: { mode: 'done', done: { name: '영어 월수 8시', week: 2, points: 30 } }, beforeEach: homeDevice({ time: '20:05' }) };
