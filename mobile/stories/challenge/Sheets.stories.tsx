import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';

import { CheckSheet } from '@/components/challenge/check-sheet';
import { CheerSheet } from '@/components/challenge/cheer-sheet';

import { challenge, setup } from '../lounge/_fixtures';

/**
 * 오늘 인증 시트 — 글 방식(한 줄 소감) · 사진 방식 1단계(앨범 · 촬영 고르기, 사진 없이는 다음 못 감 · 최대 3장).
 * [인증하기] 는 가짜 서버로 올려요(POST /challenges/{id}/verifications). 사진을 고른 2단계는 기기 사진첩(네이티브 피커)이 있어야 해서 여기선 못 본다.
 */
const meta = {
  title: 'Challenge/CheckSheet',
  component: CheckSheet,
  args: { challenge: { id: 'c5', title: '아침 7시 기상', verifyMethod: 'TEXT_ONLY', guideText: '일어나면 댓글로 “Good morning!” 한 줄' }, onClose: fn() },
  beforeEach: setup(),
} satisfies Meta<typeof CheckSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 글 인증 (아침 루틴) */
export const Comment: Story = {};
/** 사진 + 글 인증 — 1단계 사진 고르기 */
export const Photo: Story = { args: { challenge: { id: 'c4', title: '하루 한 끼 건강식', verifyMethod: 'PHOTO_REQUIRED', guideText: '먹은 음식 사진 1장 이상' } } };
/** 안내 문구 없음 */
export const NoGuide: Story = { args: { challenge: { id: 'c5', title: '아침 7시 기상', verifyMethod: 'TEXT_ONLY', guideText: null } } };

/** 참여하자마자 응원 시트 — [나중에 할게요] [바로 인증하러 가기] */
export const CheerRunning: Story = { render: () => <CheerSheet p={challenge('c4')} open onClose={fn()} onGo={fn()} /> };
/** 시작 전 챌린지에 신청 — '도전 신청 완료!' + [좋아요] */
export const CheerUpcoming: Story = { render: () => <CheerSheet p={{ ...challenge('c4'), id: 'sb-pre', day: 0, start: '11.30 월 시작' }} open onClose={fn()} onGo={fn()} /> };
