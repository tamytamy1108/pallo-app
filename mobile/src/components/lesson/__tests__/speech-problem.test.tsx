import { fireEvent, render } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

// 글꼴 · 누름 소리는 이 테스트와 상관없어서 기본 부품으로 바꿔요
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual('react-native').Text }));
jest.mock('@/components/ui/pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('@/constants/fonts', () => ({ Font: {} }));

// eslint-disable-next-line import/first
import { SpeechProblemLine, speechProblemAction } from '../speech-problem';

const setOS = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

describe('말하기 안내 줄', () => {
  afterEach(() => setOS('ios'));

  it('권한을 안 줬으면 설정 열기 버튼으로 우리 앱 설정을 열어요', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    const { getByRole } = await render(<SpeechProblemLine problem="denied" style={{}} />);
    fireEvent.press(getByRole('button', { name: '설정 열기' }));
    expect(open).toHaveBeenCalled();
    open.mockRestore();
  });

  it('설정을 열어도 못 고치는 안내에는 버튼이 없어요', async () => {
    const { queryByRole, getByText } = await render(<SpeechProblemLine problem="mic-busy" style={{}} />);
    expect(getByText('마이크를 쓰는 다른 앱이 있으면 닫고 다시 눌러요')).toBeTruthy();
    expect(queryByRole('button')).toBeNull();
  });

  it('토스트 버튼도 권한 문제에만 달아요 · 웹은 설정 화면이 없어서 안 달아요', () => {
    expect(speechProblemAction('denied')?.label).toBe('설정 열기');
    expect(speechProblemAction('no-engine')).toBeUndefined();
    setOS('web');
    expect(speechProblemAction('denied')).toBeUndefined();
  });
});
