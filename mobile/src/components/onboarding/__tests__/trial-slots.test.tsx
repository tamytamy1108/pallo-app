/**
 * 체험 상담 날짜 줄에도 '오늘' 막대 (모든 달력 · 날짜 줄 같은 today-mark · 2026-12-08 디자인 기준).
 * 번개 날짜 줄 · 달력에는 있었는데 체험 상담 날짜 줄(온보딩 · 홈 체험 신청)에만 빠져 있었어요 (2026-12-09).
 */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';

import { trialDayTiles, TrialSlots } from '../trial-slots';

// 글꼴 · 누름 소리 · 폼 칸 상태는 이 테스트와 상관없어서 기본 값으로 바꿔요
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));
jest.mock('../parts', () => ({ ERROR_RED: '#D9364C', useFieldInvalid: () => false }));

const slots = (day: string) => <TrialSlots days={trialDayTiles()} day={day} onDay={() => undefined} slots={[]} time="" onTime={() => undefined} note="" />;

describe('체험 상담 날짜 줄', () => {
  it('오늘 칸(첫 칸)에만 막대 하나', async () => {
    const [today, tomorrow] = trialDayTiles();
    await render(slots(tomorrow.key));
    expect(screen.getAllByTestId('today-mark')).toHaveLength(1);
    expect(screen.getByLabelText(`${today.month}월 ${today.date}일 ${today.week}요일 · 오늘`)).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('today-mark').props.style).backgroundColor).toBe(Colors.ink);
  });

  it('오늘을 고르면(보라 칸) 흰 막대', async () => {
    await render(slots(trialDayTiles()[0].key));
    expect(StyleSheet.flatten(screen.getByTestId('today-mark').props.style).backgroundColor).toBe(Colors.white);
  });
});
