import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { GrowInput } from '../grow-input';

jest.mock('@/constants/fonts', () => ({ Font: new Proxy({}, { get: () => 'System' }) }));
jest.mock('@/lib/feedback', () => ({ sfx: () => {}, haptic: () => {} }));
// 스크롤 칸 맞추기(Reanimated 키보드)는 대역 — 글 받기만 봐요
jest.mock('../form-scroll', () => ({ CARET_ROOM: 0, useKeepVisible: () => () => {} }));

/** 보내기 칸처럼: 글을 받고, '보내기'를 누르면 밖에서 '' 로 비워요 */
function Box() {
  const [v, setV] = useState('');
  return (
    <>
      <GrowInput value={v} onChangeText={setV} accessibilityLabel="칸" />
      <Text testID="value">{v}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="보내기" onPress={() => setV('')} />
    </>
  );
}
const value = () => String(screen.getByTestId('value').props.children ?? '');

describe('늘어나는 입력 칸 (GrowInput) — 비운 뒤 다시 쓰기 (2026-12-07 점검)', () => {
  it('사용자가 지우고 같은 글을 다시 치면 받아요 (I → 지우기 → I)', async () => {
    await render(<Box />);
    const box = screen.getByLabelText('칸');
    await act(async () => fireEvent.changeText(box, 'I'));
    await act(async () => fireEvent.changeText(box, ''));
    await act(async () => fireEvent.changeText(box, 'I'));
    expect(value()).toBe('I');
  });

  it('전체 잘라 내고 다시 붙이기도 받아요', async () => {
    await render(<Box />);
    const box = screen.getByLabelText('칸');
    await act(async () => fireEvent.changeText(box, 'See you soon'));
    await act(async () => fireEvent.changeText(box, ''));
    await act(async () => fireEvent.changeText(box, 'See you soon'));
    expect(value()).toBe('See you soon');
  });

  it('보내고 밖에서 비운 직후 키보드가 다시 넣는 같은 글은 막아요 (아이폰 · 원래 지킴)', async () => {
    await render(<Box />);
    const box = screen.getByLabelText('칸');
    await act(async () => fireEvent.changeText(box, 'Yes'));
    await act(async () => fireEvent.press(screen.getByLabelText('보내기')));
    await act(async () => fireEvent.changeText(box, 'Yes'));
    expect(value()).toBe('');
  });
});
