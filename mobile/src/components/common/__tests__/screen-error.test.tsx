import { fireEvent, render } from '@testing-library/react-native';

import { ScreenError } from '../screen-error';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ router: { replace: (...a: unknown[]) => mockReplace(...a) } }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));
jest.mock('@/lib/feedback', () => ({ sfx: jest.fn() }));

describe('화면 오류 칸 (흰 화면 대신 · 2026-12-09)', () => {
  beforeEach(() => mockReplace.mockClear());

  it('[다시 시도] 는 그 화면을 다시 그려요', async () => {
    const retry = jest.fn(() => Promise.resolve());
    const { getByText, getByRole } = await render(<ScreenError error={new Error('x')} retry={retry} />);
    expect(getByText('화면을 여는 중에 문제가 생겼어요')).toBeTruthy();
    fireEvent.press(getByRole('button', { name: '다시 시도' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('[홈으로] 는 홈으로 옮긴 뒤 다시 그려요', async () => {
    const retry = jest.fn(() => Promise.resolve());
    const { getByRole } = await render(<ScreenError error={new Error('x')} retry={retry} />);
    fireEvent.press(getByRole('button', { name: '홈으로' }));
    expect(mockReplace).toHaveBeenCalledWith('/home');
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
