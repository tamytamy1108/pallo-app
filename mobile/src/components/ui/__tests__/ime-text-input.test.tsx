import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { ImeTextInput } from '../ime-text-input';

/*
 * 폰 앱 글 칸 한도 (2026-12-08): 기기 maxLength 는 일본어 변환 전 읽기까지 세서 'Tammyあさごはn' 에서 막혔어요 (아이폰 시뮬레이터).
 * 폰에서는 한도를 앱이 재요 — 넘치면 앞 글 그대로 · 일본어 읽기는 변환할 때까지 · 칸을 떠날 때 한도까지.
 */
describe('글자 수 한도 칸 (ImeTextInput · 폰 앱)', () => {
  const box = async (value: string, max = 10) => {
    const onChangeText = jest.fn();
    await render(<ImeTextInput value={value} onChangeText={onChangeText} maxLength={max} accessibilityLabel="칸" />);
    return { input: screen.getByLabelText('칸'), onChangeText };
  };

  it('기기에는 한도를 안 넘겨요 (일본어 읽기가 안 잘리게)', async () => {
    expect(Platform.OS).not.toBe('web');
    const { input } = await box('Tammy');
    expect(input.props.maxLength).toBeUndefined();
  });

  it('일본어 읽기는 한도를 넘어도 변환할 때까지 받아요', async () => {
    const { input, onChangeText } = await box('Tammy');
    await fireEvent.changeText(input, 'Tammyあさごはんです');
    expect(onChangeText).toHaveBeenLastCalledWith('Tammyあさごはんです');
  });

  it('한글 · 영문이 한도를 넘으면 앞 글 그대로 (끝에 붙인 글은 한도까지)', async () => {
    const { input, onChangeText } = await box('가나다라마바사아자차');
    await fireEvent.changeText(input, '가나다라마바사아자차카');
    expect(onChangeText).toHaveBeenLastCalledWith('가나다라마바사아자차');
  });

  it('칸을 떠날 때 넘긴 글은 한도까지', async () => {
    const { input, onChangeText } = await box('Tammyあさごはんです');
    await fireEvent(input, 'blur');
    expect(onChangeText).toHaveBeenLastCalledWith('Tammyあさごはん');
  });

  it('한도 없는 칸은 그대로', async () => {
    const onChangeText = jest.fn();
    await render(<ImeTextInput value="" onChangeText={onChangeText} accessibilityLabel="칸" />);
    await fireEvent.changeText(screen.getByLabelText('칸'), 'あさごはん'.repeat(10));
    expect(onChangeText).toHaveBeenLastCalledWith('あさごはん'.repeat(10));
  });
});
