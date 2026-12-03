/**
 * 내 표현함 실서버 모드 (state/expressions) — 기기 예시(SEED) 없이 빈 채로 시작하고, 서버 목록을 받기 전에는 '받기 전' 이라
 * 저장 버튼(lesson-ui SaveButton)이 누를 수 없게 그려지는지. 로그아웃(이어 준 곳 끊기) 뒤엔 다시 비고 '받기 전' 으로 돌아가는지. 실행: npm test
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SaveButton } from '@/components/lesson/lesson-ui';
import { connectExpressionRemote, getSavedExpressions, replaceExpressions, type ExpressionRemote, type SavedExpression } from '@/state/expressions';

// 저장 버튼 모듈(lesson-ui)이 움직임(reanimated)을 쓰지만 여기선 눌림 · 상태만 봐요 — 대역
jest.mock('react-native-reanimated', () => {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  const Animated = { View: RN.View, Text: RN.Text, createAnimatedComponent: <T,>(c: T) => c };
  const value = <T,>(v: T) => ({ value: v, get: () => v, set: () => {} });
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useReducedMotion: () => true,
    useSharedValue: value,
    useAnimatedStyle: () => ({}),
    withTiming: <T,>(v: T) => v,
    withDelay: (_: number, v: unknown) => v,
    withRepeat: (v: unknown) => v,
    cancelAnimation: () => {},
    css: { keyframes: () => ({}), create: <T,>(o: T) => o },
    cubicBezier: () => 'ease',
    Easing: new Proxy({}, { get: () => () => () => 0 }),
  };
});

jest.mock('@/lib/feedback', () => new Proxy({ __esModule: true }, { get: (t, k) => (k in t ? t[k as keyof typeof t] : () => {}) }));
jest.mock('@/constants/fonts', () => ({ Font: new Proxy({}, { get: () => 'System' }) }));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual<typeof import('react-native')>('react-native').Text }));
jest.mock('expo-image', () => ({ Image: () => null }));

jest.mock('@/api/config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));

const card = (id: string, en: string): SavedExpression => ({ id, en, ko: '뜻', source: '카페', savedAt: 0, from: 'trip' });
const remote = (): ExpressionRemote => ({ save: jest.fn(), remove: jest.fn(), settled: jest.fn(), failed: jest.fn() });

describe('실서버 모드', () => {
  it('기기 예시 없이 빈 채로 시작하고, 받기 전 저장 버튼은 누를 수 없어요 → 받으면 서버 값대로', async () => {
    expect(getSavedExpressions()).toEqual([]);
    const onPress = jest.fn();
    await render(<SaveButton saved onPress={onPress} />);
    const btn = screen.getByLabelText('내 표현함 불러오는 중');
    await fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();
    expect(btn.props.accessibilityState).toMatchObject({ disabled: true, selected: false });

    await act(async () => replaceExpressions([card('1', 'A')]));
    await fireEvent.press(screen.getByLabelText('표현함에서 빼기'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('로그아웃(이어 준 곳 끊기)하면 비우고 다시 받기 전으로 돌아가요', async () => {
    const disconnect = connectExpressionRemote(remote());
    replaceExpressions([card('1', 'A')]);
    expect(getSavedExpressions()).toHaveLength(1);
    disconnect();
    expect(getSavedExpressions()).toEqual([]);
    await render(<SaveButton saved={false} onPress={() => {}} />);
    expect(screen.getByLabelText('내 표현함 불러오는 중')).toBeTruthy();
  });
});
