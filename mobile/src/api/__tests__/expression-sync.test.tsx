/**
 * 내 표현함 동기화 (api/use-expression-sync · 실서버 모드) — 서버 목록을 받으면 저장 버튼이 서버 값을 따르고,
 * 저장이 서버에서 막히면(100개 한도 409) 저장 버튼이 '저장 안 함' 으로 돌아오고 서버 문구를 경고 토스트(+ 내 표현함 링크)로 알리는지.
 * 서버 요청(api/client http)만 대역 — api 함수 · 훅 · 가게 · 저장 버튼(lesson-ui SaveButton)은 그대로 돌아요.
 * 실서버 경로 자체는 백엔드 시나리오 테스트가 맡아요. 실행: npm test
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { SaveButton } from '@/components/lesson/lesson-ui';
import { showWarnToast } from '@/components/ui/toast';
import { getSavedExpressions, toggleExpression, useIsSaved } from '@/state/expressions';

import { http } from '../client';
import { ApiError } from '../errors';
import type { MyExpression } from '../my-activity';
import { ExpressionsSync } from '../use-expression-sync';

jest.mock('../config', () => ({
  apiConfig: { env: 'dev', baseUrl: '', useMock: false, mockDelayMs: 0, timeoutMs: 15000 },
}));
jest.mock('@/components/ui/toast', () => ({ showToast: jest.fn(), showWarnToast: jest.fn() }));
jest.mock('@/lib/see', () => ({ SEE: { expressions: '/me/expressions' }, seeAt: (to: string) => ({ label: '보러가기', to }) }));
jest.mock('../client', () => ({ http: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() } }));
// 저장 버튼 모듈(lesson-ui)의 움직임 · 소리 · 글꼴은 대역 — 눌림 · 상태만 봐요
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

const LIMIT = '표현은 100개까지 저장할 수 있어요. 안 쓰는 표현을 빼 주세요.';
const row = (id: string, expression: string): MyExpression => ({
  id,
  expression,
  meaning: '뜻',
  example: null,
  fixedSentence: null,
  sourceKind: 'SITUATION',
  sourceTitle: '카페',
  savedAt: '2026-12-03T00:00:00Z',
  correctionRequestId: null,
});

/** 상황 화면의 저장 단추와 같은 연결 (components/scene/parts — useIsSaved + toggleExpression) */
function SceneSave({ en }: { en: string }) {
  const on = useIsSaved(en);
  return <SaveButton saved={on} onPress={() => toggleExpression({ en, ko: '하나 더', source: '카페 · 주문 바꾸기' })} />;
}

let queryClient: QueryClient;
beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  jest.mocked(http.get).mockResolvedValue({ rows: [row('1', 'Already saved.')], totalCount: 1 });
});
afterEach(() => queryClient.clear());

it('101번째 저장이 서버에서 409(한도)로 막히면 저장 버튼이 저장 안 함으로 돌아오고, 서버 문구 + 내 표현함 링크 경고 토스트가 떠요', async () => {
  jest.mocked(http.post).mockRejectedValue(new ApiError({ kind: 'client', status: 409, code: 'illegal_operation', message: LIMIT }));
  const view = await render(
    <QueryClientProvider client={queryClient}>
      <ExpressionsSync />
      <SceneSave en="One too many." />
    </QueryClientProvider>,
  );

  // 받기 전엔 누를 수 없고, 목록(첫 쪽 100개)을 받으면 '저장 안 함' 단추
  expect(screen.getByLabelText('내 표현함 불러오는 중')).toBeTruthy();
  await waitFor(() => expect(http.get).toHaveBeenCalledWith('/me/expressions', expect.objectContaining({ query: { page: 1, size: 100 } })), { timeout: 10000 });
  const btn = await screen.findByLabelText('표현 저장', {}, { timeout: 10000 });
  expect(getSavedExpressions().map((x) => x.en)).toEqual(['Already saved.']);

  // 누르자마자 저장 표시 → 서버가 409 → 되돌림 + 경고 토스트
  await fireEvent.press(btn);
  await waitFor(() => expect(showWarnToast).toHaveBeenCalledWith(LIMIT, { label: '보러가기', to: '/me/expressions' }), { timeout: 10000 });
  expect(http.post).toHaveBeenCalledWith('/me/expressions', expect.objectContaining({ expression: 'One too many.', sourceKind: 'SITUATION', sourceTitle: '카페 · 주문 바꾸기' }));
  const after = await screen.findByLabelText('표현 저장', {}, { timeout: 10000 });
  expect(after.props.accessibilityState).toMatchObject({ selected: false, disabled: false });
  expect(getSavedExpressions().map((x) => x.en)).toEqual(['Already saved.']);
  await view.unmount();
}, 30000);
