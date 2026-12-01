/**
 * PRO'S NOTE 쓰기 화면 (app/(app)/me/notes/write/[sessionId]) — 가짜 서버 데모 회차로 열고, 질문 하나를 더해 답을 받고,
 * 보내기 확인을 거쳐 보낸 노트로 바꿔 가요. 서버 · 주소(expo-router)만 대역이에요.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MOCK_DEMO_SESSION } from '@/api/pros-note-write';
import NoteWriteScreen from '@/app/(app)/me/notes/write/[sessionId]';

jest.mock('@/api/config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: true, mockDelayMs: 0, timeoutMs: 15000 },
}));
// 움직임 · 시트 · 확인 창 · 토스트는 대역 — 화면 흐름(열기 · 더하기 · 보내기)만 봐요
jest.mock('react-native-reanimated', () => {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  const Animated = { View: RN.View, Text: RN.Text, ScrollView: RN.ScrollView, Image: RN.Image, createAnimatedComponent: <T,>(c: T) => c };
  const value = <T,>(v: T) => ({ value: v });
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    css: { keyframes: () => ({}), create: <T,>(o: T) => o },
    useReducedMotion: () => true,
    useSharedValue: value,
    useAnimatedStyle: () => ({}),
    useAnimatedKeyboard: () => ({ height: value(0), state: value(0) }),
    useAnimatedRef: () => ({ current: null }),
    useDerivedValue: (f: () => unknown) => value(f()),
    useAnimatedReaction: () => {},
    useAnimatedScrollHandler: () => () => {},
    withTiming: <T,>(v: T) => v,
    withSpring: <T,>(v: T) => v,
    withDelay: (_: number, v: unknown) => v,
    withSequence: (...v: unknown[]) => v[v.length - 1],
    withRepeat: (v: unknown) => v,
    runOnJS: (f: unknown) => f,
    cancelAnimation: () => {},
    interpolate: () => 0,
    Easing: new Proxy({}, { get: () => () => () => 0 }),
    cubicBezier: () => 'ease',
    steps: () => 'steps',
    makeMutable: value,
    FadeIn: {},
    FadeOut: {},
  };
});
jest.mock('@/constants/fonts', () => ({ Font: new Proxy({}, { get: () => 'System' }) }));
jest.mock('@/components/ui/text', () => ({ PText: jest.requireActual<typeof import('react-native')>('react-native').Text }));
// 효과음 · 진동은 소리 없이 (이름이 뭐든 아무것도 안 하는 함수)
jest.mock('@/lib/feedback', () => new Proxy({ __esModule: true }, { get: (t, k) => (k in t ? t[k as keyof typeof t] : () => {}) }));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn(), showWarnToast: jest.fn() }));
jest.mock('@/components/account/member-face', () => ({ MemberFace: () => null }));
jest.mock('@/components/ui/sheet', () => ({
  Sheet: ({ open, children, footer }: { open: boolean; children: ReactNode; footer?: ReactNode }) => (open ? <>{children}{footer}</> : null),
}));
jest.mock('@/components/ui/dialog', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    ConfirmDialog: ({ open, title, confirmLabel, onConfirm }: { open: boolean; title: string; confirmLabel: string; onConfirm: () => void }) =>
      open ? (
        <>
          <Text>{title}</Text>
          <Pressable onPress={onConfirm}>
            <Text>{confirmLabel}</Text>
          </Pressable>
        </>
      ) : null,
  };
});
const mockRouter = { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  // 화면 모듈을 불러올 때(이 파일 위쪽 import) 아직 mockRouter 가 없어서 꺼낼 때 찾아요
  get router() {
    return mockRouter;
  },
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ sessionId: 'mock-session-demo' }),
}));

const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const wrap = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  </SafeAreaProvider>
);
afterAll(() => client.clear());

it('데모 회차로 열어 질문을 더하고 답을 받은 뒤 반에 보내면 보낸 노트로 바꿔 가요', async () => {
  expect(MOCK_DEMO_SESSION).toBe('mock-session-demo');
  await render(<NoteWriteScreen />, { wrapper: wrap });

  expect(await screen.findByText('수업 중 나온 질문을 하나씩 더해요')).toBeTruthy();
  expect(screen.getByText('받는 사람 · 3번 테이블 4명')).toBeTruthy();

  await fireEvent.press(screen.getByText('질문 더하기'));
  await fireEvent.changeText(await screen.findByLabelText('질문'), 'commute 는 명사예요?');
  await fireEvent.press(screen.getByText('등록하기'));

  expect(await screen.findByText('commute 는 명사예요?')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('질문 1개 · 3번 테이블 4명에게 보내요.')).toBeTruthy());

  await fireEvent.press(screen.getByText('반에 보내기'));
  await fireEvent.press(await screen.findByText('보내기'));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/me/notes/[id]', params: { id: expect.any(String), from: 'list' } }));
});
