/**
 * 설문 '기타'에 적은 글은 다른 보기를 골랐다가 '기타'로 돌아와도 남아요 (하나 고르기 · 여럿 고르기 · 점검 2026-12-09 리뷰).
 * 예전엔 하나 고르기에서 다른 보기를 고르면 답이 번호로 바뀌며 적은 글이 사라졌어요.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { useState } from 'react';

import type { SurveyAnswers } from '@/components/meet/meet-store';
import type { SurveyQuestion } from '@/data/events';

jest.mock('@/components/ui/grow-input', () => ({ GrowInput: () => null }));
jest.mock('@/components/ui/form-scroll', () => ({ useRevealNext: () => () => undefined }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn() }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/meet/icons', () => ({ Icon: () => null }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));

// eslint-disable-next-line import/first
import { SurveyForm } from '../survey';

const ONE: SurveyQuestion[] = [{ q: '자리', t: 'one', opts: ['창가', '복도'], other: true }] as SurveyQuestion[];
const MULTI: SurveyQuestion[] = [{ q: '음식', t: 'multi', opts: ['고기', '채식'], other: true }] as SurveyQuestion[];

/** 시트가 넘긴 답 (마지막이 지금 답) */
const changes: SurveyAnswers[] = [];
const latest = () => changes[changes.length - 1];
function Harness({ questions, start }: { questions: SurveyQuestion[]; start: SurveyAnswers }) {
  const [a, setA] = useState<SurveyAnswers>(start);
  return (
    <SurveyForm
      questions={questions}
      answers={a}
      onChange={(v) => {
        changes.push(v);
        setA(v);
      }}
    />
  );
}

describe("설문 '기타' 글 남기기", () => {
  it('하나 고르기: 창가를 골랐다가 기타로 돌아오면 적은 글 그대로', async () => {
    const { getByText } = await render(<Harness questions={ONE} start={{ 0: { picks: [], other: '맨 앞' } }} />);
    await fireEvent.press(getByText('창가'));
    expect(latest()).toEqual({ 0: 0 });
    await fireEvent.press(getByText('기타'));
    expect(latest()).toEqual({ 0: { picks: [], other: '맨 앞' } });
  });

  it('여럿 고르기: 기타를 껐다 다시 켜면 적은 글 그대로', async () => {
    const { getByText } = await render(<Harness questions={MULTI} start={{ 0: { picks: [0], other: '샐러드' } }} />);
    await fireEvent.press(getByText('기타'));
    expect(latest()).toEqual({ 0: [0] });
    await fireEvent.press(getByText('기타'));
    expect(latest()).toEqual({ 0: { picks: [0], other: '샐러드' } });
  });
});
